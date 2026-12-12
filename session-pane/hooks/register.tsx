import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, Register, RenderChildren } from 'claude-code'

import type { BgKind, BgStatus, BgTask, Call, CallStatus, HostInfo, ToolRow, ToolSnapshot } from '../types'
import {
  applyNotifications,
  argsOf,
  clip,
  clockTime,
  duration,
  groupTools,
  langOf,
  launchedTask,
  oneLine,
  parseNotifications,
  shortToolName,
  sortTasks,
  str,
  STRINGS,
  summarize,
  tokensLabel,
  toolRows,
  toText,
} from './logic'

// mod-switch: while its /mods panel has this mod off, every hook steps aside.
declare module 'claude-code' {
  interface PluginState {
    'mod-switch': { disabled: string[] }
  }
}
const SWITCH = { plugin: 'mod-switch', key: 'disabled' } as const
async function isSwitchedOff($: EngineInterface) {
  const off = await $.state.get(SWITCH).then(
    s => s.value,
    () => undefined,
  )
  return Array.isArray(off) && off.includes('session-pane')
}

const PANE = 'session-pane'

const info = atom({ plugin: 'session-pane', key: 'info' } as const, null as HostInfo | null, {
  shape: 'info-1',
})
const calls = atom({ plugin: 'session-pane', key: 'calls' } as const, [] as Call[], {
  shape: 'calls-1',
})
const isLogOpen = atom({ plugin: 'session-pane', key: 'isLogOpen' } as const, false, {
  shape: 'open-1',
})
const isListening = atom({ plugin: 'session-pane', key: 'isListening' } as const, true, {
  shape: 'listen-1',
})
const expandedId = atom({ plugin: 'session-pane', key: 'expandedId' } as const, '', {
  shape: 'expanded-1',
})
const tasks = atom({ plugin: 'session-pane', key: 'tasks' } as const, [] as BgTask[], {
  shape: 'tasks-1',
})
const isTasksOpen = atom({ plugin: 'session-pane', key: 'isTasksOpen' } as const, true, {
  shape: 'tasks-open-1',
})
const isAgentsOpen = atom({ plugin: 'session-pane', key: 'isAgentsOpen' } as const, true, {
  shape: 'agents-open-1',
})

const toolSet = atom({ plugin: 'session-pane', key: 'toolSet' } as const, null as ToolSnapshot | null, {
  shape: 'tool-set-1',
})
const isToolsOpen = atom({ plugin: 'session-pane', key: 'isToolsOpen' } as const, false, {
  shape: 'tools-open-1',
})
const openToolGroups = atom({ plugin: 'session-pane', key: 'openToolGroups' } as const, [] as string[], {
  shape: 'tool-groups-1',
})

const MARK: Record<CallStatus, string> = { running: '…', ok: '✓', error: '✗', denied: '⊘' }
const TONE: Record<CallStatus, 'warning' | 'success' | 'error'> = {
  running: 'warning',
  ok: 'success',
  error: 'error',
  denied: 'error',
}
const KIND_ICON: Record<BgKind, string> = { shell: '🐚', monitor: '👁', workflow: '⚙', agent: '🤖' }
const BG_TONE: Record<BgStatus, 'warning' | 'success' | 'error' | 'subtle'> = {
  running: 'warning',
  completed: 'success',
  failed: 'error',
  killed: 'subtle',
}

function agentStatusOf(a: AgentInfo): BgStatus {
  if (a.status === 'running' || a.status === 'pending' || a.status === 'waiting') return 'running'
  if (a.status === 'failed') return 'failed'
  if (a.status === 'killed') return 'killed'
  return 'completed'
}

function agentTask(a: AgentInfo): BgTask {
  const tokens = a.tokenCount ? `${Math.round(a.tokenCount / 100) / 10}k tokens` : ''
  return {
    id: a.id,
    kind: 'agent',
    title: a.description || a.name || a.type,
    detail: [a.type, a.model, tokens].filter(Boolean).join(' · '),
    status: agentStatusOf(a),
    startedAt: a.startTime,
    note: a.label && a.label !== a.description ? a.label : undefined,
  }
}

async function out($: EngineInterface, argv: string[]): Promise<string> {
  try {
    const r = await $.process.run(argv, { timeoutMs: 5000 })
    return r.exitCode === 0 ? r.stdout.trim() : ''
  } catch {
    return ''
  }
}

async function loadHost($: EngineInterface, unknown: string): Promise<HostInfo> {
  const hostname = (await out($, ['hostname'])) || unknown
  const user = await out($, ['whoami'])
  let system = ''
  try {
    const m = await $.session.machine()
    system = `${m.sysname} ${m.release} (${m.machine})`
  } catch {
    system = ''
  }
  const v: HostInfo = { hostname, user, system }
  await update($, info, () => v)
  $.ui.status(`🖥 ${hostname}`)
  return v
}

async function agentTasks($: EngineInterface): Promise<BgTask[]> {
  try {
    return (await $.agent.list()).map(agentTask)
  } catch {
    return []
  }
}

/** Stops a background task through TaskStop, as the person asked with a press. */
async function stopTask(
  $: EngineInterface,
  task: BgTask,
  consent: string,
  failed: (why: string) => string,
): Promise<void> {
  let why = ''
  try {
    const ran = await $.tool.call({ tool: 'TaskStop', task_id: task.id, consent })
    if (ran.deny) why = ran.deny
    else if (ran.isError) why = oneLine(toText(ran.result), 200)
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
  }
  if (why) {
    $.ui.toast(failed(why))
    return
  }
  await update($, tasks, list =>
    list.map(one =>
      one.id === task.id && one.status === 'running'
        ? { ...one, status: 'killed' as const, endedAt: Date.now() }
        : one,
    ),
  ).catch(() => undefined)
  $.ui.invalidate('ui.render')
}

/**
 * Reads the tools the model has now, and from /context's locally estimated
 * breakdown which are deferred, loaded and how heavy. The list alone is kept
 * when the breakdown cannot be read.
 */
async function loadTools($: EngineInterface): Promise<void> {
  const list = await $.tool.list()
  const breakdown = await $.session
    .usage({ breakdown: 'summary' })
    .then(u => u.context.breakdown, () => undefined)
  const rows: ToolRow[] = toolRows(list, breakdown)
  await update($, toolSet, () => ({ at: Date.now(), rows }))
}

/** Redraws while a task runs, so its elapsed time moves. */
async function refreshIfBusy($: EngineInterface): Promise<void> {
  if (await isSwitchedOff($)) return
  const own = await read($, tasks)
  const agents = await agentTasks($)
  if ([...own, ...agents].some(t => t.status === 'running')) $.ui.invalidate('ui.render')
}

export const register: Register = (on, options) => {
  const t = STRINGS[langOf(options.language)]

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'session-pane', description: t.commandDescription })
    if (!(await isSwitchedOff($))) {
      await loadHost($, t.unknownHost)
      void $.ui.open({ id: PANE, title: t.title })
      void loadTools($).catch(() => undefined)
    }
    $.clock.every(2000, () => {
      void refreshIfBusy($).catch(() => undefined)
    })
    return next(e)
  })

  on('command.run', { command: 'session-pane' }, async $ => {
    const v = await loadHost($, t.unknownHost)
    await $.ui.open({ id: PANE, title: t.title })
    return { text: t.commandReply(v.hostname) }
  })

  on('tool.call', async ($, e, next) => {
    if (await isSwitchedOff($)) return next(e)
    const args = argsOf(e)
    const isOn = await read($, isListening).catch(() => true)
    const call: Call = {
      id: e.tool_use_id,
      tool: e.tool,
      at: Date.now(),
      summary: summarize(args),
      input: clip(toText(args), 3000),
      status: 'running',
      ...(e.agentId ? { agentId: e.agentId } : {}),
    }
    if (isOn) await update($, calls, list => [...list, call].slice(-300)).catch(() => undefined)

    const ran = await next(e)

    if (!ran.deny && !ran.isError) {
      const task = launchedTask(e.tool, args, ran.result, Date.now())
      if (task) {
        await update($, tasks, list =>
          [...list.filter(one => one.id !== task.id), task].slice(-100),
        ).catch(() => undefined)
      }
      if (e.tool === 'TaskStop') {
        const stopped = str(args.task_id) || str(args.shell_id)
        await update($, tasks, list =>
          list.map(one =>
            one.id === stopped && one.status === 'running'
              ? { ...one, status: 'killed' as const, endedAt: Date.now() }
              : one,
          ),
        ).catch(() => undefined)
      }
    }

    if (isOn) {
      const status: CallStatus = ran.deny ? 'denied' : ran.isError ? 'error' : 'ok'
      const output = clip(ran.deny ? ran.deny : toText(ran.result), 1500)
      const ms = Date.now() - call.at
      await update($, calls, list =>
        list.map(one => (one.id === call.id ? { ...one, status, ms, output } : one)),
      ).catch(() => undefined)
    }
    return ran
  })

  // The tool pool moves when a server joins or a deferred tool loads: re-read it
  // after each main turn, only while the section is open.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (!e.agentId && !(await isSwitchedOff($)) && (await read($, isToolsOpen).catch(() => false))) {
      void loadTools($).catch(() => undefined)
    }
    return done
  })

  // A background task's end reaches the session as a notification prompt.
  on('prompt.submit', async ($, e, next) => {
    if (e.origin.kind === 'task-notification' && !(await isSwitchedOff($))) {
      const done = parseNotifications(e.text)
      if (done.length) {
        await update($, tasks, list => applyNotifications(list, done, Date.now())).catch(
          () => undefined,
        )
      }
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    if (await isSwitchedOff($)) return <Text dimColor>{t.switchedOff}</Text>

    const v = await read($, info)
    const list = await read($, calls)
    const isOpen = await read($, isLogOpen)
    const isOn = await read($, isListening)
    const openId = await read($, expandedId)
    const isBgOpen = await read($, isTasksOpen)
    const own = await read($, tasks)
    const isAgOpen = await read($, isAgentsOpen)
    const snap = await read($, toolSet)
    const isTlOpen = await read($, isToolsOpen)
    const openGroups = await read($, openToolGroups)
    const bg = sortTasks(own)
    const agents = sortTasks(await agentTasks($))
    const bgRunning = bg.filter(task => task.status === 'running').length
    const agRunning = agents.filter(task => task.status === 'running').length
    const mainCalls = list.filter(c => !c.agentId)
    const running = mainCalls.filter(c => c.status === 'running').length
    const now = Date.now()
    const room = Math.max(1, Math.floor(((e.viewport?.rows ?? 24) - 10) / 4))

    const taskCard = (task: BgTask, inner?: RenderChildren) => {
                const key = `bg-${task.id}`
                const end = task.endedAt ?? (task.status === 'running' ? now : task.startedAt)
                const elapsed = end - task.startedAt
                return (
                  <Box
                    key={key}
                    flexDirection="column"
                    borderStyle="round"
                    borderColor={BG_TONE[task.status]}
                    paddingX={1}
                  >
                    <Button
                      key={`row-${key}`}
                      plain
                      onPress={() => update($, expandedId, cur => (cur === key ? '' : key))}
                    >
                      <Text color={BG_TONE[task.status]} bold>
                        {KIND_ICON[task.kind]} {task.title}
                      </Text>
                      <Text dimColor>
                        {'  '}
                        {t.status[task.status]}
                        {elapsed > 0 ? ` · ${duration(elapsed)}` : ''}{' '}
                        {openId === key ? '▾' : '▸'}
                      </Text>
                    </Button>
                    <Text dimColor>
                      {t.kind[task.kind]}
                      {task.detail ? ` · ${oneLine(task.detail, 100)}` : ''}
                    </Text>
                    {task.status === 'running' ? (
                      <Box flexDirection="row">
                        <Button
                          key={`stop-${key}`}
                          variant="secondary"
                          onPress={() =>
                            stopTask($, task, t.stopConsent(task.title), t.stopFailed)
                          }
                        >
                          {t.stop}
                        </Button>
                      </Box>
                    ) : null}
                    {task.note && task.status === 'running' ? (
                      <Text italic dimColor>
                        {oneLine(task.note, 140)}
                      </Text>
                    ) : null}
                    {openId === key ? (
                      <Box flexDirection="column" marginTop={1}>
                        <Text bold color="subtle">
                          {t.id}
                        </Text>
                        <Text>{task.id}</Text>
                        <Text bold color="subtle">
                          {t.started}
                        </Text>
                        <Text>
                          {clockTime(task.startedAt)}
                          {task.endedAt ? ` → ${clockTime(task.endedAt)}` : ''}
                        </Text>
                        {task.detail ? (
                          <Box flexDirection="column">
                            <Text bold color="subtle">
                              {t.detail}
                            </Text>
                            <Text>{task.detail}</Text>
                          </Box>
                        ) : null}
                        {task.note ? (
                          <Box flexDirection="column">
                            <Text bold color="subtle">
                              {task.status === 'running' ? t.now : t.summary}
                            </Text>
                            <Text>{clip(task.note, 1500)}</Text>
                          </Box>
                        ) : null}
                      </Box>
                    ) : null}
                    {inner ?? null}
                  </Box>
                )
    }
    const callCard = (c: Call) => (
                  <Box
                    key={c.id}
                    flexDirection="column"
                    borderStyle="round"
                    borderColor={TONE[c.status]}
                    paddingX={1}
                  >
                    <Button
                      key={`row-${c.id}`}
                      plain
                      onPress={() => update($, expandedId, cur => (cur === c.id ? '' : c.id))}
                    >
                      <Text color={TONE[c.status]} bold>
                        {MARK[c.status]} {c.tool}
                      </Text>
                      <Text dimColor>
                        {'  '}
                        {clockTime(c.at)}
                        {c.ms !== undefined ? ` · ${duration(c.ms)}` : ''}{' '}
                        {openId === c.id ? '▾' : '▸'}
                      </Text>
                    </Button>
                    {c.summary ? <Text dimColor>{c.summary}</Text> : null}
                    {openId === c.id ? (
                      <Box flexDirection="column" marginTop={1}>
                        <Text bold color="subtle">
                          {t.input}
                        </Text>
                        <Text>{c.input || t.noArgs}</Text>
                        <Text bold color="subtle">
                          {c.status === 'running' ? t.inProgress : t.result}
                        </Text>
                        {c.output ? (
                          <Text color={c.status === 'ok' ? undefined : 'error'}>{c.output}</Text>
                        ) : null}
                      </Box>
                    ) : null}
                  </Box>
    )
    const agentInner = (task: BgTask) => {
      if (openId !== `bg-${task.id}`) return null
      const mine = list.filter(c => c.agentId === task.id)
      return (
        <Box flexDirection="column" marginTop={1} gap={1}>
          <Text bold color="subtle">
            {t.agentCalls(mine.length)}
          </Text>
          {mine.length === 0 ? (
            <Text dimColor italic>
              {t.noAgentCalls}
            </Text>
          ) : null}
          {mine
            .slice(-8)
            .reverse()
            .map(c => callCard(c))}
        </Box>
      )
    }

    const toolRowView = (row: ToolRow) => {
      const key = `tool-${row.name}`
      const isIn = row.isLoaded !== false
      return (
        <Box key={key} flexDirection="column">
          <Button key={`row-${key}`} plain onPress={() => update($, expandedId, cur => (cur === key ? '' : key))}>
            <Text color={isIn ? 'success' : 'subtle'}>{isIn ? '●' : '○'} </Text>
            <Text bold={isIn}>{shortToolName(row)}</Text>
            <Text dimColor>
              {row.tokens ? `  ${tokensLabel(row.tokens)}` : ''} {openId === key ? '▾' : '▸'}
            </Text>
          </Button>
          {openId === key ? (
            <Box flexDirection="column" marginLeft={2} marginBottom={1}>
              {row.group === 'mcp' ? <Text dimColor>{row.name}</Text> : null}
              <Text bold color="subtle">
                {t.description}
              </Text>
              <Text>{row.description || t.noDescription}</Text>
            </Box>
          ) : null}
        </Box>
      )
    }
    const toolGroups = snap ? groupTools(snap.rows) : []
    const countOf = (g: ToolRow['group']) => (snap ? snap.rows.filter(r => r.group === g).length : 0)
    const refreshTools = () =>
      loadTools($).catch(err => {
        $.ui.toast(`${t.noTools} ${err instanceof Error ? err.message : String(err)}`)
      })

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column" borderStyle="round" borderColor="claude" paddingX={1}>
          {v ? (
            <Box flexDirection="column">
              <Text bold color="claude">
                🖥 {v.hostname}
              </Text>
              <Text dimColor>{[v.user, v.system].filter(Boolean).join(' · ')}</Text>
            </Box>
          ) : (
            <Text dimColor>{t.readingHost}</Text>
          )}
        </Box>

        {/* Subagents */}
        <Box flexDirection="column" gap={1}>
          <Button key="toggle-agents" plain onPress={() => update($, isAgentsOpen, was => !was)}>
            <Text bold>
              {isAgOpen ? '▾' : '▸'} {t.agents}
            </Text>
            <Text dimColor> · {agents.length}</Text>
            {agRunning > 0 ? <Text color="warning"> · {t.bgRunning(agRunning)}</Text> : null}
          </Button>
          {isAgOpen ? (
            <Box flexDirection="column" gap={1}>
              {agents.length === 0 ? (
                <Text dimColor italic>
                  {t.noAgents}
                </Text>
              ) : null}
              {agents.slice(0, 20).map(task => taskCard(task, agentInner(task)))}
            </Box>
          ) : null}
        </Box>

        {/* Background tasks */}
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" gap={1}>
            <Button key="toggle-bg" plain onPress={() => update($, isTasksOpen, was => !was)}>
              <Text bold>
                {isBgOpen ? '▾' : '▸'} {t.background}
              </Text>
              <Text dimColor> · {bg.length}</Text>
              {bgRunning > 0 ? <Text color="warning"> · {t.bgRunning(bgRunning)}</Text> : null}
            </Button>
            {own.some(task => task.status !== 'running') ? (
              <Button
                key="clear-bg"
                variant="secondary"
                onPress={() => update($, tasks, ts => ts.filter(task => task.status === 'running'))}
              >
                {t.clearFinished}
              </Button>
            ) : null}
          </Box>

          {isBgOpen ? (
            <Box flexDirection="column" gap={1}>
              {bg.length === 0 ? (
                <Text dimColor italic>
                  {t.noBackground}
                </Text>
              ) : null}
              {bg.slice(0, 20).map(task => taskCard(task))}
            </Box>
          ) : null}
        </Box>

        {/* Tools the model has */}
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" gap={1}>
            <Button
              key="toggle-tools"
              plain
              onPress={async () => {
                const willOpen = !(await read($, isToolsOpen))
                await update($, isToolsOpen, () => willOpen)
                if (willOpen) await refreshTools()
              }}
            >
              <Text bold>
                {isTlOpen ? '▾' : '▸'} {t.tools}
              </Text>
              <Text dimColor> · {snap ? snap.rows.length : '…'}</Text>
            </Button>
            {isTlOpen ? (
              <Button key="refresh-tools" variant="secondary" onPress={refreshTools}>
                {t.refresh}
              </Button>
            ) : null}
          </Box>

          {isTlOpen ? (
            <Box flexDirection="column">
              {!snap ? (
                <Text dimColor italic>
                  {t.readingTools}
                </Text>
              ) : (
                <Box flexDirection="column">
                  <Text dimColor>
                    {t.toolCounts(countOf('builtin'), countOf('deferred'), countOf('mcp'))} ·{' '}
                    {t.toolsAt(clockTime(snap.at))}
                  </Text>
                  <Text dimColor>{t.toolLegend}</Text>
                </Box>
              )}
              {toolGroups.map(g => {
                const isGOpen = openGroups.includes(g.key)
                const loaded = g.rows.filter(r => r.isLoaded === true).length
                const label = g.group === 'mcp' ? `${t.group.mcp} · ${g.server}` : t.group[g.group]
                return (
                  <Box key={`group-${g.key}`} flexDirection="column" marginTop={1}>
                    <Button
                      key={`toggle-group-${g.key}`}
                      plain
                      onPress={() =>
                        update($, openToolGroups, cur =>
                          cur.includes(g.key) ? cur.filter(k => k !== g.key) : [...cur, g.key],
                        )
                      }
                    >
                      <Text bold color="subtle">
                        {isGOpen ? '▾' : '▸'} {label}
                      </Text>
                      <Text dimColor>
                        {' '}
                        · {g.rows.length}
                        {g.group !== 'builtin' && g.rows.some(r => r.isLoaded !== undefined)
                          ? ` · ${t.loadedCount(loaded)}`
                          : ''}
                      </Text>
                    </Button>
                    {isGOpen ? (
                      <Box flexDirection="column" marginLeft={2}>
                        {g.rows.map(row => toolRowView(row))}
                      </Box>
                    ) : null}
                  </Box>
                )
              })}
            </Box>
          ) : null}
        </Box>

        {/* Tool calls */}
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" gap={1}>
            <Button key="toggle-log" plain onPress={() => update($, isLogOpen, was => !was)}>
              <Text bold>
                {isOpen ? '▾' : '▸'} {t.calls}
              </Text>
              <Text dimColor> · {mainCalls.length}</Text>
            </Button>
            <Button
              key="toggle-listen"
              variant={isOn ? 'primary' : 'secondary'}
              onPress={() => update($, isListening, was => !was)}
            >
              {isOn ? (running > 0 ? t.callsRunning(running) : t.listening) : t.paused}
            </Button>
            <Button key="clear-log" variant="secondary" onPress={() => update($, calls, () => [])}>
              {t.clear}
            </Button>
          </Box>

          {isOpen ? (
            <Box flexDirection="column" gap={1}>
              {mainCalls.length === 0 ? (
                <Text dimColor italic>
                  {isOn ? t.waiting : t.pausedNote}
                </Text>
              ) : null}
              {mainCalls
                .slice(-room)
                .reverse()
                .map(c => callCard(c))}
            </Box>
          ) : null}
        </Box>
      </Box>
    )
  })
}
