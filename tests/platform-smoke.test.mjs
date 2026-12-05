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
