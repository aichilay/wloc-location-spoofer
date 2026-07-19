import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadScriptApi, memoryStore } from "./helpers.mjs";

const path = fileURLToPath(new URL("../public/scripts/v1.0.0/location-spoofer.js", import.meta.url));
const spoofer = await loadScriptApi(path);

function textBytes(value) {
  return new TextEncoder().encode(value);
}

function locationPayload(latitude, longitude) {
  return spoofer.concatenate([
    spoofer.varintField(1, Math.trunc(latitude * 1e8)),
    spoofer.varintField(2, Math.trunc(longitude * 1e8)),
    spoofer.varintField(3, 99),
    spoofer.varintField(5, 300),
    spoofer.varintField(6, 500),
    spoofer.varintField(7, 42)
  ]);
}

function fixture() {
  const location = locationPayload(10, 20);
  const wifi = spoofer.concatenate([spoofer.messageField(1, textBytes("aa:bb:cc:dd:ee:ff")), spoofer.messageField(2, location)]);
  const cell = spoofer.concatenate([spoofer.varintField(1, 460), spoofer.varintField(2, 1), spoofer.messageField(5, location)]);
  const root = spoofer.concatenate([spoofer.messageField(2, wifi), spoofer.varintField(3, 1), spoofer.messageField(22, cell)]);
  const length = new Uint8Array([(root.length >>> 8) & 0xff, root.length & 0xff]);
  return spoofer.concatenate([spoofer.PREFIX, length, root]);
}

function signed(field) {
  return Number(BigInt.asIntN(64, spoofer.decodeVarint(field.value, 0).value));
}

function firstLocation(rewritten) {
  const root = spoofer.parseFields(spoofer.extract(rewritten).payload);
  const wifi = root.find((field) => field.fieldNumber === 2);
  const nested = spoofer.parseFields(wifi.value);
  return spoofer.parseFields(nested.find((field) => field.fieldNumber === 2).value);
}

function stored(latitude, longitude) {
  return JSON.stringify({ latitude, longitude, altitude: 88, horizontalAccuracy: 12, verticalAccuracy: 34 });
}

test("no saved coordinates passes the original response through unchanged", () => {
  const store = memoryStore();
  let result;
  spoofer.run(store, { body: fixture(), headers: { "Content-Type": "application/octet-stream" } }, (value) => { result = value; });
  assert.equal(Object.keys(result).length, 0);
});

test("saved coordinates patch Wi-Fi and cell records while preserving unrelated fields", () => {
  const input = fixture();
  const rewritten = spoofer.rewrite(input, { latitude: 1.23456789, longitude: -2.34567891, altitude: 88, horizontalAccuracy: 12, verticalAccuracy: 34 });
  assert.equal(rewritten.changed, 2);
  assert.equal(rewritten.kind, "prefixed");
  const fields = firstLocation(rewritten.body);
  assert.equal(signed(fields.find((field) => field.fieldNumber === 1)), 123456789);
  assert.equal(signed(fields.find((field) => field.fieldNumber === 2)), -234567891);
  assert.equal(signed(fields.find((field) => field.fieldNumber === 3)), 12);
  assert.equal(signed(fields.find((field) => field.fieldNumber === 5)), 88);
  assert.equal(signed(fields.find((field) => field.fieldNumber === 6)), 34);
  assert.equal(signed(fields.find((field) => field.fieldNumber === 7)), 42);
});

test("switching stored coordinates changes the next response without Worker availability", () => {
  const store = memoryStore();
  store.write(stored(3, 4), spoofer.STORE_KEY);
  let first;
  spoofer.run(store, { bodyBytes: fixture(), headers: {} }, (value) => { first = value; });
  assert.equal(signed(firstLocation(first.body).find((field) => field.fieldNumber === 1)), 300000000);

  store.write(stored(-5, 6), spoofer.STORE_KEY);
  let second;
  spoofer.run(store, { bodyBytes: fixture(), headers: {} }, (value) => { second = value; });
  assert.equal(signed(firstLocation(second.body).find((field) => field.fieldNumber === 1)), -500000000);
});

test("clearing coordinates restores pass-through mode", () => {
  const store = memoryStore();
  store.write(stored(3, 4), spoofer.STORE_KEY);
  store.write(null, spoofer.STORE_KEY);
  let result;
  spoofer.run(store, { body: fixture(), headers: {} }, (value) => { result = value; });
  assert.equal(Object.keys(result).length, 0);
});

test("malformed responses fail open", () => {
  const store = memoryStore();
  store.write(stored(3, 4), spoofer.STORE_KEY);
  let result;
  spoofer.run(store, { body: new Uint8Array([1, 2, 3]), headers: {} }, (value) => { result = value; });
  assert.equal(Object.keys(result).length, 0);
});
