import { useStore, activeProjectOf } from "../store";
import { T, MONO } from "../theme";
import { restartAll } from "../term/manager";

export function Toolbar() {
  const s = useStore();
  const p = activeProjectOf(s);
  if (!p) return null;

  const locs = [...new Set(p.panes.filter(Boolean).map((x) => x!.cwd).filter(Boolean))];
  const locLabel =
    locs.length === 0 ? "no sessions yet"
    : locs.length === 1 ? locs[0]
    : `${locs[0]}  +${locs.length - 1} more location${locs.length > 2 ? "s" : ""}`;

  const openSettings = () => {
    const pane = p.panes[s.ui.focus];
    s.ui2({
      overlay: "settings",
      draftIdx: s.ui.focus,
      draft: pane
        ? { ...pane }
        : {
            id: "", name: `pane ${s.ui.focus + 1}`, shell: "pwsh", cwd: locs[0] || s.home,
            cmd: "", env: "inherit", color: s.settings.accent, cs: 1, rs: 1, autostart: true,
          },
    });
  };

  return (
    <div
      style={{
        height: 46, flex: "none", display: "flex", alignItems: "center", gap: 10, padding: "0 14px",
        background: T.bgPanel, borderBottom: `1px solid ${T.border}`, overflow: "hidden", whiteSpace: "nowrap",
      }}
    >
      <div style={{ width: 9, height: 9, borderRadius: 2, background: p.color, flex: "none" }} />
      <span style={{ fontSize: 13.5, fontWeight: 600, color: T.txtBright, whiteSpace: "nowrap", flex: "none" }}>{p.name}</span>
      <span style={{ fontSize: 11.5, color: T.dim, fontFamily: MONO, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, flex: "0 1 auto" }}>
        {locLabel}
      </span>
      <div style={{ width: 1, height: 18, background: T.borderMid, margin: "0 4px", flex: "none" }} />
      <div
        onClick={() => s.ui2({ overlay: "layout", hover: { r: p.grid.r, c: p.grid.c } })}
        className="hv-border"
        style={{
          display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", border: `1px solid ${T.borderMid}`,
          borderRadius: 6, background: "#1b1f25", fontSize: 12, color: T.txtHead, cursor: "pointer",
          fontFamily: MONO, whiteSpace: "nowrap", flex: "none",
        }}
      >
        <span style={{ color: s.settings.accent }}>⊞</span> {p.grid.r}×{p.grid.c} <span style={{ color: T.dim, fontSize: 9 }}>▼</span>
      </div>
      <div
        onClick={() => s.ui2({ overlay: "save", presetName: `${p.name} ${p.grid.r}×${p.grid.c}` })}
        className="hv-border-soft"
        style={{ padding: "6px 10px", border: `1px solid ${T.borderMid}`, borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer", whiteSpace: "nowrap", flex: "none" }}
      >
        Save as preset
      </div>
      <div style={{ flex: 1, minWidth: 8 }} />
      <div
        onClick={restartAll}
        className="hv-row-bright"
        style={{ padding: "6px 10px", borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer", whiteSpace: "nowrap", flex: "none" }}
      >
        ↻ Restart all
      </div>
      <div
        onClick={openSettings}
        className="hv-row-bright"
        style={{ padding: "6px 10px", borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer", whiteSpace: "nowrap", flex: "none" }}
      >
        ⚙ Pane settings
      </div>
    </div>
  );
}
