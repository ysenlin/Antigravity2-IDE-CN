# T22 - 受管 agy、启动快路径与可恢复切换

> 角色：coder
> 负责人：受管存储/CLI 与运行时集成
> 需要技能：implementation-verification、defect-investigation、git-workflow；真实写入另用 releasing-antigravity-localization
> 状态：completed
> 风险等级：L3
> 审查策略：独立 reviewer，architect 最终验收

## 目标
macOS 已支持的 IDE 2.6.0 使用独立受管 agy 1.5.0 与安装时生成的中文脚本，启动不等待更新查询/下载或实时翻译；自动更新共享 agy 不会破坏已可用的受管汉化。

## 背景与根因
原扩展启动调用官方 acquisition/update 链，汉化同时依赖共享 ~/.gemini/bin/agy 及运行时获取和翻译 main.js。共享槽被官方更新覆盖后，旧补丁身份不再匹配，安装也可能因未知版本拒绝。只把官方更新器改为异步仍会执行同步文件操作与下载，不能作为启动快路径。

## 方案与边界（实施前定稿）
1. 保留官方 Ub()/共享 agy 目标及 IDE 官方更新配置。macOS 启动改为选择独立受管 generation；Windows 保留现有实现，本次不声称 Windows 受管或真实验证。
2. 每代按安装路径、IDE version/commit、平台和内容身份绑定，保存官方原件、实际运行 binary、预生成 main.js、manifest。active 只存有界 generation ID，所有路径由私有根推导；禁止软/硬链接或任意路径指针，不自动删除旧代。
3. 安装器使用源码维护的支持身份；可从已知共享官方原件或旧事务的已验证官方备份准备新代。manifest 不能自行扩大可信摘要。首次启动异步完整校验运行 binary/cache，一进程内按文件指纹复用结果，禁止跨启动以 stat 代替内容身份。
4. 中文脚本在安装时从可信 binary 内精确提取 main.js 并按现有唯一规则源编译。ZIP 有界解析、唯一 entry、长度/算法/源摘要校验，禁止任意解压。运行时不再 fetch 原 main.js 或翻译；保留监听进程身份、祖先链、随机路由、30 秒 TTL 与每次请求重新核查 owner。
5. 后端 READY 后才调度限频、有限超时的只读 manifest 查询；结果仅提示，不调用官方 Gc，不下载、不写共享槽、不切 active，不阻塞启动。错误记录为明确状态，不能冒充无更新。
6. 正常重装保留合法 active，即使共享槽已更新为未知版本。显式更新只接纳支持目录中的官方版本，核对下载/导入内容、签名、前端与规则后切换；未知新版本提示待适配并保留 active。回退也走相同校验，不通过修改 pointer 绕过支持身份。
7. prepare/activate/revert 由 CLI 在目标 IDE 与相关受管进程确认停止后执行。跨文件事务使用独占锁、启动可见 fence、durable journal、同文件系统 staging 与原子发布；app 候选写入及签名成功后 active 最后提交。失败仅恢复本事务识别的前后内容，第三方变化拒绝覆盖；崩溃后启动明确阻断，由 CLI 依据 journal 恢复，不猜测可用目录。
8. 保留旧 IDE 原始备份和历史 manifest 记录，外部标题补丁备份及其 manifest 原路径不变，新增迁移关联。活动 IDE manifest 必须更新为新候选的 patchedSha；更新前的完整 manifest 原字节持久归档在事务 before 中，原始备份文件不改写。第一版不恢复或重写共享 agy，避免与官方 updater 的锁协议竞争；从旧备份导入官方内容即完成受管迁移。卸载汉化不覆盖后来官方共享版本，保留代与备份。
9. 标题补丁为可选组件：只能标题转换/签名失败降级为已验证官方运行副本并明确报告；来源、身份、缓存、绑定或事务不合法仍阻断。未知未来 IDE shell 升级不在兼容承诺内，需要重新适配；已有受管数据保留。

### macOS 签名与崩溃恢复协议

- 在完整临时 app 副本写入固定候选并签名、严格验签；内嵌绑定使用真实目标路径。签名后冻结所有内容，真实侧只发布这些已验证字节，不再执行 codesign 或重新生成脚本。
- 比较完整副本签名前后清单，纳入新增、删除、修改、Mach-O、嵌套 CodeResources、mode 及影响验签的元数据。全部 before/after 内容在 journal 宣告可写前持久保存。发布前再核对真实输入基线。
- 每个真实替换均使用同文件系统 temp、fsync、atomic rename，目录持久化；恢复先完整预检所有目标仍属 before/after/已声明不存在集合，再进行恢复，遇第三方变化保留 fence 并拒绝覆盖。
- pointer 已提交但 journal/fence 未收口时，由明确持久 commit 状态决定恢复动作，不根据 pointer 猜测。fence 最后清除；正常幂等不复制/重签完整 app。
- 首次迁移前的旧 runtime 不识别新 fence，因此不能宣称完全消除用户同时重新启动的竞争。安装期间保持 IDE 关闭，并在真实发布、最终提交前重查进程；发现新启动立即阻断后续发布并保留恢复现场，不自动结束该新进程。

### 实机元数据边界修订（实施前架构确认）

- 两次真实入口均在事务开始前拒绝；真实 14 项代码、严格签名及旧备份保持，managed 无 active/fence/journal/lock，见 `real-entry-failures-safe.json`。
- 第一处为 bundled Electron 的 ASAR 虚拟文件系统：CLI 首次 require 前仅本进程设置 `process.noAsar = true`。独立实际 Electron 隔离安装/幂等/恢复、物理 archive、clone 清理、JSONC BOM/注释/大整数原文验证 2/2 通过，普通 Node 不受影响。
- 第二处为真实来源到临时 clone 的 19,108 项属性差异，全部只有精确键 `com.apple.provenance`，同一 11 字节摘要转换；单纯复制即可触发，真实来源前后保持。临时写回命令虽返回 0，读回仍为新摘要，标准原子替换也如此。不能以命令成功冒充保留原值。
- architect 基于三份 hash-only 实证批准：仅该精确键作为当前系统复制路径重新赋值的不透明元数据，从候选等价及回滚字节等价承诺中排除，记录存在性/长度/摘要；不直接写、删或伪造该键，不宣称与安全无关。其他属性包括用户/未知/FinderInfo/macl 继续严格，quarantine 保持原事务精确恢复，真实来源两次写前基线仍比较全部属性。
- 验收限定真实元数据临时副本和 bundled Electron 链：实际被修改文件的用户属性保留、其他键变动拒绝、签名与身份/权限/日志守卫不回退。完整代码/权限/自有元数据恢复不等于所有 OS 元数据逐字节恢复。证据 `real-metadata-differences.json`、`metadata-copy-only.json`、`metadata-normalize-atomic.json`；新候选待该边界实施与独立复审后再真实安装。

### 官方更新传输身份修订（实施前架构确认）

- v4 实装后发现后台提示把官方 `1.5.0` 错报未支持：官方平台清单给出 `cli_mac_arm64.tar.gz` 的 SHA-512，初版却与 raw agy SHA-512 比较。版本名相同不代表两个不同层次的摘要相同，不能据此将受支持资产当未知。
- 主控只读下载实证：压缩包 61,387,232 bytes、SHA-512 `833a0a18…`；唯一普通文件入口 `antigravity`，有界 stdout 解出 201,432,752 bytes，SHA-512 精确等于原支持原件 `7b573688…`，Google Developer ID 校验通过。记录 `official-manifest-identity.json`、`official-transport-proof.json`、`official-transport-raw-proof.json`；未执行下载的程序。
- catalog 分开保存 transport 格式/固定摘要/唯一入口/压缩与输出上限，以及原有 raw binary 身份。资产摘要不得加入运行 binary 接受集。CLI 显式更新才下载，先校验 archive，再固定参数 `/usr/bin/tar` 确认唯一普通入口并 `-xOf` 输出，不展开任意路径；随后 raw hash、Google 签名、ZIP/source/cache/rules 和原事务全部保持。
- 已提供的摘要须一致，未知资产、错误原件、重复/链接入口、超限或解包错误均不得替换 active。runtime 仍只读 probe，按同一支持身份的 raw/transport 摘要识别，不能下载、解包或切换。
- 提示缓存绑定 catalog 与当前 generation。旧缺绑定的错误 `supported:false` 缓存必须失效一次，正常相同绑定继续六小时跨进程限频；损坏状态明确报错而不影响启动。
- architect 已批准该有界修复；验收限真实已知 archive 的隔离更新链、协议正负向和缓存迁移，不扩展为通用归档框架或重新计时。

## 允许修改
- 新增 managed_agy.js、managed_runtime.js 及必要的单一支持身份模块。
- patch_cli.js、patch_core.js、hub_loader.js；受影响 tests/test_managed*.js、tests/test_hub_loader.js、tests/test_patch_core.js、tests/test_live_sample_integration.js 及确有契约变化的现有测试。
- package.json 测试入口、README.md、CHANGELOG.md、docs/architecture/CURRENT.md、本任务与独立审查报告；AGENTS.md 仅补此次受管架构的跨目录身份/旧代保留不变量。

## 禁止修改
- 翻译规则内容、Windows 原有规则与独立运行路径；无关 T21 改动。
- .git/、node_modules/、dist/、build/、个人 skills/memory；无提交/推送/tag/发布。
- agents 不得写真实 IDE、迁移真实备份、停止进程或写共享 agy；主控按已有授权执行真实链路。

## 实现清单
1. [x] 只读 seam/备份边界分析与独立架构反证；保存 T21 不可变工作区快照。
2. [x] 支持身份、代存储、预编译、锁/fence/journal、恢复及旧备份导入。
3. [x] 扩展 acquire/recovery/diagnostics 与 Hub 缓存快路径、READY 后只读更新提示。
4. [x] CLI 更新/回退/卸载，独立备份代与幂等检查。
5. [x] 正向/负向/故障注入/完整离线与干净样本候选验证。
6. [x] 独立审查返修、Mac 真实安装/启动/UI/更新隔离与回滚保护、architect 验收。

## 验收与验证契约
- 不做耗时调查/计时比较。以网络永不成功仍可启动、启动不调用 acquisition/下载/源 fetch/translate、同进程校验复用等行为断言证明等待被移出关键路径。
- 更新共享槽、未知 manifest、候选失败、pointer/fence/journal 损坏、内容篡改、符号/硬链接、版本绑定不符都不能替换/误用 active；旧备份不被改写。
- 标准命令（仓库根）：`npm test`、`npm run governance:check`、`git diff --check`；定向命令 `node --test tests/test_managed*.js`。
- 干净真实样本：显式临时样本路径，安装/幂等/切换/回退及签名。临时候选与真实安装/UI证据单独记录。完整 rules:audit 已知 T21 原生 overlap 非零须披露，不放宽校验。
- 单元与样本测试不得写真实安装或结束进程。真实写入前复核当前版本/commit、目标进程、候选语法/JSON、marker、备份与签名；先冻结候选，再执行已授权本地真实操作。
- 失败保留现场并定位；未知真实状态拒绝写入；连续两轮返修仍不收敛则重审根因与契约。

## 初始证据
- T21 基线快照：`/private/tmp/ag260-T22-managed-x2bIhB/baseline`，inventory 同级；未替代 Git 提交。
- 只读 seam 与补充协议报告：`/private/tmp/ag260-T22-seams-s_5grbhr/`。架构复核要求已纳入第 3、5、7、8 项。
- 当前授权覆盖本地修复与必要 Mac 真实安装/UI；未授权发布。任务尚未实现或验收。

## 实施过程与分阶段验证

- coder 分工：`managed_store_cli` 负责存储、身份与 CLI；`managed_runtime_integration` 负责 reader、core 与 Hub。两者不操作真实安装，主控持有真实写入职责。
- 真实官方 binary 经有界提取和生产编译器生成原文 `b883ff…`、候选 `361cb5…`，完整语法通过，见 `compile-real-source.json`。
- 存储定向 15/15 通过；运行时/core/Hub 定向 97 项，87 通过、0 失败、10 条件跳过。`runtime-sample-proof.cjs/.log` 与 `runtime-candidates/result.json` 另证干净样本双完整 bundle 语法及实际方法分支行为。
- 主控完整临时 app/用户目录/共享槽隔离演练通过：legacy 导入、幂等、未知共享槽保留、未知导入拒绝、两代双向切换、prepared 中断恢复、外部内容冲突保留 fence、committed 收口恢复、英文精确恢复与系统严格验签。`rehearsal-results.json` 保存结论，`.js/.log` 保存命令与输出；此轮早于最后恢复互斥 guard 小修，该项另有定向回归。
- 完整 npm 首轮暴露一个旧 bootstrap 精确字符串断言未随新 compiler 参数更新，交回 coder；标准命令尚未通过，Python 尚未由该命令执行。部分 HTTP 环境变量也需补全后重跑，不能将当前定向结果称完整验收。
- governance 通过，diff check 通过；新实例 `managed_independent_review` 正在独立审查。真实 T22 安装/UI 尚未执行。
- 本节临时证据均在 `/private/tmp/ag260-T22-managed-x2bIhB/`，不进入交付源码。后续最终记录覆盖本节未完成状态。

### 独立首轮反证与返修

- P1：core catch 先恢复 core 子集，随后 CLI 全量 journal 才发现签名额外文件被外部改写，违反全写集先预检契约。复现证明 core 已恢复但完整恢复拒绝；返修要求 CLI 持完整 journal 时成为唯一恢复者，apply/revert 都不得提前写回子集。
- P1：CLI 可接受预存 0755 root 或无执行权限的 agy，runtime 随后拒绝，导致安装成功但不能启动。返修要求 prepare/reuse/verify/activate 的受管路径/权限/owner 与 runtime 一致，拒绝既有非法权限，不隐式 chmod。
- 最小反例：`reviewer-counterexamples.cjs/.json/.log`。两项交回各自 coder，真实安装继续等待闭合。
- 完整 Node 最新 190 项：181 通过、0 失败、9 Windows 专属跳过。Python 的一项旧 bootstrap 分隔断言已修复且显式样本定向通过；最终标准 npm 待上述实现返修后统一重跑。

## 最终验收记录

- 五项 P1 及同根边界已由独立 reviewer 闭合，报告见 [T22 独立复审](../../reviews/2026-11-05/review_20261105_T22_managed-agy_reviewer.md)。保留上述分阶段失败记录，不将中间测试混称最终证据。
- v4 已在 `/Applications/Antigravity IDE.app` 实装、幂等、check 并 fresh launch；14 项 current/backup 与清单全部一致，系统严格签名通过，旧 IDE manifest 完整归档，两个共享 CLI 与旧外部备份不变。实际运行受管 agy 1.5.0，generation `bba5177b4ef7b636ffea04626db4114c357f91e2c2b9cb0f68b06a44b1a8f3c6`。
- 实际 GUI 通用设置、模型/用量与升级说明中文已观察，窗口重载正常；DevTools Network 实际 307→200，临时地址有效期内 GET 为 11,505,276 bytes、SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`，no-store 与完整 classic JS 解析通过。仅保存有界观察，不保存会话/账号正文；动态 weekly-limit 英文变体为 P2 遗留，不声称全 UI 覆盖。
- v5 补齐官方 tar.gz/raw 双身份与旧 hint 缓存迁移，独立 runtime 11/11、归档边界 3/3、实际 Electron 本地 archive→原件签名→缓存链通过。最终候选 `candidate-source-v5`、73 个 runtime 文件 SHA-256 清单标识 `fa011d9941fb7ba7d7615652174a161377f780d495312db3fd800a9480ff8fae`；所有运行文件冻结。
- 最终完整 `npm test` exit 0：Node 230 项 / 221 通过 / 0 失败 / 9 Windows 专属跳过，Python 34/34。证据 `full-test-v5.log`，使用显式干净 IDE/完整 app/bundled Electron/raw/archive/HTTP/JSONC 样本。v2 的 11 项完整 app 演练通过，后续实际宿主/元数据/transport 差异各有独立定向与完整隔离链证明。
- 主控执行冻结 v5 的真实默认 `--update-managed --stop-running --install-dir <目标资源目录>`，官方 manifest/下载/归档与原件/Google 签名/缓存/应用签名/事务完整成功；随后普通安装幂等与 check 均 exit 0。仍为已支持 1.5.0，不冒称升级到不存在的新版本。证据 `real-official-update-v5.log`、`real-post-update-checks.json`。
- v5 再次 fresh launch 后，中文通用/全局权限/执行/输入提示正常，实际 managed backend 祖先链仍到目标 IDE；14 current/backup、严格签名、两个共享槽、旧外部备份与 T21 清单归档复核通过。真实旧 hint 未手工删除或重置，由 `available_unsupported/supported:false` 自动变为 catalog/generation 绑定的 `up_to_date/supported:true`，见 `real-verify-v5.log`、`real-update-hint-v5-proof.json`、`real-ui-v5-observations.json`。
- HTTP 正文取证来自 v4；v5 仅更新协议/提示逻辑，前端 cache 与服务代码未改变，实际 active/cache SHA 再次相同，不冒称 v5 重抓第二次响应。
- L3 [architect 最终验收](../../reviews/2026-11-05/review_20261105_T22_managed-agy_architect.md)通过，无未闭合 P0/P1；已独立复算冻结源码、当前 runtime 与实际 HTTP 正文。治理复核保留身份分层/旧代校验不变量，未改个人 Skill/memory。最终 `npm run governance:check` exit 0（20 个关键路径/层级路由/污染检查通过），`git diff --check` exit 0；当前 73 个 runtime 文件与冻结 v5 逐项相同，零漂移，见 `governance-final.log`、`runtime-final-match.json`。未追加全量或耗时测试。
- 未发送业务消息、修改权限或套餐；未提交/推送/tag/发布。真实英文回退未执行，恢复证明来自完整隔离 app 与故障注入；应用保留已验证中文状态。Windows 实机、未知未来 IDE/agy、全 UI 覆盖、启动耗时量化不在此次结论内；原生静态重叠和已观察动态英文为未扩范围的既有 P2。
