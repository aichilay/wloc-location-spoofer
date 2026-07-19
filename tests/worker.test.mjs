import assert from "node:assert/strict";
import test from "node:test";
import worker from "../src/worker.js";

const env = { ASSETS: { fetch: () => new Response("asset", { status: 200 }) } };

test("health response is minimal and versioned", async () => {
  const response = await worker.fetch(new Request("https://example.test/health"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok", version: "1.0.0" });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("static requests are delegated to the assets binding", async () => {
  const response = await worker.fetch(new Request("https://example.test/"), env);
  assert.equal(await response.text(), "asset");
});

test("elevation proxies a bounded request to Open-Meteo", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  let requested;
  globalThis.fetch = async (url) => {
    requested = new URL(url);
    return new Response(JSON.stringify({ elevation: [123] }), { headers: { "Content-Type": "application/json" } });
  };
  const request = new Request("https://example.test/api/elevation", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ latitude: 1.2, longitude: 3.4 })
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { elevation: 123 });
  assert.equal(requested.hostname, "api.open-meteo.com");
  assert.equal(requested.searchParams.get("latitude"), "1.2");
});

test("short-link parsing follows only allowlisted HTTPS redirects", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response(null, {
    status: 302,
    headers: { Location: "https://www.google.com/maps/@37.3349,-122.00902,15z" }
  });
  const request = new Request("https://example.test/api/parse", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://maps.app.goo.gl/example" })
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.latitude, 37.3349);
  assert.equal(data.provider, "google");
});

test("parse API rejects non-allowlisted hosts without an outbound request", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response(); };
  const request = new Request("https://example.test/api/parse", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://127.0.0.1/private" })
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 400);
  assert.equal(called, false);
});
