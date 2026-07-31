import { useStore, activeProjectOf } from "../store";
import { SPANS } from "../types";
import { T, MONO, SW, rgba } from "../theme";

/** Window-level popover, clamped to the viewport and flipped up when needed. */
const popoverPos = (pos: { x: number; y: number; top: number }, w: number, h: number, xOffset = 0) => {
  const left = Math.max(8, Math.min(pos.x + xOffset, window.innerWidth - w - 8));
  const top = pos.y + h > window.innerHeight - 8 ? Math.max(8, pos.top - h - 6) : pos.y;
  return { left, top };
};

export function ColorPopover() {
  const s = useStore();
  const p = activeProjectOf(s);
  const pop = s.ui.colorPop;
  if (!p || !pop) return null;
  const pane = p.panes[pop.i];
  if (!pane) return null;

  const w = 3 * 24 + 2 * 8 + 16;
  const h = 2 * 24 + 8 + 16;
  const { left, top } = popoverPos(pop, w, h);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 40 }} onClick={() => s.ui2({ colorPop: null })}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "fixed", left, top, display: "grid", gridTemplateColumns: "repeat(3,24px)", gap: 8,
          padding: 8, background: T.bgPopover, border: `1px solid ${T.borderPop}`, borderRadius: 8,
          boxShadow: "0 12px 30px rgba(0,0,0,.55)",
        }}
      >
        {SW.map((col) => (
          <div
            key={col}
            title={col}
            onClick={(e) => { e.stopPropagation(); s.patchPane(pop.i, { color: col }); s.ui2({ colorPop: null }); }}
            style={{
              width: 24, height: 24, borderRadius: 5, cursor: "pointer", background: col,
              outline: pane.color === col ? "2px solid #e4e8ee" : "2px solid transparent", outlineOffset: 2,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function SpanPopover() {
  const s = useStore();
  const p = activeProjectOf(s);
  const pop = s.ui.spanPop;
  if (!p || !pop) return null;
  const pane = p.panes[pop.i];
  if (!pane) return null;
  const acc = s.settings.accent;

  const options = SPANS.filter((sp) => sp.cs <= p.grid.c && sp.rs <= p.grid.r);
  const w = 220;
  const h = 34 + options.length * 34;
  const { left, top } = popoverPos(pop, w, h, -60);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 42 }} onClick={() => s.ui2({ spanPop: null })}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "fixed", left, top, width: w, padding: 8, background: T.bgPopover,
          border: `1px solid ${T.borderPop}`, borderRadius: 8, boxShadow: "0 12px 30px rgba(0,0,0,.55)",
        }}
      >
        <div style={{ fontSize: 10, letterSpacing: ".1em", color: T.dimmer, padding: "2px 4px 5px" }}>
          CELLS THIS TERMINAL TAKES
        </div>
        {options.map((sp) => {
          const on = pane.cs === sp.cs && pane.rs === sp.rs;
          return (
            <div
              key={sp.label}
              className={on ? undefined : "hv-row"}
              onClick={(e) => {
                e.stopPropagation();
                s.patchPane(pop.i, { cs: sp.cs, rs: sp.rs });
                s.ui2({ spanPop: null, maxed: null });
                s.flash(`Terminal now spans ${sp.label}`);
              }}
              style={{
                display: "flex", alignItems: "center", gap: 9, padding: 6, borderRadius: 6, cursor: "pointer",
                color: on ? "#fff" : "#c3cad3", background: on ? rgba(acc, 0.22) : "transparent",
              }}
            >
              <div
                style={{
                  flex: "none", width: 26, height: 20, display: "grid", gap: 2,
                  gridTemplateColumns: `repeat(${sp.cs},1fr)`, gridTemplateRows: `repeat(${sp.rs},1fr)`,
                }}
              >
                {Array.from({ length: sp.cs * sp.rs }, (_, k) => (
                  <div key={k} style={{ background: on ? acc : "#4a525c", borderRadius: 1 }} />
                ))}
              </div>
              <span style={{ fontSize: 11.5, fontFamily: MONO }}>{sp.label}</span>
              <div style={{ flex: 1 }} />
              <span style={{ fontSize: 10.5, color: T.dimmer }}>{sp.hint}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
