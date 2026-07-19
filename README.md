# WLOC Location Spoofer

一个安全优先、稳定优先、完全自托管的 iOS WLOC 定位研究工具。它使用 Cloudflare Worker 托管 Picker、固定版本脚本和代理模块；真正生效的目标坐标只保存在 Shadowrocket / Surge 本机持久化存储中。

> 仅用于你拥有或获准测试的设备。开启 HTTPS MITM 会让代理工具能够解密指定域名的流量；请妥善保管证书，并且只启用本项目列出的两个 Apple WLOC hostname。

## 隐私架构

~~~text
选点与收藏 ── 浏览器本机（收藏仅 localStorage）
       │
       ├─ 保存/查询/清除 ── Apple WLOC Settings URL
       │                    └─ 本机代理脚本拦截并终止，写入本机持久化存储
       │
       ├─ 主动查询海拔 ── 自有 Worker ── Open-Meteo
       └─ 必须跟随的短链接 ── 自有 Worker ── 地图供应商

iOS WLOC 原始响应 ── 本机代理脚本 ── 按本机坐标改写后返回 iOS
~~~

Worker 是无状态的：无 KV、D1、R2、Durable Objects、Analytics Engine、应用日志、Analytics 或第三方追踪。保存定位时，Picker 先发出不含坐标的随机 nonce 能力探测；只有本机模块正确回显随机值，Picker 才把目标坐标发到同一个本机拦截路径。模块缺失时，目标坐标不会继续发送。

完整说明见 [第三方网络报告](./THIRD-PARTY-NETWORKS.md) 和 [安全审计](./SECURITY-AUDIT.md)。

## 已实现

- 中英双语 Picker：点击地图、拖动 Marker、手动坐标、海拔和精度参数
- Apple Maps、Google Maps、高德、百度链接及普通经纬度本地解析
- WGS84 与 GCJ-02 → WGS84；高德/百度坐标转换在浏览器完成
- 收藏仅存浏览器 localStorage
- “当前位置”仅在用户点击后申请权限，结果不上传
- 海拔仅在用户点击后经 /api/elevation 查询
- 只有必须跟随 301/302 的短链接才使用 /api/parse
- 保存、查询、恢复真实定位、清除本机数据
- WLOC protobuf 二进制安全改写；未知字段保留；任何异常 Fail Open
- Shadowrocket 和 Surge 原生模块；MITM 仅两个必要 WLOC hostname
- 固定版本 URL、不可变缓存、SHA-256、自动化功能与安全测试

Quantumult X 未进入 v1.0.0。第一阶段优先保证 Shadowrocket 与 Surge 的精确匹配和可审计性，避免引入远程资源解析器。

## 给非程序员的安装步骤

### 1. 安装 Shadowrocket 模块

1. 在 iPhone 的 Shadowrocket 中打开“配置 → 模块”，添加下面“部署地址”中的 shadowrocket.module URL。
2. 启用模块。
3. 在 Shadowrocket 中生成并安装 HTTPS 解密证书，然后在 iOS“设置 → 通用 → 关于本机 → 证书信任设置”中只对你自己的 Shadowrocket 证书启用完全信任。
4. 确认模块的 MITM hostname 只有：gs-loc.apple.com、gs-loc-cn.apple.com。
5. 打开 Picker，先按“查询生效位置”。看到本机模块返回结果后，再保存坐标。

Surge 用户可导入 surge.sgmodule，其路径与安全边界相同。

### 2. 日常使用

1. 在 Picker 点击地图或输入坐标。
2. 可选：主动按“查询海拔”。
3. 按“保存到设备”。页面会先验证本机模块，成功后坐标只写入代理工具本机。
4. 按“查询生效位置”核对当前值。
5. 需要恢复时按“恢复真实定位”或“清除定位数据”；脚本随即进入原始响应透传模式。

iOS 可能缓存定位。恢复真实定位后如果结果没有立刻变化，可关闭相关 App、切换飞行模式或重启设备后再测试。不要扩大 MITM 域名来解决缓存问题。

## 自己部署到 Cloudflare

要求：Node.js 20+、Cloudflare 账户。

~~~bash
npm ci --ignore-scripts
npm run verify
npx wrangler login
npm run deploy
~~~

首次部署后，把两个模块中的 REPLACE-WITH-YOUR-WORKER 替换为自己的 workers.dev hostname，运行 npm run verify 后再次部署。仓库当前发布版本已经完成这一步；上述说明用于你以后从 fork 重新部署。

自定义域名可在 Cloudflare Dashboard 的 Worker “Settings → Domains & Routes → Add → Custom Domain”中添加，例如 loc.example.com。绑定后还需把两个模块里的固定脚本 hostname 改成该域名、重新生成 checksum、测试并发布；不能只做 DNS CNAME。项目没有把任何域名或账户凭据写死在 Worker 代码中。

## 当前部署地址

- GitHub：https://github.com/aichilay/wloc-location-spoofer
- Worker / Picker：https://wloc-location-spoofer.andrew-268.workers.dev/
- Shadowrocket：https://wloc-location-spoofer.andrew-268.workers.dev/modules/shadowrocket.module
- Surge：https://wloc-location-spoofer.andrew-268.workers.dev/modules/surge.sgmodule
- location-spoofer.js：https://wloc-location-spoofer.andrew-268.workers.dev/scripts/v1.0.0/location-spoofer.js
- location-settings.js：https://wloc-location-spoofer.andrew-268.workers.dev/scripts/v1.0.0/location-settings.js
- 健康检查：https://wloc-location-spoofer.andrew-268.workers.dev/health
- 安全审计：https://wloc-location-spoofer.andrew-268.workers.dev/SECURITY-AUDIT.md
- 网络报告：https://wloc-location-spoofer.andrew-268.workers.dev/THIRD-PARTY-NETWORKS.md
- SHA-256：https://wloc-location-spoofer.andrew-268.workers.dev/checksums/v1.0.0.sha256

## 开发与验证

~~~bash
npm ci --ignore-scripts
npm test
npm run security:audit
npm run checksums
npm run deploy:dry
npm run verify
~~~

npm run verify 当前覆盖 17 个功能测试、27 个静态安全检查、SHA-256 生成和 Wrangler dry-run。依赖仅有固定版本的开发工具 wrangler@4.112.0，并提交 package-lock.json。

## 版本与稳定性

- 当前稳定版：v1.0.0
- v1.1.0、v1.2.0 等后续版本必须新建独立目录，不修改旧目录
- 模块永远固定到具体版本，不引用 /latest/
- /scripts/v1.0.0/* 使用 Cache-Control: public, max-age=31536000, immutable
- 模块和 Picker 使用 no-cache，便于安全更新
- 发布前必须更新模块版本、运行完整验证并生成新的 SHA-256

v1.0.0 最终 SHA-256：

| 文件 | SHA-256 |
|---|---|
| location-spoofer.js | 840f95632663851d2031b9550516986b7e09831fe7d4dd6910fc30a6dbd35938 |
| location-settings.js | b76c36671e40448fda0b4172a763e7f6003bd18583dce36866f3f66a7695e782 |
| shadowrocket.module | 332b7c4db8b30cfa383b6076b2f32a6c61d06e7f5113d04ae62d5a950fc12fd1 |
| surge.sgmodule | 4813675de628ee13e1ebdde70b0fa871dc982801230f05ac07b9fc7204acc99b |

校验值见 [CHECKSUMS.sha256](./CHECKSUMS.sha256)。下载后可运行：

~~~bash
shasum -a 256 -c CHECKSUMS.sha256
~~~

## API

- GET /health：仅返回 {"status":"ok","version":"1.0.0"}
- POST /api/elevation：JSON {"latitude":1.3521,"longitude":103.8198}
- POST /api/parse：JSON {"url":"https://允许的地图短链接"}

两个 POST 接口都有 4 KiB 输入限制、上游响应大小限制、no-store 响应和严格地图 hostname 白名单。/api/parse 不接受任意 URL，因此不能作为开放代理或内网 SSRF 跳板。

## 外部域名白名单

运行时仅允许以下 hostname；用途和数据披露详见第三方网络报告。

- 你自己的 *.workers.dev 或自定义 Worker 域名
- tile.openstreetmap.org
- api.open-meteo.com（仅 Worker 上游）
- a.nel.cloudflare.com（Cloudflare 在 workers.dev 响应中自动声明的网络错误报告端点；不是项目代码）
- Apple WLOC：gs-loc.apple.com、gs-loc-cn.apple.com
- 只供 /api/parse 短链接跳转：maps.apple.com、maps.app.goo.gl、goo.gl、google.com、www.google.com、maps.google.com、amap.com、www.amap.com、uri.amap.com、surl.amap.com、ditu.amap.com、j.map.baidu.com、map.baidu.com、maps.baidu.com

没有 CyberHandyman、Yu9191、第三方 CDN、远程执行脚本、地点搜索、Google Analytics 或 Cloudflare Web Analytics 运行时依赖。

## 许可与来源说明

本项目以 GNU AGPL-3.0-or-later 发布。WLOC 协议研究参考了 README 开头所列的公开项目，但实现、Worker、Picker、模块和测试均在本仓库独立维护；运行时不请求这些作者的服务器。完整说明见 [NOTICE.md](./NOTICE.md) 与 [LICENSE](./LICENSE)。
