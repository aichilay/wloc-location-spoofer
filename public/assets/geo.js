const PI = Math.PI;
const AXIS = 6378245.0;
const ECCENTRICITY_SQUARED = 0.00669342162296594323;

export function outOfChina(latitude, longitude) {
  // The commonly copied 0.8293° southern bound incorrectly includes Singapore
  // and much of Southeast Asia. GCJ-02 applies to mainland China; Hainan's
  // southern edge is above 18°N.
  return longitude < 72.004 || longitude > 137.8347 || latitude < 18 || latitude > 55.8271;
}

function transformLatitude(x, y) {
  let result = -100 + (2 * x) + (3 * y) + (0.2 * y * y) + (0.1 * x * y) + (0.2 * Math.sqrt(Math.abs(x)));
  result += ((20 * Math.sin(6 * x * PI)) + (20 * Math.sin(2 * x * PI))) * 2 / 3;
  result += ((20 * Math.sin(y * PI)) + (40 * Math.sin(y / 3 * PI))) * 2 / 3;
  result += ((160 * Math.sin(y / 12 * PI)) + (320 * Math.sin(y * PI / 30))) * 2 / 3;
  return result;
}

function transformLongitude(x, y) {
  let result = 300 + x + (2 * y) + (0.1 * x * x) + (0.1 * x * y) + (0.1 * Math.sqrt(Math.abs(x)));
  result += ((20 * Math.sin(6 * x * PI)) + (20 * Math.sin(2 * x * PI))) * 2 / 3;
  result += ((20 * Math.sin(x * PI)) + (40 * Math.sin(x / 3 * PI))) * 2 / 3;
  result += ((150 * Math.sin(x / 12 * PI)) + (300 * Math.sin(x / 30 * PI))) * 2 / 3;
  return result;
}

function wgs84ToGcj02(latitude, longitude) {
  if (outOfChina(latitude, longitude)) return { latitude, longitude };
  let dLat = transformLatitude(longitude - 105, latitude - 35);
  let dLng = transformLongitude(longitude - 105, latitude - 35);
  const radLat = latitude / 180 * PI;
  let magic = Math.sin(radLat);
  magic = 1 - (ECCENTRICITY_SQUARED * magic * magic);
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180) / (((AXIS * (1 - ECCENTRICITY_SQUARED)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180) / ((AXIS / sqrtMagic) * Math.cos(radLat) * PI);
  return { latitude: latitude + dLat, longitude: longitude + dLng };
}

export function gcj02ToWgs84(latitude, longitude) {
  if (outOfChina(latitude, longitude)) return { latitude, longitude };
  let wgsLat = latitude;
  let wgsLng = longitude;
  for (let index = 0; index < 4; index += 1) {
    const gcj = wgs84ToGcj02(wgsLat, wgsLng);
    wgsLat -= gcj.latitude - latitude;
    wgsLng -= gcj.longitude - longitude;
  }
  return { latitude: wgsLat, longitude: wgsLng };
}

export function bd09ToGcj02(latitude, longitude) {
  const x = longitude - 0.0065;
  const y = latitude - 0.006;
  const z = Math.sqrt((x * x) + (y * y)) - (0.00002 * Math.sin(y * PI * 3000 / 180));
  const theta = Math.atan2(y, x) - (0.000003 * Math.cos(x * PI * 3000 / 180));
  return { latitude: z * Math.sin(theta), longitude: z * Math.cos(theta) };
}

function validCoordinate(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

function result(latitude, longitude, provider, sourceSystem = "WGS84") {
  if (!validCoordinate(latitude, longitude)) return null;
  let converted = { latitude, longitude };
  let convertedFrom = sourceSystem;
  if (sourceSystem === "GCJ-02") converted = gcj02ToWgs84(latitude, longitude);
  if (sourceSystem === "BD-09") {
    const gcj = bd09ToGcj02(latitude, longitude);
    converted = gcj02ToWgs84(gcj.latitude, gcj.longitude);
  }
  return {
    latitude: Number(converted.latitude.toFixed(8)),
    longitude: Number(converted.longitude.toFixed(8)),
    provider,
    sourceSystem: convertedFrom,
    outputSystem: "WGS84"
  };
}

function pair(text, order = "latlng") {
  if (!text) return null;
  const match = String(text).match(/(-?\d{1,3}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match) return null;
  const first = Number(match[1]);
  const second = Number(match[2]);
  return order === "lnglat" ? { latitude: second, longitude: first } : { latitude: first, longitude: second };
}

function providerForHost(hostname) {
  const host = hostname.toLowerCase();
  if (host === "maps.apple.com") return "apple";
  if (host.endsWith("amap.com")) return "amap";
  if (host.endsWith("baidu.com")) return "baidu";
  if (host === "goo.gl" || host.endsWith("google.com") || host === "maps.app.goo.gl") return "google";
  return "unknown";
}

export function parseMapUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return null;
  }
  const provider = providerForHost(url.hostname);
  let parsed = null;
  let sourceSystem = "WGS84";

  if (provider === "google") {
    const at = url.href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    parsed = at ? { latitude: Number(at[1]), longitude: Number(at[2]) } : null;
    parsed ||= pair(url.searchParams.get("query") || url.searchParams.get("q") || url.searchParams.get("ll"));
  } else if (provider === "apple") {
    parsed = pair(url.searchParams.get("coordinate") || url.searchParams.get("ll") || url.searchParams.get("q"));
    if (parsed && !outOfChina(parsed.latitude, parsed.longitude)) sourceSystem = "GCJ-02";
  } else if (provider === "amap") {
    parsed = pair(url.searchParams.get("location") || url.searchParams.get("position") || url.searchParams.get("q"), "lnglat");
    if (!parsed) {
      const pathPair = url.pathname.match(/(?:location|position|marker)[=/](-?\d+(?:\.\d+)?)[,，](-?\d+(?:\.\d+)?)/i);
      if (pathPair) parsed = { latitude: Number(pathPair[2]), longitude: Number(pathPair[1]) };
    }
    sourceSystem = "GCJ-02";
  } else if (provider === "baidu") {
    parsed = pair(url.searchParams.get("latlng") || url.searchParams.get("location"));
    parsed ||= pair(url.searchParams.get("center"), "lnglat");
    sourceSystem = "BD-09";
  }

  return parsed ? result(parsed.latitude, parsed.longitude, provider, sourceSystem) : null;
}

export function parseCoordinateText(input) {
  const text = String(input || "").trim();
  const urlResult = parseMapUrl(text);
  if (urlResult) return urlResult;
  const parsed = pair(text);
  return parsed ? result(parsed.latitude, parsed.longitude, "text", "WGS84") : null;
}

export function normalizeProviderCoordinate(latitude, longitude, provider) {
  if (provider === "amap" || (provider === "apple" && !outOfChina(latitude, longitude))) {
    return result(latitude, longitude, provider, "GCJ-02");
  }
  if (provider === "baidu") return result(latitude, longitude, provider, "BD-09");
  return result(latitude, longitude, provider, "WGS84");
}

export function identifyProvider(url) {
  try {
    return providerForHost(new URL(url).hostname);
  } catch {
    return "unknown";
  }
}
