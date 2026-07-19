# Third-party network report — v1.0.0

## 最重要的结论

- 保存的目标坐标、当前生效坐标、清除/查询操作和 WLOC 响应改写只在代理工具本机处理。
- 收藏只保存在 Picker 所在浏览器的 localStorage。
- “当前位置”只在用户点击后调用 navigator.geolocation；取得的坐标不会自动上传。
- 用户主动查询海拔时，目标坐标会经过自己的 Cloudflare Worker 发给 Open-Meteo。
- 只有无法本地解析且必须跟随跳转的地图短链接，才会发给自己的 Worker。
- 加载 Picker 时地图瓦片会直接请求 OpenStreetMap；瓦片编号可以近似反映当前地图视野。

## 网络请求清单

| 接收方 | 何时请求 | 可能看到客户端 IP | 可能看到目标坐标/位置 | 数据说明 |
|---|---|---:|---:|---|
| 自有 Cloudflare Worker 域名 | 打开 Picker、下载模块/脚本、调用 API | 是，Cloudflare 基础设施可见 | 海拔 API：是；短链接 API：链接可能含坐标 | Worker 代码不存储、不记录；Cloudflare 仍能看到连接与 HTTP 元数据 |
| a.nel.cloudflare.com | 支持 NEL 的浏览器遇到网络故障时；由 workers.dev 平台响应头声明 | 请求处理时可见，Cloudflare 称不写入 NEL 日志 | 不应包含 Picker 表单坐标；故障 URL 可能含 API path，报告还可含方法、协议、状态与网络诊断 | Cloudflare 平台自动添加 NEL / Report-To，不是 Worker 代码、Workers Logs 或 Web Analytics |
| tile.openstreetmap.org | Picker 地图显示、平移、缩放 | 是，OSM 直接收到设备公网 IP | 可从 tile z/x/y 近似推断地图视野；不收到表单里的精确 Marker 值 | 浏览器直接取 PNG tile；无 Cookie 凭据，Referrer Policy 为 no-referrer |
| api.open-meteo.com | 用户主动按“查询海拔” | 通常只看到 Cloudflare 出口 IP | 是，latitude/longitude 查询参数 | 由 Worker 转发；浏览器不直连 |
| 地图短链接供应商 | 用户粘贴短链接并按“解析”，且本地不能解析 | 通常只看到 Cloudflare 出口 IP | 链接本身可能包含位置；重定向目标可能含坐标 | Worker 仅跟随允许列表内最多 6 次跳转，不保存、不缓存 |
| gs-loc.apple.com / gs-loc-cn.apple.com | iOS 正常 WLOC 定位；Picker 本机能力探测 | Apple 直接看到设备网络 IP | 正常 WLOC 请求包含系统定位所需的设备/Wi-Fi/蜂窝环境数据；模块缺失时能力探测不含目标坐标 | 模块正常时 settings 请求在本机终止；目标坐标不去 Apple。WLOC 响应在本机改写 |
| GitHub / npm / Cloudflare 管理 API | 仅开发、发布或安装依赖 | 是 | 否 | 不是 Picker 或定位脚本的运行时请求 |

## 地图短链接 hostname 白名单

/api/parse 只允许以下 HTTPS hostname，并拒绝用户信息、自定义端口和名单外跳转：

~~~text
maps.apple.com
maps.app.goo.gl
goo.gl
google.com
www.google.com
maps.google.com
amap.com
www.amap.com
uri.amap.com
surl.amap.com
ditu.amap.com
j.map.baidu.com
map.baidu.com
maps.baidu.com
~~~

普通经纬度和可直接解析的 Apple / Google / 高德 / 百度长链接均在浏览器本地处理，不调用 /api/parse。

## Cloudflare 能看到什么

即使 Worker Observability 和应用日志关闭，Cloudflare 是 HTTPS 终端和 Worker 执行平台，基础设施通常仍可看到：公网 IP、时间、请求 hostname/path、协议/TLS 与流量大小等元数据；调用两个 POST API 时也能在处理过程中接触请求 body。项目代码没有读取或写入这些数据，但 Cloudflare 可能依照其安全、滥用防护、计费或法律政策保留平台级记录。

2026-07-19 的生产响应验证还确认 workers.dev 会自动附加 NEL 与 Report-To 响应头，指向 a.nel.cloudflare.com。Cloudflare 官方说明 NEL 报告可包含故障 URL、请求方法、协议、状态与网络条件，并会从客户端 IP 临时推导 ASN、国家和都会区；其说明同时称 IP 只在请求处理期间存在且不会写入 NEL pipeline 日志。workers.dev 属于 Cloudflare 域名，本项目无法使用自有 zone 的 NEL 开关；以后绑定自定义域名时，可在该 zone 中关闭 NEL。官方说明：https://developers.cloudflare.com/network-error-logging/

具体来说：

- 打开 Picker：Cloudflare 看到设备 IP 与静态资源请求，不会因为页面加载就收到目标坐标。
- 保存到设备：正确启用模块时，Cloudflare 完全不在保存路径中；坐标不经过 Worker。
- 查询海拔：Cloudflare 看到设备 IP 和请求 body 中的目标坐标；Open-Meteo 看到目标坐标与 Cloudflare 出口 IP。
- 解析短链接：Cloudflare 看到设备 IP 和完整短链接；地图供应商看到链接请求与 Cloudflare 出口 IP。

## 没有的网络行为

- 没有地点搜索服务
- 没有浏览器直连 Open-Meteo
- 没有第三方 JavaScript/CSS CDN
- 没有 Analytics、Telemetry、广告、远程日志或 Web Beacon
- 核心 location-spoofer.js 和 location-settings.js 没有任何网络 API
- 没有请求 CyberHandyman、Yu9191 或其他参考项目作者控制的 Worker
