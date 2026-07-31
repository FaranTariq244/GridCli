export type ShellId = "pwsh" | "cmd" | "bash" | "zsh";

export type PaneStatus = "stopped" | "running" | "exited" | "error";

export type AttentionKind = "question" | "done";

export interface Attention {
  kind: AttentionKind;
  text: string;
  at: number; // epoch ms
}

/** Persisted per-terminal configuration. */
export interface PaneConfig {
  id: string;
  name: string;
  shell: ShellId;
  /** Working directory for THIS terminal only — projects have no location. */
  cwd: string;
  /** Command written to the shell right after it starts. */
  cmd: string;
  env: "inherit" | "dev.local" | "staging" | "ci";
  color: string;
  /** Grid span: columns / rows this terminal occupies. */
  cs: number;
  rs: number;
  /** Start the shell automatically when the project is opened. */
  autostart: boolean;
}

/** A project is just a named set of terminals — it has no folder of its own. */
export interface Project {
  id: string;
  name: string;
  color: string;
  grid: { r: number; c: number };
  /** Length is always grid.r * grid.c; null = empty cell. */
  panes: (PaneConfig | null)[];
}

export interface Preset {
  id: string;
  name: string;
  r: number;
  c: number;
  desc: string;
  /** Full pane configs so shells, folders and startup commands travel with the preset. */
  panes: (PaneConfig | null)[];
}

export interface Settings {
  accent: string;
  density: "comfortable" | "compact";
  paneChrome: "full" | "minimal";
  /** Substrings that mark terminal output as "needs input". */
  attentionPatterns: string[];
  recentFolders: string[];
}

/** Everything persisted to gridcli.json — the file agents edit. */
export interface AppConfig {
  version: 1;
  settings: Settings;
  projects: Project[];
  presets: Preset[];
  activeProject: string | null;
  sidebar: boolean;
}

/** Volatile per-pane session state (never persisted). */
export interface PaneRuntime {
  status: PaneStatus;
  exitCode?: number;
  attention: Attention | null;
}

export interface SpanOption {
  cs: number;
  rs: number;
  label: string;
  hint: string;
}

export const SPANS: SpanOption[] = [
  { cs: 1, rs: 1, label: "1×1", hint: "one cell" },
  { cs: 2, rs: 1, label: "2 wide", hint: "two cells across" },
  { cs: 1, rs: 2, label: "2 tall", hint: "two cells down" },
  { cs: 2, rs: 2, label: "2×2", hint: "four cells" },
  { cs: 3, rs: 1, label: "3 wide", hint: "three cells across" },
];
