import { create } from "zustand";
import type {
  AppConfig, Attention, PaneConfig, PaneRuntime, PaneStatus, Preset, Project, Settings,
} from "./types";
import { SW } from "./theme";

export const uid = (p: string) => p + Math.random().toString(36).slice(2, 8);

export const defaultSettings = (): Settings => ({
  accent: "#56b6c2",
  density: "comfortable",
  paneChrome: "full",
  attentionPatterns: [
    "(y/n)", "[y/N]", "[Y/n]", "(Y/n)",
    "Do you want", "Waiting for input", "needs your input",
    "Continue?", "Proceed?", "Press any key",
  ],
  recentFolders: [],
});

export const defaultConfig = (): AppConfig => {
  const id = uid("proj-");
  return {
    version: 1,
    settings: defaultSettings(),
    projects: [{ id, name: "my-project", color: SW[0], grid: { r: 2, c: 2 }, panes: [null, null, null, null] }],
    presets: [],
    activeProject: id,
    sidebar: true,
  };
};

type Overlay = null | "layout" | "presets" | "save" | "palette" | "settings";

interface PopoverPos { i: number; x: number; y: number; top: number }

export interface UIState {
  focus: number;
  overlay: Overlay;
  maxed: number | null;
  dragIdx: number | null;
  dropIdx: number | null;
  colorPop: PopoverPos | null;
  spanPop: PopoverPos | null;
  renamingProject: string | null;
  renameVal: string;
  renamePane: number | null;
  paneRenameVal: string;
  tray: boolean;
  toast: string | null;
  hover: { r: number; c: number };
  presetName: string;
  paletteQ: string;
  draft: PaneConfig | null;
  draftIdx: number;
}

const initialUI: UIState = {
  focus: 0, overlay: null, maxed: null, dragIdx: null, dropIdx: null,
  colorPop: null, spanPop: null, renamingProject: null, renameVal: "",
  renamePane: null, paneRenameVal: "", tray: false, toast: null,
  hover: { r: 0, c: 0 }, presetName: "", paletteQ: "", draft: null, draftIdx: 0,
};

export interface Store {
  ready: boolean;
  home: string;
  configPath: string;

  settings: Settings;
  projects: Project[];
  presets: Preset[];
  activeProject: string | null;
  sidebar: boolean;

  runtime: Record<string, PaneRuntime>;
  ui: UIState;

  hydrate(cfg: AppConfig, home: string, configPath: string): void;
  hydrateExternal(cfg: AppConfig): void;

  ui2(patch: Partial<UIState>): void;
  flash(msg: string): void;

  selectProject(id: string): void;
  addProject(): void;
  renameProject(id: string, name: string): void;
  moveProject(id: string, dir: -1 | 1): void;
  toggleSidebar(): void;

  setGrid(r: number, c: number): void;
  setPane(idx: number, pane: PaneConfig | null): void;
  patchPane(idx: number, patch: Partial<PaneConfig>): void;
  swapPanes(from: number, to: number): void;

  savePreset(name: string): void;
  removePreset(id: string): void;

  rememberFolder(f: string): void;

  setStatus(paneId: string, status: PaneStatus, exitCode?: number): void;
  setAttention(paneId: string, attention: Attention | null): void;
  ackAll(): void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useStore = create<Store>((set, get) => ({
  ready: false,
  home: "~",
  configPath: "",
  settings: defaultSettings(),
  projects: [],
  presets: [],
  activeProject: null,
  sidebar: true,
  runtime: {},
  ui: initialUI,

  hydrate: (cfg, home, configPath) =>
    set({
      ready: true, home, configPath,
      settings: { ...defaultSettings(), ...cfg.settings },
      projects: cfg.projects, presets: cfg.presets,
      activeProject: cfg.activeProject ?? cfg.projects[0]?.id ?? null,
      sidebar: cfg.sidebar !== false,
    }),

  hydrateExternal: (cfg) => {
    set((s) => ({
      settings: { ...defaultSettings(), ...cfg.settings },
      projects: cfg.projects, presets: cfg.presets,
      activeProject:
        cfg.projects.some((p) => p.id === (cfg.activeProject ?? "")) ? cfg.activeProject
        : cfg.projects.some((p) => p.id === (s.activeProject ?? "")) ? s.activeProject
        : cfg.projects[0]?.id ?? null,
      sidebar: cfg.sidebar !== false,
    }));
    get().flash("Config reloaded from disk");
  },

  ui2: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),

  flash: (msg) => {
    set((s) => ({ ui: { ...s.ui, toast: msg } }));
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set((s) => ({ ui: { ...s.ui, toast: null } })), 2200);
  },

  selectProject: (id) =>
    set((s) => ({ activeProject: id, ui: { ...s.ui, focus: 0, maxed: null, colorPop: null, spanPop: null, renamePane: null } })),

  addProject: () => {
    const id = uid("proj-");
    const np: Project = { id, name: "new-project", color: "#8b929c", grid: { r: 2, c: 2 }, panes: [null, null, null, null] };
    set((s) => ({
      projects: [...s.projects, np],
      activeProject: id,
      ui: { ...s.ui, focus: 0, renamingProject: id, renameVal: "new-project" },
    }));
  },

  renameProject: (id, name) =>
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id && name.trim() ? { ...p, name: name.trim() } : p)),
      ui: { ...s.ui, renamingProject: null },
    })),

  moveProject: (id, dir) =>
    set((s) => {
      const i = s.projects.findIndex((p) => p.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= s.projects.length) return s;
      const a = s.projects.slice();
      const [x] = a.splice(i, 1);
      a.splice(j, 0, x);
      return { projects: a };
    }),

  toggleSidebar: () => set((s) => ({ sidebar: !s.sidebar })),

  setGrid: (r, c) => {
    const s = get();
    const p = s.projects.find((x) => x.id === s.activeProject);
    if (!p) return;
    const n = r * c;
    const panes: (PaneConfig | null)[] = [];
    for (let i = 0; i < n; i++) panes.push(p.panes[i] !== undefined ? p.panes[i] : null);
    set((st) => ({
      projects: st.projects.map((x) => (x.id === p.id ? { ...x, grid: { r, c }, panes } : x)),
      ui: { ...st.ui, overlay: null, focus: 0, maxed: null },
    }));
    s.flash(`Layout set to ${r}×${c}`);
  },

  setPane: (idx, pane) =>
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === s.activeProject ? { ...p, panes: p.panes.map((x, i) => (i === idx ? pane : x)) } : p,
      ),
    })),

  patchPane: (idx, patch) =>
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === s.activeProject
          ? { ...p, panes: p.panes.map((x, i) => (i === idx && x ? { ...x, ...patch } : x)) }
          : p,
      ),
    })),

  swapPanes: (from, to) =>
    set((s) => ({
      projects: s.projects.map((p) => {
        if (p.id !== s.activeProject) return p;
        const arr = p.panes.slice();
        const t = arr[to];
        arr[to] = arr[from];
        arr[from] = t;
        return { ...p, panes: arr };
      }),
      ui: { ...s.ui, focus: to, dragIdx: null, dropIdx: null },
    })),

  savePreset: (name) => {
    const s = get();
    const p = s.projects.find((x) => x.id === s.activeProject);
    if (!p) return;
    const live = p.panes.filter((x): x is PaneConfig => !!x);
    const paths = [...new Set(live.map((x) => x.cwd).filter(Boolean))];
    const item: Preset = {
      id: uid("preset-"),
      name: name.trim() || `${p.name} layout`,
      r: p.grid.r, c: p.grid.c,
      desc: `${live.map((x) => x.name).slice(0, 4).join(" · ")} — ${paths.length} folder${paths.length === 1 ? "" : "s"}`,
      panes: p.panes.map((x) => (x ? { ...x } : null)),
    };
    set((st) => ({ presets: [item, ...st.presets], ui: { ...st.ui, overlay: null } }));
    s.flash(`Saved preset “${item.name}”`);
  },

  removePreset: (id) => set((s) => ({ presets: s.presets.filter((x) => x.id !== id) })),

  rememberFolder: (f) => {
    if (!f) return;
    set((s) => ({
      settings: {
        ...s.settings,
        recentFolders: [f, ...s.settings.recentFolders.filter((x) => x !== f)].slice(0, 8),
      },
    }));
  },

  setStatus: (paneId, status, exitCode) =>
    set((s) => {
      const cur = s.runtime[paneId] ?? { status: "stopped" as PaneStatus, attention: null };
      return { runtime: { ...s.runtime, [paneId]: { ...cur, status, exitCode } } };
    }),

  setAttention: (paneId, attention) =>
    set((s) => {
      const cur = s.runtime[paneId] ?? { status: "stopped" as PaneStatus, attention: null };
      return { runtime: { ...s.runtime, [paneId]: { ...cur, attention } } };
    }),

  ackAll: () => {
    set((s) => {
      const runtime = { ...s.runtime };
      for (const k of Object.keys(runtime)) runtime[k] = { ...runtime[k], attention: null };
      return { runtime, ui: { ...s.ui, tray: false } };
    });
    get().flash("All notifications cleared");
  },
}));

/* Selectors */
export const activeProjectOf = (s: Store): Project | null =>
  s.projects.find((p) => p.id === s.activeProject) ?? null;

export const runtimeOf = (s: Store, paneId: string): PaneRuntime =>
  s.runtime[paneId] ?? { status: "stopped", attention: null };

export const attentionNotes = (s: Store) => {
  const notes: { project: Project; pane: PaneConfig; idx: number; attention: Attention }[] = [];
  for (const pr of s.projects) {
    pr.panes.forEach((pn, idx) => {
      const att = pn ? s.runtime[pn.id]?.attention : null;
      if (pn && att) notes.push({ project: pr, pane: pn, idx, attention: att });
    });
  }
  notes.sort((a, b) => b.attention.at - a.attention.at);
  return notes;
};

/** Serialize current persisted slices back into an AppConfig. */
export const toConfig = (s: Store): AppConfig => ({
  version: 1,
  settings: s.settings,
  projects: s.projects,
  presets: s.presets,
  activeProject: s.activeProject,
  sidebar: s.sidebar,
});
