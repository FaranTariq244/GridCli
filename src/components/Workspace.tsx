import { useEffect, useState } from "react";
import type { CSSProperties, DragEvent, MouseEvent } from "react";
import { useStore, activeProjectOf, runtimeOf } from "../store";
import type { PaneConfig, Project, ShellId } from "../types";
import { T, MONO, rgba } from "../theme";
import { TerminalHost } from "../term/TerminalHost";
import {
  startEmptyPane, closePane, focusTerm, startSession, restartSession, hasSession, autostartProject,
} from "../term/manager";

export function Workspace() {
  const s = useStore();
  const p = activeProjectOf(s);

  useEffect(() => {
    if (p) autostartProject(p);
  }, [p]);

  if (!p) {
    return (
      <div style={{ flex: 1, display: "grid", placeItems: "center", color: T.dim, fontSize: 12 }}>
        Create a project to get started
      </div>
    );
  }

  return (
    <div
      style={{
        flex: 1, minHeight: 0, padding: 10, display: "grid", gap: 8,
        gridTemplateColumns: `repeat(${p.grid.c}, minmax(0,1fr))`,
        gridTemplateRows: `repeat(${p.grid.r}, minmax(0,1fr))`,
        gridAutoRows: "minmax(0, 1fr)",
        gridAutoFlow: "row dense",
        background: T.bg,
      }}
    >
      {p.panes.map((pane, i) =>
        pane ? <PaneFrame key={pane.id} project={p} pane={pane} i={i} /> : <EmptyCell key={`empty-${i}`} project={p} i={i} />,
      )}
    </div>
  );
}

/* ---------------- density helpers (from the design) ---------------- */

const tightness = (p: Project) => {
  const cells = p.grid.r * p.grid.c;
  return {
    tight: p.grid.r >= 3 || cells > 8,
    veryTight: p.grid.r >= 4 || cells > 16,
    ultra: p.grid.r >= 5 || cells > 20,
  };
};

/* ---------------- empty cell ---------------- */

function EmptyCell({ project, i }: { project: Project; i: number }) {
  const s = useStore();
  const { tight, veryTight, ultra } = tightness(project);
  const focused = s.ui.focus === i;
  const hidden = s.ui.maxed !== null && s.ui.maxed !== i;
  const isDrop = s.ui.dropIdx === i && s.ui.dragIdx !== null && s.ui.dragIdx !== i;
  const acc = s.settings.accent;

  const chip: CSSProperties = {
    padding: tight ? "4px 8px" : "6px 11px",
    border: `1px solid ${T.borderMid}`, borderRadius: 5,
    fontSize: tight ? 10.5 : 11.5, fontFamily: MONO,
    color: T.txtMuted, cursor: "pointer", whiteSpace: "nowrap",
  };

  return (
    <div
      onClick={() => s.ui2({ focus: i, colorPop: null, spanPop: null })}
      onDragOver={(e) => { e.preventDefault(); if (s.ui.dropIdx !== i) s.ui2({ dropIdx: i }); }}
      onDragLeave={() => { if (s.ui.dropIdx === i) s.ui2({ dropIdx: null }); }}
      onDrop={(e) => onDropSwap(e, i)}
      style={{
        position: "relative", display: hidden ? "none" : "flex", flexDirection: "column",
        minWidth: 0, minHeight: 0, overflow: "hidden", borderRadius: 7, background: T.bgPane,
        border: `1px solid ${isDrop ? acc : focused ? acc : T.border}`,
        boxShadow: isDrop ? `0 0 0 3px ${rgba(acc, 0.45)}` : focused ? `0 0 0 1px ${acc}33` : "none",
      }}
    >
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 10 }}>
        {!veryTight && (
          <span style={{ fontSize: 10.5, letterSpacing: ".1em", color: T.faint, whiteSpace: "nowrap" }}>
            EMPTY PANE {i + 1}
          </span>
        )}
        {!ultra ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, justifyContent: "center", maxWidth: "100%" }}>
            {(["pwsh", "cmd", "bash", "zsh"] as ShellId[]).map((sh) => (
              <div key={sh} className="hv-chip" style={chip} onClick={(e) => { e.stopPropagation(); startEmptyPane(i, sh); }}>
                {sh}
              </div>
            ))}
          </div>
        ) : (
          <div
            className="hv-chip"
            title="Start a session here"
            style={{ padding: "3px 9px", border: `1px solid ${T.borderMid}`, borderRadius: 5, fontSize: 10.5, fontFamily: MONO, color: T.txtMuted, cursor: "pointer", whiteSpace: "nowrap" }}
            onClick={(e) => { e.stopPropagation(); startEmptyPane(i, "pwsh"); }}
          >
            + shell
          </div>
        )}
        {!tight && (
          <span style={{ fontSize: 10.5, color: "#464c55", whiteSpace: "nowrap" }}>pick a shell to start a session</span>
        )}
      </div>
    </div>
  );
}

/* ---------------- drop handler shared by cells ---------------- */

function onDropSwap(e: DragEvent, to: number) {
  e.preventDefault();
  const s = useStore.getState();
  const from = s.ui.dragIdx;
  s.ui2({ dragIdx: null, dropIdx: null });
  if (from === null || from === to) return;
  s.swapPanes(from, to);
  s.flash(`Moved terminal to cell ${to + 1}`);
}

/* ---------------- live pane ---------------- */

function PaneFrame({ project, pane, i }: { project: Project; pane: PaneConfig; i: number }) {
  const s = useStore();
  const rt = runtimeOf(s, pane.id);
  const { tight, veryTight } = tightness(project);
  const acc = s.settings.accent;
  const focused = s.ui.focus === i;
  const maxed = s.ui.maxed;
  const hidden = maxed !== null && maxed !== i;
  const isDrop = s.ui.dropIdx === i && s.ui.dragIdx !== null && s.ui.dragIdx !== i;
  const att = rt.attention;
  const ring = att ? (att.kind === "question" ? T.warn : T.ok) : null;
  const border = isDrop ? acc : ring || (focused ? acc : T.border);
  const dense = s.settings.density === "compact";
  const showCwd = s.settings.paneChrome === "full";
  const renaming = s.ui.renamePane === i;
  const [renameVal, setRenameVal] = useState(pane.name);

  const frame: CSSProperties = {
    position: "relative", display: hidden ? "none" : "flex", flexDirection: "column",
    minWidth: 0, minHeight: 0, overflow: "hidden", borderRadius: 7, background: T.bgPane,
    border: `1px solid ${border}`,
    boxShadow: isDrop
      ? `0 0 0 3px ${rgba(acc, 0.45)}`
      : ring
        ? `0 0 0 2px ${rgba(ring, 0.3)}, 0 0 22px ${rgba(ring, 0.18)}`
        : focused
          ? `0 0 0 1px ${acc}33`
          : "none",
    opacity: s.ui.dragIdx === i ? 0.5 : 1,
    animation: att && !isDrop ? "attn 2.6s ease-in-out infinite" : undefined,
    ...(maxed === i
      ? { gridColumn: "1 / -1", gridRow: "1 / -1" }
      : {
          gridColumn: `span ${Math.min(pane.cs || 1, project.grid.c)}`,
          gridRow: `span ${Math.min(pane.rs || 1, project.grid.r)}`,
        }),
  };

  const focusMe = () => {
    s.ui2({ focus: i, colorPop: null, spanPop: null });
    focusTerm(pane.id);
  };

  const toggleMax = (e: MouseEvent) => {
    e.stopPropagation();
    s.ui2({ maxed: maxed === i ? null : i, focus: i });
  };

  const statusLabel =
    rt.status === "running" ? (veryTight ? "●" : "● running")
    : rt.status === "error" ? (veryTight ? "▲" : `▲ exit ${rt.exitCode ?? 1}`)
    : rt.status === "exited" ? (veryTight ? "○" : "○ idle")
    : veryTight ? "○" : "○ stopped";
  const statusColor =
    rt.status === "running" ? "#a2dd9b" : rt.status === "error" ? T.errBright : "#c0c7d0";

  const glyph: CSSProperties = { flex: "none", color: "#cdd4dc", fontSize: 11, cursor: "pointer" };

  return (
    <div
      onClick={focusMe}
      onDoubleClick={toggleMax}
      onDragOver={(e) => { e.preventDefault(); if (s.ui.dropIdx !== i) s.ui2({ dropIdx: i }); }}
      onDragLeave={() => { if (s.ui.dropIdx === i) s.ui2({ dropIdx: null }); }}
      onDrop={(e) => onDropSwap(e, i)}
      style={frame}
    >
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          s.ui2({ dragIdx: i });
          try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); } catch { /* ok */ }
        }}
        onDragEnd={() => s.ui2({ dragIdx: null, dropIdx: null })}
        style={{
          display: "flex", alignItems: "center", gap: 7, padding: dense ? "5px 8px" : "7px 9px",
          background: rgba(pane.color, focused ? 0.3 : 0.19),
          borderBottom: `1px solid ${rgba(pane.color, 0.55)}`,
          boxShadow: `inset 3px 0 0 ${pane.color}`,
          flex: "none", cursor: "grab",
        }}
      >
        <div
          onClick={(e) => {
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect();
            s.ui2(
              s.ui.colorPop?.i === i
                ? { colorPop: null }
                : { colorPop: { i, x: r.left, y: r.bottom + 6, top: r.top }, focus: i, spanPop: null, renamePane: null },
            );
          }}
          title="Change pane color"
          style={{ width: 13, height: 13, borderRadius: 4, flex: "none", cursor: "pointer", background: pane.color, border: "1px solid rgba(255,255,255,.35)" }}
        />
        {renaming ? (
          <input
            value={renameVal}
            onChange={(e) => setRenameVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { if (renameVal.trim()) s.patchPane(i, { name: renameVal.trim() }); s.ui2({ renamePane: null }); }
              if (e.key === "Escape") s.ui2({ renamePane: null });
            }}
            onBlur={() => { if (renameVal.trim()) s.patchPane(i, { name: renameVal.trim() }); s.ui2({ renamePane: null }); }}
            onClick={(e) => e.stopPropagation()}
            autoFocus
            style={{
              flex: "1 1 auto", minWidth: 0, background: "rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.4)",
              borderRadius: 4, color: "#fff", fontSize: 11.5, fontWeight: 600, padding: "2px 5px", outline: "none",
            }}
          />
        ) : (
          <span
            onDoubleClick={(e) => { e.stopPropagation(); setRenameVal(pane.name); s.ui2({ renamePane: i, focus: i, colorPop: null }); }}
            title="Double-click to rename"
            style={{ fontSize: 11.5, fontWeight: 600, color: "#f4f7fa", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: "1 1 auto", minWidth: 0, cursor: "text" }}
          >
            {pane.name}
          </span>
        )}
        {!tight && (
          <span style={{ fontSize: 10, fontFamily: MONO, color: "#e2e7ed", background: "rgba(0,0,0,.28)", border: "1px solid rgba(255,255,255,.16)", borderRadius: 3, padding: "0 4px", flex: "none" }}>
            {pane.shell}
          </span>
        )}
        {showCwd && !tight && (
          <span style={{ fontSize: 10.5, fontFamily: MONO, color: "#c3cad3", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: "0 1 auto", minWidth: 0 }}>
            {pane.cwd}
          </span>
        )}
        {att ? (
          <span
            onClick={(e) => { e.stopPropagation(); s.setAttention(pane.id, null); }}
            title={att.text}
            style={{
              flex: "none", fontSize: 10, fontWeight: 600, fontFamily: MONO, whiteSpace: "nowrap",
              padding: "1px 5px", borderRadius: 3, color: T.badgeInk, cursor: "pointer",
              background: att.kind === "question" ? T.warnBright : T.okBright,
            }}
          >
            {att.kind === "question" ? (veryTight ? "◆" : "◆ needs input") : veryTight ? "✔" : "✔ done"}
          </span>
        ) : (
          <span
            style={{
              flex: "none", fontSize: 10, fontFamily: MONO, whiteSpace: "nowrap", color: statusColor,
              animation: rt.status === "running" ? "pulse 2.4s ease-in-out infinite" : undefined,
            }}
          >
            {statusLabel}
          </span>
        )}
        {(rt.status === "exited" || rt.status === "error") && (
          <div className="hv-txt-white" title="Restart this terminal" style={glyph} onClick={(e) => { e.stopPropagation(); void restartSession(pane); }}>↻</div>
        )}
        <div
          onClick={(e) => {
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect();
            s.ui2(
              s.ui.spanPop?.i === i
                ? { spanPop: null }
                : { spanPop: { i, x: r.left, y: r.bottom + 6, top: r.top }, focus: i, colorPop: null },
            );
          }}
          title="How many cells this terminal takes"
          style={{
            flex: "none", fontSize: 10, fontFamily: MONO, color: "#cdd4dc", cursor: "pointer",
            padding: "0 3px", borderRadius: 3,
            background: pane.cs > 1 || pane.rs > 1 ? "rgba(0,0,0,.3)" : "transparent",
          }}
        >
          {pane.cs > 1 || pane.rs > 1 ? `${pane.cs}×${pane.rs}` : "▣"}
        </div>
        <div className="hv-txt-white" onClick={toggleMax} title="Maximize / restore (double-click pane)" style={glyph}>
          {maxed === i ? "⤡" : "⤢"}
        </div>
        <div
          className="hv-txt-white"
          style={glyph}
          onClick={(e) => { e.stopPropagation(); s.ui2({ overlay: "settings", draftIdx: i, draft: { ...pane } }); }}
        >
          ⚙
        </div>
        <div className="hv-txt-red" style={glyph} onClick={(e) => { e.stopPropagation(); closePane(i); }}>✕</div>
      </div>

      {rt.status === "stopped" && !hasSession(pane.id) ? (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, background: T.bgPane }}>
          <div
            className="hv-chip"
            onClick={(e) => { e.stopPropagation(); void startSession(pane); }}
            style={{ padding: "6px 14px", border: `1px solid ${T.borderMid}`, borderRadius: 6, fontSize: 11.5, fontFamily: MONO, color: T.txtMuted, cursor: "pointer" }}
          >
            ▶ start {pane.shell}
          </div>
          {pane.cmd && !tight && (
            <span style={{ fontSize: 10.5, color: T.faint, fontFamily: MONO, maxWidth: "90%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              then: {pane.cmd}
            </span>
          )}
        </div>
      ) : (
        <TerminalHost paneId={pane.id} />
      )}
    </div>
  );
}
