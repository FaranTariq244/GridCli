import { useStore, attentionNotes } from "../store";
import { T, MONO } from "../theme";

const ago = (at: number) => {
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? "now" : m < 60 ? `${m}m` : `${Math.round(m / 60)}h`;
};

export function Tray() {
  const s = useStore();
  const notes = attentionNotes(s);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 45 }} onClick={() => s.ui2({ tray: false })}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "fixed", top: 38, right: 12, width: 360, background: "#1b1f25",
          border: `1px solid ${T.borderPop}`, borderRadius: 9, overflow: "hidden",
          boxShadow: "0 18px 44px rgba(0,0,0,.55)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "11px 13px", borderBottom: "1px solid #262b32" }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: T.txtBright }}>Needs attention</span>
          <div style={{ flex: 1 }} />
          <div className="hv-txt" onClick={s.ackAll} style={{ fontSize: 11, color: "#8b929c", cursor: "pointer" }}>Clear all</div>
        </div>
        <div className="scroll" style={{ maxHeight: 320, overflowY: "auto", padding: 6 }}>
          {notes.map((n) => (
            <div
              key={n.pane.id}
              className="hv-row"
              onClick={() => {
                s.selectProject(n.project.id);
                s.ui2({ focus: n.idx, tray: false });
              }}
              style={{ display: "flex", gap: 10, padding: 10, borderRadius: 7, cursor: "pointer" }}
            >
              <div style={{ width: 3, flex: "none", borderRadius: 2, background: n.project.color }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      flex: "none", fontSize: 9, fontWeight: 700, letterSpacing: ".08em", padding: "1px 5px",
                      borderRadius: 3, color: T.badgeInk,
                      background: n.attention.kind === "question" ? T.warnBright : T.okBright,
                    }}
                  >
                    {n.attention.kind === "question" ? "NEEDS INPUT" : "DONE"}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: "#e8ecf1", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {n.pane.name}
                  </span>
                  <span style={{ fontSize: 10.5, color: T.dimmer, fontFamily: MONO, whiteSpace: "nowrap" }}>
                    {ago(n.attention.at)}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "#9aa1ab", marginTop: 2, textWrap: "pretty" }}>{n.attention.text}</div>
                <div style={{ fontSize: 10.5, color: T.dimmer, fontFamily: MONO, marginTop: 3 }}>{n.project.name}</div>
              </div>
              <div
                className="hv-txt"
                onClick={(e) => { e.stopPropagation(); s.setAttention(n.pane.id, null); }}
                style={{ flex: "none", color: T.dim, fontSize: 11, cursor: "pointer" }}
              >
                ✕
              </div>
            </div>
          ))}
          {notes.length === 0 && (
            <div style={{ padding: 22, textAlign: "center", fontSize: 11.5, color: T.dimmer }}>Nothing waiting on you.</div>
          )}
        </div>
      </div>
    </div>
  );
}
