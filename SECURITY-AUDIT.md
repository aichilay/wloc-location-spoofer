# Security Audit — v1.0.0

审计日期：2026-07-19（Asia/Singapore）
范围：Worker、Picker、固定版本核心脚本、Shadowrocket/Surge 模块、配置、测试与依赖锁文件。

## 结论

v1.0.0 满足项目定义的安全边界：核心定位脚本无网络能力，坐标保存在代理工具本机，异常时 Fail Open；Worker 无持久化绑定且关闭 Observability、依赖 instrumentation 和 Wrangler usage metrics。MITM 只包含实际 WLOC 所需的两个 Apple hostname；高德的两个候选 hostname 与 WLOC 改写无关，已删除。

审计不是对 iOS、代理工具、Cloudflare 或第三方服务本身的安全保证。使用者仍需保护 MITM 证书、Cloudflare/GitHub 账户与设备访问权。

## 12 项强制检查

| # | 检查项 | 结果 | 证据 |
|---|---|---|---|
| 1 | CyberHandyman 请求 | 通过 | 运行时仓库扫描禁止该 hostname |
| 2 | Yu9191 运行时请求 | 通过 | 无其 Worker、raw GitHub 或服务器依赖 |
| 3 | 未知第三方 JavaScript | 通过 | 页面只加载同源 app.js / geo.js；无第三方 CDN |
| 4 | Analytics | 通过 | 无 GA、Cloudflare Web Analytics、Segment、PostHog 等端点 |
| 5 | Telemetry | 通过 | send_metrics:false、dependency instrumentation 关闭、无应用 telemetry |
| 6 | 用户 IP 记录 | 通过（代码层） | 无 CF-Connecting-IP、User-Agent 或请求日志读取；Cloudflare 平台网络元数据例外见下文 |
| 7 | 坐标上传 | 通过（保存流程） | 核心脚本无网络 API；保存坐标只在本机 settings 脚本终止；海拔是用户主动选择的例外 |
| 8 | 数据库存储 | 通过 | 无 KV、D1、R2、Durable Objects 或 Analytics Engine binding |
| 9 | 动态远程代码 | 通过 | 核心脚本无动态 import、远程 URL 或 loader |
| 10 | eval | 通过 | 核心脚本无 eval / Function 构造器 |
| 11 | MITM 必要域名 | 通过 | 仅 gs-loc.apple.com、gs-loc-cn.apple.com；无 wildcard |
| 12 | MITM 路径精确度 | 通过 | 响应仅 /clls/wloc；本机设置仅 /wloc-settings/v1；两者均锚定 HTTPS hostname/path |

自动化脚本 npm run security:audit 共执行 27 项检查。npm test 共执行 17 项功能/稳定性测试。

## 核心脚本能力边界

location-spoofer.js 只读取本机持久化坐标和原始 WLOC 二进制响应，解析 protobuf，替换经纬度、海拔、水平/垂直精度后返回。它不包含 fetch、XHR、WebSocket、Beacon、代理 HTTP client、远程 URL、日志、Analytics、动态加载、eval 或 Function。

location-settings.js 只处理本机设置路径并写入/读取/删除代理工具持久化数据，同样没有网络 API。保存值经过范围和数值验证；包括纬度或经度为 0 的合法坐标。

## Fail Open 与稳定性结果

- 未保存坐标：返回空修改，Apple 原始响应透传
- 保存坐标：测试确认 protobuf 定位字段按五个本机参数改写
- 切换坐标：新值覆盖旧值
- 清除/恢复：删除本机数据后立即进入透传
- 格式损坏或脚本异常：捕获异常并返回原始响应
- Worker/Picker 不可用：已安装且缓存的固定版本核心脚本不依赖 Worker；本机已保存坐标不丢失
- 新版本：模块固定 /scripts/v1.0.0/，没有 /latest/，旧资源使用 immutable 缓存

限制：代理工具首次安装脚本或本地缓存缺失时仍需从自有 Worker 下载固定版本文件；此时 Worker 不可用会阻止首次加载，但不应阻断 Apple 原始定位请求。不同代理工具对二进制 body 与 Fail Open 的具体行为仍需在目标设备版本上做一次实机验证。

## 本机保存握手的风险控制

浏览器无法事先知道 HTTPS 请求是否会被代理脚本拦截。为避免模块未启用时把目标坐标直接发给 Apple，Picker 使用两步随机 nonce 握手：

1. 向 /wloc-settings/v1?action=capability&nonce=... 发送不含目标坐标的探测；
2. 只有响应具有本机脚本标记并精确回显随机 nonce，才向同一已确认 hostname 发送保存参数。

因此，模块缺失时 Apple 可能看到一次不含目标坐标的能力探测请求；Picker 随后停止，不发送目标坐标。这是浏览器 + 本机代理架构无法完全消除的可见性边界。若模块恰在两步之间被关闭，理论上仍有竞态；操作时不要在保存过程中切换模块。

## Worker 防护

- /api/parse 只允许 HTTPS、无凭据、无自定义端口的精确地图 hostname 白名单
- 每一次跳转都重新校验 hostname；最多 6 次，手动处理 301/302，防 SSRF
- 请求 body 最大 4 KiB，上游 JSON 最大 16 KiB
- API 响应 Cache-Control: no-store
- 不读取 IP、User-Agent，不输出含用户数据的错误，不调用 console.*
- Worker 配置没有持久化存储 binding；静态资源通过 Cloudflare Assets 提供
- CSP、nosniff、DENY frame、严格 Referrer/Permissions Policy 已启用

Cloudflare 作为传输和执行平台仍可在基础设施层看到连接 IP、时间、TLS/HTTP 元数据，并可能按其安全、滥用防护或法律政策处理日志。这不受 Worker 源代码中的 Observability 开关完全控制，不能声称 Cloudflare“绝对看不到”IP。

生产响应还包含 Cloudflare 在 workers.dev 平台自动注入的 NEL / Report-To 响应头。它可能让支持 NEL 的浏览器把网络故障 URL、方法、协议、状态和网络诊断发送到 a.nel.cloudflare.com；这不属于本项目代码、Workers Logs 或 Web Analytics。Cloudflare 官方称 NEL pipeline 只在请求处理期间使用客户端 IP 来推导 ASN、国家和都会区，不记录该 IP。自定义域名绑定到自己的 Cloudflare zone 后，可在 zone 设置中关闭 NEL；workers.dev 的平台级 header 不受 Worker 源码控制。详见 THIRD-PARTY-NETWORKS.md。

## MITM 范围

模块只有以下 hostname：

~~~text
gs-loc.apple.com
gs-loc-cn.apple.com
~~~

脚本 pattern 同时要求完整 HTTPS hostname 与精确 /clls/wloc 或 /wloc-settings/v1 路径。没有 hostname=*、*.apple.com 或 *.autonavi.com，因此不会由本模块主动 MITM Apple ID、iCloud、App Store、微信、支付宝、银行、邮箱或普通 Safari 网站。系统/代理工具中的其他规则不在本审计范围内。

## 依赖与供应链

- 运行时代码使用原生 JavaScript，无 npm 运行时依赖
- 唯一开发依赖固定为 wrangler@4.112.0
- package-lock.json 已提交；npm audit 在审计时报告 0 个已知漏洞
- CI 的 GitHub checkout action 固定到 commit SHA
- 固定版本核心脚本与模块发布 SHA-256

## 建议复核命令

~~~bash
npm ci --ignore-scripts
npm run verify
npm audit
shasum -a 256 -c CHECKSUMS.sha256
rg -n "https?://|fetch|XMLHttpRequest|WebSocket|sendBeacon|eval|Function|console\\." public src wrangler.jsonc
~~~
