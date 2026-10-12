# LS 初始化与工作区恢复依赖调查

日期：2026-10-12。目标：Antigravity IDE 2.5.5，commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，真实安装 `/Applications/Antigravity IDE.app`。本次只读源码及相关初始化日志，仅新增本报告；未修改产品、规则、测试、真实安装或签名，未操作进程、UI、会话存储或凭据。T02/T03/T04 和其他执行者的改动保留。

## 结论与级别

**旧轮 P1 初始化故障已恢复；当前会话阻塞假设已被真实 UI 结果反证。** 旧轮 `20261011T224057` 机器 LS 启动握手超时，未发布本地 machine info。主控正常退出并重开同一候选、未改字节或重签后，新轮 `20261012T063711` 的机器 LS 和两个窗口的工作区 LS 均成功初始化，未再出现 singleton 未初始化错误。随后主控观察到中文模型回复、自动中文标题，以及文件读取、搜索、缺文件失败和成功命令执行。新轮初见的 processing 是观察中的进行态，不能继续列为当前 P1 会话阻塞。旧启动超时促因仍未定，不能称为产品代码修复已完成。

**已排除本轮主要假设的直接机制。** `00-workspace-behavior.json` 第二条新增的恢复 `await` 位于扩展 LS singleton 的 `initialize` 和 `await initAsync` 之后；它不能在这条顺序执行路径中阻止更早的 singleton 首次初始化。即使恢复命令一直不返回，singleton 也已经存在。不能据此将本次运行态故障归因于这个 `await`，也不能靠去掉 `await` 宣称修复。

**推断：旧轮主进程发生长时间停顿。** 原有 60 秒启动计时器约 326 秒后才被处理；LS 的内层日志时间与主进程接收批次相差数分钟。同步钥匙串操作是合理候选，但没有主线程栈或许可时间，尚不能证明它就是停顿来源。用户确认每次重签后会出现钥匙串访问提示；主控的 adhoc 签名验收已通过，此项仅继承主控证据，调查者未重新签名或读取凭据。新轮主控未见钥匙串提示，启动不再有同样的分钟级停顿。

**P2 独立恢复风险，未证明与旧初始化故障有关。** 当前版本的 bundle/manifest 中没有找到 `workbench.action.smartFocusConversation` 注册或贡献；其引用只有扩展及主进程的转发调用。恢复规则先消费并删除待恢复映射，再等待命令。未知命令会进入 workbench 的 `*` 激活等待，原生 30 秒 race 到期后才失败；这个风险需要单独核验恢复功能，不能等同于永久 activation/LS 环依赖。

## 基线与精确位置

干净原始样本为 `/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA`。安装源码位置均相对 `Contents/Resources/app`；压缩 bundle 用行、列及符号定位，不把整行当作精确变更范围。

| 位置（当前 installed） | 直接证据 |
| --- | --- |
| `extensions/antigravity/dist/extension.js:3`，列 880776，`async function ce(e)` | 导出的扩展激活函数，依次执行早期初始化、工作区 LS 初始化、命令注册和最终恢复。 |
| 同文件第 3 行，列 882226 | `U.M.initialize(e),W.r_.initialize(e),await W.r_.getInstance().initAsync()`。这段及其后续订阅共 192 字符，与干净样本逐字一致。 |
| 同文件第 3 行，列 891580 | activated 事件后的新增恢复规则；只有此处等待恢复命令。 |
| 同文件第 3 行，列 971770，模块 32266 | `LanguageServerClient` singleton 仅在 `initialize` 中赋值；`getInstance` 在未赋值时抛 `LanguageServerClient must be initialized first!`，模块中没有清空 singleton 的路径。 |
| 同文件第 3 行，列 979329，模块 32309 | 周期性错误来自 auth-session change 的 status 查询 catch，不是激活函数的异常栈。 |
| 同文件第 3 行，列 1758225，模块 79106 | `getCascadeIdForCurrentWorkspace` 只查询 `globalState` 和当前 workspace URI；有映射时发起删除映射，没有 LS 或激活服务依赖。 |
| `out/main.js:4626`，列 40650，`dqe._start` | 机器 LS 启动、等待端口报告、发布 machine info、初始化主进程 client。2937 字符整段与原始样本一致。 |
| 同文件第 4626 行，列 36757，`waitForLanguageServerStart` | 60 秒计时器；只有 extension-server 的 `languageServerStarted` RPC 回调才 resolve。 |
| `out/vs/workbench/workbench.desktop.main.js:8569`，列 22697 | local bridge 订阅 `uss-lsClientMachineInfos`，找 `resource === ""`；缺记录时日志并 return，不 resolve 初始化承诺。418 字符整段与原始样本一致。 |
| 同文件第 5864 行，列 6578，`CommandService._activateStar` | 未注册命令等待 `*` 激活或原生 30 秒 timer；随后 `_tryExecuteCommand` 抛 command not found。 |
| 同文件第 8787 行，列 10545 | renderer RPC 的 `waitTillLanguageServerInitialized` 等待上面的初始化承诺。 |
| `out/main.js:50`，列 21495，`EncryptionMainService.decrypt` | `async` 方法内部同步调用 Electron `safeStorage.decryptString`，没有 `await`；与干净样本逐字一致。 |

当前恢复规则与 `HEAD` 及 T04 冻结中的规则逐字一致，SHA-256 为 `813b3ad67f5ae541f259910916c5da8506b88a8c2f4a81c26f8edf98a607a298`；冻结 identity 为 `6f88ab27cac00ccb4e61b46fcea7bddffbee26dd2ebfe56dd1592fc62c59a591`。该行为不是 T04 模型/通知增量才新增的。

## 两条初始化链及反证

机器 LS 链：主程序注册 IPC channel 时实例化机器 LS service → `_start` 初始化主进程 extension server → 创建 60 秒 waiter → 解析 shell 环境 → spawn LS → 等待启动端口报告与进程 exit 的 race → 成功后记录进程、发布 `resource:""` 的 `uss-lsClientMachineInfos` → 初始化主进程 client。超时 catch 对仍存活的 LS 发出 SIGTERM 并抛错，发生在发布之前。该链不调用扩展 activation promise 或新增恢复逻辑。

扩展链：`*` 激活 → storage/auth/status 等初始化 → 等待已有 `Antigravity Agent` terminal 的 `processId` → 等待扩展自己的 extension server listening → 初始化 `ElectronMainLsClient` shim → 初始化并启动扩展工作区 `LanguageServerClient` → 注册后续命令与 UI → activated 日志 → 恢复映射/命令 → 激活返回。

`ElectronMainLsClient` 查询 machine info 是 fire-and-forget；没有 machine info 时记录错误并订阅后续更新，不在 activation 中等待它。因此不能把机器 LS 的缺记录直接当作扩展 singleton 尚未赋值的证明。长期 auth-hook 错误只能说明其调用时 singleton 不存在；实际停点可能在更早的 awaited terminal/processId、extension-server listening、1P connection check 或早期异常。当前日志没有阶段 trace，未读取用户 terminal 状态，不能选定唯一停点。

恢复路径的反证：正常控制流中 LS initialize 已完成，且没有 reset；无待恢复映射时甚至不执行恢复命令。非空映射且命令一直挂起会延后 activation 返回，但不使 singleton 消失。未知命令的 workbench 激活等待还有原生 30 秒 race，不能把该静态依赖画成没有退出边界的永久环。

原生 `antigravity.restartLanguageServer` 在上述工作区 LS 初始化之后才注册，其 handler 为 `await W.r_.getInstance().restart()`；`restartImpl` 重启扩展工作区 LS 并更新 port/CSRF bridge。它没有调用主进程机器 LS service 的 `restart`。因此此前原生命令重启不构成机器 LS 握手已经重跑或成功的证据。

## 本轮日志事实（脱敏）

只筛选 `logs/20261011T203340`、`logs/20261011T224057` 和续报后的最新 `logs/20261012T063711` 中的初始化、启动和错误标记；没有保存原始日志、启动 Args、token、业务标题、会话 ID 或内容。

| 旧轮 `20261011T224057/ls-main.log` | 事实 |
| --- | --- |
| 第 1、3 行，22:40:57.450 / .749 | 主进程开始启动机器 LS，完成 spawn。 |
| 第 11、13 行，22:40:57.783 | LS 监听 HTTPS/HTTP 随机端口。省略具体端口。 |
| 第 24 行，22:40:58.403 | LS 报 `Auth succeeded, refreshing features and managers`；不是未认证或直接拒绝认证的证据。 |
| 第 26、27 行，22:40:58.768 / .770 | local authority 缺 machine info。 |
| 第 28 行的接收批次，外层 22:46:23.114 | 批次包含内层从 22:40:59 起的 LS stderr；其中第 35 行内层 22:41:07.313622 报 `initialized server successfully in 9.531386542s`。LS 自身初始化不等于主进程握手成功。 |
| 第 251 行，22:46:23.117 | 主进程报 `Failed to start language server: Timed out waiting for language server start`。 |
| 第 261、265 行，22:46:23 | LS 收到 terminated，随后正常退出；符合超时 catch 终止路径。 |
| 全文件 | `LS started on port` 成功标记 0 次；没有可据此确认的发布成功。 |

前一轮 `20261011T203340/ls-main.log` 也有启动、spawn、等待超时与随后退出，未有成功标记。两轮都不能把正常 spawn、监听或认证日志当作 machine info 已生成。

旧轮两个窗口的扩展 IDE 日志各有 24 行 `LanguageServerClient must be initialized first!`，多为 auth refresh 的 status-hook 成对日志。此前 window2 的 `trajectory not found` 是运行中 LS 对 trajectory 请求的失败，不能作为“LS 从未启动”的证据，也不能推出汉化改了 trajectory ID；这两种阶段错误需分开。

主控续报：以原生正常退出、CLI 确认目标未运行后重开同一 R1 候选，未修改字节、未重签，未出现钥匙串提示；临时窗口出现先前未见的 `Antigravity Agent` terminal，新会话初见 processing，随后恢复回复和工具执行。以下是调查者独立只读核实的新日志：

| 新轮 `20261012T063711` | 事实 |
| --- | --- |
| `ls-main.log:1,3`，06:37:11.512 / .587 | 机器 LS 启动并 spawn。 |
| 同文件第 26、35 行 | 06:37:12.200 认证成功；LS 内层 06:37:19.758535 完成自身初始化。 |
| 同文件第 37 行，06:37:20.084 | `LS started on port`，spawn 后约 8.5 秒；本轮原有握手 race 已成功。 |
| `window2/.../Antigravity IDE.log:23`，06:37:22.996 | 工作区 `LS lspClient started successfully`。 |
| `window1/.../Antigravity IDE.log:23`，06:37:23.287 | 工作区 `LS lspClient started successfully`。 |
| 所筛选 main、renderer、exthost 与两个 IDE 日志 | 启动超时和 singleton 未初始化错误均 0；local info 缺记录只有 06:37:12 的启动前瞬态两行，成功后未再见。 |
| 06:39:02 起，本次读取时 | 机器日志及两个工作区日志各有 335 个 `GetCascadeTrajectoryGeneratorMetadata` 的 `trajectory not found` 标记；三个日志可能镜像同一错误，不能相加为 1005 个请求。 |

定向 RPC 扫描只看到上述 metadata 请求，没有 StartCascade、SendUserCascadeMessage 或 CancelCascadeInvocation 的错误标记。未读取 ID 或 payload，因而不能将 metadata 错误关联到本轮新建会话。相同安装字节可以成功初始化，永久尾部 await/LS 初始化环依赖假设不成立；初始化成功本身不替代会话成功，后续由主控真实 UI 结果补足。

最新主控 UI 续报仅来自隔离临时会话，调查者没有操作 UI 或读取会话数据；不保存回复、标题或请求内容：

| 主控观察时间 | 真实 UI 结果与边界 |
| --- | --- |
| 06:37 中文会话 | 已收到中文模型回复，自动标题也为中文；先前 processing 不再持续阻塞。 |
| 06:39 工具验证 | fixture 文件读取完成；grep 搜索返回 1 项；缺文件失败路径完成。 |
| 06:40 命令验证 | 成功命令已实际运行；第二条失败命令仍在验证，不能列为已通过。 |

这些结果反证“当前初始化后的新会话仍不可打开/回复或工具全部阻塞”。metadata 的 trajectory-not-found 仍是脱敏日志事实，但已不能单独支撑当前会话 P1 阻塞结论。取消、第二条失败命令和其他完整运行态矩阵以主控后续记录为准，本报告不扩大通过范围。

`exthost.log` 的 `No bundle location found for extension google.antigravity` 已做反证：它位于 `ExtHostLocalizationService.initializeLocalizedMessages`，缺 l10n bundle 时仅 log 并 return，不抛异常；不能作为扩展入口 JS 缺失或 activation 已失败的证据。`ls-main.log` 统一以 error 等级转录 stderr，其中包含普通信息日志，error 行总数不等于故障次数。

## 钥匙串候选的边界

源码事实：Electron 主进程的 encryption service 中 `async decrypt` 直接执行同步 `Ex.decryptString`；`async encrypt` 也直接执行 `Ex.encryptString`。若系统钥匙串许可使原生调用同步等待，主进程不能及时处理 LS 回调、stderr 和 timer。现有日志的分钟级接收延迟支持“主进程停顿”，但不能区分钥匙串许可、其他同步任务、系统暂停或日志输送延迟。

反证：机器 LS `_start` 没有直接调用 decrypt；当前 OAuth USS lifecycle 从应用存储初始化并返回状态，也没有 decrypt。主进程源码中一个明确的 decrypt caller 位于代理凭据处理，另有跨 IPC 的通用 encryption 服务入口。因此没有证明“LS 必须先读钥匙串才初始化”的直接先后依赖，不能据此改 OAuth 或安全配置。未查用户代理凭据、secret storage 或钥匙串。

安装签名导致钥匙串重新询问可能是促成因素，区别于翻译规则改坏 LS 控制流。四个相关核心片段（扩展 init、机器 `_start`、local bridge、safeStorage decrypt）均和原始样本完全一致。没有干净英文安装的运行态对照，故不能宣称原版也已实机复现或完全排除安装侧因素。

## 实际执行验证与最小回归契约

两次 Node stdin 脚本只在内存运行实际生产片段，所有服务和 kill 均为 mock，没有启动、连接或终止真实进程：

| 实际验证 | collected / passed / failed | 结果与证据层级 |
| --- | --- | --- |
| 从干净扩展提取 192 字符 LS 初始化段，拼接规则真实 source/target tail，以 `AsyncFunction` 执行 | 5 / 5 / 0 | 原始 tail、空映射、恢复成功、命令拒绝、命令永久 pending。pending 用例中 singleton 和 initAsync 仍先完成；属于生产片段反证，非真实 IDE。 |
| 从干净主 bundle 提取 waiter/resolve 方法及 `_start` 的端口等待到 machine-info 发布片段，以 `AsyncFunction` 执行 | 2 / 2 / 0 | 端口报告先到：先发布后 client initialize；60 秒 timer 回调先到：mock SIGTERM、不发布，后到的报告不能恢复已拒绝的 waiter。属于生产片段契约。 |
| 原始/installed 定向逐字与 SHA-256 对照 | 相同 | init 段 `041f921f…`、`_start` `ad623614…`、local bridge `83023ca7…`、decrypt `d5d2f25b…`；静态证据。 |
| `HEAD` / 当前规则 / T04 freeze 对照 | 相同 | 恢复规则非本次 T04 增量。 |

未跑完整离线套件、原始英文 IDE、UI 或安装事务：本次为只读诊断，没有产品修改；同候选真实重开和 UI 验证由主控执行，本调查只读核实新日志并注明续报来源。离线测试不替代真实 UI，主控已观察项目不扩展为整个运行态矩阵通过。只新增报告的格式检查另行记录在交付回报。

现有 `tests/test_patch_regressions.py:170` 的恢复测试主要断言目标含 `await executeCommand` 和代码顺序，不能证明命令已注册、恢复成功或 activation 可完成。后续行为修复的最小 regression 应复用生产 snippet，而不是再增加同样的字符串断言：

1. activation 的 LS initialize 在恢复前完成；空映射不调用恢复；错误不污染 LS singleton。
2. 在版本绑定干净 bundle 中核实目标恢复入口真实存在，并执行其依赖；覆盖未知命令、旧/无效映射、命令失败后映射保留或明确处理。
3. machine-info 只能在启动报告成功后发布；timeout/exit 不可留下假的就绪状态；正常重开能生成真实本地 info。
4. 同类抽样：local/remote authority、机器/工作区 LS 的选择与 restart 分别验证，不把一个路径的成功替代另一个。

## 最小安全下一步与修复边界

最小停顿复验已由主控执行：使用**同一当前已安装候选，不修改任何字节、不重新签名**，正常退出目标应用再正常打开。新轮没有钥匙串提示，日志确认机器及工作区 LS 成功。此项支持运行环境/许可状态造成旧轮停顿的候选，但没有直接证明钥匙串是原因。

初始化前置与主控已观察的回复/工具链已恢复；第二条失败命令及取消等剩余矩阵继续由主控在隔离临时窗口收口，不在用户业务窗口发命令。主控补充的旧轮“菜单关闭后命令不派发、部分窗口操作仍能工作”仅为主控 UI 观察，支持 IPC/主进程停顿候选，尚未被本调查独立验证。

当前不再按会话持续阻塞开展追加根因调查，也不把旧 metadata 错误当作新会话请求结果。若今后初始化超时再次出现，再追加无 payload 的 `languageServerStarted` 到达/处理时间、主线程停顿时间及扩展激活阶段 trace；若新会话再次失败，仅定位其当次入口和响应阶段。此类新增调查由主控按明确范围安排，不能通过读凭据、强制进程操作或修改安全配置获取证据。

当前不建议修改 LS singleton getInstance、吞初始化异常、给 machine-info 造默认值、延长启动 timeout、关闭 One LS 或改授权策略。这些会掩盖发布前置失败，不能修复上游停顿/握手。

恢复规则若独立复验失败，修复范围只应是版本绑定的 `antigravity_extension/00-workspace-behavior.json` 与最小生产契约测试，按 L2 行为改动评审。契约是使用真实可达的恢复入口、在正确生命周期恢复、失败不提前丢失映射；不能只把 `await` 改成 `void`，也不能扩展为通用产品功能。没有证据支持本轮修改语言服务二进制、真实会话存储或其他安装。

调查交付完成：旧轮握手失败边界、尾部 await 的直接反证、同字节真实重开后的初始化恢复，以及主控真实回复/工具执行结果均已记录。当前会话持续阻塞假设已被反证；旧轮停顿来源/扩展较早激活停点和独立恢复入口仍未决。未修改产品，不宣称旧故障促因已修复，也不将仍在执行的验证写为通过。
