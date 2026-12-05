export type ClientDiagnostic = {
  id: string;
  kind: "runtime-error" | "unhandled-rejection" | "page-performance";
  message: string;
  path: string;
  occurredAt: string;
  durationMs?: number;
};

const STORAGE_KEY = "mosaic-client-diagnostics-v1";
const MAX_EVENTS = 50;

function readEvents(): ClientDiagnostic[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value as ClientDiagnostic[] : [];
  } catch {
    return [];
  }
}

function sanitise(value: unknown) {
  return String(value ?? "Unknown client error")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted token]")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[redacted email]")
    .slice(0, 500);
}

function save(event: ClientDiagnostic) {
  try {
    const events = [...readEvents(), event].slice(-MAX_EVENTS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    // Diagnostics must never interrupt merchant workflows.
  }
}

export function captureClientError(kind: "runtime-error" | "unhandled-rejection", message: unknown) {
  save({
    id: crypto.randomUUID(),
    kind,
    message: sanitise(message),
    path: window.location.pathname,
    occurredAt: new Date().toISOString()
  });
}

export function installClientDiagnostics() {
  window.addEventListener("error", event => {
    captureClientError("runtime-error", event.message || "Unhandled browser error");
  });
  window.addEventListener("unhandledrejection", event => {
    captureClientError("unhandled-rejection", event.reason instanceof Error ? event.reason.message : event.reason);
  });

  const recordLoad = () => {
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!navigation) return;
    save({
      id: crypto.randomUUID(),
      kind: "page-performance",
      message: "Page load timing",
      path: window.location.pathname,
      occurredAt: new Date().toISOString(),
      durationMs: Math.round(navigation.loadEventEnd - navigation.startTime)
    });
  };

  if (document.readyState === "complete") recordLoad();
  else window.addEventListener("load", recordLoad, { once: true });
}

export function getClientDiagnostics() {
  return readEvents().reverse();
}

export function clearClientDiagnostics() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* Storage may be unavailable. */ }
}
