import { parseCoordinateText } from "./geo.js";

const translations = {
  zh: {
    title: "WLOC 定位选点器", subtitle: "坐标优先保留在本机 · Worker 无状态", language: "语言",
    localFirst: "本机优先模式", localFirstDetail: "保存、查询与清除由 Shadowrocket 本机脚本终止处理。",
    chooseLocation: "选择位置", currentLocation: "当前位置", mapHelp: "点击地图或拖动标记；地图瓦片来自 OpenStreetMap。",
    locationDetails: "定位参数", latitude: "纬度", longitude: "经度", altitude: "海拔（米）",
    horizontalAccuracy: "水平精度（米）", verticalAccuracy: "垂直精度（米）", queryElevation: "查询海拔",
    mapLink: "地图链接或经纬度", mapLinkPlaceholder: "粘贴 Apple / Google / 高德 / 百度地图链接，或 31.2304, 121.4737", parseLink: "解析",
    saveDevice: "保存到设备", queryActive: "查询生效位置", restoreReal: "恢复真实定位", clearData: "清除定位数据",
    favorites: "收藏位置", favoriteName: "名称，例如：家", addFavorite: "添加当前坐标", favoritesPrivacy: "收藏仅写入本浏览器 localStorage，不上传。",
    privacyHeading: "网络隐私速览", staysLocal: "只在本机", staysLocalText: "活动坐标、收藏、保存、查询、清除和 WLOC 响应改写。",
    leavesDevice: "会离开设备", leavesDeviceText: "地图瓦片；按下海拔查询时的目标坐标；仅短链接解析时的地图链接。",
    permissionOnClick: "按需权限", permissionOnClickText: "只有点击“当前位置”后才请求系统定位权限，结果不上传。", fullNetworkReport: "查看完整第三方网络报告",
    locating: "正在请求系统定位…", locationDenied: "无法取得当前位置；请检查浏览器定位权限。", elevationLoading: "正在查询…", elevationDone: "已更新海拔。", elevationFailed: "海拔服务暂时不可用。",
    parsedLocal: "已在浏览器本地解析。", parsedRemote: "已通过自托管 Worker 跟随短链接。", parseFailed: "无法解析。请使用有效地图链接或“纬度, 经度”。",
    moduleChecking: "正在确认本机模块…", moduleMissing: "未检测到本机拦截模块；为保护隐私，未发送目标坐标。请先启用模块与 MITM。",
    saved: "已保存到本机代理工具。下次 WLOC 响应会使用：", queriedActive: "本机当前生效位置：", queriedInactive: "本机没有保存坐标，WLOC 脚本处于透传模式。",
    restored: "本机坐标已清除，脚本已恢复真实定位透传。iOS 26+ 可能需要重启清除系统缓存。", cleared: "本机定位数据已清除。", localFailed: "本机处理失败；目标坐标未确认保存。",
    favoriteDefault: "收藏位置", favoriteAdded: "已添加到本机收藏。", noFavorites: "尚无收藏。", deleteFavorite: "删除", invalidForm: "请检查全部定位参数。"
  },
  en: {
    title: "WLOC Location Picker", subtitle: "Coordinates stay local first · Stateless Worker", language: "Language",
    localFirst: "Local-first mode", localFirstDetail: "Save, query, and clear requests are terminated by the on-device Shadowrocket script.",
    chooseLocation: "Choose a location", currentLocation: "Current location", mapHelp: "Click the map or drag the marker. Map tiles are provided by OpenStreetMap.",
    locationDetails: "Location details", latitude: "Latitude", longitude: "Longitude", altitude: "Altitude (m)",
    horizontalAccuracy: "Horizontal accuracy (m)", verticalAccuracy: "Vertical accuracy (m)", queryElevation: "Look up elevation",
    mapLink: "Map link or coordinates", mapLinkPlaceholder: "Paste an Apple / Google / Amap / Baidu link, or 31.2304, 121.4737", parseLink: "Parse",
    saveDevice: "Save to device", queryActive: "Query active location", restoreReal: "Restore real location", clearData: "Clear location data",
    favorites: "Favorites", favoriteName: "Name, e.g. Home", addFavorite: "Add current coordinates", favoritesPrivacy: "Favorites use this browser's localStorage only and are never uploaded.",
    privacyHeading: "Network privacy at a glance", staysLocal: "Stays on device", staysLocalText: "Active coordinates, favorites, save/query/clear, and WLOC response rewriting.",
    leavesDevice: "Leaves the device", leavesDeviceText: "Map tiles; target coordinates when elevation is requested; map links only when a short link must be followed.",
    permissionOnClick: "Permission on demand", permissionOnClickText: "System location permission is requested only after pressing Current location. The result is not uploaded.", fullNetworkReport: "Read the full third-party network report",
    locating: "Requesting system location…", locationDenied: "Current location is unavailable. Check browser location permission.", elevationLoading: "Looking up…", elevationDone: "Altitude updated.", elevationFailed: "Elevation service is temporarily unavailable.",
    parsedLocal: "Parsed locally in this browser.", parsedRemote: "Short link followed by your self-hosted Worker.", parseFailed: "Could not parse this value. Use a supported map link or “latitude, longitude”.",
    moduleChecking: "Checking the on-device module…", moduleMissing: "No local interception module was detected. To protect privacy, target coordinates were not sent. Enable the module and MITM first.",
    saved: "Saved in the local proxy tool. The next WLOC response will use:", queriedActive: "Current on-device active location:", queriedInactive: "No coordinates are saved. The WLOC script is in pass-through mode.",
    restored: "Local coordinates were cleared and real-location pass-through is active. iOS 26+ may require a restart to clear the system cache.", cleared: "Local location data was cleared.", localFailed: "Local processing failed; the target coordinates were not confirmed as saved.",
    favoriteDefault: "Favorite", favoriteAdded: "Added to on-device favorites.", noFavorites: "No favorites yet.", deleteFavorite: "Delete", invalidForm: "Check all location fields."
  }
};

const elements = Object.fromEntries([
  "language", "map", "tiles", "marker", "zoomIn", "zoomOut", "currentLocation", "latitude", "longitude", "altitude",
  "horizontalAccuracy", "verticalAccuracy", "elevation", "elevationStatus", "mapLink", "parseLink", "parseStatus", "saveDevice",
  "queryActive", "restoreReal", "clearData", "deviceStatus", "favoriteName", "addFavorite", "favoritesList", "coordinateForm"
].map((id) => [id, document.getElementById(id)]));

let language = localStorage.getItem("wloc.language") === "en" ? "en" : "zh";
let locationState = { latitude: 1.3521, longitude: 103.8198, altitude: 15, horizontalAccuracy: 25, verticalAccuracy: 50 };
const FAVORITES_KEY = "wloc.favorites.v1";
const SETTINGS_HOSTS = ["gs-loc.apple.com", "gs-loc-cn.apple.com"];
const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "surl.amap.com", "j.map.baidu.com"]);

function t(key) {
  return translations[language][key] || key;
}

function applyLanguage(nextLanguage) {
  language = nextLanguage === "en" ? "en" : "zh";
  localStorage.setItem("wloc.language", language);
  document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  elements.language.value = language;
  document.querySelectorAll("[data-i18n]").forEach((node) => { node.textContent = t(node.dataset.i18n); });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => { node.placeholder = t(node.dataset.i18nPlaceholder); });
  renderFavorites();
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function worldPoint(latitude, longitude, zoom) {
  const size = 256 * (2 ** zoom);
  const limitedLatitude = clamp(latitude, -85.05112878, 85.05112878);
  const sin = Math.sin(limitedLatitude * Math.PI / 180);
  return {
    x: (longitude + 180) / 360 * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size
  };
}

function coordinateFromWorld(x, y, zoom) {
  const size = 256 * (2 ** zoom);
  const longitude = (x / size * 360) - 180;
  const n = Math.PI - (2 * Math.PI * y / size);
  const latitude = 180 / Math.PI * Math.atan(Math.sinh(n));
  return { latitude: clamp(latitude, -85.05112878, 85.05112878), longitude: ((longitude + 540) % 360) - 180 };
}

class SlippyMap {
  constructor() {
    this.center = { latitude: locationState.latitude, longitude: locationState.longitude };
    this.zoom = 11;
    this.drag = null;
    this.markerDrag = false;
    this.resizeObserver = new ResizeObserver(() => this.render());
    this.resizeObserver.observe(elements.map);
    this.bindEvents();
    this.render();
  }

  viewportOrigin() {
    const center = worldPoint(this.center.latitude, this.center.longitude, this.zoom);
    return { x: center.x - (elements.map.clientWidth / 2), y: center.y - (elements.map.clientHeight / 2) };
  }

  bindEvents() {
    elements.map.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button, a")) return;
      elements.map.setPointerCapture(event.pointerId);
      const center = worldPoint(this.center.latitude, this.center.longitude, this.zoom);
      this.drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, center, moved: false };
      elements.map.classList.add("dragging");
    });
    elements.map.addEventListener("pointermove", (event) => {
      if (!this.drag || this.drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
      this.center = coordinateFromWorld(this.drag.center.x - dx, this.drag.center.y - dy, this.zoom);
      this.render();
    });
    elements.map.addEventListener("pointerup", (event) => {
      if (!this.drag || this.drag.pointerId !== event.pointerId) return;
      const moved = this.drag.moved;
      this.drag = null;
      elements.map.classList.remove("dragging");
      if (!moved) this.selectAt(event.clientX, event.clientY);
    });
    elements.map.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.setZoom(this.zoom + (event.deltaY < 0 ? 1 : -1));
    }, { passive: false });
    elements.map.addEventListener("keydown", (event) => {
      const moves = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] };
      if (!moves[event.key]) return;
      event.preventDefault();
      const center = worldPoint(this.center.latitude, this.center.longitude, this.zoom);
      this.center = coordinateFromWorld(center.x + moves[event.key][0], center.y + moves[event.key][1], this.zoom);
      this.render();
    });
    elements.marker.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.markerDrag = event.pointerId;
      elements.marker.setPointerCapture(event.pointerId);
    });
    elements.marker.addEventListener("pointermove", (event) => {
      if (this.markerDrag !== event.pointerId) return;
      this.selectAt(event.clientX, event.clientY, false);
    });
    elements.marker.addEventListener("pointerup", (event) => { if (this.markerDrag === event.pointerId) this.markerDrag = false; });
    elements.zoomIn.addEventListener("click", () => this.setZoom(this.zoom + 1));
    elements.zoomOut.addEventListener("click", () => this.setZoom(this.zoom - 1));
  }

  selectAt(clientX, clientY, recenter = false) {
    const rectangle = elements.map.getBoundingClientRect();
    const origin = this.viewportOrigin();
    const selected = coordinateFromWorld(origin.x + clientX - rectangle.left, origin.y + clientY - rectangle.top, this.zoom);
    setCoordinates(selected.latitude, selected.longitude, recenter);
  }

  setZoom(nextZoom) {
    this.zoom = clamp(nextZoom, 2, 18);
    this.render();
  }

  setSelection(latitude, longitude, recenter = true) {
    if (recenter) this.center = { latitude, longitude };
    this.render();
  }

  render() {
    const width = elements.map.clientWidth;
    const height = elements.map.clientHeight;
    if (!width || !height) return;
    const origin = this.viewportOrigin();
    const firstX = Math.floor(origin.x / 256);
    const lastX = Math.floor((origin.x + width) / 256);
    const firstY = Math.floor(origin.y / 256);
    const lastY = Math.floor((origin.y + height) / 256);
    const tileCount = 2 ** this.zoom;
    elements.tiles.replaceChildren();
    for (let tileY = firstY; tileY <= lastY; tileY += 1) {
      if (tileY < 0 || tileY >= tileCount) continue;
      for (let tileX = firstX; tileX <= lastX; tileX += 1) {
        const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
        const image = document.createElement("img");
        image.alt = "";
        image.decoding = "async";
        image.referrerPolicy = "no-referrer";
        image.src = `https://tile.openstreetmap.org/${this.zoom}/${wrappedX}/${tileY}.png`;
        image.style.transform = `translate(${Math.round((tileX * 256) - origin.x)}px, ${Math.round((tileY * 256) - origin.y)}px)`;
        elements.tiles.append(image);
      }
    }
    const selected = worldPoint(locationState.latitude, locationState.longitude, this.zoom);
    const worldSize = 256 * tileCount;
    let markerX = selected.x - origin.x;
    while (markerX < -worldSize / 2) markerX += worldSize;
    while (markerX > worldSize / 2 + width) markerX -= worldSize;
    elements.marker.style.left = `${markerX}px`;
    elements.marker.style.top = `${selected.y - origin.y}px`;
  }
}

let map;

function setCoordinates(latitude, longitude, recenter = true) {
  locationState.latitude = Number(latitude.toFixed(8));
  locationState.longitude = Number(longitude.toFixed(8));
  elements.latitude.value = locationState.latitude;
  elements.longitude.value = locationState.longitude;
  if (map) map.setSelection(locationState.latitude, locationState.longitude, recenter);
}

function syncForm() {
  const fields = ["latitude", "longitude", "altitude", "horizontalAccuracy", "verticalAccuracy"];
  for (const field of fields) {
    const value = Number(elements[field].value);
    if (!Number.isFinite(value)) return false;
    locationState[field] = value;
  }
  if (!elements.coordinateForm.checkValidity()) return false;
  if (map) map.setSelection(locationState.latitude, locationState.longitude, false);
  return true;
}

function setBusy(button, busy) {
  button.disabled = busy;
  button.setAttribute("aria-busy", String(busy));
}

function showDevice(message, error = false) {
  elements.deviceStatus.hidden = false;
  elements.deviceStatus.classList.toggle("error", error);
  elements.deviceStatus.textContent = message;
}

function shortLink(value) {
  try { return SHORT_HOSTS.has(new URL(value).hostname.toLowerCase()); } catch { return false; }
}

async function parseLink() {
  const input = elements.mapLink.value.trim();
  let parsed = parseCoordinateText(input);
  let remote = false;
  if (!parsed && shortLink(input)) {
    remote = true;
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: input }),
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer"
      });
      if (response.ok) parsed = await response.json();
    } catch (_) {}
  }
  if (!parsed || !Number.isFinite(parsed.latitude) || !Number.isFinite(parsed.longitude)) {
    elements.parseStatus.textContent = t("parseFailed");
    return;
  }
  setCoordinates(parsed.latitude, parsed.longitude, true);
  elements.parseStatus.textContent = t(remote ? "parsedRemote" : "parsedLocal");
}

async function queryElevation() {
  if (!syncForm()) {
    elements.elevationStatus.textContent = t("invalidForm");
    return;
  }
  setBusy(elements.elevation, true);
  elements.elevationStatus.textContent = t("elevationLoading");
  try {
    const response = await fetch("/api/elevation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ latitude: locationState.latitude, longitude: locationState.longitude }),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });
    const data = await response.json();
    if (!response.ok || !Number.isFinite(data.elevation)) throw new Error("unavailable");
    locationState.altitude = Math.round(data.elevation);
    elements.altitude.value = locationState.altitude;
    elements.elevationStatus.textContent = t("elevationDone");
  } catch (_) {
    elements.elevationStatus.textContent = t("elevationFailed");
  } finally {
    setBusy(elements.elevation, false);
  }
}

function nonce() {
  const random = new Uint8Array(18);
  crypto.getRandomValues(random);
  return Array.from(random, (value) => value.toString(16).padStart(2, "0")).join("");
}

async function settingsRequest(host, parameters) {
  const url = new URL(`https://${host}/wloc-settings/v1`);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, String(value));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(url.href, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: controller.signal
    });
    const data = await response.json();
    if (!response.ok || data.local !== true) throw new Error("not_local");
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function localCapability() {
  const proof = nonce();
  for (const host of SETTINGS_HOSTS) {
    try {
      const data = await settingsRequest(host, { action: "capability", nonce: proof });
      if (data.success === true && data.nonce === proof) return { host, proof };
    } catch (_) {}
  }
  throw new Error("module_missing");
}

async function withLocalModule(button, operation) {
  setBusy(button, true);
  showDevice(t("moduleChecking"));
  try {
    const capability = await localCapability();
    await operation(capability);
  } catch (_) {
    showDevice(t("moduleMissing"), true);
  } finally {
    setBusy(button, false);
  }
}

function locationLine(location) {
  return `${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)}\n${t("altitude")}: ${location.altitude} · ${t("horizontalAccuracy")}: ${location.horizontalAccuracy} · ${t("verticalAccuracy")}: ${location.verticalAccuracy}`;
}

async function saveDevice() {
  if (!syncForm()) {
    showDevice(t("invalidForm"), true);
    return;
  }
  await withLocalModule(elements.saveDevice, async ({ host, proof }) => {
    const data = await settingsRequest(host, { action: "save", proof, ...locationState });
    if (!data.success || !data.location) throw new Error("save_failed");
    showDevice(`${t("saved")}\n${locationLine(data.location)}`);
  });
}

async function queryActive() {
  await withLocalModule(elements.queryActive, async ({ host }) => {
    const data = await settingsRequest(host, { action: "query" });
    if (!data.success) throw new Error("query_failed");
    if (!data.active || !data.location) {
      showDevice(t("queriedInactive"));
      return;
    }
    setCoordinates(Number(data.location.latitude), Number(data.location.longitude), true);
    locationState.altitude = Number(data.location.altitude);
    locationState.horizontalAccuracy = Number(data.location.horizontalAccuracy);
    locationState.verticalAccuracy = Number(data.location.verticalAccuracy);
    elements.altitude.value = locationState.altitude;
    elements.horizontalAccuracy.value = locationState.horizontalAccuracy;
    elements.verticalAccuracy.value = locationState.verticalAccuracy;
    showDevice(`${t("queriedActive")}\n${locationLine(data.location)}`);
  });
}

async function clearDevice(action, messageKey, button) {
  await withLocalModule(button, async ({ host }) => {
    const data = await settingsRequest(host, { action });
    if (!data.success || data.active !== false) throw new Error("clear_failed");
    showDevice(t(messageKey));
  });
}

function readFavorites() {
  try {
    const parsed = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && Number.isFinite(item.latitude) && Number.isFinite(item.longitude)).slice(0, 100) : [];
  } catch (_) {
    return [];
  }
}

function writeFavorites(favorites) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  renderFavorites();
}

function renderFavorites() {
  const favorites = readFavorites();
  elements.favoritesList.replaceChildren();
  if (favorites.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = t("noFavorites");
    elements.favoritesList.append(empty);
    return;
  }
  favorites.forEach((favorite, index) => {
    const item = document.createElement("div");
    item.className = "favorite-item";
    const choose = document.createElement("button");
    choose.type = "button";
    const name = document.createElement("strong");
    name.textContent = favorite.name;
    const coordinate = document.createElement("span");
    coordinate.textContent = `${favorite.latitude.toFixed(5)}, ${favorite.longitude.toFixed(5)}`;
    choose.append(name, coordinate);
    choose.addEventListener("click", () => {
      locationState = { ...locationState, ...favorite };
      setCoordinates(favorite.latitude, favorite.longitude, true);
      elements.altitude.value = locationState.altitude;
      elements.horizontalAccuracy.value = locationState.horizontalAccuracy;
      elements.verticalAccuracy.value = locationState.verticalAccuracy;
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "favorite-delete";
    remove.title = t("deleteFavorite");
    remove.setAttribute("aria-label", `${t("deleteFavorite")} ${favorite.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => writeFavorites(favorites.filter((_, itemIndex) => itemIndex !== index)));
    item.append(choose, remove);
    elements.favoritesList.append(item);
  });
}

function addFavorite() {
  if (!syncForm()) return;
  const favorite = { ...locationState, name: elements.favoriteName.value.trim() || t("favoriteDefault") };
  writeFavorites([...readFavorites(), favorite]);
  elements.favoriteName.value = "";
  showDevice(t("favoriteAdded"));
}

function requestCurrentLocation() {
  elements.parseStatus.textContent = t("locating");
  if (!navigator.geolocation) {
    elements.parseStatus.textContent = t("locationDenied");
    return;
  }
  navigator.geolocation.getCurrentPosition((position) => {
    setCoordinates(position.coords.latitude, position.coords.longitude, true);
    if (Number.isFinite(position.coords.altitude)) {
      locationState.altitude = Math.round(position.coords.altitude);
      elements.altitude.value = locationState.altitude;
    }
    if (Number.isFinite(position.coords.accuracy)) {
      locationState.horizontalAccuracy = Math.round(position.coords.accuracy);
      elements.horizontalAccuracy.value = locationState.horizontalAccuracy;
    }
    elements.parseStatus.textContent = "";
  }, () => { elements.parseStatus.textContent = t("locationDenied"); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 });
}

function initialize() {
  elements.latitude.value = locationState.latitude;
  elements.longitude.value = locationState.longitude;
  elements.altitude.value = locationState.altitude;
  elements.horizontalAccuracy.value = locationState.horizontalAccuracy;
  elements.verticalAccuracy.value = locationState.verticalAccuracy;
  applyLanguage(language);
  map = new SlippyMap();
  elements.language.addEventListener("change", () => applyLanguage(elements.language.value));
  [elements.latitude, elements.longitude].forEach((input) => input.addEventListener("change", () => { if (syncForm()) setCoordinates(locationState.latitude, locationState.longitude, true); }));
  [elements.altitude, elements.horizontalAccuracy, elements.verticalAccuracy].forEach((input) => input.addEventListener("change", syncForm));
  elements.currentLocation.addEventListener("click", requestCurrentLocation);
  elements.parseLink.addEventListener("click", parseLink);
  elements.elevation.addEventListener("click", queryElevation);
  elements.saveDevice.addEventListener("click", saveDevice);
  elements.queryActive.addEventListener("click", queryActive);
  elements.restoreReal.addEventListener("click", () => clearDevice("restore", "restored", elements.restoreReal));
  elements.clearData.addEventListener("click", () => clearDevice("clear", "cleared", elements.clearData));
  elements.addFavorite.addEventListener("click", addFavorite);
}

initialize();
