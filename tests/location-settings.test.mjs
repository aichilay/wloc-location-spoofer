import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { jsonFromScriptResponse, loadScriptApi, memoryStore } from "./helpers.mjs";

const path = fileURLToPath(new URL("../public/scripts/v1.0.0/location-settings.js", import.meta.url));
const settings = await loadScriptApi(path);

function run(store, parameters) {
  const query = new URLSearchParams(parameters);
  return jsonFromScriptResponse(settings.execute(`https://gs-loc.apple.com/wloc-settings/v1?${query}`, store));
}

test("settings require an on-device capability handshake before saving", () => {
  const store = memoryStore();
  const rejected = run(store, { action: "save", proof: "missing", latitude: 1, longitude: 2, altitude: 3, horizontalAccuracy: 4, verticalAccuracy: 5 });
  assert.equal(rejected.success, false);
  assert.equal(store.read(settings.STORE_KEY), null);
});

test("save, query, switch, and clear remain in local persistent storage", () => {
  const store = memoryStore();
  const firstProof = "a".repeat(24);
  const capability = run(store, { action: "capability", nonce: firstProof });
  assert.deepEqual({ success: capability.success, local: capability.local, nonce: capability.nonce }, { success: true, local: true, nonce: firstProof });

  const first = run(store, { action: "save", proof: firstProof, latitude: 1.3521, longitude: 103.8198, altitude: 15, horizontalAccuracy: 25, verticalAccuracy: 50 });
  assert.equal(first.success, true);
  assert.equal(first.location.latitude, 1.3521);

  const queried = run(store, { action: "query" });
  assert.equal(queried.active, true);
  assert.equal(queried.location.longitude, 103.8198);

  const secondProof = "b".repeat(24);
  run(store, { action: "capability", nonce: secondProof });
  const switched = run(store, { action: "save", proof: secondProof, latitude: 0, longitude: 0, altitude: 0, horizontalAccuracy: 10, verticalAccuracy: 20 });
  assert.equal(switched.success, true);
  assert.equal(run(store, { action: "query" }).location.latitude, 0);

  const cleared = run(store, { action: "clear" });
  assert.equal(cleared.active, false);
  assert.equal(run(store, { action: "query" }).active, false);
});

test("invalid values are rejected without overwriting the current location", () => {
  const store = memoryStore();
  const proof = "c".repeat(24);
  run(store, { action: "capability", nonce: proof });
  const invalid = run(store, { action: "save", proof, latitude: 91, longitude: 0, altitude: 0, horizontalAccuracy: 1, verticalAccuracy: 1 });
  assert.equal(invalid.success, false);
  assert.equal(store.read(settings.STORE_KEY), null);
});
