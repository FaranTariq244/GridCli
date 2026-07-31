import type { CSSProperties } from "react";
import { backend } from "../backend";
import { useStore, activeProjectOf, attentionNotes } from "../store";
import { T, MONO } from "../theme";

const winBtn: CSSProperties = {
  width: 44, height: 34, display: "grid", placeItems: "center",
  color: "#7c828d", fontSize: 12, cursor: "default",
};

export function Titlebar() {
  const s = useStore();
  const p = activeProjectOf(s);
  const notes = attentionNotes(s);
  const live = p ? p.panes.filter(Boolean).length : 0;
  const folders = p ? new Set(p.panes.filter(Boolean).map((x) => x!.cwd).filter(Boolean)).size : 0;
  const hasQuestion = notes.some((n) => n.attention.kind === "question");

  return (
    <div
      data-tauri-drag-region
      style={{
        height: 34, flex: "none", display: "flex", alignItems: "center", gap: 12,
        padding: "0 0 0 12px", background: T.bgTitlebar, borderBottom: `1px solid ${T.border}`,
        userSelect: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <div
          onClick={s.toggleSidebar}
          title="Show / hide projects (Ctrl+B)"
          className="hv-icon"
          style={{
            width: 22, height: 22, marginRight: 2, display: "flex", flexDirection: "column",
            justifyContent: "center", gap: 3, padding: "0 4px", borderRadius: 5, cursor: "pointer",
          }}
        >
          <div style={{ height: 1.5, background: "#9aa1ab", borderRadius: 1 }} />
          <div style={{ height: 1.5, background: "#9aa1ab", borderRadius: 1 }} />
          <div style={{ height: 1.5, background: "#9aa1ab", borderRadius: 1 }} />
        </div>
        <div style={{ width: 11, height: 11, borderRadius: 3, background: s.settings.accent }} />
        <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", color: T.txtHead }}>GRIDCLI</span>
      </div>
      <span data-tauri-drag-region style={{ fontSize: 11.5, color: T.dim, fontFamily: MONO }}>
        {p ? `${p.name}  —  ${p.grid.r}×${p.grid.c}  —  ${live} session${live === 1 ? "" : "s"} · ${folders} folder${folders === 1 ? "" : "s"}` : "no project"}
      </span>
      <div data-tauri-drag-region style={{ flex: 1, height: "100%" }} />
      <div
        onClick={() => s.ui2({ tray: !s.ui.tray })}
        style={{
          display: "flex", alignItems: "center", gap: 6, height: 22, padding: "0 9px",
          marginRight: 8, borderRadius: 11, cursor: "pointer",
          color: notes.length ? T.badgeInk : "#8b929c",
          background: notes.length ? (hasQuestion ? T.warnBright : T.okBright) : "transparent",
          border: `1px solid ${notes.length ? "transparent" : T.borderMid}`,
        }}
      >
        <span style={{ fontSize: 12 }}>◈</span>
        <span style={{ fontSize: 11, fontFamily: MONO }}>
          {notes.length ? `${notes.length} need attention` : "all clear"}
        </span>
      </div>
      {backend.isDesktop && (
        <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
          <div className="hv-win" style={winBtn} onClick={() => backend.windowControl("minimize")}>–</div>
          <div className="hv-win" style={{ ...winBtn, fontSize: 10 }} onClick={() => backend.windowControl("maximize")}>▢</div>
          <div className="hv-close" style={winBtn} onClick={() => backend.windowControl("close")}>✕</div>
        </div>
      )}
    </div>
  );
}
