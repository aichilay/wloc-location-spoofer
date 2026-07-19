import { identifyProvider, parseMapUrl } from "../public/assets/geo.js";

const VERSION = "1.0.0";
const MAX_INPUT_BYTES = 4096;
const MAX_UPSTREAM_BYTES = 16384;
const MAX_REDIRECTS = 6;
const ALLOWED_MAP_HOSTS = new Set([
  "maps.apple.com",
  "maps.app.goo.gl",
  "goo.gl",
  "google.com",
  "www.google.com",
  "maps.google.com",
  "amap.com",
  "www.amap.com",
  "uri.amap.com",
  "surl.amap.com",
  "ditu.amap.com",
  "j.map.baidu.com",
  "map.baidu.com",
  "maps.baidu.com"
]);

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function isFiniteCoordinate(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

async function readJsonRequest(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_INPUT_BYTES) throw new Error("input_too_large");
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_INPUT_BYTES) {
      await reader.cancel();
      throw new Error("input_too_large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body));
}

async function readJsonResponse(response) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_UPSTREAM_BYTES) throw new Error("upstream_too_large");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("upstream_empty");
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_UPSTREAM_BYTES) {
      await reader.cancel();
      throw new Error("upstream_too_large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body));
}

function checkedMapUrl(value) {
  const url = new URL(String(value));
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw new Error("unsupported_url");
  if (!ALLOWED_MAP_HOSTS.has(url.hostname.toLowerCase())) throw new Error("unsupported_host");
  return url;
}

async function discardBody(response) {
  if (response.body) await response.body.cancel();
}

async function followMapRedirects(input) {
  let current = checkedMapUrl(input);
  for (let count = 0; count <= MAX_REDIRECTS; count += 1) {
    const local = parseMapUrl(current.href);
    if (local) return local;
    if (count === MAX_REDIRECTS) throw new Error("too_many_redirects");
    const response = await fetch(current.href, {
      method: "GET",
      redirect: "manual",
      headers: { Accept: "text/html,application/xhtml+xml" }
    });
    const location = response.headers.get("location");
    await discardBody(response);
    if (response.status < 300 || response.status > 399 || !location) throw new Error("coordinates_not_found");
    current = checkedMapUrl(new URL(location, current).href);
  }
  throw new Error("coordinates_not_found");
}

async function handleParse(request) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const data = await readJsonRequest(request);
    if (typeof data.url !== "string" || data.url.length > MAX_INPUT_BYTES) return json({ error: "invalid_url" }, 400);
    const parsed = parseMapUrl(data.url) || await followMapRedirects(data.url);
    return json(parsed);
  } catch (error) {
    const code = error instanceof SyntaxError ? "invalid_json" : "parse_failed";
    return json({ error: code }, 400);
  }
}

async function handleElevation(request) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const data = await readJsonRequest(request);
    const latitude = Number(data.latitude);
    const longitude = Number(data.longitude);
    if (!isFiniteCoordinate(latitude, longitude)) return json({ error: "invalid_coordinates" }, 400);
    const upstream = new URL("https://api.open-meteo.com/v1/elevation");
    upstream.searchParams.set("latitude", String(latitude));
    upstream.searchParams.set("longitude", String(longitude));
    const response = await fetch(upstream.href, {
      headers: { Accept: "application/json" },
      redirect: "error"
    });
    if (!response.ok) {
      await discardBody(response);
      return json({ error: "elevation_unavailable" }, 502);
    }
    const body = await readJsonResponse(response);
    const elevation = Array.isArray(body.elevation) ? Number(body.elevation[0]) : Number.NaN;
    if (!Number.isFinite(elevation)) return json({ error: "elevation_unavailable" }, 502);
    return json({ elevation });
  } catch {
    return json({ error: "elevation_unavailable" }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return json({ status: "ok", version: VERSION });
    if (url.pathname === "/api/parse") return handleParse(request);
    if (url.pathname === "/api/elevation") return handleElevation(request);
    if (url.pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    return env.ASSETS.fetch(request);
  }
};

export const internals = { ALLOWED_MAP_HOSTS, checkedMapUrl, followMapRedirects, identifyProvider, readJsonRequest };
