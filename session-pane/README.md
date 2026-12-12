# session-pane

A Claude Code mod that adds a **Session** pane beside the chat with these
sections:

- **The machine.** The hostname, user and system of the machine the session
  runs on, also shown as `🖥 <hostname>` in the status line. Useful when you
  work over SSH or in several places at once.
- **Subagents.** Their own collapsible section. Each card shows the
  subagent's type, model and tokens; press it to see the tool calls it made.
- **Background tasks.** Shells started with `run_in_background`, monitors and
  workflows, each with its status, elapsed time and what it is
  doing. The card's border shows the status: amber running, green done, red
  failed, grey stopped. Press a card for its id, times, full command and the
  summary its end notification brought. A running task's card has a
  **■ Stop** button that stops it, the same as the `TaskStop` tool.
- **Tool calls.** A log of every tool call with its time, duration, status and
  a one-line summary (the command, file, pattern or URL). Press a call to see
  its full input and an excerpt of its result. **● listening** pauses and
  resumes the log, and **Clear** empties it.
- **Tools.** The tools Claude has in the session, folded by default. They are
  grouped as built-in tools, deferred built-in tools (loaded on demand through
  ToolSearch) and one group per MCP server. Each row shows whether its schema
  is in the context now (● in the prompt, ○ deferred) and its estimated
  tokens. Press a tool for its description. The list is read when the session
  starts, when you open the section, after each turn while it is open, and
  when you press **⟳ Refresh**.

The pane opens when the session starts. `/session-pane` opens it again and
refreshes the machine's details.

Built for the desktop app and the terminal.

## Requirements

- Claude Code **2.1.330 or later**.
- Function hooks enabled. They are an early-access feature, so the API may
  change between releases without notice.

## Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/aseth0/my-claude-mods.git ~/my-claude-mods
   ```

2. Add the mod's folder to `~/.claude/settings.json` and enable function hooks:

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "/path/to/my-claude-mods/session-pane",
       "CLAUDE_CODE_ENABLE_FUNCTION_HOOKS": "1"
     }
   }
   ```

   If you already load other mods, separate the paths with `:`.

3. Fully restart Claude Code. `/reload-plugins` does not re-read environment
   variables.

> If `settings.json` has a syntax error (a missing comma, for example), Claude
> Code silently drops every mod.

## Configuration

| Option | Values | Default | What it does |
|---|---|---|---|
| `language` | `en`, `es` | `en` | The language of the pane: English or Spanish. |

Set it in `/config`, or in `~/.claude/settings.json`:

```json
{
  "pluginConfigs": {
    "session-pane": { "options": { "language": "es" } }
  }
}
```

## Limits

- Only tasks started while the mod is loaded are listed, apart from subagents,
  which come from Claude Code's own list.
- A command you send to the background with Ctrl+B while it runs is not listed:
  only calls that start in the background are.
- **Tools** lists the main conversation's tools. A subagent can have fewer,
  depending on its type, and another mod can hide a tool from one
  conversation only. Token counts are local estimates, as in `/context`.
- The log and the task list live in the session's memory. Nothing is written to
  disk and nothing leaves your machine.

## mod-switch support

If you load a `mod-switch` mod that keeps the list of disabled mods in its
`mod-switch.disabled` state, session-pane steps aside while it is on that list:
it records nothing and the pane says it is off. Without that mod, session-pane
works the same.

## Development

```bash
claude plugin validate session-pane
claude plugin test session-pane
```

Claude Code generates the `.claude-plugin/types/` folder (TypeScript
declarations and `tsconfig.json`) the first time it loads the mod, so it is not
in the repository. Until then, your editor will not find the `claude-code` types.

- `hooks/logic.ts` holds the pure parts: the strings in each language, call
  summaries, reading which task a call started or a notification ended, and
  grouping the tool list.
- `hooks/register.tsx` records the calls and tasks and draws the pane.

## Changes

See [CHANGELOG.md](CHANGELOG.md).
