import { useState } from "react";
import { useStore } from "../store";
import { T, MONO } from "../theme";

export function Sidebar() {
  const s = useStore();
  const [renameVal, setRenameVal] = useState("");

  return (
    <div
      style={{
        width: s.sidebar ? 236 : 0, flex: "none", background: T.bgPanel,
        borderRight: s.sidebar ? `1px solid ${T.border}` : "none",
        display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden",
        transition: "width .16s ease",
      }}
    >
      <div style={{ padding: "14px 14px 8px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 10.5, letterSpacing: ".12em", color: T.dimmer, fontWeight: 600 }}>PROJECTS</span>
        <div
          onClick={s.addProject}
          title="New project"
          className="hv-icon"
          style={{ width: 20, height: 20, display: "grid", placeItems: "center", borderRadius: 5, color: "#8b929c", fontSize: 14, cursor: "pointer" }}
        >
          +
        </div>
      </div>
      <div className="scroll" style={{ flex: 1, overflowY: "auto", padding: "0 8px 8px", display: "flex", flexDirection: "column", gap: 2 }}>
        {s.projects.map((pr) => {
          const attn = pr.panes.filter((x) => x && s.runtime[x.id]?.attention);
          const hasQuestion = attn.some((x) => s.runtime[x!.id]!.attention!.kind === "question");
          const active = pr.id === s.activeProject;
          const editing = s.ui.renamingProject === pr.id;
          return (
            <div
              key={pr.id}
              onClick={() => s.selectProject(pr.id)}
              className="hv-row"
              style={{
                display: "flex", alignItems: "center", gap: 9, padding: "7px 9px", borderRadius: 6,
                cursor: "pointer", color: active ? "#e8ecf1" : "#a2a9b3",
                background: active ? T.bgActive : "transparent",
              }}
            >
              <div style={{ width: 8, height: 8, borderRadius: 2, flex: "none", background: pr.color }} />
              {editing ? (
                <input
                  value={renameVal}
                  onChange={(e) => setRenameVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") s.renameProject(pr.id, renameVal);
                    if (e.key === "Escape") s.ui2({ renamingProject: null });
                  }}
                  onBlur={() => s.renameProject(pr.id, renameVal)}
                  onClick={(e) => e.stopPropagation()}
                  autoFocus
                  style={{
                    flex: 1, minWidth: 0, background: T.bgPane, border: `1px solid ${s.settings.accent}`,
                    borderRadius: 4, color: T.txtBright, fontSize: 12.5, padding: "3px 6px", outline: "none",
                  }}
                />
              ) : (
                <div
                  onDoubleClick={() => { setRenameVal(pr.name); s.ui2({ renamingProject: pr.id }); }}
                  style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12.5 }}
                >
                  {pr.name}
                </div>
              )}
              {attn.length > 0 && (
                <span
                  style={{
                    flex: "none", minWidth: 16, height: 16, padding: "0 4px", display: "grid", placeItems: "center",
                    borderRadius: 8, fontSize: 10, fontWeight: 700, fontFamily: MONO, color: T.badgeInk,
                    background: hasQuestion ? T.warnBright : T.okBright,
                    animation: "pulse 2.2s ease-in-out infinite",
                  }}
                >
                  {attn.length}
                </span>
              )}
              <span style={{ fontSize: 10.5, color: T.dim, fontFamily: MONO }}>
                {pr.panes.filter(Boolean).length}/{pr.panes.length}
              </span>
              <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                <div
                  className="hv-arrow"
                  onClick={(e) => { e.stopPropagation(); s.moveProject(pr.id, -1); }}
                  style={{ fontSize: 8, lineHeight: "8px", color: "#4d545d", cursor: "pointer" }}
                >▲</div>
                <div
                  className="hv-arrow"
                  onClick={(e) => { e.stopPropagation(); s.moveProject(pr.id, 1); }}
                  style={{ fontSize: 8, lineHeight: "8px", color: "#4d545d", cursor: "pointer" }}
                >▼</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ borderTop: `1px solid ${T.border}`, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
        <div
          onClick={() => s.ui2({ overlay: "presets" })}
          className="hv-row-bright"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 8px", borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer" }}
        >
          <span style={{ fontFamily: MONO, color: s.settings.accent }}>▤</span> Saved layouts
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 10.5, color: T.dim, fontFamily: MONO }}>{s.presets.length}</span>
        </div>
        <div
          onClick={() => s.ui2({ overlay: "palette", paletteQ: "" })}
          className="hv-row-bright"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 8px", borderRadius: 6, fontSize: 12, color: T.txtMuted, cursor: "pointer" }}
        >
          <span style={{ fontFamily: MONO, color: s.settings.accent }}>⌕</span> Command palette
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 10, color: T.dim, fontFamily: MONO, border: `1px solid ${T.borderMid}`, borderRadius: 4, padding: "1px 4px" }}>Ctrl K</span>
        </div>
      </div>
    </div>
  );
}
