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
