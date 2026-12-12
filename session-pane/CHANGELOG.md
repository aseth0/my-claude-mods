# Changelog

All notable changes to session-pane are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.4.0] - 2026-12-12

### Added

- A **Tools** section, folded by default, that lists the tools Claude has in
  the session: built-in, deferred built-in (loaded through ToolSearch) and one
  group per MCP server. Each row marks whether the tool is in the context now
  and its estimated tokens; pressing it shows the description. The list is
  read again after each turn while the section is open, and with
  **⟳ Refresh**.

## [0.3.0] - 2026-12-01

### Added

- A **Subagents** section of its own, collapsible like the others. Pressing a
  subagent's card shows the last tool calls it made.

### Changed

- Subagents no longer appear under **Background**, and **Tool calls** lists
  only the main conversation's calls.

## [0.2.0] - 2026-12-01

### Added

- A **■ Stop** button on each running background task's card. It stops the
  task through the `TaskStop` tool and shows a toast if it could not.

## [0.1.0] - 2026-11-29

First published version.

### Added

- A **Session** pane that opens when the session starts, and the
  `/session-pane` command to open it again.
- The machine's hostname, user and system in a card, and `🖥 <hostname>` in the
  status line.
- A **Background** section with background shells, monitors, workflows and
  subagents: status by border color, live elapsed time, and details on press.
  A task is marked done or failed by its end notification and stopped by
  `TaskStop`.
- A **Tool calls** section with a card per call: status, time, duration and a
  one-line summary, with the full input and a result excerpt on press. It can be
  paused, resumed and cleared.
- A `language` option: English (`en`, the default) or Spanish (`es`).
- mod-switch support: the mod steps aside while mod-switch has it off.
