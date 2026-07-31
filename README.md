# GridCLI

A lightweight desktop app for running **many CLI terminals at once** — tiled in a grid, grouped into projects, with everything about your setup saved so it opens the same way tomorrow.

Built for workflows like running several Claude Code agents, dev servers, test watchers and SSH sessions side by side.

![](design/project/uploads/pasted-1785485104472-0.png)

## Highlights

- **Grid workspace** — split 1×1 up to 6×6, per-terminal cell spans (2 wide, 2 tall, 2×2…), maximize any pane (`Ctrl+Shift+Enter` / double-click), drag a pane header onto another cell to swap.
- **Projects** — a project is just a named set of terminals. Each terminal has its **own** folder, shell, startup command, color and env profile; one project can mix `C:\dev\…`, `D:\repos\…` and `\\wsl$\…` freely.
- **Real terminals** — native PTYs (xterm.js + portable-pty): PowerShell 7, cmd, and WSL bash/zsh on Windows; bash/zsh/pwsh elsewhere.
- **Everything persists** — projects, layouts, pane configs and presets live in one JSON file. Reopen the app and panes marked *autostart* spin up with their startup commands (e.g. `claude`, `npm run dev`).
- **Needs-attention system** — a pane that rings the bell (Claude Code does this when it wants input), prints a prompt-looking line, or exits gets an amber/green badge, a glowing ring, a pulsing count on its project in the sidebar, and an entry in the title-bar tray. Click a tray item to jump straight to that project + pane.
- **Agent-friendly** — the whole setup is a plain, documented JSON file (`gridcli.json`). Edit it with anything — including a coding agent — and the running app **hot-reloads it instantly**. See [CLAUDE.md](CLAUDE.md).
- **Light** — Tauri 2 (no bundled Chromium), zustand, xterm.js. Release binary is a few MB.

## Shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl+K` | Command palette |
| `Ctrl+B` | Collapse / expand the projects sidebar |
| `Ctrl+1…9` | Focus pane *n* |
| `Ctrl+Shift+Enter` | Maximize / restore focused pane |
| `F2` | Rename focused pane (when the terminal isn't focused) |
| `Esc` | Close overlay / popover / restore maximized |

Double-click a pane header's name to rename, its color dot to recolor, the ▣ chip to change its cell span. Double-click a project name in the sidebar to rename it.

## Development

Prereqs: [Node 20+](https://nodejs.org), [Rust](https://rustup.rs), and the [Tauri 2 platform deps](https://v2.tauri.app/start/prerequisites/) (on Windows: WebView2 + MSVC build tools, both usually already present).

```sh
npm install
npm run tauri dev      # run the desktop app
npm run tauri build    # produce a release binary/installer
```

`npm run dev` alone opens the UI in a browser with a **mock** PTY (for UI work only — real terminals need the desktop app).

## Where config lives

| OS | Path |
| --- | --- |
| Windows | `%APPDATA%\com.gridcli.app\gridcli.json` |
| Linux | `~/.config/com.gridcli.app/gridcli.json` |
| macOS | `~/Library/Application Support/com.gridcli.app/gridcli.json` |

The file is watched — edits from outside the app apply live. The schema is documented in [CLAUDE.md](CLAUDE.md).

## Repository layout

- `src/` — React UI (xterm.js terminals, grid workspace, overlays)
- `src-tauri/` — Rust backend (PTY sessions, config persistence + file watcher)
- `design/` — the original Claude Design prototype and chat transcript this app implements
