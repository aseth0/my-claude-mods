import { expect, mock, test } from 'claude-code/testing'

const pane = (surface: 'terminal' | 'desktop') => ({
  surface,
  component: 'Pane' as const,
  requestId: 'session-pane',
  props: {
    title: 'Session',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a background shell shows as a running task`, async ($, on) => {
    mock.clock(on)
    on('tool.call', () => ({ result: { stdout: '', backgroundTaskId: 'b1' }, text: '' }) as never)
    await $.tool.call({
      tool: 'Bash',
      command: 'npm run dev',
      description: 'Dev server',
      run_in_background: true,
    } as never)
    const tree = JSON.stringify(await $.ui.render(pane(surface) as never))
    expect(tree).toContain('Background')
    expect(tree).toContain('Dev server')
    expect(tree).toContain('running')
    expect(tree).toContain('npm run dev')
  })

  test(`${surface}: a stopped task is marked stopped`, async ($, on) => {
    mock.clock(on)
    on('tool.call', { tool: 'Bash' }, () => ({ result: { stdout: '', backgroundTaskId: 'b2' }, text: '' }) as never)
    on('tool.call', { tool: 'TaskStop' }, () => ({ result: { message: 'ok' }, text: 'ok' }) as never)
    await $.tool.call({ tool: 'Bash', command: 'sleep 30', run_in_background: true } as never)
    await $.tool.call({ tool: 'TaskStop', task_id: 'b2' } as never)
    const tree = JSON.stringify(await $.ui.render(pane(surface) as never))
    expect(tree).toContain('stopped')
  })
}

test('the pane speaks Spanish when asked', { options: { language: 'es' } }, async $ => {
  const tree = JSON.stringify(await $.ui.render(pane('desktop') as never))
  expect(tree).toContain('Segundo plano')
  expect(tree).toContain('Llamadas')
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: the stop button stops a running task`, async ($, on) => {
    mock.clock(on)
    const stopped: string[] = []
    on('tool.call', { tool: 'Bash' }, () => ({ result: { stdout: '', backgroundTaskId: 'b3' }, text: '' }) as never)
    on('tool.call', { tool: 'TaskStop' }, (_, e) => {
      stopped.push(String((e as { task_id?: string }).task_id))
      return { result: { message: 'ok', task_id: 'b3', task_type: 'local_bash' }, text: 'ok' } as never
    })
    await $.tool.call({ tool: 'Bash', command: 'sleep 99', run_in_background: true } as never)
    const ui = await $.ui.mount({ ...pane(surface), plugin: 'session-pane' } as never)
    await ui.press({ key: 'stop-bg-b3' })
    expect(stopped).toEqual(['b3'])
    expect(await ui.find({ type: 'Button', key: 'stop-bg-b3' } as never)).toBeUndefined()
    await ui.unmount()
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: subagents get their own section with their calls`, async ($, on) => {
    mock.clock(on)
    on('agent.list', () => ({
      value: [
        {
          id: 'a1',
          type: 'Explore',
          name: 'a1',
          description: 'Summarize the mod',
          status: 'running',
          model: 'haiku',
          startTime: 1,
        },
      ],
    }) as never)
    on('tool.call', () => ({ result: { stdout: 'ok' }, text: 'ok' }) as never)
    await $.tool.call({ tool: 'Bash', command: 'wc -l hooks/*', agentId: 'a1' } as never)
    await $.tool.call({ tool: 'Bash', command: 'ls main' } as never)
    const ui = await $.ui.mount({ ...pane(surface), plugin: 'session-pane' } as never)
    expect(await ui.find({ type: 'Text', text: /Subagents/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Summarize the mod/ })).toBeDefined()
    await ui.press({ key: 'row-bg-a1' })
    expect(await ui.find({ type: 'Text', text: /TOOL CALLS · 1/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /wc -l hooks/ })).toBeDefined()
    await ui.unmount()
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: the tools section lists the model's tools by group`, async ($, on) => {
    mock.clock(on)
    on('tool.list', () => ({
      value: [
        { name: 'Bash', description: 'Runs a shell command', mcp: false },
        { name: 'WebSearch', description: 'Searches the web', mcp: false },
        { name: 'mcp__todo__add-tasks', description: 'Adds tasks', mcp: true },
      ],
    }) as never)
    on('session.usage', () => ({
      value: {
        startedAt: 0,
        context: {
          window: 200000,
          breakdown: {
            deferredBuiltinTools: [{ name: 'WebSearch', tokens: 300, isLoaded: false }],
            mcpTools: [{ name: 'mcp__todo__add-tasks', serverName: 'Tasks', tokens: 400, isLoaded: true }],
          },
        },
        rateLimits: [],
      },
    }) as never)
    const ui = await $.ui.mount({ ...pane(surface), plugin: 'session-pane' } as never)
    await ui.press({ key: 'toggle-tools' })
    expect(await ui.find({ type: 'Text', text: /1 built-in · 1 deferred · 1 MCP/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /MCP · Tasks/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Bash$/ })).toBeUndefined()
    await ui.press({ key: 'toggle-group-builtin' })
    expect(await ui.find({ type: 'Text', text: /^Bash$/ })).toBeDefined()
    await ui.press({ key: 'row-tool-Bash' })
    expect(await ui.find({ type: 'Text', text: /Runs a shell command/ })).toBeDefined()
    await ui.press({ key: 'toggle-group-mcp:Tasks' })
    expect(await ui.find({ type: 'Text', text: /^add-tasks$/ })).toBeDefined()
    await ui.unmount()
  })
}

test('the tools section speaks Spanish', { options: { language: 'es' } }, async ($, on) => {
  on('tool.list', () => ({ value: [{ name: 'Read', description: 'Reads', mcp: false }] }) as never)
  const ui = await $.ui.mount({ ...pane('desktop'), plugin: 'session-pane' } as never)
  await ui.press({ key: 'toggle-tools' })
  expect(await ui.find({ type: 'Text', text: /1 integradas · 0 diferidas · 0 MCP/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Integradas/ })).toBeDefined()
  await ui.unmount()
})
