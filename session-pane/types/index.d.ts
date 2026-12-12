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

/** Where a tool stands for the model: in the prompt, behind ToolSearch, or an MCP server's. */
export type ToolGroup = 'builtin' | 'deferred' | 'mcp'
export type ToolRow = {
  name: string
  description: string
  group: ToolGroup
  /** The MCP server, on an `mcp` row. */
  server?: string
  /** Whether its schema is in the window now; absent where the breakdown says nothing. */
  isLoaded?: boolean
  /** Its schema's estimated tokens, where the breakdown counts them. */
  tokens?: number
}
export type ToolSnapshot = { at: number; rows: ToolRow[] }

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
      toolSet: Shaped<ToolSnapshot | null>
      isToolsOpen: Shaped<boolean>
      openToolGroups: Shaped<string[]>
    }
  }
}
