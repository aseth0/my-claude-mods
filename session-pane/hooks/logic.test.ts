import { describe, expect, test } from 'claude-code/testing'

import {
  applyNotifications,
  argsOf,
  bgStatusOf,
  duration,
  langOf,
  launchedTask,
  parseNotifications,
  sortTasks,
  summarize,
} from './logic'
import type { BgTask } from '../types'

const task = (id: string, status: BgTask['status'], startedAt: number): BgTask => ({
  id,
  kind: 'shell',
  title: id,
  detail: '',
  status,
  startedAt,
})

describe('logic', () => {
  test('summarizes a call by its most telling argument', async () => {
    const args = argsOf({ tool: 'Bash', tool_use_id: 'x', command: 'ls  -la', description: 'List' })
    expect(args).toEqual({ command: 'ls  -la', description: 'List' })
    expect(summarize(args)).toBe('List')
    expect(summarize({ command: 'ls\n  -la' })).toBe('ls -la')
    expect(summarize({ limit: 5 })).toBe('limit: 5')
    expect(summarize({})).toBe('')
  })

  test('reads the task a background call started', async () => {
    const shell = launchedTask(
      'Bash',
      { command: 'npm run dev', description: 'Dev server' },
      { backgroundTaskId: 'b1', stdout: '' },
      10,
    )
    expect(shell).toEqual({
      id: 'b1',
      kind: 'shell',
      title: 'Dev server',
      detail: 'npm run dev',
      status: 'running',
      startedAt: 10,
    })
    expect(launchedTask('Monitor', { description: 'CI' }, { taskId: 'm1' }, 0)?.kind).toBe('monitor')
    expect(launchedTask('Bash', { command: 'ls' }, { stdout: 'a' }, 0)).toBe(null)
    expect(launchedTask('Read', {}, 'text', 0)).toBe(null)
  })

  test('parses task notifications and applies their status', async () => {
    const text =
      '<task-notification><task-id>b1</task-id><status>completed</status>' +
      '<summary>Done</summary></task-notification>' +
      '<task-notification><task-id>b2</task-id><status>failed</status></task-notification>'
    const done = parseNotifications(text)
    expect(done).toEqual([
      { id: 'b1', status: 'completed', summary: 'Done' },
      { id: 'b2', status: 'failed', summary: '' },
    ])
    const after = applyNotifications(
      [task('b1', 'running', 0), task('b2', 'running', 0), task('b3', 'running', 0)],
      done,
      99,
    )
    expect(after.map(one => [one.status, one.endedAt, one.note])).toEqual([
      ['completed', 99, 'Done'],
      ['failed', 99, undefined],
      ['running', undefined, undefined],
    ])
  })

  test('maps status words, durations, languages and order', async () => {
    expect(bgStatusOf('killed')).toBe('killed')
    expect(bgStatusOf('Completed')).toBe('completed')
    expect(bgStatusOf('whatever')).toBe('running')
    expect(duration(250)).toBe('250 ms')
    expect(duration(5000)).toBe('5.0 s')
    expect(duration(65000)).toBe('1m 5s')
    expect(langOf('es')).toBe('es')
    expect(langOf('fr')).toBe('en')
    const sorted = sortTasks([task('old', 'completed', 1), task('run', 'running', 0), task('new', 'completed', 5)])
    expect(sorted.map(one => one.id)).toEqual(['run', 'new', 'old'])
  })
})
