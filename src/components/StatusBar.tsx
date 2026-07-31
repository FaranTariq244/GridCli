import { useStore, activeProjectOf, runtimeOf } from "../store";
import { T, MONO } from "../theme";

export function StatusBar() {
  const s = useStore();
  const p = activeProjectOf(s);
  if (!p) return null;

  const live = p.panes.filter(Boolean);
  const running = live.filter((x) => runtimeOf(s, x!.id).status === "running").length;
  const errored = live.filter((x) => runtimeOf(s, x!.id).status === "error").length;
  const focusPane = p.panes[s.ui.focus];

  return (
    <div
      style={{
        height: 26, flex: "none", display: "flex", alignItems: "center", gap: 16, padding: "0 14px",
        background: T.bgTitlebar, borderTop: `1px solid ${T.border}`, fontFamily: MONO,
        fontSize: 10.5, color: "#676e78", whiteSpace: "nowrap", overflow: "hidden",
      }}
    >
      <span style={{ whiteSpace: "nowrap", flex: "none" }}>
        {p.grid.r}×{p.grid.c} · {live.length}/{p.panes.length} panes
      </span>
      <span style={{ color: T.ok, whiteSpace: "nowrap", flex: "none" }}>{running} running</span>
      <span style={{ color: T.err, whiteSpace: "nowrap", flex: "none" }}>{errored} errored</span>
      <div style={{ flex: 1, minWidth: 8 }} />
      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 90, flex: "0 0 auto" }}>
        focus: {focusPane ? focusPane.name : `empty pane ${s.ui.focus + 1}`}
      </span>
      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, flex: "0 1 auto" }}>
        {s.ui.maxed !== null ? "maximized · Esc restores" : "drag headers to swap panes"}
      </span>
      <span style={{ whiteSpace: "nowrap", flex: "none" }}>Ctrl+K</span>
    </div>
  );
}
