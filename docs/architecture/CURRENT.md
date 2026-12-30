# 当前架构事实

> 更新日期：2026-12-30。本文记录当前仓库与已观察的运行架构。

## 交付形态

- **轻量化架构收口与实测加固（2026-12-30）**：归档 `1.4.12`–`1.5.32` 全部历史静态词典目录与单版本旧测试（`managed_agy_profiles.js` 继续保留全量历史只读摘要元组，保障旧代离线校验与 `--rollback-managed`）；`rules_loader.js` 与 `audit_patch_rules.js` 改为按 `agy_hub_web*` 自动发现；`dom_fallback.js` 替换为不足 3 KB 的轻量原生 `i18n/zh-CN.json` 自动解锁器（严格唯一匹配 `1.6.x`/`1.5.3x` 官方引导签名并保持 `fallback_dom` 确定性摘要契约），移除 720 KB 的 `vendor/upstream-core/`、`translations/ide_overlay.json`、`scripts/sync_upstream_core.js` 及 `hub_loader.js` 的 `__agFrontendText` 前导路径。深度排查与实测同步收口 4 项关键加固：① `patch_core.js` `injectHubLoader` 解耦已归档的 `rules.agy_hub_web.length`，仅以 `managedConfig` 门控 `out/main.js` 受管 Hub 注入；② `managed_agy.js` / `patch_cli.js` 新增 `activeFrontendFor`，确保历史归档前端新准入自动降级至 `fallback_dom`/`original` 而不中断离线回退；③ `findOfficialSource` 支持 `--managed-source` 离线校验并准入匹配 `PINNED_TARGET_AGY` 的本地原件或 macOS `.tar.gz` 归档（0 联网、不放宽摘要与 Google 严格验签），并将大包下载超时放宽至 480s；④ `managed_agy.js` 新增 `quarantineValues`/`writeMetadataBatch`，对全新下载 `.app` 的万级 `com.apple.quarantine` 元数据按 400 文件分批调用 `/usr/bin/xattr`，将首次完整安装耗时从 15+ 分钟降至 ~50s。

- **agy 1.6.5 轻量化官方 i18n 基准适配与运行态/提示词补齐（IDE 2.10.0 壳不变）**。IDE 仍为 2.10.0（commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`），两端默认安装指定 `1.6.5-6320729260687360`，保留 `1.5.32` / `1.5.31` / `1.5.30` 及更早历史受管身份与回退路径。macOS arm64（Google Developer ID `EQHXZ8M8AV` 签名时间 `2026-12-29 09:50:11`）与 Windows x64 的官方 1.6.5 前端均为 16,174,896 字节（SHA-256 `603190c42f24c10728b804bb9d0482886357c9c902d1c4605f8e8d9aab5bde28`），`i18n/en.json`（620,279 B / 7,864 条）与 `i18n/zh-CN.json`（801,545 B / 7,864 条）逐字节一致，共用 `agy_hub_web_165` 的 6 个精简分片 / 282 条唯一规则（rules `ad66a577...`，cache `4f606b4c...`，编译增量仅 +91 KB，零 `__agFrontendText` 巨型前导依赖）。以官方原版 `i18n/zh-CN.json` 为基准，退还 271 条已被官方接管的旧覆盖项，仅补充 333 条官方中文表仍未译词条（0 覆写官方已译项、7,864 条全量占位符与 ICU 校验 0 错误）；引导层绕过 `1.6.5` 新增的 IDE 扩展硬隔离（`da=!h`）与 Mendel 动态关停监听（`ia=void 0`）并强制激活 `zh-CN`。重点补齐智能体运行态工具卡片（含 1.6.5 新增的 `memory` / `computer steps`、`Waiting for command completion`、输入框上方活跃子智能体/任务汇总条）、步骤摘要、24 小时制 Cron/Snooze、内置轻量定时器标题翻译器、动态后端表面与插件市场展示。`title_prompt_patch.js` 升级支持 1.6.5 的 2,066 字节新会话标题模板、`SUBAGENT_SIBLING_ROLE_DESCRIPTION` 及独立命令 `toolSummary`，双端 1.6.5 原件各通过 11/11 Go 提示词等长往返、282/282 单次消费、0 自由标识符漂移及 4 场景 + 市场专项 14/14 升级门禁。已完成原版 `2.10.0` 干净样本全套回归（Node 223/0 失败、Python 26/26、独立升级回归脚本 2/2、`governance:check` 通过），以及基于真实原版 `/Applications/Antigravity IDE.app` APFS 临时克隆的 6 步端到端实测（自带 Electron 安装 50.4s、重签后克隆 Electron 运行 `createManagedRuntime().acquire()` 与 `agy --version === 1.6.5`、幂等重装 11.0s、真实回滚 22.0s、无参数离线 `pinned-local-reuse` 复装 36.6s 及全阶段 `codesign --verify --strict --deep` 通过）。本机 `/Applications/Antigravity IDE.app` 直接落盘受 macOS App 管理 TCC 限制（受管事务已自动回滚并保持原版验签通过，`1.6.5` 受管代 `0dee30aa...` 已就绪供「终端.app」离线完成）；实机 GUI 目检、Windows 实机与远程 Git 推送尚未执行。

- **agy 1.5.32 精确适配、上游 2.41.2 同步与 5 类 24 小时制漏译补齐（IDE 2.10.0 壳不变）**。IDE 仍为 2.10.0（commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`），两端默认安装指定 `1.5.32-6473668667244544`，保留 1.5.31 / 1.5.30 历史受管身份与回退路径。macOS arm64（Google Developer ID `EQHXZ8M8AV` 严格验签通过）与 Windows x64 的官方 1.5.32 前端均为 15,250,535 字节（SHA-256 `b50c9bad503ebb4d855b2b230f03ede1eceb04f122289ddad513a986b3bd2dce`），`i18n/en.json` 与 `i18n/zh-CN.json` 逐字节一致，共用 `agy_hub_web_1532` 的 8 个分片 / 566 条唯一规则（rules `8676db6f...`，cache `94d0b401...`）。官方中文语言表新增 139 条未译项全部纳入 `_agZhI18nOverrides`（共 317 条修订，7,133 条全量占位符与 ICU 校验 0 错误）。同步 `vendor/upstream-core` 至 `antigravity2-cn` `7191cf7`（2.41.2），在 `translations/ide_overlay.json`（39 条）覆写 4 条 LLM token 预算/TTFT 误译为「令牌」的词条，并将 `"/ 1M tokens"` 3 处统一为 `"/ 百万 tokens"`（认证凭据保持「令牌」）。新增分片 `07-schedule-snooze-tasks-24h.json` 补齐定时计划 Cron 自然语言与 24 小时制（含按月序数 `1日`–`28日`）、会话推迟提醒 Snooze 24 小时制与中文角标、右侧边栏与弹出运行行后台定时器标题（经 `_agZhHubTimerTitle` 显式定时器正则守卫，确保 `clear`/`status`/`help`/`view logs` 等普通命令逐字节原样保留）及 `剩余 N 秒/分钟/小时` 倒计时、`M9d` 运行摘要（`1 subagent` / `1 background task` / `, +N more`）以及定时器展开卡 `systemMessage` 独立 `Status` 状态行（不改动引用块、围栏代码块及未知状态）。双端 1.5.32 原件各通过 9 处 Go 标题提示词等长往返、566/566 单次消费、0 自由标识符漂移、0 跨版本新增英文回归及 4 场景 + 市场专项 14/14 升级门禁；同步保留 1.5.31 / 1.5.30 / 1.5.27 全部历史缓存摘要，并为 1.5.31 / 1.5.30 补充新前置词表缓存身份（本机无 1.5.27 原件样本，1.5.27 历史回退身份保持不变）。本轮仅执行离线源码适配与全量回归，未改写用户本机已安装 IDE，两端实机 GUI 验收待后续执行。详见 [T63](../tasks/2026-12-17/task_20261217_T63_agy1532.md)。

- **agy 1.5.31 精确适配**。IDE 仍为 2.10.0，两端默认安装指定 `1.5.31-6688508300099584`，保留 1.5.30 的历史身份和回退路径。显式更新按官方清单、平台签名和实际原文选择前端。macOS arm64 与 Windows x64 的 1.5.31 前端均为 15,042,590 字节，SHA-256 为 `a389c23caf6e85c90bd2ecc427cd01c463abdfa788fc6a728538777e60a2619f`，共用 `agy_hub_web_1531` 的 7 个分片。558 条规则全部单次消费。官方异步语言服务保留存储链路和资源失败时的英文回退，中文显示层仅覆盖 7,001 条中的 178 条。市场按实际身份和原文翻译展示字段，覆盖 9 个分类、147 个插件身份和 GitHub 远程连接器。官方样本均通过 4 个场景和市场专项的 13 项检查。macOS 隔离受管目录完成 1.5.30 → 1.5.31 → 1.5.30。macOS 实装验证到登录后的对话和权限设置。Windows 11 ARM64 虚拟机在用户目录运行从已验签安装包提取的 x64 程序，官方 agy 原件 Authenticode Valid，实机验证到中文登录页。两端均观察到真实加载器返回中文脚本。详见 [T60](../tasks/2026-12-16/task_20261216_T60_agy1531.md) 和 [T61](../tasks/2026-12-16/task_20261216_T61_agy1531-live.md)。

- **agy 1.5.30 官方 i18n 双层适配与指定受管版本收敛（IDE 2.10.0 壳不变）**：`Antigravity IDE 2.10.0` 壳与内置 `agy` 扩展 `1.14.0`（commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`）保持不变；官方 `agy 1.5.30`（`1.5.30-6546581994995712`）的 Windows x64 与 macOS arm64（Google Developer ID `EQHXZ8M8AV`）官方前端原文逐字节相同（14,733,359 bytes，SHA-256 `4a38a0567448af8f1f04aa731876f25df6edc32028561b39669ae9259898c1a5`），绑定 `agy_hub_web_1530`（5 分片 / 317 条严格单次命中唯一规则，rules `4401290a...`，cache `1498e488...`，保留历史修订 `dbbaf601...`、`72e93f80...` 与 `23ea1c21...` 及 `1.5.27` 全部历史受管身份，并同步上游 `antigravity2-cn` `3eb43c94` 至 `vendor/upstream-core/`）。`1.5.30` 前端已迁入官方 `chrome.i18n.getMessage` + 内嵌 `/i18n/zh-CN.json`；本仓采用强制激活 `JMe({enabled:!0,appConfigLocale:"zh-CN"})` + 475 条稀疏覆盖表 `_agZhI18nOverrides`（覆盖官方未译与 `Skill`/`Pull Request`/`Fork` 混排项，保留全部 `$VAR$` 与 ICU plural）+ 硬编码 UI 与动态后端表面规则（模型思考力度/徽标、内置斜杠命令与双语搜索、配额分组与提示、套餐说明、汇总分区 `Skills Used`、以及完整 8 大插件市场货架/分类/28 条核心插件目录描述）+ `__agFrontendText` 动态前导；同时 `hub_loader.js` 已放行 `/main.js?v=<hex>` 严格十六进制版本参数。`managed_agy_profiles.js` 新增源码固定的 `PINNED_TARGET_AGY`（按 IDE 版本/平台绑定 `storage.googleapis.com` 固定版本地址与 SHA-512/SHA-256 摘要），默认 `install` 在无 `active` 或当前 `active` 非指定版本时通过 `admitPinnedTarget` 自动优先离线复用经完整摘要+Google 原生签名校验的本地原件、否则直连拉取源码当前指定版本 并继续锁住受管槽位（不再被陈旧 `~/.gemini/bin/agy` 阻塞，旧代仍保留供 `--rollback-managed` 回退，`--update-managed` 保持独立）；`patch_cli.js` 与 `managed_agy.js` 同时修复原版重装 IDE 遗留孤立 `active.json` 死锁、零改动首写失败（如 macOS App Management `EPERM`）回滚收口及 macOS 权限中文引导。双端离线样本通过 `npm run hub:upgrade:check -- agy_hub_web_1530`（4/4 场景、10/10 检查、0 自由标识符漂移）；macOS 本机已完成 2.10.0 + 1.5.30 实机安装与界面核验，该版 Windows 实机尚未执行。
- 当前源码目标为 Antigravity IDE `2.10.0`，内部 commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`，补丁标记 `2.10.0.1`。两端安装内 agy 扩展为 `1.14.0`（7 处受管缝位已重绑定，新增 `maybePromptStaleServerUpgrade` 受管运行态守卫，阻止受管模式弹出共享槽升级重启提示）。官方 `agy 1.5.27` 的 Windows x64（Google LLC Authenticode Valid）与 macOS arm64 官方前端原文逐字节相同（14,096,234 bytes，SHA-256 `7a6384198265e84911c286218414bc226a31a344412497131123e0f21dbd4771`），绑定 `agy_hub_web_1527`（33 分片 / 1,644 条精确唯一规则，含与 `antigravity2-cn` `2.39.0` 交叉核对回填分片、实机补齐及动态思考/计时拼接防回退分片 `32-screenshot-1527-followup.json`，最新修订 rules `eec2ad32...`，cache `35690b76...`，保留全部历史修订供回退），双端 11/11 必需场景 + 插件市场专项共 40/40 防回归门禁及本机 macOS 真实安装/`codesign` 严格校验与实机 GUI 验收通过，历史 `1.5.22` 及更早受管身份保持不变。验证记录见 [T59](../tasks/2026-12-09/task_20261209_T59_upgrade-2100.md) 与 [审查报告](../reviews/2026-12-09/review_20261209_T59_upgrade-2100_reviewer.md)。
- **单向同步与未知前端 DOM 兜底双轨（T58 / T59 同步升级）**：
  - 通过 `scripts/sync_upstream_core.js`（`npm run sync:upstream` / `npm run sync:upstream:check`）从 `antigravity2-cn` 单向同步 24 个词典分片、15 个 DOM 渲染器模块、7 个核心库及纯数据 `title-prompts.json` 至 `vendor/upstream-core/`，并由 `sync-manifest.json` 锁定上游 commit（当前 `7191cf71`，同步至 `v2.41.2`）与逐文件 SHA-256；IDE 独有文案及 4 条 LLM `token` 术语纠偏收敛在 `translations/ide_overlay.json`（39 条）中，由 `dom_fallback.js` 合并编译为自包含浏览器 IIFE 并经 `new vm.Script()` 校验；`.gitattributes` 锁定 `vendor/upstream-core/** text eol=lf`，避免 Windows CRLF 检出触发误报漂移。
  - `managed_agy.js`、`managed_runtime.js` 与 `patch_cli.js` 在安全准入边界不变的前提下支持双轨：已知 `sourceSha256`（1.5.18 / 1.5.22 等）走精确 Native `translated` 主轨；未知官方新版内核在 CLI 开启 `enableDomFallback` 时自动生成 `frontendMode: 'fallback_dom'`（`rulesModule: 'dom_fallback'`），锁定确定性 `rulesSha256` 与 `cacheSha256` 嵌入运行配置，旧代保持离线可校验与回退；`title_prompt_patch.js` 同步升级支持上游全部 7 处 Go 等长提示词模板（兼容历史 4 处二进制）。
  - 官方 `agy 1.5.24`（macOS arm64，SHA-256 `9673ec51c6d08a459c9669e85575938246822e52ba2ea67bd8c63c50f258a368`）已完成干净 `2.9.0` 临时副本全链路（`--update-managed`、`--check`、幂等、严格验签、`--revert`）及本机 macOS 实机 GUI 验收（9 处提示词生效，实机发现的 5 类共用漏译已由上游 `1fbb7e09` 吸收并单向同步回本仓，`ide_overlay.json` 恢复纯 IDE 独有 35 条）；Windows 端 `1.5.24` 实机未执行。
- 1.5.22 的 macOS arm64（Google Developer ID 严格验签通过）与 Windows x64 官方前端原文逐字节相同（13,551,804 bytes，SHA-256 `1de3598e166228ceb8bd93c38342e646e82c93aab444ffe3030a384ac191ca3d`），绑定 `agy_hub_web_1522`（30 分片 / 1,274 条规则，rules `80da9945...`，cache `ae622f35...`），保留 1.5.18 及全部历史受管身份。同时修复 `hub_loader.js` 在 macOS 中文 locale（`LANG=zh_CN.UTF-8`）下调用 `/bin/ps -o ppid=,lstart=,comm=` 输出中文日期导致 `owner_before_rejected` 回退原生英文的缺陷，强制子进程使用 `LC_ALL=C`、`LANG=C`（已于 2026-12-03 本机实装日志验证 `owner_before_ok → served_200`）。见 [T57](../tasks/2026-12-02/task_20261202_T57_agy1522-and-macos-locale.md)。
- 官方清单在适配期间切换至 agy 1.5.17。1.5.16 和 1.5.17 各自的 Windows x64 与 macOS arm64 前端原文逐字节相同，分别选择 `agy_hub_web_1516` 和 `agy_hub_web_1517`。1.5.17 的设置和模型菜单按真实渲染位置执行精确替换，设置搜索保留中英文匹配。新旧缓存分别使用独立的规则摘要和缓存摘要，历史受管代继续按安装时的元组验证。见 [T49](../tasks/2026-11-25/task_20261125_T49_hub1517-visible-localization.md)。
- 1.5.18 的 macOS arm64 和 Windows x64 官方前端原文逐字节相同，绑定 `agy_hub_web_1518` 与独立缓存身份。升级场景保留 11 项基线，市场专项加入必需检查。[T54](../tasks/2026-11-26/task_20261126_T54_upgrade-agy1518.md)
- 2.8.0 的隔离安装和恢复见 [T41](../tasks/2026-11-22/task_20261122_T41_upgrade-280.md)，日常安装、登录后的覆盖及 1.5.15 验收分别见 [T42](../tasks/2026-11-22/task_20261122_T42_mac280-live.md)、[T43](../tasks/2026-11-22/task_20261122_T43_logged-in-ui.md) 和 [T46](../tasks/2026-11-23/task_20261123_T46_plugins-agy1515.md)。
- 2.5.2 起只交付脚本补丁。Windows/macOS 入口调用 IDE 自带运行时执行 `patch_cli.js`，核心事务在 `patch_core.js`；历史 VSIX/Python 路径只存在于历史记录。
- 对外交付仓库源码，tag 发布使用平台自动提供的源码归档；不再维护自定义运行时 ZIP 构建入口。

## 真相源与数据流

```text
translations/rules/index.json → 有序 JSON 分片 → rules_loader.js ─┐
translations/extensions/*.i18n.json ─┼─> patch_core.js ─> patch_cli.js ─> 临时候选/授权后的真实安装
patch_core.js 内置 NLS/活动语言包映射 ─┘
Windows/macOS 包装入口 ────────┘
```

- `rules/index.json` 声明五个安装内 bundle 模块及当前活跃 HTTP 前端模块 `agy_hub_web_165`（Windows/macOS 官方原文已核对逐字节相同）；`1.4.12`–`1.5.32` 历史词典已归档，其只读摘要元组继续保留于 `managed_agy_profiles.js` 以保障旧代离线校验与 `--rollback-managed` 回退。`patch_core.js` 保持最长精确字面量单次替换；受管 HTTP 前端按原文哈希与现役规则可用性选择精确规则，未知/归档前端在 CLI 路径下由 `dom_fallback.js` 自动解锁原生 `i18n/zh-CN.json`。
- `rules_loader.js` 是 Node 运行时和默认审计的共同加载入口，返回已声明模块规则及分片定位。索引不含译文；旧聚合表不再作为生产输入或回退来源。自定义五模块原生包保持兼容，项目索引明确启用 HTTP 模块。
- 安装和恢复入口从自身所在的源码目录加载 CLI、loader、规则索引、声明分片和扩展翻译；不依赖调用者的工作目录。
- 内置扩展 manifest 翻译由 `translations/extensions/*.i18n.json` 提供。
- `out/nls.messages.json` 和当前活动语言包的少量补充映射仍由 `patch_core.js` 内的 `NLS_TRANSLATIONS` / `ACTIVE_LANGUAGE_PACK_PATCHES` 维护；修改时必须同步相应测试。
- `antigravity_extension` 对应 `extensions/agy/dist/extension.js` 的精确 UI 规则；`agy_vscode_extension` 对应 `extensions/agy/vscode/extension.js` 的稳定通知与操作分支规则；原旧版本跨工作区会话恢复补丁因官方后端重构已移除。
- 备份位于 IDE 安装目录之外，并与安装路径、IDE 版本/commit、补丁版本、文件集和哈希绑定。

## 2.7.0 与 agy 1.5.9（T35）

- 官方 macOS 2.7.0 DMG 的产品身份和 Google Developer ID 严格签名已验证。前四个 bundle 仅 source map commit 变化，NLS 原文保持；新版 agy 扩展为 1.11.0，启动/恢复/只读更新提示锚点和原生文案按真实源码重绑定。
- `MANAGED_IDE_RELEASES` 明确列出已支持的外壳 version/commit，平台仍限 macOS arm64、Windows x64。2.7.0 不复制 2.6.0 后端 profile 或旧 title 备份；新代从固定官方产品清单、产品摘要和原生签名动态准入。运行时仍只接受安装时内嵌 tuple，同路径升级使用不同版本绑定目录。
- agy 1.5.9 的 macOS 归档和 Windows EXE 分别匹配官方清单摘要；严格提取的 HTTP 前端均为 12,328,812 bytes，SHA-256 `c3338e24f16fff5c72e3d46dc29389fd6b6bab2f839d5b254626e8bbd87627a1`。macOS Google 签名已验；Windows 原生验签、运行与 UI 尚未执行。
- 标题模板增加缩写保持要求，新增精确等长变体保留该语义；旧模板与历史恢复继续支持。真实原件上的 4 段转换和逐字节恢复通过。
- 本机已用冻结候选完成真实 2.7.0 + 1.5.9 的安装、检查和幂等；14 项 current/original、严格签名、product 非 checksums 字段及 203 项旧保护对象通过，旧 2.6.0 完整 app 留存。首次官方入口暴露的 quarantine 复制中间值已修复，精确属性保留与外部第三值拒绝回归通过；保留完整实际属性的临时 app 安装/幂等/恢复及标准原生 10 项测试通过。
- 当前真实运行 1.5.9 的进程路径、IDE 祖先链、运行件摘要、owned loopback 原文及选中缓存已核对；最终补词刷新并重新打开设置后记录 redirect/served_200 各 3 次，无拒绝或超时。最终实装为 1,018 条 / rules `28ea825fe8d931b21af3e6b8cf61c4d8a3dd614cb9eee17121bd30f1bef9c252` / cache `2fb6dddb9d83ff0ef3d789baa112155f80192f62aa6380b5a7bb7be7635931e5`。刷新复用同一原件、运行件和标题状态，旧代、两版先前授权 tuple 及原始备份保留。
- 两次 Safe Storage 系统验证由用户完成后，壳菜单、通用、账户、模型/用量、MCP/权限与 HTTP 插件页可用；最终补词及设置重开复验通过，未发送业务消息或改变账户/权限。少量插件目录说明、分类及辅助标签仍英文，作为 P3 后续项，不宣称全部 UI 覆盖。源码提交 `a87d90b2` 已推送 dev；Windows 实机及 main/tag 发布未执行。证据分层见 T35 及其独立审查，不从前端同源或 HTTP 200 推导全部 API/界面兼容。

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

- `managed_agy_profiles.js` 保留历史固定官方传输归档与 raw binary 身份，以及允许的运行副本、前端原文、规则和中文缓存摘要。归档摘要不能与 raw agy 摘要混用，也不能进入运行 binary 接受集。macOS 新版显式更新由可信 CLI 验证固定官方产品清单及 darwin-arm 资产路径，先核归档摘要，再在内存中有界解压唯一普通 `antigravity` 入口，验证原件 Google Developer ID；未知本地 raw 必须与该官方归档中的原件相同。固定历史原件与归档仍保留离线准入路径。受限 ZIP 解析只读取唯一 `main.js`，已知哈希调用 `hub_loader.js` 的同一生产编译器生成缓存，未知前端保存精确原文与空规则；manifest 不能自行扩展信任。
- 存储按真实安装路径、IDE version/commit、平台和架构隔离，代目录包含官方原件、实际运行 `agy`、中文 `main.js` 和绑定清单。active 只含 generation ID；旧代和事务历史保留，不自动清理。旧外部标题备份只读导入，官方共享槽不写入。
- `managed_runtime.js` 的自包含 reader 同时嵌入 `out/main.js` 和 `extensions/agy/vscode/extension.js`。运行宿主、IDE 产品身份、active、清单、路径和权限须匹配；冷进程异步完整校验运行 binary/cache，同进程按含 ctime/inode 的指纹复用，仍检查 pointer/fence。持久 stat 不能代替内容信任。
- 扩展 acquire 直接返回受管路径，不调用官方 Gc updater；recovery 旁路也重验，diagnostics 报告最后选择路径。官方 `Ub()`/共享槽和 IDE 官方更新配置保留。READY 后一次可取消平台清单查询，跨启动/窗口状态限频六小时；不下载、不切换、不写共享程序。新配置固定官方清单并以 policy3 区分已知 raw/transport，未知资产记录 `available_unverified`、`verification:not_performed`，不宣称已兼容；无固定清单字段的旧 macOS 配置保持 policy2。缓存绑定策略/catalog 和 generation，旧结果或绑定变化会失效，损坏状态仍明确报错而不影响本地启动。提示 lease 的陈旧并发回收存在最坏重复一次只读查询的窄竞态，不承担安装锁或安全门禁职责。
- Hub 直接提供已验证缓存，不 fetch 原脚本、不实时翻译。随机路由、30 秒有效期、no-store、监听 PID/启动身份/可执行路径与祖先链核验保持；每次请求仍复核 owner。macOS helper 名称和可执行路径精确约束，拒绝名称前缀冒充。
- CLI 提供 `--update-managed [--managed-source PATH]`、`--rollback-managed ID`、`--recover-managed`。默认重装复用合法 active，未知共享版本不会使可用受管版本失效；新后端须经官方产品准入后显式激活。已安装 main/扩展中的可信配置须双方一致并通过版本绑定 core manifest/current 字节检查，后续 CLI 进程据此恢复已准入 tuple；动态旧代支持离线回退，不依赖最新清单仍指向旧版本。标题转换/签名为可选组件，失败可退至已验证官方运行副本并报告；内容/身份/缓存错误仍阻断。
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

## agy 1.5.1 适配与 macOS 实装（T28）

- 官方 macOS arm64 归档和 Windows x64 EXE 分别通过各自发布清单的 SHA-512 核验。严格提取的前端逐字节相同，均为 11,639,965 bytes，SHA-256 `aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706`，共用 `agy_hub_web_151`。
- 新模块为 17 片 / 835 条精确规则，生产匹配器完整消费且 classic JS 解析通过。规则 SHA-256 为 `46db2e8d902d8b19883c0d07f05a1857a6ba84559f60856738a074b316cb2af7`；中文缓存为 11,681,747 bytes，SHA-256 `545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389`。迁移时删除误翻协议键 `Skipped` 的非 UI 规则，并保留六个遥测参数原值；旧 1.4.12 / 1.5.0 词典与已授权身份不改写。
- macOS 新增经原生 Google 签名核验的归档/原件及本地标题运行件身份；Windows 仍走既有官方产品清单和原生签名动态准入，没有凭 macOS 证据增加 Windows 签名白名单。Windows 原生安装、NTFS/Authenticode 与真实 GUI 验收尚未执行。
- 新动态消费者及双平台原文测试、旧 1.5.0 样本和原生审计定向回归由独立 reviewer 复核。隔离生产 HTTP 工厂返回 200 / no-store / 相同中文缓存摘要；该实验的受管对象和 owner 为合成适配器，不代表真实 IDE 请求链通过。
- 本机现已按后续明确授权启用受管 1.5.1，实际运行路径、运行件 SHA-512、IDE 祖先链与真实 HTTP 前端摘要相符，设置、账户、模型菜单及设置页重开中文；真实日志为 3 次重定向和 3 次 200，无拒绝或超时。旧 1.5.0 代和原始备份保持。前期 1.5.0 英文回退阶段仍未复现，隔离缓存/304/SW/并发反证也没有确定根因；不把升级成功直接称为原故障根因修复，见 [T28 交付调查](../work/2026-11-06/t28-hub-delivery-investigation.md)。
- [T28 任务与验证](../tasks/2026-11-06/task_20261106_T28_agy151-adaptation.md)分别记录代码适配、临时候选、独立审查和未完成的真实运行态调查，不能将候选通过描述为本机英文问题已修复。
- T28 诊断覆盖层将可选阶段 reporter 接到原生主进程日志，只记录固定分类及单调毫秒数。规范目标、frame、受管内容/owner、超时和回调门禁保持；首个 reporter 调用允许一次 `hook_active`，其余非目标不逐请求记录。当前 Mac 部署使用独立冻结的完整 1.5.1+诊断组合源码，10 个 profile 包含原 9 个历史对象，新前端为 835 条规则。组合独立审查、临时安装/幂等/精确恢复、1.5.0→1.5.1→1.5.0→1.5.1 生产 CLI、真实显式更新和重开后 14 项文件/备份与严格签名校验通过；用户语言配置和 active-language-pack 字节保持，既有派生缓存处理仍保留。Windows 原生验证待环境，未发布 Git。

## macOS 动态准入（T29，T31 已在本机实装）

- macOS arm64 新内核不再仅按后端版本白名单判断；固定官方清单与产品路径、归档摘要、唯一普通入口、原件 Google Developer ID 均通过后，由可信 CLI 记录实际 raw/runtime/frontend tuple。已知固定原件仍可离线引导，运行时不联网或验签准入新字节。
- T29 取证时，官方 1.5.2 的前端 SHA-256 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878` 未命中当时映射，因此候选为 `original`，缓存/HTTP 响应与 11,784,948 bytes 官方脚本逐字节相同；T29 未增加 1.5.2 静态 profile 或词典。后续 T30 为该内容新增中文前端映射，旧 original tuple 仍保持可回退。
- 定向标准测试 91 项 / 56 通过 / 35 跳过 / 0 失败；相邻契约 38 项 / 26 通过 / 12 跳过 / 0 失败。真实签名样本、实际 temp app Electron 的生产安装/显式更新/跨进程 tuple 恢复/英文原文交付/离线回退/幂等/整个应用精确恢复八阶段通过；HTTP owner 为合成适配器，没有真实后端或 GUI 验收。独立安全审查和主控最终验收通过，细节见 [T29](../tasks/2026-11-06/task_20261106_T29_macos-dynamic-admission.md)。
- T29 完成时本机真实安装为 T28 的 1.5.1，40 项关键对象摘要/存在性保持，仅完成代码与隔离验证；其后 T31 才执行真实安装。未知版本能通过官方身份准入不代表其 IDE API/启动参数兼容，未知前端也不代表已汉化；Windows 原生验证与 Git 发布仍未执行。

## agy 1.5.2 前端适配（T30，T31 已在本机 Mac 启用）

- 官方 Windows x64 raw 与 macOS arm64 archive 分别通过发布清单摘要核验，严格提取的前端逐字节相同，11,784,948 bytes，source SHA-256 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`。共用 `agy_hub_web_152` 的 18 分片 / 868 条规则，不增加 raw 版本白名单；仍经 T29 官方产品准入。
- 当前源码 frontend tuple 的 rules SHA-256 为 `3f2512d12f054449f199807849b0418ebb8afb1502917dda647402075524eabd`，cache SHA-256 为 `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`，11,826,837 bytes。T30 修正 projects/workspaces 空态，T32 再缩短反馈规则锚点以移除上游接口 key 字面量；前后生成脚本逐字节相同，旧 `c72a…/63a0…` 和 `64ae…/ac605…` tuple 保留。最终定向测试 38/38、868 条完整消费、定向无重叠审计及 classic JS 语法通过。原文/候选消费者覆盖下载作用域/完整 payload、MCP 授权码回调、语音英文哨兵、协议解析和纯遥测保持；少量共用日志或 aria 英文保留，不以规则数宣称完整 UI 覆盖。
- 修前 tuple 的实际 temp app Electron 原生双流程已通过：首次动态准入 1.5.2 中文安装、跨进程 reader/HTTP 精确中文缓存、幂等与恢复；T29 original 1.5.2 已准入代离线只刷新前端，原件/运行件及两代保持，原文与中文代均可回退，最后完整 app inventory/严格签名恢复。返修后的最小原生缓存验证另证实后端字节复用、新旧 tuple 可校验/选择、旧代不变、HTTP 200 正文与新缓存逐字节相同；未重放未变的完整 CLI。捕获官方 manifest、隔离配置/active 与合成 HTTP owner 的边界见任务，不是实际 GUI 结论。
- T30 源码任务结束时本机 40 项关键对象保持不变、active 为 1.5.1；最终审查与源码验收见 [T30](../tasks/2026-11-06/task_20261106_T30_agy152-localization.md)。随后按明确授权由 T31 完成本机实装，见下节；Windows 原生验签/安装/GUI 和 Git 发布仍未执行。

## 本机 Mac 1.5.2 实装与真实回退（T31）

- 使用冻结已审 T30 最终源码，目标 IDE 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`。显式官方 152 raw 配合保存的官方归档，经在线固定产品清单摘要、raw 一致性及原生 Google 签名准入；初次临时下载超时没有绕过门禁或改生产代码。
- 最终 tuple 的临时 151→152→151→同152/幂等→完整 app 恢复/严格签名通过后，正常关闭精确目标，生产 CLI 真实更新 152、重复安装 changed=false、回退既有151并重开验证，再启用同一152并重开。每次写前精确进程门禁，14 项 current/original 和严格签名通过；旧 active 回退时逐字节恢复。
- 当前本机 active 为 1.5.2 / translated，cache `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`。29 个旧代/原始备份/用户 argv/共享 agy 保护对象不变，product 非 checksums 字段与原备份相等；未改用户语言配置、模型/权限/账户开关或发送业务消息。
- 两次152与回退151均以实际进程路径、IDE祖先链、运行件摘要和其监听端口官方前端原文核对。真实主进程均记录 redirect/served_200 各2且无拒绝/native/timeout/503；原生 GUI 的152通用/账户/模型菜单与回退151设置/账户中文通过，最终152重开后仍中文。未单独捕获 GUI 已翻译响应正文，不把后端原文 GET 视为中文 body hash；完整精确缓存正文为 T30 隔离证据。
- 真实回退验证仅指旧受管代选择；完整卸载汉化只在临时 app 验证。原英文故障根因仍不据此宣称修复；Windows、完整 UI/辅助技术覆盖和 Git 发布未验。详细命令、证据与审查见 [T31](../tasks/2026-11-06/task_20261106_T31_mac152-live.md)。

- 提交前 [T32](../tasks/2026-11-06/task_20261106_T32_commit-anchor.md) 只缩短 151/152 各一个反馈成功锚点，规则数与缓存字节不变。151 当前源码 rules 为 `b1b32f52a047521b893cff19f1bde731af0cc4adbe0bb2a38d3a3228013f6e18`，历史 `46db…/545b…` 保留；152 当前源码规则身份见上节。本机继续使用 T31 已实装的 `c72a…/63a0…` tuple，没有为锚点清理再次实装或重启。

## Windows 旧版 agy 本机验证（T33）

- Windows IDE 2.6.0以最新源码完成真实Electron安装与重复安装（changed=false），受管后端保持既有1.5.0；14项目标/原备份与26项保护对象核验通过，旧代、共享agy、独立PATH agy与语言配置未改写。
- 精确目标IDE祖先链、实际generation运行件与150前端原文/中文缓存摘要通过；真实启动有redirect/served_200各2、无拒绝/timeout/503，通用和模型与用量页中文加载通过。既有150历史错误卡和部分辅助标签仍有英文，不宣称完整UI覆盖；Windows151/152实装仍未执行。
- 临时生产Windows CLI的1412→150→1412、共享槽隔离及完整恢复通过；本次真实安装没有完整卸载。测试、临时解包问题修正及发布证据见[T33](../tasks/2026-11-06/task_20261106_T33_windows-live-release.md)。

## Windows agy 1.5.2 实机验证（T34）

- 2026-11-07在同一IDE 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`完成生产Electron真实150→152、重复安装changed=false、回退150并重开、重新选择同一152并重开，最终按用户选择保留152。官方产品摘要/Google签名动态准入、14项目标/原备份和26保护对象通过；共享agy及旧代保持。
- 三次实际后端路径/原生SHA-512/IDE祖先/监听原文pin及中文cache核验通过；各有redirect/served_200两次、无拒绝/timeout/503。152通用和模型/配额页及回退150通用页中文加载通过。官方原件签名Valid，标题修改运行件HashMismatch，实际字节与隔离变换输出一致。
- 完整卸载在临时副本验证；未发送业务消息、未验证全部UI/新业务动作或性能提升。实机验证阶段未执行Git；随后用户另行授权提交验收文档并迁移`2.6.0`，正式发布由用户负责。详细分层证据见[T34](../tasks/2026-11-06/task_20261106_T34_windows152-live.md)，后续Windows152状态以此节为准，前述T30/T33“尚未实装”保留其当时边界。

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

## Windows IDE 2.7.0 与 agy 1.5.9 接续（T36/T37）

- 以 Mac 最终 dev 906a7b6 接续，Windows 修复18cadfe封闭原生恢复 ready 文件发布竞态，恢复门禁保持，独立审查通过。
- 官方 Windows IDE 2.7.0 / 71bedb45923debaf49871bdcb7c7d3a47918e247 与 agy 1.5.9 原件摘要及 Google 签名通过。HTTP 原文与汉化缓存与 Mac 已准入映射一致；标题修改后运行件签名 HashMismatch 与原件 Valid 明确区分。
- 独立生产候选安装/check/幂等/精确回退通过；真实安装/check/幂等通过。product 非 checksums 字段与原有键集合保持；旧备份/旧代/共享 agy 101项摘要保持。真实完整卸载未执行。
- 首轮真实 CUA AX 确认多处外壳/登录中文；T38 精确补齐登录状态与辅助描述后已真实刷新，但新版 AX、截图和交互遭平台接口错误阻塞。历史 Windows 两项旧样本测试仍跳过，不宣称完整 UI 或两端交付。分层证据见 [T36](../work/20261115-T36-windows.md)。

## HTTP 通知区域修订与 Windows / Mac 定向续验（T39）

- 官方 1.5.9 HTTP 原文身份不变，当前1,019条规则生成 cache `eb8349a8b6f329b870c4280b263d4bffe47f78e35c7f126ffabc89b4828c9387`；只新增固定通知ARIA名称精确规则，旧三个授权tuple保留。
- Windows隔离及真实前端refresh/check/幂等通过，后端original/runtime/title复用，旧generation与101项保护状态保持。当前新代9b3af594…，旧4ce912ed…保留。
- CUA接口恢复后独立真实AX与截图确认通知region、登录状态及最近文件夹辅助描述中文、无乱码。账户问题按用户说明不属于汉化故障，未登录/注销/改账户；不宣称全部登录后操作覆盖。见[T39 Windows](../work/20261115-T39-windows.md)。
- Mac 已独立完成官方样本 15/15、原生隔离刷新、实际 Electron refresh/check/幂等及目标 AX。新代 `032ad7f7…` 使用同一 `eb8349a8…` 缓存，原件/runtime/title/source、旧代 8 文件与 203 项保护对象保持，14 项 current/original 及严格签名通过。真实 HTTP iframe 的 `Notifications` 辅助区变为“通知”，后台身份及 loader 交付匹配；账号零操作，未展开全量 HTTP 页面。见 [T39 Mac](../work/20261115-T39-mac.md)。
