import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("application startup never clears merchant records", async () => {
  const source = await read("../src/main.tsx");
  assert.doesNotMatch(source, /\.clear\s*\(/);
  assert.doesNotMatch(source, /prepareFreshWorkspace/);
});

test("production app registers the service worker with update checks", async () => {
  const source = await read("../src/main.tsx");
  assert.match(source, /serviceWorker\.register\(["']\/sw\.js["']/);
  assert.match(source, /registration\.update\(\)/);
});

test("service worker uses network-first updates and an offline shell fallback", async () => {
  const source = await read("../public/sw.js");
  assert.match(source, /mosaic-shell-v3/);
  assert.match(source, /fetch\(request\)/);
  assert.match(source, /caches\.match\(["']\/index\.html["']\)/);
  assert.match(source, /caches\.match\(request\)/);
});

test("PWA manifest contains installable app metadata", async () => {
  const manifest = JSON.parse(await read("../public/manifest.webmanifest"));
  assert.equal(manifest.short_name, "MOSAIC");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.start_url);
  assert.ok(manifest.icons?.length);
});

test("CI runs platform smoke tests, typecheck and production build", async () => {
  const workflow = await read("../.github/workflows/ci.yml");
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run typecheck/);
  assert.match(workflow, /npm run build/);
});

test("notification centre covers core merchant alert categories and preferences", async () => {
  const source = await read("../src/Notifications.tsx");
  for (const category of ["stock", "customerPayments", "supplierPayments", "procurement", "sales", "expiry", "unusual", "approvals", "summaries"]) {
    assert.match(source, new RegExp(category));
  }
  assert.match(source, /mosaic-notification-preferences:/);
  assert.match(source, /Notification\.requestPermission/);
  assert.match(source, /Prepare WhatsApp reminder/);
  assert.match(source, /Scheduled email delivery/);
});

test("workspace exposes notifications without exposing internal diagnostics", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /section === "notifications"/);
  assert.doesNotMatch(app, /DiagnosticsPanel/);
  assert.match(app, /notifications: "Notifications and automation"/);
});

test("large workspace modules are lazy-loaded", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /lazy\(\(\) => import\("\.\/Reports"\)\)/);
  assert.match(app, /lazy\(\(\) => import\("\.\/Inventory"\)\)/);
  assert.match(app, /<Suspense fallback=\{pageFallback\}>/);
});

test("platform information is client-facing and excludes internal diagnostics and engineering limitations", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /label: "Platform information"/);
  const start = app.indexOf('{section === "status" && <div className="platform-status-page">');
  const end = app.indexOf('{section === "overview" &&', start);
  assert.ok(start >= 0 && end > start, "Platform information page section exists");
  const page = app.slice(start, end);
  assert.match(page, /MOSAIC means Merchant Operations, Sales, Analytics & Intelligence Core/);
  assert.match(page, /One connected view of your business/);
  assert.match(page, /Run daily operations/);
  assert.match(page, /Understand business performance/);
  assert.match(page, /Manage people and locations/);
  assert.match(page, /Keep your records together/);
  assert.match(page, /MADE FOR DIFFERENT BUSINESS MODELS/);
  assert.doesNotMatch(page, /CURRENT LIMITATIONS|DATABASE STATUS|LOCAL APPLICATION HEALTH|DiagnosticsPanel|central error monitoring|APM|still under development|not yet available/i);
});
