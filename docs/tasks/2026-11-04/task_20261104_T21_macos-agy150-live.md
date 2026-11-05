# T21 - macOS agy 1.5.0 适配与真实验收

> 角色：主控与有界实施
> 状态：completed_fixed_version（2026-11-05 完成最终响应与重开确认；不含未来自动升级兼容）
> 风险等级：L3
> 需要技能：releasing-antigravity-localization、implementation-verification、defect-investigation、task-writing、git-workflow、ponytail；前端使用 auditing-antigravity-localization；派出与审查使用 agents-route、code-review-checklist
> 审查策略：独立 reviewer 在真实写入前复核，主控最终架构验收并负责真实进程、安装及恢复

## 目标与授权

用户明确要求继续修复 T20 问题、适配 IDE 实际使用的 agy 1.5.0，并跑通 macOS 真实安装与 UI。目标为 Antigravity IDE 2.6.0 / 9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd 与其 `.gemini/bin/agy`；授权范围包含精确目标进程停止/启动、备份、安装与必要恢复。保留另一款 Antigravity 应用和 `.local/bin/agy`；不提交、推送、打标签、发布或改用户业务数据。

## 允许修改

- `external_agy_transaction.js`、`patch_cli.js`、`patch_core.js`、`hub_loader.js`、`rules_loader.js`：目标发现、签名和平台绑定适配；保持事务与失败关闭。
- `translations/rules/index.json` 与新增 macOS 1.5.0 有序 HTTP 分片；原 Windows 1.4.12 规则保持。
- `tests/` 的受影响契约、fixture 与最小回归；必要审计工具的模块声明。
- README、CHANGELOG、当前架构、相关最小治理文档、本任务和独立报告。
- 唯一系统临时目录中的副本、证据、隔离配置；真实安装只在所有必要门禁通过后由主控执行。

## 禁止修改

无关工作区文件、另一款桌面应用、运行会话/业务数据、历史备份原件、信任根、官方更新策略；禁止删除另一份 agy、放宽签名或任意接受未知哈希；禁止子代理真实写入或派生子代理。

## 实施与验收

1. [x] 最小回归先复现签名参数、路径选择、TMPDIR 及 LF/CRLF 契约，再修根因。
2. [x] 固定官方 agy 1.5.0 原件签名与哈希，重现四条提示词等长改写、ad-hoc 签名及精确恢复；将确定性候选身份与对应前端规则绑定。
3. [x] 由当前源码核验新 HTTP 分片，每条规则实际消费，完整 JS 语法、动态 payload、动作和旧 Windows 规则保护。
4. [x] 隔离完整 CLI 与用户配置，实际系统签名验证安装、幂等、恢复及失败不写入；完整 npm test、规则审计、治理与 diff 检查，既有静态重叠单独记录。
5. [x] 独立 reviewer 检查不可变候选和实测证据，主控最终放行真实写入。
6. [x] 真实安装、备份清单/哈希、严格签名与实际子进程路径；从生产加载器取证 HTTP 候选和真实窗口中文 UI；隔离恢复与真实重装按门禁执行，最终保持可用中文安装。

## 验证契约

工作目录为仓库根。干净 macOS app 从已逐项核验版本绑定备份在临时副本重建；显式提供旧、新前端样本，不能把嵌入源码当成实时 HTTP。以完整 `npm test`、`npm run governance:check`、规则审计和定向测试验证，保留 collected/pass/fail/skip 与实际退出码。安装前重新核对精确 app、内部 commit、进程、marker、备份和当前文件哈希；未知变化停止。真实 CLI 不依赖 HOME 替换；隔离测试可注入 os.homedir，须标明证据层级。

失败时保留日志与恢复材料，先恢复本事务原件并严格校验；不要扩大测试动作、吞异常或放宽门禁。所有密钥与日志参数脱敏。UI 验证只导航和检查，不发送业务消息或更改服务端设置。

## 进度与证据

源码基线 9699171；继承 T20 两份未提交报告，不改其历史结论。T21 证据目录 `ag260-T21-mac-jnf6rO`。用户当前明确修复与实机验收授权取代 T20 的只测试边界。

### 真实写入前门禁

- 实际启动现有 IDE，按 lsof/ps 核验 `.gemini/bin/agy → Plugin Helper → 目标主进程`，真实 HTTP `/main.js` 200 / 11,463,990 bytes / SHA-256 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`，与原件嵌入资源一致。基线新 HTTP 设置和 Agent 为英文；没有发送消息或更改服务端设置。
- 1.5.0 原件 SHA-512 `7b5736881569eab5cf51fb68a55b7f3319e31e0e916eea0c0f7fa4f956e74cd627ac9ae8ffd6c28bcfef91c4b0f4bbdc8daa5413553696d283cc3b4f7cad3e34`；以生产 basename `agy` 在不同目录签名得到同一候选 SHA-512 `e39b8c7d43a870d0dff2ab5750198847b0542c92204ae403e677e3d8233b7a89281204fe16a9d46cc719f1a51bc958bbf3ddeb62b3420c465a6bd9b6b52e778b`。初次采用不同 basename 的诊断候选未加入身份集；固定身份以生产命名的确定性转换为准。
- macOS 独立 HTTP 模块 16 片 / 861 条，保留 Windows 1.4.12 的 826 条；平台同时选择对应规则与原文哈希。新候选每条实际消费一次、无重叠，11,505,178 bytes / SHA-256 `0d3e9e5dcc356923d02c6880d091cae18547091d5d2a8cf663fbff4ea8b645bd`，完整 classic JS 解析通过。已修补迁移中的枚举、项目 flag、时间函数和会话 hover 局部变量碰撞；旧 `c000...` 候选废弃，不准用于真实安装。
- `npm-test-stable.log`：完整 `npm test` exit 0，Node 156 tests / 147 pass / 0 fail / 9 skip（仅 Windows），Python 34 tests / 34 pass。使用物理原始 macOS 样本及显式旧/新 HTTP、JSONC、官方 agy 原件；未通过改变 HOME 或修改样本行尾制造绿色。命令从仓库根运行，环境变量为 `ANTIGRAVITY_SAMPLE_DIR`、`ANTIGRAVITY_HUB_SAMPLE`、`ANTIGRAVITY_JSONC_INSTALL_DIR`、`AGY_TITLE_SAMPLE`、`ANTIGRAVITY_HUB_MACOS150_SAMPLE`、`ANTIGRAVITY_MACOS150_SAMPLE`，均指向临时样本。
- `stable-cli-rehearsal-results.json`：完整生产 CLI 在隔离 app/profile 上 install、idempotency、check、revert 全部 exit 0，系统 app strict/deep 校验通过；13 项应用文件、1 项活动语言包、外部官方程序精确恢复，另一份 `.local/bin/agy` 保持不变。额外一次真实系统签名调用被受控强制失败，CLI exit 1 且全部目标完整回滚，随后 app strict/deep 与 agy Google Developer ID 校验通过。
- `rules-audit-final.json`：所有模块 zeroMatch=0，新旧 HTTP overlap=0；整体 exit 1 仅因历史 out_main / jetski_main / workbench 重叠 206 / 265 / 229。审计中的 LF 假阴性已按原生 matcher 契约修复；独立 P2 指出 HTTP 不应复用行尾归一化后已修正，并加 HTTP 行尾不一致仍拒绝的负向用例。最后审计定向 5/5，通过；未改变生产 HTTP 精确匹配契约。
- 治理 20 个关键路径通过，`git diff --check` 无错误。冻结源码 `candidate-source-v2` 218 文件；最终 runtime inventory SHA-256 `2307692a2253bc29f0fb4f633e86c3eaf7c6ba34afc6eb6f638f1232dd05f03b`。第二快照仅刷新审计工具与其定向测试，已安装核心和规则与上述完整 CLI、npm 输入相同。

### 覆盖与未决项

前端新增设备权限提示碎片、远程端口预览错误模板和自动化高级 CEL 参考/校验文案作为 P2 遗留；它们不在原 826 对应界面内，不声称全前端 100% 覆盖。当前启动基线还有官方 host/后端 `ListCommands` 及已装扩展 proposal 日志，先于本轮安装存在；不得用隐藏日志或更改业务行为伪装解决。此处为初次真实写入前记录，后续实机结果见下一节；独立报告见 [T21 审查](../../reviews/2026-11-04/review_20261104_T21_macos-agy150-live_reviewer.md)。

### 最终 864 条候选及真实安装

- 首轮 861 条真实 wrapper 安装、签名与重复安装通过，实际 DevTools Network 重定向地址已直接 GET：HTTP 200 / 11,505,178 bytes / SHA-256 `0d3e9e5d…8b645bd`；这份响应只证明 861 条版本。
- 真实窗口导航发现六类精确缺口，完成有界修补：Browser 内容标题、随机问候（动态姓名保留）、项目编辑名称、资源移除、共享 MCP 行编辑与移除。新模块 864 条、每条消费一次、零重叠；最终 11,505,276 bytes / SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`。定向 24/24；最终完整 `npm-test-ui-final.log` exit 0，Node 160 tests / 151 pass / 0 fail / 9 Windows skip，Python 34/34。`ui-cli-rehearsal-results.json` 再次验证最终规则的完整 CLI 循环、14 项与外部程序精确恢复及强制签名失败完整回滚。
- 最终冻结 `candidate-source-v3`，仅三个 macOS 分片及对应 fixture/test、loader 响应 golden 相对 v2 改变；runtime inventory SHA-256 `e86c8116345e899e4bd227a35e307a9ef8c5d375dfcba39d4ba5fdbadb7a59c2`。独立增量审查通过，无 P0/P1；主控完成 L3 最终验收后才进行真实重装。后续 README/架构/任务收口是元数据变化，不改变该 runtime inventory。
- `real-ui-final-install.log`、`real-ui-final-idempotency.log` 均 exit 0，后者确认「中文补丁已是当前最新版本」并重新启动。`real-ui-final-files.json`：14 项 current/backup 哈希均 true，app strict/deep、外部签名通过，已安装 factory、平台配置和 864 条有序规则与源码精确一致。`.local/bin/agy` 与 T21 本轮初始副本均为官方 1.5.0、SHA-512 `7b573…cad3e34`，没有沿用 T20 旧 1.4.12 的过时基线。
- 真实 CUA 窗口已观察通用、外观、通知、模型用量（含升级说明）、浏览器、项目/插件及 MCP 权限页；没有黑屏或页面加载失败。最终六类标签均现场复核为中文；用户名、项目名、模型名、第三方技能说明及权限值保持。没有发送业务消息、点击编辑/移除/添加、切换权限或执行其他业务写入。原生截图和 AX 证据保留在本会话。
- 最终 864 条 Network 地址已在实际窗口捕获；首次补取正文超过生产路由 30 秒有效期返回 404，未记为成功。其后电脑再次锁屏，Cua 明确拒绝操作；已请用户解锁，仍欠最终 361… 实时响应正文及最后一次重开后的窗口确认。获取新地址后立即执行证据目录中的 `fetch-production.js <临时地址>`，成功会保存 `real-ui-final-http.json` 与 `real-ui-final-served-main.js`；不延长 TTL 或绕过锁屏。

### 2026-11-05 解锁收口

- 再次只读核验 v3 runtime inventory，无漂移；真实 IDE 仍为 2.6.0 / 9e3a5da5…，agy 仍为已接受的 e39b8c7d… ad-hoc 候选，应用系统 deep/strict 校验通过。
- 在实际 IDE DevTools Network 触发重载取得新临时脚本地址，立即运行 `fetch-production.js`，exit 0：HTTP 200、11,505,276 bytes、SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`，`application/javascript; charset=utf-8`、`cache-control: no-store`，完整 `vm.Script` 解析通过。保存 `real-ui-final-http.json`、`real-ui-final-served-main.js`；独立 reviewer 已读取正文核对，不以旧 861 条响应替代。
- 关闭开发工具，重开/重载后的实际窗口标题「Antigravity 设置」、通用/全局权限/智能体行为/执行及带动态姓名的中文问候均可见；原生截图确认正常渲染，无黑屏或加载失败。CUA 部分已收口。
- 主控最终验收固定版本实测完成；没有运行新的业务动作或重新执行输入未变的完整离线测试。只更新收口文档，治理与 diff 定向检查另记。

当前应用保持最终中文补丁已安装状态，原件和版本绑定备份保留；未做真实恢复，未提交、推送、标签或发布。用户新提出的自动升级兼容与 5–10 秒启动延迟属于后续讨论：本次仅核查源码/日志，没有改动官方更新策略、放宽身份门禁或擅自实施性能方案。固定版本通过不代表这些长期问题已解决。
