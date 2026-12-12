// Pure helpers: no `$`, so they can be tested on their own.
import type { BgStatus, BgTask, ToolGroup, ToolRow } from '../types'

export type Lang = 'en' | 'es'

export const STRINGS = {
  en: {
    title: 'Session',
    commandDescription: 'Open the session pane (machine, background tasks, tool calls)',
    commandReply: (host: string) => `Session pane opened · ${host}`,
    unknownHost: 'unknown',
    readingHost: 'Reading hostname…',
    switchedOff: 'Off in mod-switch.',
    background: 'Background',
    bgRunning: (n: number) => `● ${n} running`,
    clearFinished: 'Clear finished',
    noBackground: 'No background tasks.',
    status: { running: 'running', completed: 'done', failed: 'failed', killed: 'stopped' },
    kind: { shell: 'Shell', monitor: 'Monitor', workflow: 'Workflow', agent: 'Subagent' },
    id: 'ID',
    started: 'STARTED',
    detail: 'DETAIL',
    now: 'NOW',
    summary: 'SUMMARY',
    calls: 'Tool calls',
    callsRunning: (n: number) => `● running ${n}`,
    listening: '● listening',
    paused: '○ paused',
    clear: 'Clear',
    waiting: 'Waiting for tool calls…',
    pausedNote: 'Paused: tool calls are not recorded.',
    input: 'INPUT',
    inProgress: 'IN PROGRESS…',
    result: 'RESULT',
    noArgs: '(no arguments)',
    stop: '■ Stop',
    agents: 'Subagents',
    noAgents: 'No subagents in this session.',
    agentCalls: (n: number) => `TOOL CALLS · ${n}`,
    noAgentCalls: 'No tool calls recorded yet.',
    stopConsent: (title: string) => `The user pressed "Stop" on the background task "${title}" in the session pane`,
    stopFailed: (why: string) => `Could not stop the task: ${why}`,
    tools: 'Tools',
    refresh: '⟳ Refresh',
    readingTools: 'Reading the tools…',
    noTools: 'Could not read the tool list.',
    toolCounts: (b: number, d: number, m: number) => `${b} built-in · ${d} deferred · ${m} MCP`,
    toolsAt: (time: string) => `read at ${time}`,
    toolLegend: '● in the prompt · ○ deferred, loaded through ToolSearch',
    group: { builtin: 'Built-in', deferred: 'Built-in, deferred', mcp: 'MCP' },
    loadedCount: (n: number) => `${n} loaded`,
    description: 'DESCRIPTION',
    noDescription: '(no description)',
  },
  es: {
    title: 'Sesión',
    commandDescription: 'Abre el panel de sesión (máquina, tareas en segundo plano, llamadas)',
    commandReply: (host: string) => `Panel de sesión abierto · ${host}`,
    unknownHost: 'desconocido',
    readingHost: 'Leyendo hostname…',
    switchedOff: 'Apagado en mod-switch.',
    background: 'Segundo plano',
    bgRunning: (n: number) => `● ${n} en marcha`,
    clearFinished: 'Limpiar terminadas',
    noBackground: 'No hay tareas en segundo plano.',
    status: { running: 'en marcha', completed: 'terminada', failed: 'fallida', killed: 'detenida' },
    kind: { shell: 'Shell', monitor: 'Monitor', workflow: 'Workflow', agent: 'Subagente' },
    id: 'ID',
    started: 'INICIO',
    detail: 'DETALLE',
    now: 'AHORA',
    summary: 'RESUMEN',
    calls: 'Llamadas',
    callsRunning: (n: number) => `● ejecutando ${n}`,
    listening: '● escuchando',
    paused: '○ en pausa',
    clear: 'Limpiar',
    waiting: 'Esperando llamadas…',
    pausedNote: 'En pausa: no se registran llamadas.',
    input: 'ENTRADA',
    inProgress: 'EN CURSO…',
    result: 'RESULTADO',
    noArgs: '(sin argumentos)',
    stop: '■ Parar',
    agents: 'Subagentes',
    noAgents: 'No hay subagentes en esta sesión.',
    agentCalls: (n: number) => `LLAMADAS · ${n}`,
    noAgentCalls: 'Aún no hay llamadas registradas.',
    stopConsent: (title: string) => `The user pressed "Stop" on the background task "${title}" in the session pane`,
    stopFailed: (why: string) => `No se pudo parar la tarea: ${why}`,
    tools: 'Tools',
    refresh: '⟳ Actualizar',
    readingTools: 'Leyendo las tools…',
    noTools: 'No se pudo leer la lista de tools.',
    toolCounts: (b: number, d: number, m: number) => `${b} integradas · ${d} diferidas · ${m} MCP`,
    toolsAt: (time: string) => `leídas a las ${time}`,
    toolLegend: '● en el prompt · ○ diferida, se carga con ToolSearch',
    group: { builtin: 'Integradas', deferred: 'Integradas diferidas', mcp: 'MCP' },
    loadedCount: (n: number) => `${n} cargadas`,
    description: 'DESCRIPCIÓN',
    noDescription: '(sin descripción)',
  },
} as const

export type Strings = (typeof STRINGS)[Lang]

export function langOf(value: unknown): Lang {
  return value === 'es' ? 'es' : 'en'
}

/** Keys of `tool.call`'s input that are the engine's, not the tool's arguments. */
const HIDDEN = new Set(['tool', 'tool_use_id', 'agentId', 'requestMeta', 'signal'])
/** Argument names that best say what a call does, in order of preference. */
const SUMMARY_KEYS = [
  'description',
  'command',
  'file_path',
  'path',
  'pattern',
  'url',
  'query',
  'skill',
  'prompt',
  'subject',
]

export function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

export function oneLine(text: string, max: number): string {
  return clip(text.replace(/\s+/g, ' ').trim(), max)
}

export function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

export function argsOf(e: object): Record<string, unknown> {
  const args: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(e)) {
    if (!HIDDEN.has(k) && typeof v !== 'function') args[k] = v
  }
  return args
}

export function summarize(args: Record<string, unknown>): string {
  for (const k of SUMMARY_KEYS) {
    const v = str(args[k])
    if (v.trim()) return oneLine(v, 120)
  }
  const first = Object.entries(args).find(
    ([, v]) => typeof v === 'string' || typeof v === 'number',
  )
  return first ? oneLine(`${first[0]}: ${String(first[1])}`, 120) : ''
}

export function toText(v: unknown): string {
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v, null, 2) ?? ''
  } catch {
    return String(v)
  }
}

export function duration(ms?: number): string {
  if (ms === undefined) return ''
  if (ms < 1000) return `${ms} ms`
  const s = Math.round(ms / 100) / 10
  if (s < 60) return `${s.toFixed(1)} s`
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`
}

export function clockTime(at: number): string {
  const d = new Date(at)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** A task notification's status word, as one of the pane's four. */
export function bgStatusOf(word: string): BgStatus {
  const w = word.toLowerCase()
  if (w === 'completed' || w === 'done' || w === 'success') return 'completed'
  if (w === 'failed' || w === 'error' || w === 'timeout') return 'failed'
  if (w === 'killed' || w === 'stopped' || w === 'cancelled') return 'killed'
  return 'running'
}

/** The background task a tool call started, read from its arguments and result. */
export function launchedTask(
  tool: string,
  args: Record<string, unknown>,
  result: unknown,
  now: number,
): BgTask | null {
  const r = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>
  if (tool === 'Bash' && str(r.backgroundTaskId)) {
    return {
      id: str(r.backgroundTaskId),
      kind: 'shell',
      title: str(args.description) || oneLine(str(args.command), 60),
      detail: oneLine(str(args.command), 200),
      status: 'running',
      startedAt: now,
    }
  }
  if (tool === 'Monitor' && str(r.taskId)) {
    return {
      id: str(r.taskId),
      kind: 'monitor',
      title: str(args.description) || 'Monitor',
      detail: oneLine(str(args.command), 200),
      status: 'running',
      startedAt: now,
    }
  }
  if (tool === 'Workflow' && str(r.taskId)) {
    return {
      id: str(r.taskId),
      kind: 'workflow',
      title: str(r.workflowName) || str(args.name) || 'Workflow',
      detail: str(r.taskType),
      status: 'running',
      startedAt: now,
    }
  }
  return null
}

export type Notification = { id: string; status: string; summary: string }

/** The `<task-id>`, `<status>` and `<summary>` of each task notification in a text. */
export function parseNotifications(text: string): Notification[] {
  const found: Notification[] = []
  const blocks = text.split(/<task-notification>/).slice(1)
  for (const block of blocks.length ? blocks : [text]) {
    const id = /<task-id>([^<]+)<\/task-id>/.exec(block)?.[1]?.trim() ?? ''
    if (!id) continue
    const status = /<status>([^<]+)<\/status>/.exec(block)?.[1]?.trim() ?? ''
    const summary = /<summary>([^<]+)<\/summary>/.exec(block)?.[1]?.trim() ?? ''
    found.push({ id, status, summary })
  }
  return found
}

/** Tasks with each notified one moved to its final status. */
export function applyNotifications(list: BgTask[], done: Notification[], now: number): BgTask[] {
  return list.map(t => {
    const hit = done.find(d => d.id === t.id)
    if (!hit) return t
    const status = bgStatusOf(hit.status)
    return {
      ...t,
      status,
      endedAt: status === 'running' ? undefined : now,
      note: hit.summary || t.note,
    }
  })
}

/** Running tasks first, then the newest. */
export function sortTasks(list: BgTask[]): BgTask[] {
  return [...list].sort((a, b) => {
    const ra = a.status === 'running' ? 1 : 0
    const rb = b.status === 'running' ? 1 : 0
    return rb - ra || b.startedAt - a.startedAt
  })
}

/** A tool as `$.tool.list()` lists it. */
export type ListedTool = { name: string; description: string; mcp: boolean }
/** The parts of `/context`'s breakdown that say where each tool stands. */
export type ToolBreakdown = {
  systemTools?: readonly { name: string; tokens: number }[]
  deferredBuiltinTools?: readonly { name: string; tokens: number; isLoaded: boolean }[]
  mcpTools?: readonly { name: string; serverName: string; tokens: number; isLoaded: boolean }[]
}

/** The server part of an `mcp__<server>__<tool>` name. */
export function mcpServerOf(name: string): string {
  const m = /^mcp__(.+?)__/.exec(name)
  return m?.[1] ?? ''
}

/** Each listed tool with where it stands, read from the context breakdown when there is one. */
export function toolRows(list: readonly ListedTool[], b?: ToolBreakdown): ToolRow[] {
  const sys = new Map((b?.systemTools ?? []).map(x => [x.name, x]))
  const def = new Map((b?.deferredBuiltinTools ?? []).map(x => [x.name, x]))
  const mcp = new Map((b?.mcpTools ?? []).map(x => [x.name, x]))
  return list.map(tool => {
    const description = clip(tool.description.trim(), 1500)
    const m = mcp.get(tool.name)
    if (tool.mcp || m || tool.name.startsWith('mcp__')) {
      return {
        name: tool.name,
        description,
        group: 'mcp' as const,
        server: m?.serverName || mcpServerOf(tool.name) || '?',
        ...(m ? { isLoaded: m.isLoaded, tokens: m.tokens } : {}),
      }
    }
    const d = def.get(tool.name)
    if (d) {
      return { name: tool.name, description, group: 'deferred' as const, isLoaded: d.isLoaded, tokens: d.tokens }
    }
    const s = sys.get(tool.name)
    return {
      name: tool.name,
      description,
      group: 'builtin' as const,
      isLoaded: true,
      ...(s ? { tokens: s.tokens } : {}),
    }
  })
}

export type ToolGroupView = { key: string; group: ToolGroup; server?: string; rows: ToolRow[] }

/** Built-in tools, then deferred ones, then one group per MCP server; each sorted by name. */
export function groupTools(rows: readonly ToolRow[]): ToolGroupView[] {
  const byName = (a: ToolRow, b: ToolRow) => a.name.localeCompare(b.name)
  const out: ToolGroupView[] = []
  for (const group of ['builtin', 'deferred'] as const) {
    const these = rows.filter(r => r.group === group).sort(byName)
    if (these.length) out.push({ key: group, group, rows: these })
  }
  const servers = [...new Set(rows.filter(r => r.group === 'mcp').map(r => r.server ?? '?'))].sort(
    (a, b) => a.localeCompare(b),
  )
  for (const server of servers) {
    const these = rows.filter(r => r.group === 'mcp' && (r.server ?? '?') === server).sort(byName)
    out.push({ key: `mcp:${server}`, group: 'mcp', server, rows: these })
  }
  return out
}

/** A tool's name as a row shows it: an MCP tool without its `mcp__<server>__` prefix. */
export function shortToolName(row: ToolRow): string {
  if (row.group !== 'mcp') return row.name
  const m = /^mcp__.+?__(.+)$/.exec(row.name)
  return m?.[1] ?? row.name
}

/** A token count as `1.2k`. */
export function tokensLabel(n?: number): string {
  if (!n) return ''
  return n < 1000 ? `${n} tok` : `${Math.round(n / 100) / 10}k tok`
}
