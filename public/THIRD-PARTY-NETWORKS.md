# 第三方网络报告 — v1.0.0

## 只在本机处理

- 保存的目标坐标与生效坐标
- 保存、查询、清除、恢复真实定位
- Apple WLOC 响应改写
- 收藏（浏览器 localStorage）
- 可直接识别的地图长链接和普通经纬度文本
- 用户主动取得的“当前位置”（不会自动上传）

## 会离开设备

- Picker 和固定版本文件：自己的 Cloudflare Worker 域名
- 地图显示：tile.openstreetmap.org，会收到设备 IP 与可近似反映视野的 tile 编号
- 主动查询海拔：目标坐标先到自己的 Worker，再到 api.open-meteo.com；Open-Meteo 通常只看到 Cloudflare 出口 IP
- 必须跟随跳转的短链接：完整短链接先到自己的 Worker，再由 Worker 请求允许列表内的 Apple / Google / 高德 / 百度地图 hostname
- iOS 正常 WLOC：gs-loc.apple.com 或 gs-loc-cn.apple.com；代理脚本在本机改写返回响应

正确启用模块时，Picker 的 settings 保存请求在本机终止，目标坐标不会发送给 Apple 或 Worker。模块缺失时可能有一次不含目标坐标的能力探测到达 Apple，握手失败后不会继续保存。

Cloudflare 作为 HTTPS 和 Worker 平台仍可在基础设施层看到设备 IP、时间、hostname/path、TLS/HTTP 与流量大小；海拔和短链接 API 调用时也会在处理过程中接触请求 body。Worker 源码不读取或持久化这些资料，且 Observability/日志功能已关闭，但平台级安全或滥用记录不完全受源码控制。

生产响应还确认 workers.dev 会自动附加 NEL / Report-To header。支持 NEL 的浏览器发生网络故障时，可能向 a.nel.cloudflare.com 发送故障 URL、方法、协议、状态与网络诊断；这不是项目代码、Workers Logs 或 Web Analytics。Cloudflare 称 NEL pipeline 不记录客户端 IP，但会在请求处理期间用它推导 ASN、国家和都会区。绑定自定义域名后可在自己的 Cloudflare zone 中关闭 NEL。

项目没有地点搜索、第三方执行代码 CDN、Analytics、广告、远程日志、CyberHandyman 或 Yu9191 运行时请求。
