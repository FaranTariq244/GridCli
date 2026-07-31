import type { AppConfig, ShellId } from "./types";

export interface SpawnOpts {
  id: string;
  shell: ShellId;
  cwd: string;
  cols: number;
  rows: number;
  env: string;
}

export interface Backend {
  isDesktop: boolean;
  /** Load persisted config (null on first run) plus the user's home dir and config file path. */
  init(): Promise<{ config: AppConfig | null; home: string; configPath: string }>;
  spawn(o: SpawnOpts): Promise<void>;
  write(id: string, data: string): void;
  resize(id: string, cols: number, rows: number): void;
  kill(id: string): Promise<void>;
  onData(cb: (id: string, bytes: Uint8Array) => void): void;
  onExit(cb: (id: string, code: number) => void): void;
  saveConfig(cfg: AppConfig): void;
  /** Fires when gridcli.json is edited outside the app (e.g. by an agent). */
  onExternalConfig(cb: (cfg: AppConfig) => void): void;
  windowControl(action: "minimize" | "maximize" | "close"): void;
}

const b64ToBytes = (b64: string): Uint8Array => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/* ------------------------------------------------------------------ */
/* Tauri backend — real PTYs via Rust                                  */
/* ------------------------------------------------------------------ */

class TauriBackend implements Backend {
  isDesktop = true;
  private lastSaved = "";
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  private async api() {
    const core = await import("@tauri-apps/api/core");
    const event = await import("@tauri-apps/api/event");
    return { invoke: core.invoke, listen: event.listen };
  }

  async init() {
    const { invoke } = await this.api();
    const res = await invoke<{ config: string | null; home: string; configPath: string }>("load_state");
    let config: AppConfig | null = null;
    if (res.config) {
      try {
        config = JSON.parse(res.config) as AppConfig;
        this.lastSaved = res.config;
      } catch {
        config = null;
      }
    }
    return { config, home: res.home, configPath: res.configPath };
  }

  async spawn(o: SpawnOpts) {
    const { invoke } = await this.api();
    await invoke("pty_spawn", { id: o.id, shell: o.shell, cwd: o.cwd, cols: o.cols, rows: o.rows, env: o.env });
  }

  write(id: string, data: string) {
    void this.api().then(({ invoke }) => invoke("pty_write", { id, data }));
  }

  resize(id: string, cols: number, rows: number) {
    void this.api().then(({ invoke }) => invoke("pty_resize", { id, cols, rows }));
  }

  async kill(id: string) {
    const { invoke } = await this.api();
    await invoke("pty_kill", { id });
  }

  onData(cb: (id: string, bytes: Uint8Array) => void) {
    void this.api().then(({ listen }) =>
      listen<{ id: string; data: string }>("pty-output", (e) => cb(e.payload.id, b64ToBytes(e.payload.data))),
    );
  }

  onExit(cb: (id: string, code: number) => void) {
    void this.api().then(({ listen }) =>
      listen<{ id: string; code: number }>("pty-exit", (e) => cb(e.payload.id, e.payload.code)),
    );
  }

  saveConfig(cfg: AppConfig) {
    const json = JSON.stringify(cfg, null, 2);
    if (json === this.lastSaved) return;
    this.lastSaved = json;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      void this.api().then(({ invoke }) => invoke("save_state", { json }));
    }, 250);
  }

  onExternalConfig(cb: (cfg: AppConfig) => void) {
    void this.api().then(({ listen }) =>
      listen<string>("config-external", (e) => {
        if (e.payload === this.lastSaved) return; // our own write echoed back
        try {
          const cfg = JSON.parse(e.payload) as AppConfig;
          this.lastSaved = e.payload;
          cb(cfg);
        } catch {
          /* ignore malformed edits; the agent will fix them */
        }
      }),
    );
  }

  windowControl(action: "minimize" | "maximize" | "close") {
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
      const w = getCurrentWindow();
      if (action === "minimize") void w.minimize();
      else if (action === "maximize") void w.toggleMaximize();
      else void w.close();
    });
  }
}

/* ------------------------------------------------------------------ */
/* Browser backend — mock PTY + localStorage, for `npm run dev` in a   */
/* plain browser. The desktop app never uses this.                     */
/* ------------------------------------------------------------------ */

const LS_KEY = "gridcli-config";

class BrowserBackend implements Backend {
  isDesktop = false;
  private dataCb: ((id: string, bytes: Uint8Array) => void) | null = null;
  private exitCb: ((id: string, code: number) => void) | null = null;
  private extCb: ((cfg: AppConfig) => void) | null = null;
  private alive = new Set<string>();
  private enc = new TextEncoder();

  async init() {
    let config: AppConfig | null = null;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) config = JSON.parse(raw) as AppConfig;
    } catch {
      config = null;
    }
    window.addEventListener("storage", (e) => {
      if (e.key === LS_KEY && e.newValue && this.extCb) {
        try {
          this.extCb(JSON.parse(e.newValue) as AppConfig);
        } catch { /* ignore */ }
      }
    });
    return { config, home: "~", configPath: "localStorage:gridcli-config" };
  }

  private emit(id: string, text: string) {
    this.dataCb?.(id, this.enc.encode(text));
  }

  async spawn(o: SpawnOpts) {
    this.alive.add(o.id);
    setTimeout(() => {
      this.emit(
        o.id,
        `\x1b[38;5;73mGridCLI dev mock — no real PTY in the browser.\x1b[0m\r\n` +
          `\x1b[2mshell=${o.shell}  cwd=${o.cwd || "~"}  (run the desktop app for real terminals)\x1b[0m\r\n` +
          `\x1b[38;5;73m${o.shell === "pwsh" ? "PS>" : o.shell === "cmd" ? ">" : "➜"}\x1b[0m `,
      );
    }, 60);
  }

  write(id: string, data: string) {
    if (!this.alive.has(id)) return;
    // naive echo so typing feels alive in dev
    const out = data.replace(/\r/g, "\r\n\x1b[38;5;73m➜\x1b[0m ");
    this.emit(id, out);
  }

  resize() { /* no-op */ }

  async kill(id: string) {
    if (this.alive.delete(id)) this.exitCb?.(id, 0);
  }

  onData(cb: (id: string, bytes: Uint8Array) => void) { this.dataCb = cb; }
  onExit(cb: (id: string, code: number) => void) { this.exitCb = cb; }

  saveConfig(cfg: AppConfig) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(cfg, null, 2)); } catch { /* ignore */ }
  }

  onExternalConfig(cb: (cfg: AppConfig) => void) { this.extCb = cb; }
  windowControl() { /* browser: no window chrome */ }
}

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const backend: Backend = isTauri ? new TauriBackend() : new BrowserBackend();
