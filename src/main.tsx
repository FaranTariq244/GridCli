import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./styles.css";
import { App } from "./App";
import { backend } from "./backend";
import { useStore, defaultConfig } from "./store";
import { wireBackend } from "./term/manager";

async function boot() {
  const { config, home, configPath } = await backend.init();
  // Fonts must be ready before xterm measures cell metrics.
  await document.fonts.ready;
  wireBackend();
  useStore.getState().hydrate(config ?? defaultConfig(), home, configPath);

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void boot();
