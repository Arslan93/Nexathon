import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/fonts.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "leaflet/dist/leaflet.css";
import "./styles/tokens.css";
import "./styles/workspace.css";
import { App } from "./App";
import { API_BASE } from "./lib/api";
class ErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="fatal">
        <img src="/brand/icon.svg" width="64" alt="" />
        <h1>The workspace could not open.</h1>
        <p>Your saved local observations have not been changed.</p>
        <button onClick={() => location.reload()}>Reload workspace</button>
        <a href={API_BASE ? `${API_BASE}/classic` : "/classic"}>
          Open the previous interface
        </a>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
