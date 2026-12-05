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

test("client diagnostics are local, bounded and redact common secrets", async () => {
  const source = await read("../src/lib/monitoring.ts");
  assert.match(source, /MAX_EVENTS = 50/);
  assert.match(source, /localStorage\.setItem/);
  assert.match(source, /redacted token/);
  assert.match(source, /redacted email/);
  assert.doesNotMatch(source, /fetch\s*\(/);
});

test("workspace exposes notification and diagnostics pages", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /section === "notifications"/);
  assert.match(app, /<DiagnosticsPanel\/>/);
  assert.match(app, /notifications: "Notifications and automation"/);
});

test("large workspace modules are lazy-loaded", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /lazy\(\(\) => import\("\.\/Reports"\)\)/);
  assert.match(app, /lazy\(\(\) => import\("\.\/Inventory"\)\)/);
  assert.match(app, /<Suspense fallback=\{pageFallback\}>/);
});

test("platform status distinguishes implemented foundations from external services", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /Progressive web app and automated checks/);
  assert.match(app, /Notifications and automation/);
  assert.match(app, /central error monitoring or APM/);
  const notifications = await read("../src/Notifications.tsx");
  assert.match(notifications, /Scheduled email delivery/);
});

test("browser alerts wait for initial business data before notifying", async () => {
  const source = await read("../src/Notifications.tsx");
  assert.match(source, /const dataReady =/);
  assert.match(source, /if \(!dataReady\) return/);
  assert.match(source, /new Notification\("MOSAIC · " \+ item.title/);
});

test("notification visibility respects the signed-in workspace role", async () => {
  const source = await read("../src/Notifications.tsx");
  assert.match(source, /role === "owner" \|\| role === "admin" \|\| role === "manager"/);
  assert.match(source, /canAccessCategory\(item\.category\)/);
  assert.match(source, /filter\(canAccessCategory\)/);
  assert.match(source, /canManageBusiness && preferences\.summaries/);
});


test("Stage 17 onboarding captures a broad business profile and validates structure counts", async () => {
  const auth = await read("../src/AuthGate.tsx");
  assert.match(auth, /STAGE 17 \/ BUSINESS CONFIGURATION/);
  for (const field of ["industry", "business_size", "employee_count", "branch_count", "shop_count", "warehouse_count", "operating_model", "country", "departments"]) {
    assert.match(auth, new RegExp(field));
  }
  assert.match(auth, /Number\.isInteger\(employees\)/);
  assert.match(auth, /Number\.isInteger\(branchTotal\)/);
});

test("Stage 17 provisioning creates real branch and warehouse records without creating staff accounts", async () => {
  const auth = await read("../src/AuthGate.tsx");
  assert.match(auth, /from\("business_branches"\)\.insert\(branchRows\)/);
  assert.match(auth, /from\("inventory_warehouses"\)\.insert\(warehouseRows\)/);
  assert.match(auth, /business_profile:profile/);
  assert.match(auth, /Employee count is saved as business information/);
  assert.doesNotMatch(auth, /auth\.admin\.createUser/);
});

test("Stage 17 business profile migration and settings editor are present", async () => {
  const migration = await read("../supabase/migrations/20261207100000_stage_17_business_onboarding.sql");
  const settings = await read("../src/BusinessAdministration.tsx");
  assert.match(migration, /add column if not exists business_profile jsonb/);
  assert.match(settings, /saveOnboardingProfile/);
  assert.match(settings, /Save business configuration/);
  assert.match(settings, /business_profile:next/);
  const inventory = await read("../src/Inventory.tsx");
  assert.match(inventory, /Automotive parts/);
  assert.match(inventory, /Shoes and footwear/);
  assert.match(inventory, /<label>Unit<select/);
});


test("platform information explains MOSAIC, its available capabilities and current limitations", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /label: "Platform information"/);
  assert.match(app, /MOSAIC means Merchant Operations, Sales, Analytics & Intelligence Core/);
  assert.match(app, /Intelligent business onboarding/);
  assert.match(app, /WHAT MOSAIC DOES/);
  assert.match(app, /CURRENT LIMITATIONS/);
  assert.match(app, /Sales and point of sale/);
  assert.match(app, /Customer and supplier management/);
  assert.match(app, /Financial management and business intelligence/);
  assert.match(app, /Team access and account security/);
  assert.match(app, /The Stage 17 business profile migration has been applied/);
  assert.doesNotMatch(app, /has not been applied to Supabase/);
});
