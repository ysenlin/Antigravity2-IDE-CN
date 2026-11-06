# T28 Hub 英文交付只读调查

## 结论与边界

本轮未证实请求钩子、Session、304 或缓存策略是本机英文的根因。长时有效缓存可以绕过 Electron 请求钩子，但真实后端返回 `Cache-Control: no-cache`；针对该实际策略的反证能重新进入生产 loader 并执行中文。因此不能把长时有效缓存实验称为本机故障复现，也不能把增加 `no-store` 称为已完成修复。

调查范围为 `patch_core.js` 的原生安全请求分支、`hub_loader.js` 的请求契约及 T27 前后变化。未修改这些实现、真实安装、配置、运行版本或进程。唯一新增仓库文件为本记录；临时 harness 使用独立副本、隐藏窗口、本地合成服务及唯一临时用户数据目录，结束时自行退出。

## 当前证据

- **事实，静态检查**：已安装主入口只有一处 `onBeforeRequest` 注册，HTTP 目标没有提前放行分支，原生拒绝分支结束后调用 `zhHubRuntime.redirect`。未发现随后注册覆盖同一请求事件。Session 的 WebRequest 仅采用最后注册的监听器，见 [Electron 官方契约](https://www.electronjs.org/docs/latest/api/web-request)。
- **事实，历史对照**：T27 提交 `5cc5099` 前后，请求的 method、resourceType、精确 URL 和同源 `frame.url` 判定保持一致；T27 移除了非受管回退链及 GUI 内编译数据，没有改变该请求判定。
- **事实，启动入口检查**：安装资源中存在 `app`，没有 `app.asar`；`package.main` 为 `./out/main.js`，模块类型为 `module`。主进程执行文件符合目标安装，未携带替代应用入口、脚本入口或代码缓存参数。主控另已核对文件更新时间早于主进程启动时间。
- **事实，真实 HTTP 只读检查**：目标脚本响应为 200，`Cache-Control: no-cache`，有 ETag 和 Last-Modified，正文长度为 11,463,990 bytes。未输出正文、凭据或请求头。
- **事实，由主控取得的本轮真实 UI 只读证据**：Settings 上下文中脚本采用经典脚本加载、无查询参数；Resource Timing 的 decodedBodySize 为 11,463,990，transferSize 为 300，deliveryType 为 cache；子页面无 Service Worker controller。该证据证明页面使用原文字节，但不能单独证明钩子未执行。
- **推断**：上述 Resource Timing 与 304 重验证相容，不能据此判定 renderer memory cache 绕过。

## 隔离真实 Electron 验证

引擎为 Electron 39.2.3 / Chromium 142.0.7444.175。使用生产 `createHubLoader`，仅受管候选及 owner 探测为合成适配器；成功判据为脚本在真实 renderer 中执行后的值，不只是回调次数或 HTTP 成功。全部实验均为隔离 harness，不能代替真实 IDE UI 验证。

| 用例 | 实际结果 | 判断 |
|---|---|---|
| 顶层 HTTP、同源 iframe、跨源 iframe、sandbox iframe、自定义安全 scheme 外层 iframe | 默认 Session 收到 GET/script；frame.url 为目标子页面；生产 loader 重定向并执行中文候选 | 常规 frame 尚未提交假设被反证 |
| 独立持久 partition | 只有对应 partition 的监听器收到请求 | Session 隔离符合契约；不是默认 Session 的覆盖 |
| 首次放行原文，响应可保持新鲜一小时；同 renderer 再加载同脚本 | 第二次钩子调用为零，仍执行原文 | 确认长时有效缓存的绕过机制；真实后端策略不同，排除其作为本机解释 |
| 同上，换用新 renderer，保持同一 Session | 钩子执行一次并交付中文候选 | 反证持久缓存必然阻止重定向 |
| 已缓存原文 no-cache + ETag，再放行一次 | 钩子执行一次，后端返回 304，执行原文 | 304 路径仍经过钩子 |
| 已缓存原文 no-cache + ETag，启用生产异步验证后加载新页面 | 钩子执行一次，生产重定向，执行中文；不访问原文后端 | 原文缓存及 304 协商不会单独阻止生产交付 |
| 外层页面有 Service Worker，跨源子页面无 controller，重复上述重验证 | 子脚本的 frame.url 正确；原文 304 经过钩子；生产重定向后执行中文 | 外层 Service Worker 假设被反证 |
| 两个 sandbox iframe 同时加载已缓存的 no-cache + ETag 脚本，验证延迟为 80 ms | 两次钩子均触发，各自 frame.url 正确；两个页面均执行中文；共享一次初始验证，静态交付分别复验 | 并发与 in-flight 合并没有造成自然回退 |
| 同上，合成注入一次 acquisition 失败 | 两次钩子共享一次失败，两次原文请求返回 304，两个页面均执行原文 | 复现瞬态验证失败扩大到同时加载页面；失败本身为实验注入，未证明真实进程发生过 |
| 失败后的下一组并发加载，恢复 acquisition | 两次钩子重新触发，两个页面均执行中文 | no-cache 下不形成持续粘滞 |
| 子页面自身被合成 Service Worker 控制 | 可直接返回原文，钩子不执行 | 机制存在；主控真实页面 controller=false，排除本机路径 |

最终 harness 进程退出码为 0，记录包含 `finished: true`。运行时输出过副本的 sandbox extension 提示；后续请求与脚本执行检查均完成。实验期间未运行仓库全量测试，也未进行真实安装或刷新真实页面。

## 剩余未知与最小交接契约

尚缺真实主进程对首次目标请求的运行时判定：钩子是否实际执行、是否接受 frame、异步验证在哪个阶段失败或超时。磁盘工厂与离线 acquisition 成功，不能代替该时间点的结果。现有通用回退日志也不能区分 acquisition、owner、revalidation 和超时。

下一步应取得真实请求链的脱敏阶段证据，保留原有精确 URL、frame、受管身份和 owner 门禁。若需增加诊断，仅记录分类、阶段及耗时，不记录 URL、请求头、账户、内部会话标识或令牌。首次瞬态失败是假设，必须由运行态证据确认后再决定修复。

不以全局清缓存、清空用户数据、放宽白名单、移除 frame 检查或跳过 owner 校验代替定位。`no-store` 至多是另行证明范围后的防御策略，本调查未把它认定为本机修复。

## 临时证据位置

证据根目录：`/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/t28-hook-electron-vv9f8qry/`。

- `results.json`：最终一轮实际执行结果。
- `hook-harness.app/Contents/Resources/app/hook-harness.cjs`：最小 fixture、生产 loader 调用及各场景执行代码。
- `isolated-user-data/`：本实验独立数据目录，不属于真实 IDE 配置。

复现时在该独立副本中启动 `Contents/MacOS/Electron`，显式指定证据目录内的 `--user-data-dir`，并使用 `--disable-background-networking --no-first-run`。服务地址由 harness 临时分配，不依赖本机正在使用的后端。

## 后续真实重载取证

用户确认窗口在前台后，CUA 连接恢复。主控按既有授权在 Settings 上下文中仅执行一次受主机/路径保护的 `location.reload()`，没有重新启动 IDE 或后端。真实 Network 观察到 `GET /main.js`、script、原服务返回 304 Not Modified、`Cache-Control: no-cache`、存在 ETag、约 1 ms、0.2 kB 传输与 11,463,990 bytes 原文，未观察到中文缓存重定向；设置页仍显示英文。DevTools 随后收起。结果只能证明回退持续，不能证明钩子没有执行或确定拒绝阶段。

主进程的 stdout/stderr 均为 `/dev/null`，固定 Hub 诊断前缀的系统日志查询为空，当前日志不可追回。installed 主入口的完整 ESM AST 已核对顶层绑定、顶层 block 提升 var 和自由全局的直接赋值，没有 URL/process/Buffer/console/timers 等同名遮蔽证据。继续保留真实 frame 条件及 validate 阶段为未知。

脱敏真实重载记录保存在 T28 官方样本证据根的 `live-settings-reload-network.json`；没有保存请求头或业务数据。

## 更贴近实机的后续反证

另建独立隐藏 Electron 副本，复刻真实 renderer 特征参数并开启 `site-per-process`，构造 `vscode-file → vscode-webview → sandbox HTTP`。三级 frame 的 OS 进程不同，实际 requesting frame 的 URL/origin 正确且未 detached；逐字节提取的 installed 工厂仍成功重定向，原文后端请求数为零，实际脚本执行中文。合成 acquisition 延迟 150 ms，回调约 153 ms，资源总耗时约 310.5 ms，包含两次 acquisition。该实验反证“真实参数或跨进程 iframe 本身必然造成缺 frame”，不是本机故障复现。

本轮临时证据根为 `/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/t28-oopif-electron-hcv7xgrv/`。`results.json`、提取的工厂及独立 app 中的最小 harness 保留，退出码为 0；未修改真实安装或用户数据。官方 Electron 39 文档允许导航/销毁后的 frame 缺失，但不能仅据此放宽当前门禁。

当前已准备经独立审查和临时 1.5.0 CLI 验证的最小脱敏阶段日志候选；它只修补诊断缺口，不宣称解决英文回退。真实诊断实装及重开 IDE 尚待授权，详见 T28 任务。

## 后续授权诊断实装与真实成功链

用户随后明确交回电脑，授权已说明的诊断安装和正常关闭/重开；本节更新前文只读调查的阶段边界。主控从旧源码导出仅叠加已审查诊断实现的独立源码，保留当前 1.5.0 的目录和词典，未安装仓库中的 1.5.1 适配模块。目标退出及候选门禁通过后完成安装，14 条 current/original 记录和严格代码签名通过；active、原件、运行件、缓存和代 manifest 均未变，用户语言配置未写入。

**事实，真实 UI**：正常重开后，设置通用页、账户页及智能体首页中文；关闭并再次打开设置页后账户仍中文；模型菜单中的“模型 / 新 / 提示 / 查看用量 / 主智能体”中文。未改变设置或模型，未发送消息。

**事实，真实阶段日志**：固定前缀提取 `hook_active` 1 次、目标/资格/frame 各 3 次、`decision_redirect` 和 `served_200` 各 3 次。每次 acquisition、owner 前后及 revalidation 均通过；没有拒绝、超时、native 决策或 503。脱敏记录为 T28 证据根中的 `diagnostic-live-stage-log.json`，安装和最终哈希复核分别为 `diagnostic-live-install.json`、`diagnostic-live-postcheck.json`。

**结论边界**：本次证明现有 1.5.0 中文缓存可以在真实 IDE 冷启动和设置页重开时成功交付。此前失败阶段仍未知，没有在诊断安装后再次出现。诊断实现与重启同时改变运行条件，不能将成功视为原缺陷根因已修复；先前合成失败和缓存机制也仍不能升级为主根因。当前保留阶段日志，使再次回退时可直接定位门禁，不清空用户数据或放宽身份检查。1.5.1 本机切换、Windows 原生安装/UI 和 Git 发布均未执行。

## 后续授权 1.5.1 启用后的交付结果

用户随后授权本机启用 1.5.1，Windows 原生验证留待切换环境。完整组合候选经独立审查、真实 bundled Electron 临时安装/幂等/恢复 2/2，以及隔离生产 CLI 的 1.5.0→1.5.1→1.5.0→1.5.1 与完整 app 恢复六阶段验证后，主控正常退出并对真实 IDE 执行显式更新；旧代、原始备份和用户语言配置字节保持，14 项记录和严格签名通过。

实际监听进程的路径、运行件摘要及祖先链与 IDE 绑定的 1.5.1 active 相符。真实设置 iframe 对应端口的原文为 11,639,965 bytes / SHA-256 `aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706`；新缓存为已审查的 `545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389`。真实主进程阶段日志记录 3 次重定向及 3 次 200，没有拒绝、超时、native 或 503；原生 UI 确认设置、账户、模型菜单及设置页再次打开均中文。证据分别为 `mac151-runtime-proof.json`、`mac151-live-stage-log.json` 和最终 `mac151-live-postcheck.json`，完整收尾见 T28 任务。

首次重开曾出现空白加载，随后无需清缓存、修改产品或重启后端便完成渲染；等待原因和精确耗时未定。控制台 `ListCommands not implemented` 在升级前 1.5.0 的日志同样出现，不能据此归因为 1.5.1 新回归。没有取得原“重汉化后英文”的失败阶段，故本轮结论仍是当前交付通过、原缺陷根因待复现，不将版本升级或诊断覆盖层宣称为根因修复。
