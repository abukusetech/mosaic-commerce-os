import { useEffect, useState } from "react";
import { Activity, Trash2 } from "lucide-react";
import { clearClientDiagnostics, getClientDiagnostics, type ClientDiagnostic } from "./lib/monitoring";

export default function DiagnosticsPanel() {
  const [events, setEvents] = useState<ClientDiagnostic[]>([]);
  const refresh = () => setEvents(getClientDiagnostics());

  useEffect(() => {
    refresh();
    const handleFocus = () => refresh();
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, []);

  const errors = events.filter(event => event.kind !== "page-performance");
  const performance = events.find(event => event.kind === "page-performance");

  return <section className="panel diagnostics-panel">
    <div className="panel-title"><div><span className="eyebrow">LOCAL APPLICATION HEALTH</span><h2>Diagnostics and performance</h2></div><Activity/></div>
    <div className="metric-grid diagnostics-metrics">
      <div className="metric"><span>Captured client errors</span><strong>{errors.length}</strong><small>Most recent 50 local diagnostic events are retained.</small></div>
      <div className="metric"><span>Last page-load measurement</span><strong>{performance?.durationMs != null ? performance.durationMs + " ms" : "Not available"}</strong><small>Browser navigation timing for this device.</small></div>
    </div>
    {!errors.length ? <p className="muted">No client-side errors have been captured in this browser.</p> : <div className="data-list">{errors.slice(0, 10).map(event => <div className="data-row" key={event.id}><div><strong>{event.kind === "runtime-error" ? "Runtime error" : "Unhandled promise rejection"}</strong><small>{event.message} · {event.path} · {new Date(event.occurredAt).toLocaleString()}</small></div></div>)}</div>}
    <div className="backup-actions"><button className="button button-outline" type="button" onClick={() => { clearClientDiagnostics(); refresh(); }}><Trash2 size={15}/> Clear local diagnostics</button></div>
    <p className="muted">Diagnostics are stored only in this browser and are not sent to MOSAIC or a monitoring provider. Central error monitoring, distributed tracing and production APM require an approved monitoring service and its credentials.</p>
  </section>;
}
