# T28 - agy 1.5.1 双平台适配与英文回退调查

> 角色：coder
> 负责人：前端适配代理、受管准入代理；主控集成与验收
> 需要技能：auditing-antigravity-localization、defect-investigation、implementation-verification、git-workflow、ponytail
> 状态：macOS 1.5.1 已启用并通过真实安装/UI 验收；Windows 原生验证待用户切换环境，原英文回退根因仍待复现
> 风险等级：L3
> 审查策略：独立 reviewer；主控最终核对跨平台与授权边界

## 目标与背景
官方 macOS arm64 / Windows x64 清单已为 agy 1.5.1。用户最初要求完成代码与隔离验证，调查截图中设置/模型菜单整体英文的交付退化，并禁止切换本机版本；后续明确授权本机启用 1.5.1，见文末分阶段授权与实装结果。任务开始时 macOS 受管后端为 1.5.0，新旧前端摘要不同。截图只证明显示英文，不能据此认定后端升级或安装已回滚。

用户补充：截图来自本机 Mac，原本中文，重新运行汉化后变英文。当前只读 UI 已确认此现象。受管 runtime 读取当前安装配置可取得正确中文缓存；观测主进程身份的独立 loader harness 经实际 lsof/ps 可交付同一缓存，尚不能替代真实 GUI 请求拦截证据。另需评估版本白名单能否改为受管目标路径与官方身份准入；此问题先形成设计结论，路径定位不能替代内容/签名信任，也不能移除前端哈希与规则绑定。

## 允许修改与所有权
- 前端代理：新增 `translations/rules/agy_hub_web_151/`、`translations/rules/index.json`、`rules_loader.js` 中模块声明、`tests/test_hub_151.js`、必要最小 fixture、`package.json` 测试入口。
- 受管代理：`managed_agy_profiles.js`、必要的 `managed_agy.js` / `patch_cli.js` / `managed_runtime.js` / `hub_loader.js` / `patch_core.js`、相应既有测试。先定位机制问题再修改；不得放宽身份/签名/完整消费门禁。
- 主控：本任务、`docs/architecture/CURRENT.md`、必要治理事实同步及隔离证据整合。
- 相邻文件若有必要先向主控报告，保持单一活跃写入者；不得回滚其他执行者改动。

## 禁止修改
真实 IDE、共享 agy、本机 active/generation/备份、用户配置与会话；不结束或启动真实 IDE，不提交/推送/tag，不引入依赖，不修改历史身份或重写历史报告。

## 实现清单
1. [x] 校验两平台官方清单/资产摘要并严格提取前端，确认内容相同。
2. [x] 根据新原文迁移精确规则并审计新增缺口，保持受保护字段和动态内容。
3. [x] 加入新后端/前端准入与缓存身份，保留旧代校验和回退能力。
4. [ ] 本机真实英文现象已确认，隔离反证已完成；尚未确定真实主进程的首次放行阶段，不能称根因已修复。
5. [x] 完整候选语法、实际消费、隔离生产 HTTP 工厂交付、正负向与回归检查；后续 macOS 真实 GUI 交付通过，Windows 原生 GUI 待环境。
6. [x] 临时副本安装/幂等/恢复、独立代码审查与主控验收；按后续授权完成本机 1.5.1 切换，旧代保留。

## 验收标准与验证契约
- 仓库为执行目录；官方资产与临时副本置于系统唯一临时目录，不进入仓库。禁止执行下载的 Windows EXE。
- 两平台分别验证官方清单 SHA-512，macOS 原件验证固定 Google 身份；Windows 原生签名若环境不可用必须明确未验，不以 macOS 证据替代。
- 新前端只绑定真实 SHA-256，所有声明规则由生产编译器完整消费，候选完整 classic JS 解析通过。未知哈希/损坏缓存/重叠规则继续拒绝。
- 设置/模型菜单截图关联的稳定原文确认中文候选；保留第三方 payload、模型 ID、URL、路径、占位符和回调。
- 旧 1.5.0/1.4.12 代可继续校验，默认重装不自动跟随共享槽升级，显式更新与启动分离。
- 使用既有 `node --test` 受影响模块、显式干净样本/官方 raw 输入及隔离临时 app；不得将合成测试称为实机 UI。
- 运行 `npm run governance:check` 与 `git diff --check`，失败如实记录并修复关键契约；不以扩大超时或放宽门禁制造绿色。
- 高风险链路需正向、负向、回归、失败不写入与精确恢复证据。真实安装/UI及 Git 发布不在授权内。

## 风险与收口
新增版本可能改变压缩符号和动态渲染 seam；不可机械复制旧词典而未验证原文。已确认截图来自当前 Mac；首次放行阶段仍未知，调查必须区分事实和推断。真实 Windows 验签/安装及本机中文交付仍保留独立证据缺口。

## 目标路径与版本策略评估
- 当前运行入口已从 IDE 绑定配置和 active generation 选择绝对路径，不执行 PATH 中的 `agy`；共享槽仅用于首次准入/显式更新的候选来源，不能证明当前 IDE 正在使用它。
- 单独锁定共享槽路径仍会随文件被替换而改变后端。应锁受管代的实际路径、已准入内容身份及 IDE 进程归属，而不是只信文件名或版本输出。
- 后端版本白名单与前端适配是两个问题。Windows 已按官方产品清单及原生签名动态准入后端，前端另按内容哈希选词典；未知前端明确保留原文。
- macOS 可以沿同一原则设计动态准入，但必须补齐官方归档/原件/产品身份/固定签名策略的完整契约，不能以“路径正确”替代。本轮仅增加已核验的 1.5.1 身份，未放宽既有 macOS 准入策略。
- 前端哈希绑定必须保留；取消版本号白名单不会使未知前端自动适配，也不能修复当前已知 1.5.0 中文缓存没有交付的问题。

## 最终代码候选与验收记录

- 两平台官方资产分别按各自清单核对 SHA-512，严格提取的前端逐字节相同：11,639,965 bytes，SHA-256 `aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706`。
- 最终为 17 片 / 835 条精确规则。规则 SHA-256 `46db2e8d902d8b19883c0d07f05a1857a6ba84559f60856738a074b316cb2af7`；候选 11,681,747 bytes，SHA-256 `545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389`。
- 独立审查关闭摘要未同步的 P1，以及读取 `result.data.Skipped` 时协议键被翻译的 P1；后者的实际消费者回归修前失败、修后通过。六个仅用于遥测的参数恢复英文，保留可见标签中文。旧词典、旧前端/运行件身份不变。
- 独立二审：[review_20261106_T28_agy151_reviewer.md](../../reviews/2026-11-06/review_20261106_T28_agy151_reviewer.md)。主控最终只放行源码及临时候选，不放行真实部署或当前英文问题“已修复”结论。
- 1.5.1 适配阶段的代码/测试/资产快照共 26 文件，摘要 `f00e123e74381e663c759cdc8cc36ddb35ac1fc64a290184a7a5da2b48852398`；记录在临时证据的 `source-snapshot-final.json`，没有创建提交或修改 Git refs。后续诊断候选另行记录快照与审查，不复用该适配快照冒充诊断已通过。

临时证据根：`/private/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/agy151-evidence-_zgmyznh/`。官方文件、候选、日志与只读基线均留在仓库外，不对外发布。

| 检查 | 实际结果与证据边界 |
|---|---|
| `node --test tests/test_hub_151.js`（显式双平台 raw 与新原文） | 最终 12/12，通过；包含协议键、遥测字段、动态内容、未知 source 及缺失规则拒绝；不是真实 UI |
| 独立新 151 + 旧 150 + native audit 定向验证 | 31/31，通过，0 跳过；完整 835/835 消费、完整 classic JS 解析；命令与输出见二审 |
| `npm run rules:audit -- --sample-dir <隔离样本> --rules <显式定向规则>` | 151 模块 835/835 单命中、0 重叠；五个原生模块在该定向输入为空列表，未以此宣称全仓审计通过；证据 `151-rules-audit.json` |
| 官方 macOS 原件与真实 bundled Electron 临时 CLI | 最终冻结 tuple 的 2/2 通过，0 跳过，72.0 秒；官方签名、受管代、安装、幂等、共享槽不跟随、物理文件精确恢复及签名恢复；`mac-official-cli-validation-protocol-fixed.log` |
| 隔离生产 HTTP 工厂 | 200 / no-store / 与冻结候选逐字节相同，完整语法通过；acquire 2 次、owner 4 次、revalidate 2 次；managed/owner 使用合成适配器，不能代替真实 GUI；`151-production-http-factory.json` |
| 受影响 Node 合约组 | 186 collected，135 passed，49 skipped，2 failed；失败均为既有 CLI 合成样本在 macOS 使用非 `.app` 路径，已在 `git archive HEAD` 的全新基线重复 2/2 失败；不放宽生产门禁，不称整组通过；`affected-contracts.log` / `baseline-cli-fixture-failures.log` |
| Python `LocalizationRuleCoverageTests` | 2/2 通过 |
| `npm run governance:check` / `git diff --check` | 20 个关键路径治理通过；差异格式通过 |

初次原生验证错误使用 `/var` 符号链接路径，安全门禁正确拒绝，改用真实路径后继续；中间测试的重复变量声明和规则收口摘要失配已修复。旧候选通过记录没有代替最终 tuple 的验证。

## 尚未完成的真实运行态调查

- 本机 IDE / agy 保持原进程、原 1.5.0 active；真实安装、运行件、缓存、active 和备份清单共 9 个关键文件摘要与任务开始一致。
- 已只读观察真实设置页英文、原文 decodedBodySize 与 `no-cache` 重验证相容；缓存文件和离线 acquisition 正常。隔离 Electron 反证没有把缓存、Service Worker、并发或常规 frame 条件确认为根因。
- 用户已授权仅重新加载设置页；最初 CUA 重绑及重置持续返回 `noWindowsAvailable` / `timeoutReached`，当时未执行。用户随后确认窗口在前台，连接恢复，已在正确的 Settings 上下文仅执行一次受路径/主机条件保护的 `location.reload()`，没有重启 IDE、修改安装或切换版本。
- 08:47 的真实请求为经典 `GET /main.js`、script、304 Not Modified、`Cache-Control: no-cache`、有 ETag，Network 显示约 1 ms、0.2 kB 传输与 11,463,990 bytes 原文；没有观察到重定向，设置页仍英文。脱敏证据为 `live-settings-reload-network.json`。这些事实仍不能区分钩子未调用、资格/frame 拒绝或校验失败。
- 主进程标准输出和标准错误均指向 `/dev/null`，按固定 Hub 诊断前缀筛选的系统日志为空，现有回退诊断不可追回。完整 ESM AST 未发现 URL/process/Buffer/console/timers 等注入工厂自由全局的同名顶层绑定，模块遮蔽假设被反证。
- 仍需取得真实主进程请求及校验阶段结果，才能定位或修复此次英文回退。另 Windows 原生 Authenticode、NTFS、完整安装和真实 UI 尚未在 Windows 环境执行。
- 未跑仓库全量测试，未发送业务消息，未提交、推送、打标签或发布。

## 后续最小诊断候选

真实回退日志不可追回，故在仓库准备可审查的诊断候选，属于已授权本地代码与隔离验证；不自动安装到当前 IDE，不改变当前后端或缓存。它修补可观察性缺口，不宣称修复英文回退根因。

- 所有权：受管代理修改 `hub_loader.js`、`patch_core.js`、`tests/test_hub_loader.js`、`tests/test_hub_integration.js`；必要时仅扩充 `tests/test_managed_runtime.js` 既有交付用例。主控负责临时候选与文档，新上下文 reviewer 独立审查。
- 复用原生主进程 `logService.warn`，由现有注入闭包将可选 reporter 传入 `redirect(details, callback, report?)`。不新增日志侧文件、事件总线或更新机制。
- 只允许固定阶段分类和单调非负整数耗时；不得记录请求 URL/端口/路径、frame/owner/进程标识、请求头、错误原文、缓存哈希或候选数据。
- 目标为规范回环地址的精确 `/main.js`。先观察目标出现，再区分 method/resourceType 资格、frame、acquire、owner、revalidate、timeout、redirect/native 和内部 200/503。非目标无逐请求日志；仅首次带 reporter 的调用可发一次 `hook_active` 生命周期标记，以确认钩子实际运行。
- 门禁、原生安全拒绝、singleflight、路由有效期和原回调 exactly-once 保持。日志 sink 失败只隔离观察异常，不吞业务校验错误或改变回调结果。
- 验证范围：受影响 Hub 单元/集成、显式干净样本实际 seam 和完整 ESM 语法、超时晚到/失败回退/503/日志隐私/抛错 sink 回归，以及临时 app 在受管 1.5.0 上的安装/幂等/恢复。不扩大到全量；835 条规则及 profile 未变范围复用有效证据。
- 若后续需要写真实安装或关闭/重开 IDE，必须先完成候选与独立审查，再取得缺失部分的明确授权；此前只有一次设置页重载授权。诊断实装也不得自动升级到 agy 1.5.1。

### 诊断候选结果与实装边界

- 已实现并冻结四文件，新增 reviewer 独立审查通过：[review_20261106_T28_hub-diagnostics_reviewer.md](../../reviews/2026-11-06/review_20261106_T28_hub-diagnostics_reviewer.md)。19 通过、6 项 Windows 平台跳过、0 失败；干净样本真实安全 handler 和完整 ESM 为 1/1；缺省 reporter 无时钟依赖、抛错 reporter 不改变 200/503/拒绝/回调次数的独立反证通过。
- 诊断覆盖层快照为 `source-snapshot-diagnostics.json`，摘要 `8ea2102a1985fb7f92c8c76fc46c9cf0751fb27e35fcbdd56fbaf2056fa73d45`。它不替代上面的 1.5.1 适配阶段快照。
- 为保持当前运行链，单独从 `5cc5099` 导出完整临时源码，仅叠加 `hub_loader.js` / `patch_core.js` 两个运行文件及三份验证测试；该包不包含 1.5.1 新模块。9 个准入 profile 与当前安装嵌入配置逐字节相同，保留 866 条 1.5.0 规则。
- 临时诊断源码位于证据根的 `diagnostic-source-urdf2c7n/`，清单摘要 `329385fdab13691a216f5942b0d46d81ce3ea285bf2350739e49bcd2edba5939`；四个被审查文件与该导出和快照一致。不发布此临时包，不创建 Git refs。
- 官方 1.5.0 原件从当前已核验受管原件复制到临时样本，不通过 PATH CLI 选择。真实 bundled Electron 的官方代生成与完整临时 app 安装/幂等/精确恢复 2/2 通过，0 跳过，73.8 秒；`diagnostic-150-cli-validation.log`。
- 已用上述诊断源码对真实安装执行只读 `check`：IDE 2.6.0、active 1.5.0、translated 模式；14 条 current/original 备份记录逐项核验，9 个关键文件与起始基线一致；`diagnostic-live-preflight.json`。没有结束或启动真实进程、改写应用或切换 active。
- 取得真实主进程阶段日志还需要安装这个诊断候选并关闭/重开当前 IDE；这是与“仅重载设置页”不同的操作，仍等待明确授权。即使获准，也只使用上述当前目录/规则的诊断源码，保留当前 1.5.0 后端与缓存，不运行 `--update-managed`。

### 后续授权

用户在确认下一步为保留 1.5.0 的诊断实装后，以“好了电脑交给你你来看下吧”明确交回当前电脑继续执行。主控已说明范围为检查、诊断安装、关闭/重开及日志读取；不包括升级 1.5.1 或 Git 发布。已通过原生 UI 正常退出精确目标 IDE，写入前继续核验进程、候选摘要、版本绑定备份与 active。

### 授权后的真实安装与 UI 结果

本节更新前述“尚未实装/待授权”的阶段状态；此前只读与候选记录仍为历史证据，不改写为真实安装结果。

- 使用上述独立诊断源码，在目标 IDE 正常退出且精确进程检查通过后执行生产安装门禁；禁用用户语言目录写入，没有运行受管更新。安装成功，14 条 current/original 记录逐项核验通过，严格代码签名通过；`diagnostic-live-install.json`。
- 真实主入口变为已审查诊断实现，SHA-256 `e92fdbcb74c9cfba16be5c14e2c3c7eb7f692c4a2c35eb9c5ee2cb68e9f60767`，核心备份 manifest 随事务更新。其余起始基线 7 个文件摘要不变，包括 `product.json`、扩展入口、active、代 manifest、原件、运行件和中文缓存；`diagnostic-live-postcheck.json`。并非“真实安装完全未动”，而是仅部署诊断覆盖层，后端仍为 1.5.0，保留原 9-profile 目录和规则。
- 正常重开后通过原生可访问性树确认：设置通用页、账户页及智能体首页中文；关闭并重新打开设置页后账户仍中文。模型菜单的“模型 / 新 / 提示 / 查看用量 / 主智能体”中文，模型名称保持。未更改模型或设置值，未发送业务消息。
- 最新真实主进程日志只提取固定前缀的阶段及整数耗时：`hook_active` 1 次，`target_seen` / `eligible_ok` / `frame_ok` 各 3 次，`decision_redirect` / `served_200` 各 3 次。acquire、owner 前后和 revalidate 均成功，未出现 native 决策、拒绝、超时或 503；`diagnostic-live-stage-log.json`。不保存原始日志或账户/请求数据。
- **事实**：本次冷启动及设置页重开成功交付现有中文缓存。**未确定**：之前那次英文回退发生在哪个阶段；它没有在本次重开后重现。诊断代码与重新启动同时改变了运行条件，不能据此将诊断日志认定为业务修复，也不能认定重启、缓存或某项门禁为主根因。
- 主控最终验收只放行本次诊断安装及已观察的中文 UI；1.5.1 源码/临时候选证据保留，未切换本机 1.5.1，Windows 原生安装/UI 缺口不变，未提交、推送、打标签或发布。后续若再次出现英文，可由当前已部署日志区分失败阶段，不需要先放宽信任门禁或清空用户数据。

### 本机启用 1.5.1 的后续授权及验收计划

用户明确要求“继续把 Windows 和 macOS 的 1.5.1 适配验证收尾，本机也可以启用 1.5.1”，随后说明“我会换环境，你处理好mac侧”。本阶段主控负责 macOS 候选、真实安装及正常关闭/重开；Windows 原生验证留待用户切换环境。此授权取代此前禁止本机版本切换的阶段边界，不包括 Git 提交或发布。

- 复用未变前端、准入和诊断代码的独立审查及正负向证据；冻结完整组合源码，独立复核交集与显式升级/回退步骤，不重跑无关全量。
- 用已核验的官方 1.5.1 原件和干净签名 app，在隔离目录执行生产 CLI 安装/幂等/精确恢复，补验诊断与新前端组合；仅主控操作真实安装。
- 真实写入前再核对 IDE 版本/commit、精确进程、current/original 清单及旧代摘要，使用显式官方原件执行 `update-managed`，不从 PATH 或共享槽选版本。用户语言配置保持，保留旧代；失败走生产事务恢复，必要时显式回退旧 generation。
- 实装后核对 active 1.5.1、运行路径/归属、签名、缓存、备份、真实阶段日志和设置/账户/模型菜单。没有新的拒绝或损坏时不清空用户数据。原英文故障根因依然独立记录，升级成功不等于根因修复。

### macOS 1.5.1 收尾结果与主控最终验收

- 完整组合源码冻结为临时 `combined-151-source-5ataf5be/`，259 文件清单 SHA-256 `f8031ecba8baeb7728449ca8879e912f2bdef371cf7d2141985c302ec493b615`。独立 reviewer 确认与既有适配 26 文件及诊断 4 文件快照逐字节相同，原 9 个 profile / 6 个 frontend tuple 全保留；本次新增一个 macOS profile 和一个前端 tuple。没有新增产品代码修改。
- [组合独立审查](../../reviews/2026-11-06/review_20261106_T28_mac151-combined_reviewer.md)通过，无 P0-P3 发现；静态交集、显式更新/回退、备份事务和真实实装计划已复核。主控不以此报告替代下列真实安装/UI 证据。

| 检查 | 实际结果与证据层级 |
|---|---|
| 组合源码实际 bundled Electron 临时 CLI | 2/2 通过，0 失败/跳过，69,735.777959 ms；安装、幂等、精确恢复及物理 ASAR/JSONC；`combined-151-cli-validation.log` |
| 实际生产 CLI 升级/回退隔离补验 | 退出码 0，六阶段通过：旧诊断 1.5.0 安装 → 1.5.1 更新 → 未知原件拒绝且不切换 → 回退 1.5.0 且旧 active 精确相同 → 再更新同一 1.5.1 代并幂等 → 完整 app inventory/签名恢复；旧代与原始备份保持；`mac151-upgrade-proof.json`。这是临时 app，不是真实用户安装回滚 |
| 真实写入前预检与停止状态 | IDE 2.6.0 / 目标 commit、14 条 current/original、严格签名和旧 active/代字节通过；原生 UI 正常退出精确目标，安装与受管目录匹配进程为 0；`mac151-live-preflight.json` |
| 真实显式更新 | 生产 `update-managed` 指定已核验官方 1.5.1 原件，不调用 PATH CLI、不跟随共享槽；active 1.5.1、translated，14 条 current/original 与严格签名通过；旧 1.5.0 四文件及原始备份不变；`mac151-live-install.json` |
| 实际运行身份与 HTTP 原文 | 精确 active 运行路径仅一条进程，其 SHA-512 与准入运行件一致，祖先链归属精确目标 IDE；从真实设置 iframe 观察的 HTTP 端口由此进程监听。直接原文请求 200 / 11,639,965 bytes / source `aaf995…a706`，与官方前端一致；`mac151-runtime-proof.json`。后端还有另一个监听端口，未将“只存在一个端口”错误当作身份契约 |
| 真实中文交付日志 | 目标/资格/frame 各 3 次，redirect/200 各 3 次，acquire/owner/revalidate 均成功，拒绝/native/超时/503 为 0；`mac151-live-stage-log.json` |
| 真实 UI | 设置通用、账户和模型菜单中文；关闭再打开设置页、再次进入账户仍中文。没有改变模型、权限或账户开关，没有发送业务消息。开发工具已收起，停留账户页 |
| 重开后最终复核 | 生产 `check` 确认 active 1.5.1；14 条当前/原始记录、旧代四文件、原始备份和严格签名通过；两处用户 argv 存在性/字节、active-language-pack 字节均保持；`mac151-live-postcheck.json`。既有安装链仍处理派生语言包缓存，不声称完全未处理缓存 |

首次重开时曾观察到页面空白加载，随后在没有修改产品、清缓存或重启后端的情况下完成中文渲染。未测定精确启动耗时，未确定等待原因，不以此宣称性能改善。控制台出现的 `ListCommands not implemented` 在升级前 1.5.0 会话日志中同样存在（两次命中），不能据此认定为新增回归；`NODE_ENV` 为 workbench polyfill 警告，未证实其导致等待。

主控最终验收：放行 macOS 当前 1.5.1 中文交付及已执行的安装范围；当前应用可继续使用，旧代保留。原“运行汉化后变英文”缺陷没有再次复现，仍不宣称其根因已修复。Windows 原生 Authenticode/NTFS/安装/回退/GUI 留待用户切换环境；既有 1.4.12→1.5.0 Windows 用例不得重命名为 1.5.1 已验。没有全量重测、真实用户安装 revert、Git 提交、推送、tag 或发布。
