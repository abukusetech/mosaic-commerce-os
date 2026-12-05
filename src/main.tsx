import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles.css";
import { captureClientError, installClientDiagnostics } from "./lib/monitoring";

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    captureClientError("runtime-error", error.message);
  }

  render() {
    if (this.state.failed) {
      return <main className="app-error" role="alert">
        <h1>MOSAIC could not load this workspace.</h1>
        <p>Your saved business records have not been cleared. Refresh the page to try again.</p>
        <button className="button button-primary" type="button" onClick={() => window.location.reload()}>Refresh workspace</button>
      </main>;
    }
    return this.props.children;
  }
}

installClientDiagnostics();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then(registration => registration.update())
      .catch((error: unknown) => {
        captureClientError("runtime-error", error instanceof Error ? error.message : "Service worker registration failed");
      });
  });
}
