(function () {
  "use strict";

  var STORE_KEY = "wloc.location.v1";
  var MAX_BODY_BYTES = 2097152;
  var PREFIX = bytes([0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00]);
  var MARKER = bytes([0x00, 0x00, 0x00, 0x01, 0x00, 0x00]);
  var LOCATION_FIELDS = { 1: true, 2: true, 3: true, 5: true, 6: true };
  var CELL_FIELDS = { 22: true, 24: true };

  function bytes(values) {
    return new Uint8Array(values);
  }

  function concatenate(parts) {
    var total = 0;
    var index;
    for (index = 0; index < parts.length; index += 1) total += parts[index].length;
    var output = new Uint8Array(total);
    var offset = 0;
    for (index = 0; index < parts.length; index += 1) {
      output.set(parts[index], offset);
      offset += parts[index].length;
    }
    return output;
  }

  function bodyBytes(value) {
    if (value === null || value === undefined) return null;
    if (value instanceof Uint8Array) return value;
    if (typeof ArrayBuffer !== "undefined" && value instanceof ArrayBuffer) return new Uint8Array(value);
    if (typeof value === "string") {
      var converted = new Uint8Array(value.length);
      for (var index = 0; index < value.length; index += 1) converted[index] = value.charCodeAt(index) & 0xff;
      return converted;
    }
    if (typeof value.length === "number") return new Uint8Array(value);
    return null;
  }

  function read16(input, offset) {
    if (offset + 2 > input.length) throw new Error("short_uint16");
    return (input[offset] << 8) | input[offset + 1];
  }

  function read32(input, offset) {
    if (offset + 4 > input.length) throw new Error("short_uint32");
    return ((input[offset] * 0x1000000) + (input[offset + 1] << 16) + (input[offset + 2] << 8) + input[offset + 3]) >>> 0;
  }

  function write16(value) {
    if (value < 0 || value > 0xffff) throw new Error("uint16_range");
    return bytes([(value >>> 8) & 0xff, value & 0xff]);
  }

  function write32(value) {
    return bytes([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
  }

  function encodeUnsigned(value) {
    var remaining = typeof value === "bigint" ? value : BigInt(value);
    if (remaining < 0n) throw new Error("negative_unsigned");
    var output = [];
    while (remaining >= 128n) {
      output.push(Number((remaining & 127n) | 128n));
      remaining >>= 7n;
    }
    output.push(Number(remaining));
    return bytes(output);
  }

  function encodeSigned(value) {
    var signed = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
    return encodeUnsigned(signed < 0n ? BigInt.asUintN(64, signed) : signed);
  }

  function decodeVarint(input, offset) {
    var value = 0n;
    var shift = 0n;
    var cursor = offset;
    while (cursor < input.length) {
      var current = input[cursor];
      cursor += 1;
      value |= BigInt(current & 127) << shift;
      if ((current & 128) === 0) return { value: value, offset: cursor };
      shift += 7n;
      if (shift > 70n) throw new Error("varint_too_long");
    }
    throw new Error("unterminated_varint");
  }

  function key(fieldNumber, wireType) {
    return encodeUnsigned((BigInt(fieldNumber) << 3n) | BigInt(wireType));
  }

  function varintField(fieldNumber, value) {
    return concatenate([key(fieldNumber, 0), encodeSigned(value)]);
  }

  function messageField(fieldNumber, payload) {
    return concatenate([key(fieldNumber, 2), encodeUnsigned(payload.length), payload]);
  }

  function parseFields(input) {
    var fields = [];
    var offset = 0;
    while (offset < input.length) {
      var start = offset;
      var fieldKey = decodeVarint(input, offset);
      offset = fieldKey.offset;
      var fieldNumber = Number(fieldKey.value >> 3n);
      var wireType = Number(fieldKey.value & 7n);
      if (fieldNumber < 1) throw new Error("invalid_field");
      var valueStart = offset;
      var end;
      if (wireType === 0) {
        end = decodeVarint(input, offset).offset;
      } else if (wireType === 1) {
        end = offset + 8;
      } else if (wireType === 2) {
        var length = decodeVarint(input, offset);
        if (length.value > BigInt(input.length)) throw new Error("length_range");
        valueStart = length.offset;
        end = valueStart + Number(length.value);
      } else if (wireType === 5) {
        end = offset + 4;
      } else {
        throw new Error("unsupported_wire_type");
      }
      if (end > input.length) throw new Error("field_out_of_range");
      fields.push({
        fieldNumber: fieldNumber,
        wireType: wireType,
        raw: input.slice(start, end),
        value: input.slice(valueStart, end)
      });
      offset = end;
    }
    return fields;
  }

  function coordinateInteger(value) {
    return Math.round(value * 100000000);
  }

  function patchLocation(payload, location) {
    var original = payload.length ? parseFields(payload) : [];
    var output = [];
    for (var index = 0; index < original.length; index += 1) {
      if (!LOCATION_FIELDS[original[index].fieldNumber]) output.push(original[index].raw);
    }
    output.push(varintField(1, coordinateInteger(location.latitude)));
    output.push(varintField(2, coordinateInteger(location.longitude)));
    output.push(varintField(3, Math.trunc(location.horizontalAccuracy)));
    output.push(varintField(5, Math.trunc(location.altitude)));
    output.push(varintField(6, Math.trunc(location.verticalAccuracy)));
    return concatenate(output);
  }

  function patchNested(payload, locationField, location) {
    var original = parseFields(payload);
    var output = [];
    var found = false;
    for (var index = 0; index < original.length; index += 1) {
      var field = original[index];
      if (field.fieldNumber === locationField && field.wireType === 2) {
        output.push(messageField(locationField, patchLocation(field.value, location)));
        found = true;
      } else {
        output.push(field.raw);
      }
    }
    if (!found) output.push(messageField(locationField, patchLocation(bytes([]), location)));
    return concatenate(output);
  }

  function patchPayload(payload, location) {
    var original = parseFields(payload);
    if (original.length === 0) throw new Error("empty_payload");
    var output = [];
    var changed = 0;
    for (var index = 0; index < original.length; index += 1) {
      var field = original[index];
      if (field.fieldNumber === 2 && field.wireType === 2) {
        output.push(messageField(2, patchNested(field.value, 2, location)));
        changed += 1;
      } else if (CELL_FIELDS[field.fieldNumber] && field.wireType === 2) {
        output.push(messageField(field.fieldNumber, patchNested(field.value, 5, location)));
        changed += 1;
      } else {
        output.push(field.raw);
      }
    }
    if (changed === 0) throw new Error("no_location_records");
    return { payload: concatenate(output), changed: changed };
  }

  function readText(input, state) {
    var length = read16(input, state.offset);
    state.offset += 2;
    if (state.offset + length > input.length) throw new Error("text_out_of_range");
    var output = "";
    for (var index = 0; index < length; index += 1) output += String.fromCharCode(input[state.offset + index]);
    state.offset += length;
    return output;
  }

  function writeText(value) {
    var output = new Uint8Array(value.length);
    for (var index = 0; index < value.length; index += 1) output[index] = value.charCodeAt(index) & 0x7f;
    return concatenate([write16(output.length), output]);
  }

  function parseEnvelope(input) {
    var state = { offset: 0 };
    var version = read16(input, state.offset);
    state.offset += 2;
    var locale = readText(input, state);
    var application = readText(input, state);
    var operatingSystem = readText(input, state);
    var operation = read32(input, state.offset);
    state.offset += 4;
    var length = read32(input, state.offset);
    state.offset += 4;
    if (length < 1 || state.offset + length > input.length) throw new Error("envelope_length");
    return {
      version: version,
      locale: locale,
      application: application,
      operatingSystem: operatingSystem,
      operation: operation,
      payload: input.slice(state.offset, state.offset + length),
      suffix: input.slice(state.offset + length)
    };
  }

  function serializeEnvelope(envelope, payload) {
    return concatenate([
      write16(envelope.version),
      writeText(envelope.locale),
      writeText(envelope.application),
      writeText(envelope.operatingSystem),
      write32(envelope.operation),
      write32(payload.length),
      payload,
      envelope.suffix
    ]);
  }

  function beginsWith(input, prefix) {
    if (input.length < prefix.length) return false;
    for (var index = 0; index < prefix.length; index += 1) if (input[index] !== prefix[index]) return false;
    return true;
  }

  function findMarker(input) {
    for (var offset = 0; offset <= input.length - MARKER.length; offset += 1) {
      var found = true;
      for (var index = 0; index < MARKER.length; index += 1) {
        if (input[offset + index] !== MARKER[index]) {
          found = false;
          break;
        }
      }
      if (found) return offset;
    }
    return -1;
  }

  function fieldsAreValid(payload) {
    try {
      return parseFields(payload).length > 0;
    } catch (_) {
      return false;
    }
  }

  function extract(input) {
    if (input.length < 2 || input.length > MAX_BODY_BYTES) throw new Error("body_size");

    if (input.length >= 10 && input[0] === 0 && input[1] === 1 && input[6] === 0 && input[7] === 0) {
      var prefixedLength = read16(input, 8);
      if (prefixedLength > 0 && 10 + prefixedLength <= input.length) {
        var prefixedPayload = input.slice(10, 10 + prefixedLength);
        if (fieldsAreValid(prefixedPayload)) {
          return { kind: "prefixed", prefix: input.slice(0, 8), payload: prefixedPayload, suffix: input.slice(10 + prefixedLength) };
        }
      }
    }

    try {
      var envelope = parseEnvelope(input);
      if (fieldsAreValid(envelope.payload)) return { kind: "envelope", envelope: envelope, payload: envelope.payload };
    } catch (_) {}

    var markerOffset = findMarker(input);
    if (markerOffset >= 0 && markerOffset + MARKER.length + 2 <= input.length) {
      var lengthOffset = markerOffset + MARKER.length;
      var markerLength = read16(input, lengthOffset);
      var payloadOffset = lengthOffset + 2;
      if (markerLength > 0 && payloadOffset + markerLength <= input.length) {
        var markerPayload = input.slice(payloadOffset, payloadOffset + markerLength);
        if (fieldsAreValid(markerPayload)) {
          return {
            kind: "marker",
            prefix: input.slice(0, markerOffset),
            payload: markerPayload,
            suffix: input.slice(payloadOffset + markerLength)
          };
        }
      }
    }

    if (fieldsAreValid(input)) return { kind: "bare", payload: input };
    throw new Error("unknown_format");
  }

  function rewrite(input, location) {
    var extracted = extract(input);
    var patched = patchPayload(extracted.payload, location);
    var output;
    if (extracted.kind === "envelope") {
      output = serializeEnvelope(extracted.envelope, patched.payload);
    } else if (extracted.kind === "marker") {
      output = concatenate([extracted.prefix, MARKER, write16(patched.payload.length), patched.payload, extracted.suffix]);
    } else if (extracted.kind === "prefixed") {
      output = concatenate([extracted.prefix, write16(patched.payload.length), patched.payload, extracted.suffix]);
    } else {
      output = patched.payload;
    }
    return { body: output, changed: patched.changed, kind: extracted.kind };
  }

  function validNumber(value, minimum, maximum) {
    var number = Number(value);
    return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
  }

  function parseLocation(raw) {
    if (!raw) return null;
    try {
      var stored = JSON.parse(raw);
      var latitude = validNumber(stored.latitude, -90, 90);
      var longitude = validNumber(stored.longitude, -180, 180);
      var altitude = validNumber(stored.altitude, -12000, 100000);
      var horizontalAccuracy = validNumber(stored.horizontalAccuracy, 0, 100000);
      var verticalAccuracy = validNumber(stored.verticalAccuracy, 0, 100000);
      if (latitude === null || longitude === null || altitude === null || horizontalAccuracy === null || verticalAccuracy === null) return null;
      return {
        latitude: latitude,
        longitude: longitude,
        altitude: altitude,
        horizontalAccuracy: horizontalAccuracy,
        verticalAccuracy: verticalAccuracy
      };
    } catch (_) {
      return null;
    }
  }

  function responseHeaders(original, length) {
    var output = {};
    original = original || {};
    for (var name in original) {
      if (!Object.prototype.hasOwnProperty.call(original, name)) continue;
      var lower = name.toLowerCase();
      if (lower !== "content-length" && lower !== "content-encoding" && lower !== "transfer-encoding") output[name] = original[name];
    }
    output["Content-Type"] = "application/octet-stream";
    output["Content-Length"] = String(length);
    return output;
  }

  function run(store, source, done) {
    try {
      var location = parseLocation(store.read(STORE_KEY));
      if (!location) {
        done({});
        return;
      }
      var original = bodyBytes(source && (source.bodyBytes !== undefined ? source.bodyBytes : source.body));
      if (!original) {
        done({});
        return;
      }
      var result = rewrite(original, location);
      done({ body: result.body, headers: responseHeaders(source.headers, result.body.length) });
    } catch (_) {
      done({});
    }
  }

  var api = {
    STORE_KEY: STORE_KEY,
    PREFIX: PREFIX,
    MARKER: MARKER,
    bodyBytes: bodyBytes,
    concatenate: concatenate,
    encodeUnsigned: encodeUnsigned,
    decodeVarint: decodeVarint,
    varintField: varintField,
    messageField: messageField,
    parseFields: parseFields,
    patchLocation: patchLocation,
    patchPayload: patchPayload,
    extract: extract,
    rewrite: rewrite,
    parseLocation: parseLocation,
    run: run
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    run($persistentStore, $response, $done);
  }
}());
