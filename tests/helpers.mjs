import { readFile } from "node:fs/promises";
import vm from "node:vm";

export async function loadScriptApi(path) {
  const source = await readFile(path, "utf8");
  const context = {
    module: { exports: {} },
    exports: {},
    Uint8Array,
    ArrayBuffer,
    BigInt,
    Number,
    Math,
    JSON,
    Date,
    String,
    Object,
    Error,
    decodeURIComponent
  };
  vm.runInNewContext(source, context, { filename: path });
  return context.module.exports;
}

export function memoryStore() {
  const data = new Map();
  return {
    data,
    read(key) { return data.has(key) ? data.get(key) : null; },
    write(value, key) {
      if (value === null || value === undefined) data.delete(key);
      else data.set(key, String(value));
      return true;
    }
  };
}

export function jsonFromScriptResponse(result) {
  return JSON.parse(result.response.body);
}
