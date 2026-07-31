import { useEffect } from "react";
import { useStore, activeProjectOf, toConfig } from "./store";
import { backend } from "./backend";
import { T } from "./theme";
import { Titlebar } from "./components/Titlebar";
import { Sidebar } from "./components/Sidebar";
import { Toolbar } from "./components/Toolbar";
import { Workspace } from "./components/Workspace";
import { StatusBar } from "./components/StatusBar";
import { Tray } from "./components/Tray";
import { ColorPopover, SpanPopover } from "./components/popovers";
import { LayoutPicker, PresetsModal, SaveModal, Palette, SettingsDrawer } from "./components/overlays";
import { focusTerm } from "./term/manager";

export function App() {
  const s = useStore();

  /* Persist config on any change to the saved slices. */
  useEffect(() => {
    if (!s.ready) return;
    backend.saveConfig(toConfig(s));
  }, [s.ready, s.settings, s.projects, s.presets, s.activeProject, s.sidebar]);

  /* Live-reload when the config file is edited externally (e.g. by an agent). */
  useEffect(() => {
    backend.onExternalConfig((cfg) => useStore.getState().hydrateExternal(cfg));
  }, []);

  /* Global shortcuts. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      const inTerm = (e.target as HTMLElement | null)?.closest?.(".xterm") != null;
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        st.toggleSidebar();
      } else if (ctrl && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        st.ui2({ overlay: "palette", paletteQ: "" });
      } else if (e.key === "Escape" && !inTerm) {
        st.ui2({
          overlay: null, colorPop: null, spanPop: null, renamePane: null, tray: false,
          maxed: st.ui.overlay ? st.ui.maxed : null,
        });
      } else if (ctrl && e.shiftKey && e.key === "Enter") {
        e.preventDefault();
        st.ui2({ maxed: st.ui.maxed === null ? st.ui.focus : null });
      } else if (e.key === "F2" && !inTerm) {
        const p = activeProjectOf(st);
        if (p?.panes[st.ui.focus]) {
          e.preventDefault();
          st.ui2({ renamePane: st.ui.focus });
        }
      } else if (ctrl && /^[1-9]$/.test(e.key)) {
        e.preventDefault();
        const p = activeProjectOf(st);
        const n = +e.key - 1;
        if (p && n < p.panes.length) {
          st.ui2({ focus: n });
          const pane = p.panes[n];
          if (pane) focusTerm(pane.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!s.ready) return null;

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: T.bg, overflow: "hidden" }}>
      <Titlebar />
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <Sidebar />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 }}>
          <Toolbar />
          <Workspace />
          <StatusBar />
        </div>
      </div>

      {s.ui.overlay === "layout" && <LayoutPicker />}
      {s.ui.overlay === "presets" && <PresetsModal />}
      {s.ui.overlay === "save" && <SaveModal />}
      {s.ui.overlay === "palette" && <Palette />}
      {s.ui.overlay === "settings" && <SettingsDrawer />}
      {s.ui.tray && <Tray />}
      <ColorPopover />
      <SpanPopover />

      {s.ui.toast && (
        <div
          style={{
            position: "fixed", bottom: 44, left: "50%", transform: "translateX(-50%)", zIndex: 60,
            background: T.bgPopover, border: `1px solid ${T.borderPop}`, borderRadius: 8,
            padding: "9px 16px", fontSize: 12, color: "#dde1e7", boxShadow: "0 12px 30px rgba(0,0,0,.45)",
          }}
        >
          {s.ui.toast}
        </div>
      )}
    </div>
  );
}
