import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const failures = [];
const checks = [];

function pass(name, condition, detail) {
  checks.push({ name, condition, detail });
  if (!condition) failures.push(`${name}: ${detail}`);
}

async function read(relative) {
  return readFile(path.join(root, relative), "utf8");
}

async function walk(directory) {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (["node_modules", ".git", ".wrangler"].includes(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) output.push(...await walk(full));
    else output.push(full);
  }
  return output;
}

const corePaths = [
  "public/scripts/v1.0.0/location-spoofer.js",
  "public/scripts/v1.0.0/location-settings.js"
];
const core = (await Promise.all(corePaths.map(read))).join("\n");
const forbiddenCore = [
  ["network request API", /\bfetch\s*\(|XMLHttpRequest|\$httpClient|sendBeacon|WebSocket/],
  ["dynamic execution", /\beval\s*\(|new\s+Function\b|\bimport\s*\(/],
  ["remote URL", /https?:\/\//],
  ["analytics or telemetry", /analytics|telemetry|tracking/i],
  ["runtime logging", /console\s*\./]
];
for (const [label, pattern] of forbiddenCore) pass(`Core scripts contain no ${label}`, !pattern.test(core), String(pattern));

const runtimeFiles = (await walk(root)).filter((file) => /\.(?:js|html|css|jsonc|module|sgmodule|webmanifest)$/.test(file));
const runtime = (await Promise.all(runtimeFiles.map((file) => readFile(file, "utf8")))).join("\n");
pass("No CyberHandyman runtime dependency", !/cyberhandyman\.workers\.dev/i.test(runtime), "forbidden host found");
pass("No Yu9191 runtime dependency", !/raw\.githubusercontent\.com\/Yu9191|Yu9191.*workers\.dev/i.test(runtime), "forbidden host found");
pass("No third-party CDN", !/unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com/i.test(runtime), "CDN host found");
pass("No analytics runtime", !/google-analytics\.com|googletagmanager\.com|cloudflareinsights\.com|posthog|segment\.com/i.test(runtime), "analytics endpoint found");

const config = await read("wrangler.jsonc");
pass("Worker observability is disabled", /"observability"\s*:\s*\{\s*"enabled"\s*:\s*false/s.test(config), "observability.enabled is not false");
pass("Wrangler usage metrics are disabled", /"send_metrics"\s*:\s*false/.test(config), "send_metrics is not false");
pass("Wrangler dependency instrumentation is disabled", /"dependencies_instrumentation"\s*:\s*\{\s*"enabled"\s*:\s*false/s.test(config), "dependency instrumentation is not false");
pass("No persistent Cloudflare data binding", !/kv_namespaces|d1_databases|r2_buckets|durable_objects|analytics_engine_datasets/i.test(config), "storage binding found");

for (const modulePath of ["public/modules/shadowrocket.module", "public/modules/surge.sgmodule"]) {
  const moduleText = await read(modulePath);
  const hostnameLine = moduleText.match(/^hostname\s*=.*$/m)?.[0] || "";
  pass(`${modulePath} has only two MITM hosts`, hostnameLine === "hostname = %APPEND% gs-loc.apple.com, gs-loc-cn.apple.com", hostnameLine);
  pass(`${modulePath} has no wildcard MITM`, !/hostname\s*=.*\*/.test(moduleText), "wildcard hostname found");
  pass(`${modulePath} pins the immutable script version`, /\/scripts\/v1\.0\.0\/location-spoofer\.js/.test(moduleText) && !/\/latest\//.test(moduleText), "version pin missing");
  pass(`${modulePath} precisely matches WLOC`, /\\\/clls\\\/wloc/.test(moduleText), "WLOC path missing");
  pass(`${modulePath} precisely matches local settings`, /\\\/wloc-settings\\\/v1/.test(moduleText), "settings path missing");
}

const headers = await read("public/_headers");
pass("Immutable cache policy exists", /\/scripts\/v1\.0\.0\/\*[\s\S]*max-age=31536000, immutable/.test(headers), "immutable cache header missing");
const index = await read("public/index.html");
pass("Frontend scripts are self-hosted", !/<script[^>]+src=["']https?:\/\//i.test(index), "external script tag found");
const app = await read("public/assets/app.js");
pass("Geolocation is not called during module initialization", /currentLocation\.addEventListener\("click", requestCurrentLocation\)/.test(app) && !/initialize\(\)[\s\S]*getCurrentPosition/.test(app), "geolocation click gate missing");
pass("Favorites use browser localStorage", /localStorage\.setItem\(FAVORITES_KEY/.test(app), "favorite storage missing");

for (const check of checks) process.stdout.write(`${check.condition ? "PASS" : "FAIL"}  ${check.name}\n`);
if (failures.length) {
  process.stderr.write(`\nSecurity audit failed (${failures.length}):\n${failures.map((failure) => `- ${failure}`).join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`\nSecurity audit passed (${checks.length} checks).\n`);
}
