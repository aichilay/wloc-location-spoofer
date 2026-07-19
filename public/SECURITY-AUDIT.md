# Security Audit — v1.0.0

完整审计结论：核心定位脚本没有网络能力、远程日志、Analytics、动态代码、eval 或数据库；坐标保存在代理工具本机，修改失败时原始 WLOC 响应 Fail Open。Worker Observability、依赖 instrumentation 与 Wrangler metrics 均关闭。

MITM 仅允许：

~~~text
gs-loc.apple.com
gs-loc-cn.apple.com
~~~

响应脚本只匹配 /clls/wloc，设置脚本只匹配 /wloc-settings/v1。没有 wildcard、*.apple.com 或 Autonavi hostname。

自动化验证覆盖 17 项功能测试和 27 项静态安全检查，包括：无坐标透传、保存/切换/清除、异常 Fail Open、Worker/Picker 不可用的本机持久性、无 CyberHandyman/Yu9191 运行时依赖、无第三方 CDN/Analytics/Telemetry/数据库/动态远程代码、精确 MITM hostname/path，以及固定版本 immutable 缓存。

重要边界：模块缺失时，Apple 可能收到一次不含目标坐标的随机 nonce 能力探测；握手失败后 Picker 不发送目标坐标。Cloudflare 平台仍可能在基础设施层看到连接 IP 与请求元数据，即使应用日志关闭。

线上 workers.dev 响应还会被 Cloudflare 平台自动加入 NEL / Report-To header；网络故障报告可能发到 a.nel.cloudflare.com。它不是本项目代码、Workers Logs 或 Web Analytics，且无法由 Worker 源码关闭；完整字段、IP 处理说明和自定义域名 opt-out 见第三方网络报告。

源码仓库根目录的 SECURITY-AUDIT.md 包含完整证据、限制、依赖与复核命令。
