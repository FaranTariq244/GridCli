import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { backend } from "../backend";
import { useStore, uid } from "../store";
import type { PaneConfig, Project, ShellId } from "../types";
import { SW } from "../theme";

/**
 * Owns xterm instances and PTY sessions OUTSIDE React, so terminals keep
 * running (and keep their scrollback) when you switch projects or re-layout.
 */

interface Session {
  term: Terminal;
  fit: FitAddon;
  holder: HTMLDivElement; // detached container the term lives in
  attached: HTMLElement | null;
  started: boolean;
  pendingCmd: string | null;
  decoder: TextDecoder;
  tail: string; // recent plain text, for attention pattern matching
  lastCols: number;
  lastRows: number;
}

const sessions = new Map<string, Session>();

const XTERM_THEME = {
  background: "#0f1115",
  foreground: "#b9bfc9",
  cursor: "#56b6c2",
  cursorAccent: "#0f1115",
  selectionBackground: "#2c4a50",
  black: "#1b1f25", red: "#d1706b", green: "#7fb37a", yellow: "#d1a355",
  blue: "#61afef", magenta: "#a68fd1", cyan: "#56b6c2", white: "#b9bfc9",
  brightBlack: "#5f666f", brightRed: "#ffa9a3", brightGreen: "#93c98c",
  brightYellow: "#e0b565", brightBlue: "#8cc3f7", brightMagenta: "#c3b1e8",
  brightCyan: "#7fd0da", brightWhite: "#e4e8ee",
};

/* Strip ANSI CSI/OSC sequences so attention patterns match plain text.
   OSC stripping also consumes its BEL terminator, so a bare \x07 that
   survives really is a bell. */
// eslint-disable-next-line no-control-regex
const OSC_RE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
// eslint-disable-next-line no-control-regex
const CSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
// eslint-disable-next-line no-control-regex
const ESC_RE = /\x1b[@-_]/g;

const stripAnsi = (s: string) => s.replace(OSC_RE, "").replace(CSI_RE, "").replace(ESC_RE, "");

const st = () => useStore.getState();

function makeSession(id: string): Session {
  const dense = st().settings.density === "compact";
  const term = new Terminal({
    fontFamily: `"JetBrains Mono", ui-monospace, monospace`,
    fontSize: dense ? 11 : 12.5,
    lineHeight: 1.25,
    letterSpacing: 0,
    cursorBlink: true,
    cursorStyle: "bar",
    scrollback: 5000,
    theme: XTERM_THEME,
    allowProposedApi: true,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  const holder = document.createElement("div");
  holder.style.height = "100%";

  term.onData((data) => {
    backend.write(id, data);
    // Typing into the pane answers whatever it was waiting on.
    const att = st().runtime[id]?.attention;
    if (att && att.kind === "question") st().setAttention(id, null);
  });

  // App-level shortcuts win over the shell for these combos (see hotkeys in App).
  term.attachCustomKeyEventHandler((e) => {
    if (e.type !== "keydown") return true;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !e.shiftKey && (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "b")) return false;
    if (ctrl && e.shiftKey && e.key === "Enter") return false;
    if (ctrl && /^[1-9]$/.test(e.key)) return false;
    return true;
  });

  const s: Session = {
    term, fit, holder, attached: null, started: false,
    pendingCmd: null, decoder: new TextDecoder(), tail: "",
    lastCols: 80, lastRows: 24,
  };
  sessions.set(id, s);
  return s;
}

export function ensureSession(id: string): Session {
  return sessions.get(id) ?? makeSession(id);
}

export function hasSession(id: string) {
  return sessions.has(id);
}

/* ---------------- backend event wiring (once) ---------------- */

let wired = false;
export function wireBackend() {
  if (wired) return;
  wired = true;

  backend.onData((id, bytes) => {
    const s = sessions.get(id);
    if (!s) return;
    s.term.write(bytes);

    if (s.pendingCmd) {
      // First output means the shell is up — fire the startup command.
      const cmd = s.pendingCmd;
      s.pendingCmd = null;
      setTimeout(() => backend.write(id, cmd + "\r"), 350);
    }

    scanAttention(id, s, bytes);
  });

  backend.onExit((id, code) => {
    const s = sessions.get(id);
    st().setStatus(id, code === 0 ? "exited" : "error", code);
    if (s) s.term.write(`\r\n\x1b[2m— session ended (exit ${code}) —\x1b[0m\r\n`);
    const cfg = findPane(id);
    const label = cfg?.pane.cmd || cfg?.pane.shell || "session";
    st().setAttention(id, {
      kind: code === 0 ? "done" : "question",
      text: code === 0 ? `${label} finished` : `exited with code ${code} — check output`,
      at: Date.now(),
    });
  });
}

function findPane(id: string): { project: Project; pane: PaneConfig; idx: number } | null {
  for (const project of st().projects) {
    const idx = project.panes.findIndex((x) => x?.id === id);
    if (idx >= 0) return { project, pane: project.panes[idx]!, idx };
  }
  return null;
}

function scanAttention(id: string, s: Session, bytes: Uint8Array) {
  if (st().runtime[id]?.attention) return; // already flagged
  const raw = s.decoder.decode(bytes, { stream: true });
  const plain = stripAnsi(s.tail + raw);
  s.tail = plain.slice(-400);

  if (plain.includes("\x07")) {
    st().setAttention(id, { kind: "question", text: "Bell — this terminal wants your attention", at: Date.now() });
    s.tail = "";
    return;
  }
  const patterns = st().settings.attentionPatterns;
  for (const pat of patterns) {
    const at = plain.indexOf(pat);
    if (at >= 0) {
      const lineStart = plain.lastIndexOf("\n", at) + 1;
      const lineEnd = plain.indexOf("\n", at);
      const line = plain.slice(lineStart, lineEnd < 0 ? undefined : lineEnd).trim().slice(0, 90);
      st().setAttention(id, { kind: "question", text: line || pat, at: Date.now() });
      s.tail = "";
      return;
    }
  }
}

/* ---------------- attach / detach (from TerminalHost) ---------------- */

export function attach(id: string, host: HTMLElement) {
  const s = ensureSession(id);
  if (!s.term.element) s.term.open(s.holder);
  if (s.attached !== host) {
    host.appendChild(s.holder);
    s.attached = host;
  }
  refit(id);
}

export function detach(id: string, host: HTMLElement) {
  const s = sessions.get(id);
  if (s && s.attached === host) {
    if (s.holder.parentElement === host) host.removeChild(s.holder);
    s.attached = null;
  }
}

export function refit(id: string) {
  const s = sessions.get(id);
  if (!s || !s.attached || !s.term.element) return;
  const r = s.attached.getBoundingClientRect();
  if (r.width < 20 || r.height < 20) return; // hidden (maximized sibling / collapsed)
  try {
    s.fit.fit();
  } catch { return; }
  const { cols, rows } = s.term;
  if (s.started && (cols !== s.lastCols || rows !== s.lastRows)) {
    s.lastCols = cols;
    s.lastRows = rows;
    backend.resize(id, cols, rows);
  }
}

export function focusTerm(id: string) {
  sessions.get(id)?.term.focus();
}

/* ---------------- session lifecycle ---------------- */

export async function startSession(pane: PaneConfig) {
  wireBackend();
  const s = ensureSession(pane.id);
  if (s.started) return;
  s.started = true;
  s.pendingCmd = pane.cmd ? pane.cmd : null;
  s.tail = "";
  st().setStatus(pane.id, "running");
  const cwd = pane.cwd && pane.cwd !== "~" ? pane.cwd : st().home;
  try {
    await backend.spawn({
      id: pane.id, shell: pane.shell, cwd,
      cols: s.lastCols, rows: s.lastRows, env: pane.env,
    });
  } catch (err) {
    s.started = false;
    st().setStatus(pane.id, "error", -1);
    s.term.write(`\r\n\x1b[31mfailed to start ${pane.shell}: ${String(err)}\x1b[0m\r\n`);
    st().flash(`Could not start ${pane.shell} — ${String(err)}`);
  }
}

export async function restartSession(pane: PaneConfig) {
  const s = ensureSession(pane.id);
  if (s.started) {
    s.started = false;
    try { await backend.kill(pane.id); } catch { /* already dead */ }
  }
  s.term.reset();
  st().setAttention(pane.id, null);
  await startSession(pane);
}

/** Kill the PTY and dispose the xterm — used when a pane is closed. */
export async function destroySession(id: string) {
  const s = sessions.get(id);
  if (!s) return;
  sessions.delete(id);
  if (s.started) {
    try { await backend.kill(id); } catch { /* already dead */ }
  }
  s.term.dispose();
  s.holder.remove();
}

/* ---------------- higher-level ops used by the UI ---------------- */

export function newPaneConfig(idx: number, shell: ShellId, cwd: string): PaneConfig {
  return {
    id: uid("pane-"), name: `${shell} ${idx + 1}`, shell, cwd,
    cmd: "", env: "inherit", color: SW[idx % SW.length], cs: 1, rs: 1, autostart: true,
  };
}

/** Empty-cell shell chip: create a pane config and start it immediately. */
export function startEmptyPane(idx: number, shell: ShellId) {
  const state = st();
  const project = state.projects.find((p) => p.id === state.activeProject);
  if (!project) return;
  const firstCwd = project.panes.find((x) => x?.cwd)?.cwd || state.settings.recentFolders[0] || state.home;
  const pane = newPaneConfig(idx, shell, firstCwd);
  state.setPane(idx, pane);
  state.rememberFolder(pane.cwd);
  state.ui2({ focus: idx });
  void startSession(pane);
}

export function closePane(idx: number) {
  const state = st();
  const project = state.projects.find((p) => p.id === state.activeProject);
  const pane = project?.panes[idx];
  if (!pane) return;
  state.setPane(idx, null);
  void destroySession(pane.id);
  state.flash(`Pane ${idx + 1} closed`);
}

export function restartAll() {
  const state = st();
  const project = state.projects.find((p) => p.id === state.activeProject);
  if (!project) return;
  const live = project.panes.filter((x): x is PaneConfig => !!x);
  for (const pane of live) void restartSession(pane);
  state.flash(`Restarted ${live.length} pane${live.length === 1 ? "" : "s"} in ${project.name}`);
}

/** Autostart panes of a project (called when it becomes active). */
const autostarted = new Set<string>();
export function autostartProject(project: Project) {
  for (const pane of project.panes) {
    if (!pane || !pane.autostart) continue;
    if (autostarted.has(pane.id)) continue;
    autostarted.add(pane.id);
    if (!sessions.get(pane.id)?.started) void startSession(pane);
  }
}

/** Apply settings-drawer draft: update config and (re)start with it. */
export function applyDraft(idx: number, draft: PaneConfig) {
  const state = st();
  const project = state.projects.find((p) => p.id === state.activeProject);
  if (!project) return;
  const existing = project.panes[idx];
  const pane: PaneConfig = { ...draft, id: existing?.id || draft.id || uid("pane-") };
  state.setPane(idx, pane);
  state.rememberFolder(pane.cwd);
  state.ui2({ overlay: null });
  void restartSession(pane);
  state.flash(`Pane ${idx + 1} restarted with new config`);
}

/** Apply a preset: replace this project's grid+panes with fresh copies. */
export function applyPreset(presetId: string) {
  const state = st();
  const project = state.projects.find((p) => p.id === state.activeProject);
  const preset = state.presets.find((x) => x.id === presetId);
  if (!project || !preset) return;
  for (const old of project.panes) if (old) void destroySession(old.id);
  const panes = preset.panes.map((x) => (x ? { ...x, id: uid("pane-") } : null));
  useStore.setState((s) => ({
    projects: s.projects.map((p) =>
      p.id === project.id ? { ...p, grid: { r: preset.r, c: preset.c }, panes } : p,
    ),
    ui: { ...s.ui, overlay: null, focus: 0, maxed: null },
  }));
  for (const pane of panes) if (pane && pane.autostart) void startSession(pane);
  state.flash(`Applied “${preset.name}”`);
}
