# GridCLI — agent guide

GridCLI is a Tauri 2 + React + xterm.js desktop app that manages many CLI terminals in a grid, grouped into projects. This file tells a coding agent how to work on the app **and** how to configure GridCLI for its user.

## Configuring GridCLI for the user (the important part)

All user state lives in **one JSON file** the app watches for changes:

- Windows: `%APPDATA%\com.gridcli.app\gridcli.json`
- Linux: `~/.config/com.gridcli.app/gridcli.json`
- macOS: `~/Library/Application Support/com.gridcli.app/gridcli.json`

**Edit the file and save — the running app hot-reloads it immediately.** No restart needed. To set up projects, add terminals, change layouts, set startup commands, etc., just write valid JSON here. The app also rewrites this file (debounced) whenever the user changes something in the UI, so re-read before editing.

### Schema (`version: 1`)

```jsonc
{
  "version": 1,
  "settings": {
    "accent": "#56b6c2",                 // UI accent color
    "density": "comfortable",            // "comfortable" | "compact"
    "paneChrome": "full",                // "full" | "minimal" (hide cwd in pane headers)
    "attentionPatterns": ["(y/n)", "Do you want"],  // substrings that flag "needs input"
    "recentFolders": ["C:\\dev\\gridcli"]           // chips shown in pane settings
  },
  "projects": [
    {
      "id": "proj-abc123",               // unique string, any format
      "name": "agent-swarm",             // free-form; a project has NO folder of its own
      "color": "#a68fd1",
      "grid": { "r": 2, "c": 2 },        // rows × columns, 1..6 each
      "panes": [                          // length MUST equal r*c; null = empty cell
        {
          "id": "pane-xyz789",           // unique string; changing it discards the live session
          "name": "claude agent",
          "shell": "pwsh",               // "pwsh" | "cmd" | "bash" | "zsh" (bash/zsh = WSL on Windows)
          "cwd": "C:\\dev\\gridcli",     // THIS terminal's folder ("" or "~" = home)
          "cmd": "claude",               // startup command typed into the shell once it's up ("" = none)
          "env": "inherit",              // "inherit" | "dev.local" | "staging" | "ci" (sets GRIDCLI_ENV)
          "color": "#a68fd1",            // header/label color
          "cs": 1, "rs": 1,              // cells this pane spans (columns/rows)
          "autostart": true              // start when the project is opened
        },
        null, null, null
      ]
    }
  ],
  "presets": [                            // saved layouts; panes use the same shape as above
    { "id": "preset-1", "name": "Full-stack quad", "r": 2, "c": 2,
      "desc": "dev · api · tests — 2 folders", "panes": [ /* PaneConfig|null × r*c */ ] }
  ],
  "activeProject": "proj-abc123",
  "sidebar": true
}
```

Rules of thumb:
- `panes.length === grid.r * grid.c`, always. Pad with `null`.
- Keep existing `id`s when editing a pane you want to keep running; new ids ⇒ new (stopped) sessions.
- Colors are free-form hex; the UI's swatches are `#56b6c2 #7fb37a #d1a355 #d1706b #a68fd1 #8b929c`.
- Sum of spans can exceed the grid — CSS grid dense packing reflows; keep `cs ≤ c`, `rs ≤ r`.
- To make a terminal demand the user's attention from a script, print a BEL (`\a`) — the app badges the pane, its project, and the tray.

### Common tasks

- **"Set me up a project with 4 Claude agents"** — append a project with `grid {r:2,c:2}` and four panes, each `"cmd": "claude"`, different `cwd`s, `autostart: true`.
- **"Restart terminal X with a new command"** — edit that pane's `cmd`; then the user hits ↻ on the pane (or "Restart all"). Config edits alone never kill a running session.
- **"Save this as how I always open it"** — copy the project's `grid` + `panes` into `presets`.

## Working on the app itself

- `npm install` once; `npm run tauri dev` runs the desktop app; `npm run build` type-checks + bundles the frontend; `cargo build` inside `src-tauri/` checks the backend.
- `npm run dev` alone = browser mode with a mock PTY (UI work only).
- Frontend: `src/` — state in `src/store.ts` (zustand; persisted slices are exactly the schema above), PTY/xterm session lifecycle in `src/term/manager.ts` (sessions live OUTSIDE React so they survive project switches), backend bridge in `src/backend.ts` (Tauri vs browser-mock).
- Backend: `src-tauri/src/main.rs` — PTY spawn/write/resize/kill (portable-pty), config load/save, and the `notify` file watcher that emits `config-external` events.
- Design reference: `design/project/Grid CLI.dc.html` is the prototype this UI matches — check it before changing visuals. Palette lives in `src/theme.ts`.
