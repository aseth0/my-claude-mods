export type HostInfo = { hostname: string; user: string; system: string }

export type CallStatus = 'running' | 'ok' | 'error' | 'denied'
export type Call = {
  id: string
  tool: string
  at: number
  summary: string
  input: string
  status: CallStatus
  ms?: number
  output?: string
  /** The subagent the call ran in; absent on the main loop. */
  agentId?: string
}

export type BgKind = 'shell' | 'monitor' | 'workflow' | 'agent'
export type BgStatus = 'running' | 'completed' | 'failed' | 'killed'
export type BgTask = {
  id: string
  kind: BgKind
  title: string
  detail: string
  status: BgStatus
  startedAt: number
  endedAt?: number
  note?: string
}

declare module 'claude-code' {
  interface PluginState {
    'session-pane': {
      info: Shaped<HostInfo | null>
      calls: Shaped<Call[]>
      isLogOpen: Shaped<boolean>
      isListening: Shaped<boolean>
      expandedId: Shaped<string>
      tasks: Shaped<BgTask[]>
      isTasksOpen: Shaped<boolean>
      isAgentsOpen: Shaped<boolean>
    }
  }
}
