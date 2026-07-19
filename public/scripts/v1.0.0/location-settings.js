(function () {
  "use strict";

  var STORE_KEY = "wloc.location.v1";
  var CAPABILITY_KEY = "wloc.capability.v1";

  function parseQuery(url) {
    var query = String(url || "").split("?")[1] || "";
    var hash = query.indexOf("#");
    if (hash >= 0) query = query.slice(0, hash);
    var values = {};
    var parts = query.split("&");
    for (var index = 0; index < parts.length; index += 1) {
      if (!parts[index]) continue;
      var separator = parts[index].indexOf("=");
      var rawKey = separator >= 0 ? parts[index].slice(0, separator) : parts[index];
      var rawValue = separator >= 0 ? parts[index].slice(separator + 1) : "";
      try {
        var key = decodeURIComponent(rawKey.replace(/\+/g, " "));
        if (values[key] === undefined) values[key] = decodeURIComponent(rawValue.replace(/\+/g, " "));
      } catch (_) {
        return {};
      }
    }
    return values;
  }

  function numberInRange(value, minimum, maximum) {
    var parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
  }

  function parseStored(raw) {
    if (!raw) return null;
    try {
      var value = JSON.parse(raw);
      var latitude = numberInRange(value.latitude, -90, 90);
      var longitude = numberInRange(value.longitude, -180, 180);
      var altitude = numberInRange(value.altitude, -12000, 100000);
      var horizontalAccuracy = numberInRange(value.horizontalAccuracy, 0, 100000);
      var verticalAccuracy = numberInRange(value.verticalAccuracy, 0, 100000);
      if (latitude === null || longitude === null || altitude === null || horizontalAccuracy === null || verticalAccuracy === null) return null;
      return {
        schemaVersion: 1,
        latitude: latitude,
        longitude: longitude,
        altitude: altitude,
        horizontalAccuracy: horizontalAccuracy,
        verticalAccuracy: verticalAccuracy,
        updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null
      };
    } catch (_) {
      return null;
    }
  }

  function response(data) {
    return {
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Expose-Headers": "X-WLOC-Local",
          "X-WLOC-Local": "1",
          "X-Content-Type-Options": "nosniff"
        },
        body: JSON.stringify(data)
      }
    };
  }

  function execute(url, store) {
    var query = parseQuery(url);
    var action = query.action || "query";

    if (action === "capability") {
      var nonce = String(query.nonce || "");
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(nonce)) return response({ success: false, local: true, error: "invalid_nonce" });
      var capabilitySaved = store.write(nonce, CAPABILITY_KEY);
      return response({ success: capabilitySaved === true, local: true, nonce: nonce });
    }

    if (action === "query") {
      var saved = parseStored(store.read(STORE_KEY));
      return response({ success: true, local: true, active: saved !== null, location: saved });
    }

    if (action === "clear" || action === "restore") {
      store.write(null, STORE_KEY);
      store.write(null, CAPABILITY_KEY);
      return response({ success: true, local: true, active: false });
    }

    if (action !== "save") return response({ success: false, local: true, error: "unsupported_action" });

    var proof = String(query.proof || "");
    var expected = store.read(CAPABILITY_KEY);
    store.write(null, CAPABILITY_KEY);
    if (!proof || proof !== expected) return response({ success: false, local: true, error: "capability_required" });

    var latitude = numberInRange(query.latitude, -90, 90);
    var longitude = numberInRange(query.longitude, -180, 180);
    var altitude = numberInRange(query.altitude, -12000, 100000);
    var horizontalAccuracy = numberInRange(query.horizontalAccuracy, 0, 100000);
    var verticalAccuracy = numberInRange(query.verticalAccuracy, 0, 100000);
    if (latitude === null || longitude === null || altitude === null || horizontalAccuracy === null || verticalAccuracy === null) {
      return response({ success: false, local: true, error: "invalid_coordinates" });
    }

    var location = {
      schemaVersion: 1,
      latitude: latitude,
      longitude: longitude,
      altitude: altitude,
      horizontalAccuracy: horizontalAccuracy,
      verticalAccuracy: verticalAccuracy,
      updatedAt: new Date().toISOString()
    };
    var written = store.write(JSON.stringify(location), STORE_KEY);
    return response({ success: written === true, local: true, active: written === true, location: written === true ? location : null });
  }

  var api = { STORE_KEY: STORE_KEY, CAPABILITY_KEY: CAPABILITY_KEY, parseQuery: parseQuery, parseStored: parseStored, execute: execute };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    try {
      $done(execute($request.url, $persistentStore));
    } catch (_) {
      $done(response({ success: false, local: true, error: "local_processing_failed" }));
    }
  }
}());
