import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { useStore, activeProjectOf } from "../store";
import { SPANS } from "../types";
import type { PaneConfig } from "../types";
import { T, MONO, SW } from "../theme";
import { applyDraft, applyPreset, restartAll } from "../term/manager";

const scrim: CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(8,9,11,.55)", display: "grid", placeItems: "center", zIndex: 30,
};
const card: CSSProperties = {
  background: T.bgRaised, border: `1px solid ${T.borderMid}`, borderRadius: 10,
  boxShadow: "0 24px 60px rgba(0,0,0,.5)",
};

/* ---------------- layout picker ---------------- */

export function LayoutPicker() {
  const s = useStore();
  const acc = s.settings.accent;
  const { r: hr, c: hc } = s.ui.hover;

  const cells = [];
  for (let r = 1; r <= 6; r++) {
    for (let c = 1; c <= 6; c++) {
      const on = r <= hr && c <= hc;
      cells.push(
        <div
          key={`${r}-${c}`}
          onMouseEnter={() => s.ui2({ hover: { r, c } })}
          onClick={() => s.setGrid(r, c)}
          style={{
            height: 26, borderRadius: 3, cursor: "pointer",
            background: on ? acc : T.bgHover, border: `1px solid ${on ? acc : T.borderMid}`,
          }}
        />,
      );
    }
  }

  return (
    <div style={scrim} onClick={() => s.ui2({ overlay: null })}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: 420, padding: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.txtBright, marginBottom: 4 }}>Split layout</div>
        <div style={{ fontSize: 11.5, color: T.dimmer, marginBottom: 14 }}>
          Drag across the grid to choose rows × columns, or use a quick preset.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 4 }}>{cells}</div>
        <div style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 12, color: T.txtHead }}>
          <span style={{ color: acc }}>{hr ? `${hr} × ${hc}` : "hover to choose"}</span>
          <span style={{ color: T.dim }}>{hr ? `${hr * hc} panes` : ""}</span>
          <div style={{ flex: 1 }} />
          {([[1, 2], [2, 2], [3, 3], [4, 4]] as const).map(([r, c]) => (
            <div
              key={`${r}x${c}`}
              className="hv-chip"
              onClick={() => s.setGrid(r, c)}
              style={{ padding: "4px 8px", border: `1px solid ${T.borderMid}`, borderRadius: 5, cursor: "pointer", fontSize: 11 }}
            >
              {r}×{c}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- presets ---------------- */

export function PresetsModal() {
  const s = useStore();
  return (
    <div style={scrim} onClick={() => s.ui2({ overlay: null })}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: 560, maxHeight: "74vh", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "16px 18px 12px", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: T.txtBright }}>Saved layouts</div>
          <div style={{ fontSize: 11.5, color: T.dimmer, marginTop: 3 }}>
            Applying a preset replaces the panes in this project.
          </div>
        </div>
        <div className="scroll" style={{ flex: 1, overflowY: "auto", padding: 10 }}>
          {s.presets.length === 0 && (
            <div style={{ padding: 22, textAlign: "center", fontSize: 11.5, color: T.dimmer }}>
              No saved layouts yet — use “Save as preset” in the toolbar.
            </div>
          )}
          {s.presets.map((pr) => (
            <div key={pr.id} className="hv-row" style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 10px", borderRadius: 8 }}>
              <div
                style={{
                  width: 46, height: 34, flex: "none", display: "grid", gap: 2, padding: 3,
                  border: `1px solid ${T.borderMid}`, borderRadius: 4, background: T.bgPane,
                  gridTemplateColumns: `repeat(${pr.c},1fr)`, gridTemplateRows: `repeat(${pr.r},1fr)`,
                }}
              >
                {Array.from({ length: pr.r * pr.c }, (_, i) => (
                  <div key={i} style={{ background: "#3a424b", borderRadius: 1 }} />
                ))}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, color: T.txtBright }}>{pr.name}</div>
                <div style={{ fontSize: 11, color: T.dimmer, fontFamily: MONO, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {pr.desc}
                </div>
              </div>
              <div
                className="hv-border"
                onClick={() => applyPreset(pr.id)}
                style={{ padding: "5px 10px", border: `1px solid ${T.borderMid}`, borderRadius: 6, fontSize: 11.5, color: T.txtHead, cursor: "pointer" }}
              >
                Apply
              </div>
              <div className="hv-txt-err" onClick={() => s.removePreset(pr.id)} style={{ color: T.dim, fontSize: 12, cursor: "pointer" }}>✕</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- save preset ---------------- */

export function SaveModal() {
  const s = useStore();
  const p = activeProjectOf(s);
  if (!p) return null;
  const live = p.panes.filter(Boolean);
  const folders = new Set(live.map((x) => x!.cwd).filter(Boolean)).size;

  return (
    <div style={scrim} onClick={() => s.ui2({ overlay: null })}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: 420, padding: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.txtBright }}>Save current layout</div>
        <div style={{ fontSize: 11.5, color: T.dimmer, margin: "4px 0 14px" }}>
          {p.grid.r}×{p.grid.c} · {live.length} session{live.length === 1 ? "" : "s"} across {folders} folder{folders === 1 ? "" : "s"} · shells, paths, startup commands and colors are stored
        </div>
        <input
          value={s.ui.presetName}
          onChange={(e) => s.ui2({ presetName: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") s.savePreset(s.ui.presetName); }}
          autoFocus
          placeholder="Preset name…"
          className="in-acc"
          style={{ width: "100%", background: T.bgPane, border: `1px solid ${T.borderMid}`, borderRadius: 6, color: T.txtBright, fontSize: 13, padding: "9px 10px", outline: "none" }}
        />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
          <div className="hv-row" onClick={() => s.ui2({ overlay: null })} style={{ padding: "7px 12px", borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer" }}>
            Cancel
          </div>
          <div
            className="hv-accbtn"
            onClick={() => s.savePreset(s.ui.presetName)}
            style={{ padding: "7px 14px", borderRadius: 6, fontSize: 12, fontWeight: 500, background: s.settings.accent, color: T.accInk, cursor: "pointer" }}
          >
            Save preset
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- command palette ---------------- */

export function Palette() {
  const s = useStore();
  const p = activeProjectOf(s);

  const commands = useMemo(() => {
    if (!p) return [];
    const live = p.panes.filter((x): x is PaneConfig => !!x);
    const base = [
      { icon: "⊞", label: "Split 2×2", hint: "layout", run: () => s.setGrid(2, 2) },
      { icon: "⊞", label: "Split 4×4", hint: "layout", run: () => s.setGrid(4, 4) },
      { icon: "⊞", label: "Split 1×2 focus pair", hint: "layout", run: () => s.setGrid(1, 2) },
      { icon: "▤", label: "Saved layouts…", hint: "presets", run: () => s.ui2({ overlay: "presets" }) },
      { icon: "⌸", label: "Save current layout as preset", hint: "presets", run: () => s.ui2({ overlay: "save", presetName: `${p.name} ${p.grid.r}×${p.grid.c}` }) },
      { icon: "↻", label: "Restart all panes", hint: "session", run: () => { s.ui2({ overlay: null }); restartAll(); } },
      {
        icon: "⚙", label: "Pane settings for focused pane", hint: "pane",
        run: () => {
          const pane = p.panes[s.ui.focus];
          s.ui2({
            overlay: "settings", draftIdx: s.ui.focus,
            draft: pane ? { ...pane } : { id: "", name: "new pane", shell: "pwsh", cwd: live[0]?.cwd || s.home, cmd: "", env: "inherit", color: s.settings.accent, cs: 1, rs: 1, autostart: true },
          });
        },
      },
      { icon: "☰", label: s.sidebar ? "Hide projects sidebar" : "Show projects sidebar", hint: "Ctrl+B", run: () => { s.toggleSidebar(); s.ui2({ overlay: null }); } },
      { icon: "⤢", label: s.ui.maxed === null ? "Maximize focused terminal" : "Restore maximized terminal", hint: "Ctrl+Shift+↵", run: () => s.ui2({ maxed: s.ui.maxed === null ? s.ui.focus : null, overlay: null }) },
      { icon: "ab", label: "Rename focused terminal", hint: "F2", run: () => { const pane = p.panes[s.ui.focus]; s.ui2({ overlay: null, renamePane: pane ? s.ui.focus : null }); } },
      { icon: "+", label: "New project", hint: "workspace", run: () => { s.ui2({ overlay: null }); s.addProject(); } },
      ...s.projects.map((pr) => ({
        icon: "→", label: `Go to project · ${pr.name}`, hint: `${pr.panes.filter(Boolean).length} panes`,
        run: () => { s.selectProject(pr.id); s.ui2({ overlay: null }); },
      })),
      ...live.map((pn) => ({
        icon: "◧", label: `Focus pane · ${pn.name}`, hint: pn.shell,
        run: () => s.ui2({ focus: p.panes.indexOf(pn), overlay: null }),
      })),
    ];
    const q = s.ui.paletteQ.toLowerCase();
    return base.filter((c) => c.label.toLowerCase().includes(q));
  }, [p, s]);

  return (
    <div style={{ ...scrim, display: "flex", justifyContent: "center", placeItems: "unset", paddingTop: "12vh" }} onClick={() => s.ui2({ overlay: null })}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: 540, overflow: "hidden", height: "fit-content" }}>
        <input
          value={s.ui.paletteQ}
          onChange={(e) => s.ui2({ paletteQ: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && commands[0]) commands[0].run(); }}
          autoFocus
          placeholder="Run a command, jump to a project or pane…"
          style={{ width: "100%", background: T.bgPane, border: "none", borderBottom: `1px solid ${T.border}`, color: T.txtBright, fontSize: 13.5, padding: "14px 16px", outline: "none" }}
        />
        <div className="scroll" style={{ maxHeight: 320, overflowY: "auto", padding: 6 }}>
          {commands.map((c, i) => (
            <div key={i} className="hv-row" onClick={c.run} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 6, cursor: "pointer" }}>
              <span style={{ width: 16, textAlign: "center", color: s.settings.accent, fontFamily: MONO, fontSize: 12 }}>{c.icon}</span>
              <span style={{ fontSize: 12.5, color: "#dde1e7" }}>{c.label}</span>
              <div style={{ flex: 1 }} />
              <span style={{ fontSize: 10.5, color: T.dim, fontFamily: MONO }}>{c.hint}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- pane settings drawer ---------------- */

export function SettingsDrawer() {
  const s = useStore();
  const p = activeProjectOf(s);
  const [draft, setDraft] = useState<PaneConfig>(
    s.ui.draft ?? { id: "", name: "", shell: "pwsh", cwd: "", cmd: "", env: "inherit", color: s.settings.accent, cs: 1, rs: 1, autostart: true },
  );
  if (!p) return null;
  const acc = s.settings.accent;
  const edit = (patch: Partial<PaneConfig>) => setDraft((d) => ({ ...d, ...patch }));

  const label: CSSProperties = { fontSize: 10.5, letterSpacing: ".1em", color: T.dimmer };
  const input: CSSProperties = {
    background: T.bgPane, border: `1px solid ${T.borderMid}`, borderRadius: 6,
    color: T.txtBright, fontSize: 12.5, padding: "8px 10px", outline: "none",
  };
  const monoInput: CSSProperties = { ...input, color: T.txtHead, fontSize: 12, fontFamily: MONO };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(8,9,11,.4)", display: "flex", justifyContent: "flex-end", zIndex: 30 }} onClick={() => s.ui2({ overlay: null })}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 350, background: T.bgRaised, borderLeft: `1px solid ${T.borderMid}`, display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "16px 18px", borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 9, height: 9, borderRadius: 2, background: draft.color || acc }} />
          <div style={{ fontSize: 13, fontWeight: 600, color: T.txtBright, flex: 1 }}>Pane {s.ui.draftIdx + 1} settings</div>
          <div className="hv-txt" onClick={() => s.ui2({ overlay: null })} style={{ color: T.dim, fontSize: 13, cursor: "pointer" }}>✕</div>
        </div>
        <div className="scroll" style={{ flex: 1, overflowY: "auto", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 16 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>NAME</span>
            <input className="in-acc" value={draft.name} onChange={(e) => edit({ name: e.target.value })} style={input} />
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>SIZE IN GRID</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {SPANS.filter((sp) => sp.cs <= p.grid.c && sp.rs <= p.grid.r).map((sp) => {
                const on = draft.cs === sp.cs && draft.rs === sp.rs;
                return (
                  <div
                    key={sp.label}
                    onClick={() => edit({ cs: sp.cs, rs: sp.rs })}
                    style={{
                      padding: "4px 9px", borderRadius: 5, cursor: "pointer", fontSize: 11, fontFamily: MONO,
                      whiteSpace: "nowrap", color: on ? T.accInk : T.txtMuted,
                      background: on ? acc : T.bgPane, border: `1px solid ${on ? acc : T.borderMid}`,
                    }}
                  >
                    {sp.label}
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>LABEL COLOR</span>
            <div style={{ display: "flex", gap: 7 }}>
              {SW.map((col) => (
                <div
                  key={col}
                  onClick={() => edit({ color: col })}
                  style={{
                    width: 22, height: 22, borderRadius: 5, cursor: "pointer", background: col,
                    outline: draft.color === col ? "2px solid #e4e8ee" : "2px solid transparent", outlineOffset: 2,
                  }}
                />
              ))}
            </div>
          </div>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>SHELL</span>
            <select value={draft.shell} onChange={(e) => edit({ shell: e.target.value as PaneConfig["shell"] })} style={{ ...input, fontFamily: MONO }}>
              <option value="pwsh">pwsh — PowerShell 7</option>
              <option value="cmd">cmd — Command Prompt</option>
              <option value="bash">bash — WSL Ubuntu</option>
              <option value="zsh">zsh — WSL Ubuntu</option>
            </select>
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>FOLDER — THIS TERMINAL ONLY</span>
            <input
              className="in-acc"
              value={draft.cwd}
              onChange={(e) => edit({ cwd: e.target.value })}
              placeholder="C:\dev\anything or \\wsl$\Ubuntu\home\…"
              style={monoInput}
            />
            {s.settings.recentFolders.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {s.settings.recentFolders.map((f) => {
                  const on = draft.cwd === f;
                  return (
                    <div
                      key={f}
                      onClick={() => edit({ cwd: f })}
                      style={{
                        padding: "3px 7px", borderRadius: 4, cursor: "pointer", fontSize: 10.5, fontFamily: MONO,
                        whiteSpace: "nowrap", color: on ? T.accInk : T.txtMuted,
                        background: on ? acc : T.bgPane, border: `1px solid ${on ? acc : T.borderMid}`,
                      }}
                    >
                      {f.length > 26 ? "…" + f.slice(-25) : f}
                    </div>
                  );
                })}
              </div>
            )}
            <span style={{ fontSize: 10.5, color: T.faint }}>
              Each terminal has its own folder — a project is just a named set of them.
            </span>
          </div>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>STARTUP COMMAND</span>
            <input className="in-acc" value={draft.cmd} onChange={(e) => edit({ cmd: e.target.value })} placeholder="e.g. claude  ·  npm run dev" style={monoInput} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>ENV PROFILE</span>
            <select value={draft.env} onChange={(e) => edit({ env: e.target.value as PaneConfig["env"] })} style={{ ...input, fontFamily: MONO }}>
              <option value="inherit">inherit (system)</option>
              <option value="dev.local">dev.local</option>
              <option value="staging">staging</option>
              <option value="ci">ci</option>
            </select>
            <span style={{ fontSize: 10.5, color: T.faint }}>
              {draft.env === "inherit" ? "Uses your system environment as-is." : `Sets GRIDCLI_ENV=${draft.env} for this terminal.`}
            </span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={draft.autostart} onChange={(e) => edit({ autostart: e.target.checked })} style={{ accentColor: acc }} />
            <span style={{ fontSize: 12, color: T.txtMuted }}>Start automatically when this project opens</span>
          </label>
        </div>
        <div style={{ padding: "14px 18px", borderTop: `1px solid ${T.border}`, display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <div className="hv-row" onClick={() => s.ui2({ overlay: null })} style={{ padding: "7px 12px", borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer" }}>
            Cancel
          </div>
          <div
            className="hv-accbtn"
            onClick={() => applyDraft(s.ui.draftIdx, draft)}
            style={{ padding: "7px 14px", borderRadius: 6, fontSize: 12, fontWeight: 500, background: acc, color: T.accInk, cursor: "pointer" }}
          >
            Apply &amp; restart
          </div>
        </div>
      </div>
    </div>
  );
}
