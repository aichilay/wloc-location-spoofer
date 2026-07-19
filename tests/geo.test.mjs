import assert from "node:assert/strict";
import test from "node:test";
import { gcj02ToWgs84, parseCoordinateText, parseMapUrl } from "../public/assets/geo.js";

test("plain WGS84 coordinates parse locally", () => {
  assert.deepEqual(parseCoordinateText("1.3521, 103.8198"), {
    latitude: 1.3521, longitude: 103.8198, provider: "text", sourceSystem: "WGS84", outputSystem: "WGS84"
  });
});

test("Google Maps coordinates parse locally as WGS84", () => {
  const result = parseMapUrl("https://www.google.com/maps/@37.3349,-122.00902,15z");
  assert.equal(result.latitude, 37.3349);
  assert.equal(result.longitude, -122.00902);
  assert.equal(result.provider, "google");
});

test("Apple Maps coordinates in mainland China are converted from GCJ-02", () => {
  const result = parseMapUrl("https://maps.apple.com/?ll=31.2304,121.4737");
  assert.equal(result.provider, "apple");
  assert.equal(result.sourceSystem, "GCJ-02");
  assert.notEqual(result.longitude, 121.4737);
});

test("GCJ-02 conversion leaves overseas coordinates unchanged", () => {
  assert.deepEqual(gcj02ToWgs84(1.3521, 103.8198), { latitude: 1.3521, longitude: 103.8198 });
});
