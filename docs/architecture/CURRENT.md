# 当前架构事实

> 更新日期：2026-11-05。本文记录当前仓库与已观察的运行架构。

## 交付形态

- 当前脚本面向 Antigravity IDE `2.6.0`，内部 commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，补丁标记 `2.6.0.1`。
- 2.5.2 起只交付脚本补丁。Windows/macOS 入口调用 IDE 自带运行时执行 `patch_cli.js`，核心事务在 `patch_core.js`；历史 VSIX/Python 路径只存在于历史记录。
- 对外交付仓库源码，tag 发布使用平台自动提供的源码归档；不再维护自定义运行时 ZIP 构建入口。

## 真相源与数据流

```text
translations/rules/index.json → 有序 JSON 分片 → rules_loader.js ─┐
translations/extensions/*.i18n.json ─┼─> patch_core.js ─> patch_cli.js ─> 临时候选/授权后的真实安装
patch_core.js 内置 NLS/活动语言包映射 ─┘
Windows/macOS 包装入口 ────────┘
```

- `rules/index.json` 声明五个安装内 bundle 模块，以及 1.4.12 的 `agy_hub_web`、Windows/macOS 1.5.0 共用的 `agy_hub_web_macos150` HTTP 前端模块。`patch_core.js` 保持最长精确字面量单次替换；受管 HTTP 前端按原文哈希选择规则。
- `rules_loader.js` 是 Node 运行时和默认审计的共同加载入口，返回已声明模块规则及分片定位。索引不含译文；旧聚合表不再作为生产输入或回退来源。自定义五模块原生包保持兼容，项目索引明确启用 HTTP 模块。
- 安装和恢复入口从自身所在的源码目录加载 CLI、loader、规则索引、声明分片和扩展翻译；不依赖调用者的工作目录。
- 内置扩展 manifest 翻译由 `translations/extensions/*.i18n.json` 提供。
- `out/nls.messages.json` 和当前活动语言包的少量补充映射仍由 `patch_core.js` 内的 `NLS_TRANSLATIONS` / `ACTIVE_LANGUAGE_PACK_PATCHES` 维护；修改时必须同步相应测试。
- `antigravity_extension` 对应 `extensions/agy/dist/extension.js` 的精确 UI 规则；`agy_vscode_extension` 对应 `extensions/agy/vscode/extension.js` 的稳定通知与操作分支规则；原旧版本跨工作区会话恢复补丁因官方后端重构已移除。
- 备份位于 IDE 安装目录之外，并与安装路径、IDE 版本/commit、补丁版本、文件集和哈希绑定。

## 2.6.0 实机发现与覆盖边界

- Windows 实机的新版 Agent 和 Antigravity 设置页由 `%USERPROFILE%/.gemini/bin/agy.exe` 启动回环 HTTP 服务提供；该进程的父进程是目标 IDE，实际加载的 `/main.js` 不属于上述五个 bundle。
- 2026-10-31 首次观察的 agy 为 1.4.10，最终启动时 IDE 自身自动更新为 1.4.12；两次实测前端仍有英文 Agent，首次设置页的权限与审阅策略也为英文。仅锁 IDE 版本/commit 不能锁定该动态后端及其前端资源。
- Windows 真实安装、14 文件恢复、最终重装与启动已验证；T08 已补齐实际 HTTP 资源入口，并观察设置 / Agent 本批中文 UI、重复打开和双窗口。最初“资源未覆盖”P1 已在此固定版本和本批范围解除，其余未触发业务动作与 macOS 实机仍未验，见 [T06 当前结果](../tasks/2026-10-30/task_20261030_T06_upgrade-260-live-acceptance.md)。
- T08 和 T11 的核心补丁事务只修改 IDE。CLI 另行处理用户语言设置和外部 agy 的会话标题。IDE manifest 不能证明外部程序已备份或可恢复。Windows 已确认同一发布者证书在原件显示 Valid、等长修改后显示 HashMismatch；两种状态有不同的 SHA-512。

## T08 候选加载方式

- `hub_loader.js` 的自包含工厂和索引规则由 `patch_core.js` 嵌入既有 `out/main.js` 候选，沿用该文件的安装/恢复事务。官方 agy 二进制保持原字节；Windows 1.4.12 的签名保留已在隔离原型观察。
- 加载器位于 IDE 原有请求安全检查的最终允许分支，仅处理当前 IDE 子后端的经典 `GET /main.js`。校验 IDE 版本/commit、后端文件 SHA-512、监听进程与创建时序、原文 SHA-256 后，将单脚本请求重定向至独立回环 IP 的随机静态路径。页面 origin、其余 API 与 WebSocket 维持官方路径。前端审计样本路径为 `agy_hub_web/main.js`。
- 重定向前校验失败保留原生资源。重定向后后端消失或身份漂移，静态交付拒绝，当前加载可能失败；正常重载后重新门禁。诊断仅包含固定状态或已知资源哈希和规则数量。
- Windows owner 查询使用固定系统 netstat 与精确 WMI 进程查询；首次 owner 成功后并行验证新鲜 binary 与 source，最后重验 owner 才交付。仅缓存纯文本翻译结果，每次仍重验原文、二进制和归属；不以 PID/TTL 缓存免除身份检查。
- T08 实证慢交付与外层 1800ms 自动重导航共同触发加载错误。当前 Windows Hub 候选移除该次重导航，将 watcher 的尝试次数从 6 调至 10，保留手动重试、晚到连接及显式后端恢复。原生五模块包及非 Windows watcher 沿用各自原有逻辑。
- 组合修复经独立源码/离线复核、Windows 真实安装 / 14 文件恢复 / 重装、三次正常重开和隔离双窗口验证。本批最终 330 规则、331 处消费，实际 served 候选 SHA-256 为 `a2cd913f87bebc7b165899b460836c743e3ef94c848670d02bdfb565b89f1994`；完整 UI 覆盖和业务动作不据此推导。macOS 后端加载方式未验，详见 [T08 最终接受](../tasks/2026-10-31/task_20261031_T08_agy-batch-adaptation.md)。

## T09–T13 显示与发布验证

- [T11 真机验收](../tasks/2026-11-02/task_20261102_T11_live-ui.md)对应 739 条 Hub 规则。Windows 窗口逐项核对 17 个官方和 50 个合作方插件说明、9 个斜杠命令、2 项内置技能和历史卡片；详情页抽查了两项。
- [T12 十三图](../tasks/2026-11-03/task_20261103_T12_hub-display-followup.md)采用生产加载器交付的 HTTP 候选和受控组件回调。789 条规则消费 803 处，SHA-256 为 `2c13faaf9895ae4a2251666212754ad6849bdb60c466de2e753c1a0479882000`。包括 MCP 删除/认证的动作分离、动态模型名、插件标识和复制路径。
- [T13 源码与签名门禁](../tasks/2026-11-03/task_20261103_T13_prepare-source-tag.md)区分 Hub 身份哈希、交付哈希、原生匹配器的遮蔽诊断与外部程序签名。正式标签以这份记录的放行条件为准。

## macOS 1.5.0 本地验证

- [T21 macOS 本机验证](../tasks/2026-11-04/task_20261104_T21_macos-agy150-live.md)：实际内置扩展从 `.gemini/bin/agy` 启动 1.5.0；lsof/ps 已核对监听进程至 Plugin Helper、IDE 主进程的归属。实际 HTTP 原文 SHA-256 为 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`。
- 新模块 16 片 / 864 条规则，完整消费与语法通过；平台候选 SHA-256 为 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`。2026-11-05 从实际 IDE DevTools Network 取得新临时地址并在有效期内 GET：HTTP 200 / 11,505,276 bytes / 相同 SHA-256，完整 classic JS 解析通过；重开后的通用设置与中文问候在真实窗口复核正常。
- macOS 官方原件的 Developer ID 校验使用 `codesign -R '=…'`，本地等长提示词候选采用 ad-hoc 签名并固定其字节身份。真实安装及重复安装通过，14 项 manifest/current/backup 与严格签名一致；完整 CLI 隔离副本精确恢复与签名故障回滚通过。未进行真实应用恢复、业务消息发送或 Git 发布。
- 新版设备权限片段、远程端口错误模板、自动化高级 CEL 参考/校验文案为已记录 P2 覆盖遗留；原生三模块静态重叠保持可见，未通过放宽审计制造绿色。
- 上述 T21 证明固定版本。T22 将 macOS arm64 的启动获取链替换为受管快路径；Windows 的后续源码适配见 T23，下方分别记录证据。

## macOS 受管 agy 与切换事务

- `managed_agy_profiles.js` 分开保存官方传输归档与 raw binary 身份，以及允许的运行副本、前端原文、规则和中文缓存摘要。官方 macOS 1.5.0 资产为 tar.gz，归档摘要不能与 raw agy 摘要混用，也不能进入运行 binary 接受集。显式更新先核归档，再用系统 tar 确认固定唯一普通入口 `antigravity` 并有界输出；随后 raw 双摘要、Google 签名及原 ZIP/cache 门禁保持。`managed_agy.js` 从已支持官方原件或严格验证的旧备份建立 generation，受限 ZIP 解析只读取唯一 `main.js`，调用 `hub_loader.js` 的同一生产编译器生成缓存。manifest 只能选择支持身份，不能自行扩展信任。
- 存储按真实安装路径、IDE version/commit、平台和架构隔离，代目录包含官方原件、实际运行 `agy`、中文 `main.js` 和绑定清单。active 只含 generation ID；旧代和事务历史保留，不自动清理。旧外部标题备份只读导入，官方共享槽不写入。
- `managed_runtime.js` 的自包含 reader 同时嵌入 `out/main.js` 和 `extensions/agy/vscode/extension.js`。运行宿主、IDE 产品身份、active、清单、路径和权限须匹配；冷进程异步完整校验运行 binary/cache，同进程按含 ctime/inode 的指纹复用，仍检查 pointer/fence。持久 stat 不能代替内容信任。
- 扩展 acquire 直接返回受管路径，不调用官方 Gc updater；recovery 旁路也重验，diagnostics 报告最后选择路径。官方 `Ub()`/共享槽和 IDE 官方更新配置保留。READY 后一次可取消平台清单查询，跨启动/窗口状态限频六小时；不下载、不切换、不写共享程序。提示按明确的 raw/transport 身份区分，未知身份记录 `available_unsupported`；缓存绑定策略/catalog 和 generation，旧误报缓存或绑定变化会失效一次，损坏状态仍明确报错而不影响本地启动。提示 lease 的陈旧并发回收存在最坏重复一次只读查询的窄竞态，不承担安装锁或安全门禁职责。
- Hub 直接提供已验证缓存，不 fetch 原脚本、不实时翻译。随机路由、30 秒有效期、no-store、监听 PID/启动身份/可执行路径与祖先链核验保持；每次请求仍复核 owner。macOS helper 名称和可执行路径精确约束，拒绝名称前缀冒充。
- CLI 提供 `--update-managed [--managed-source PATH]`、`--rollback-managed ID`、`--recover-managed`。默认重装复用合法 active，未知共享版本不会使可用受管版本失效；下载/激活只接受支持目录中的版本。标题转换/签名为可选组件，失败可退至已验证官方运行副本并报告；内容/身份/缓存错误仍阻断。
- 切换先准备完整临时 app 并签名、严格验签，冻结候选和完整差异，再持久记录 before/after、权限及 quarantine 差异。真实端原子发布已验签字节，不再 codesign；core 清单、文件和签名验证成功后提交 active，明确 committed 状态与 fence 最后收口。恢复先检查全写集，仅接受 before/after 内容，第三方变化拒绝覆盖。首次旧 runtime 不识 fence，故发布和提交前重查进程，安装期间必须保持 IDE 关闭。
- macOS 入口使用 IDE 自带 Electron 的 Node 模式。`patch_cli.js` 在首个 require 前仅对该 CLI 进程设置 `process.noAsar = true`，保证完整 app 盘点、发布与清理访问物理 `.asar` 文件；GUI 运行时保持默认行为。真实入口另有隔离 app 安装/幂等/恢复、clone 清理和物理 JSONC 编辑回归，普通 Node 样本不能替代此证据。
- 本机真实来源复制时，`com.apple.provenance` 会被系统重新赋值，尝试写回成功返回但读回不恢复。仅此精确键从候选等价和回滚字节等价中排除，诊断只存存在性、长度、摘要和计数，不直接写删或伪造它，也不宣称与安全无关。写入前真实来源两次检查仍比较全部原始属性；其他用户/未知属性严格保护，quarantine 仍精确恢复。该边界以真实来源临时 app、实际 Electron、用户属性跨原子写保留和系统严格验签独立验证。
- 旧 IDE 原始备份不改写；活动 manifest 更新前的原字节保存于事务 before，旧外部标题 manifest 保持不变。恢复英文移除 active、保留历史，不覆盖官方后来更新的共享 agy。未知未来 IDE 壳升级需重新适配，本机制不承诺任意新版本自动兼容。
- [T22 任务与证据](../tasks/2026-11-05/task_20261105_T22_managed-agy.md)记录完整离线、临时 app、真实安装/UI、审查的独立状态；不能用源码或临时演练替代真实 UI。

## Windows 受管 agy（T23，本地候选）

- 外壳与后端独立更新。只读核验的实际 IDE 仍为 2.6.0 / `9e3a5da5`，IDE 子进程使用共享槽中的官方 agy.exe 1.5.0；壳内汉化 marker 未丢失。其严格提取的前端 SHA-256 为 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`，与 Mac 1.5.0 相同，复用 864 条规则。
- Windows x64 采用动态准入、运行时固定摘要：显式 CLI 更新从固定官方产品清单与固定资产路径验证平台、摘要及原生 Google 签名，严格提取前端。旧已知原件可离线引导；未知本地 EXE 也须匹配官方产品清单，Google 签名本身不能证明是 agy。
- 安装时将原件、运行件、前端模式、规则与缓存的完整 tuple 内嵌到 main 和扩展。generation manifest 只能选择内嵌身份；冷启动完整验证原件/运行件/缓存，同进程复用内容指纹但仍重验 NTFS 权限、active/fence 和监听归属。旧 tuple 保留以支持回退。
- 既有安装内 IDE 代码是本机制的信任根；读取双方一致的嵌入配置，并用版本绑定 core manifest 验证一致性。这不能独立抵抗有权同时改写 IDE 代码与 manifest 的攻击者，也不把清单哈希称为签名证明。
- 新前端只有命中源码内容映射才生成中文缓存；未知前端保存原脚本并明确提示。无效签名、ZIP/语法、缓存或事务状态拒绝新代，不影响旧 active。启动不会跟随共享槽自动切代。
- 同一 source 的前端修订以 source/rules/cache 精确组合授权。当前映射优先，源码同时保留历史映射并从已知 raw 派生各历史修订身份；旧静态/动态 tuple 与原文模式仍可验证。显式安装发现当前后端缓存过期时，从其受管 original.bin 重新验证并生成新前端代，旧原件/运行件及旧代不变，不从共享槽选新后端。T25 当前 1.4.12 缓存为 `4466e569bf274a9444a30d1148265b275203e9ac7ed417d9a9464cc74b9c96f3`，1.5.0 为 `df0d311df83c838ab1fc89f84dbe6333791c8e732810545f25b993446e5f6441`；T24 的 `361cb5…` 保留为已授权旧代。
- Windows 受管启动/Hub 交付/提示不调用 PowerShell、编译器或资产下载。原生 cscript/WMI、whoami、icacls 负责运行态探测；能力缺失明确拒绝。显式安装/更新阶段用系统 .NET Framework 编译固定 C# 助手，完成 WinVerifyTrust、精确 owner/group/DACL、MoveFileEx 原子替换与路径/启动身份绑定的进程停止。
- Windows CLI 使用完整临时资源候选和 journal 写集，发布保留权限且 active 最后提交；幂等路径同样校验 core manifest/原始备份。准备开始捕获可信代码、core manifest 和 active 身份，锁后写入前再确认，避免覆盖准备期的并发提交。每个最终 mutation guard 重查停止状态。恢复允许集由固定 producer 的全部精确备份路径生成，先检查全写集，第三方变化拒绝覆盖。共享 agy 和旧备份不写入。macOS 签名/临时 app 事务保留。
- READY 后提示只读取固定官方清单，记录为未完成准入验证；提示不下载、不切换。实际验签只在显式安装/更新，运行时保证已准入字节不变，不每次启动联网检查证书撤销。旧非受管兼容代码不属于本轮零 PowerShell 结论。
- 源码验证与独立审查见 [T23](../tasks/2026-11-05/task_20261105_T23_windows-managed-agy.md)。后续 [T24](../tasks/2026-11-05/task_20261105_T24_windows-managed-live.md)已在 Windows 日常 IDE 安装并验证幂等、14 项 current/original 与旧原件保持，实际 GUI 子进程从 active generation 运行 agy 1.5.0。实际后台 HTTP 原文 b883ff… 经 864 条生产规则编译，与安装缓存 361cb5… 逐字节一致；原共享槽未变。真实 UI、GUI loader 缓存响应和启动耗时仍待用户验收，未发布 Git。

## 安全边界

- 修改真实安装前先在临时副本生成并验证全部候选；版本、commit、进程、文件、marker 或备份状态不明时拒绝写入。
- 只允许结束可执行路径与目标安装精确匹配的进程。`product.json` 只更新已有 checksum 项。
- 当前离线测试和源码归档不证明真实安装、真实 UI 或 Git 发布完成。

## 开发与治理入口

- 受管架构清理后，CLI 仅在 Windows/macOS 调用受管安装；其他平台保留只读检查并拒绝写入。旧 `external_agy_transaction.js` 共享槽写事务及对应测试已删除，`managed_agy.js` 对旧标题备份的严格只读导入继续保留。历史版本的独立事务代码由对应 Git 历史保存。
- `hub_loader.js` 导出安装期 `compileHubSource` 和独立自包含的受管交付工厂。GUI 注入仅携带受管配置及身份/归属/路由校验，不携带 HTTP 规则、编译器、共享槽发现、原文抓取或 PowerShell 回退。低层 `buildCandidates` 未提供受管配置时只生成原生候选，不生成旧 Hub 交付链；CLI 的 Windows/macOS 生产安装始终提供受管配置。历史 profile、前端映射及备份身份继续用于迁移/回退。
- Python 原生行为回归保留动态载荷/回调等契约；已移除伪幂等、重复语法、自制替换分支及一批只检查固定文案的断言。结构、真实消费、语法和安装恢复保护继续保留。清理依据见 [T26](../tasks/2026-11-05/task_20261105_T26_cleanup-obsolete-paths.md) 与 [T27](../tasks/2026-11-05/task_20261105_T27_managed-hub-runtime-cleanup.md)；注入体积下降不作为启动耗时或真实 UI 证据。
- `npm test`：Node 单元/集成测试与 Python 回归测试。
- `npm run governance:check`：检查治理入口、路由和项目污染。
- 规则审计命令报告声明、实际出现和多命中情况，并定位分片与片内序号；其结论仍属于源码/样本层。显式 `--rules <JSON>` 仅用于自定义聚合审计输入，不改变默认生产规则源。
- 根 `AGENTS.md` 负责风险与授权路由，子目录 `AGENTS.md` 负责局部约束，`.agents/skills/` 负责可复用工作流。

## 跨项目（`Antigravity-IDE-cn` 与 `antigravity2-cn`）趋同观察与合并路线图

- **已确认的同源事实（2026-11-03）**：
  - `Antigravity IDE 2.6.0`（通过 `extensions/agy` 拉起 `~/.gemini/bin/agy.exe --hub`）与 `Antigravity 2.x`（`resources/bin/language_server.exe`）底层共用 `~/.gemini/antigravity/conversations/*.db`、`brain/` 目录、4 条等长 Go 提示词模板（会话标题 ①、子智能体 `Role` ②、通用 `toolSummary` ③、`run_command` 摘要 ④）以及回环 HTTP `/main.js` React 前端组件。
  - `title_prompt_patch.js` 已与 `antigravity2-cn/lib/title-prompt.js` 完成 4 条提示词字节级同步。
- **版本升级观察清单**：
  1. 对比新版 `agy.exe` 与 `language_server.exe` 的 Go 提示词模板是否保持 100% 同源；
  2. 对比 `agy_hub_web/main.js` 与 `antigravity2-cn` 语言服务内嵌 ZIP `main.js` 的 React 组件树及工具卡片/系统通知词源重合率；
  3. 观察宿主差异是否收敛于外层壳（VS Code `resources/app` NLS + `product.json` + `hub_loader.js` vs 纯 Electron `app.asar` + `ElectronAsar` PE 资源 + 内嵌 ZIP 重打包）。
- **后期合并演进方案（Git 双分支 + `git worktree` 双工作树 → `core/ + hosts/` 合流）**：
  1. **过渡期（双分支 + 双工作树并行）**：启动合并时先建立双开发分支（如 `dev-ide-vscode` 与 `dev-desktop-2x`），使用 `git worktree` 挂载双工作树并行对齐目录结构，先把公共词典、工具卡片单一真相源与 Go 二进制等长补丁抽离为同构 `core/` 层；
  2. **合流期（单一核心 + 双宿主驱动）**：合流为 `core/`（共享静态词典、动态标签、前端重写器、`go-binary-patcher`）+ `hosts/ide-vscode/` 与 `hosts/desktop-2x/` 薄适配层，一套词源与门禁同时驱动两个客户端的汉化构建。
