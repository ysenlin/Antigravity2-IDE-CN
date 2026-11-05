# T20 - macOS 本地实测

> 角色：主控
> 负责人：macOS 补丁安装与验证
> 需要技能：releasing-antigravity-localization、implementation-verification、git-workflow、task-writing、defect-investigation；独立复核使用 code-review-checklist、agents-route
> 状态：blocked（实测已发现门禁阻塞，未写真实安装）
> 风险等级：L3
> 审查策略：独立 reviewer 核对门禁及证据，主控最终判断实机放行条件

## 目标与授权

用户要求「在本地实测mac端」。验证当前 dev / 9699171 的 macOS 安装入口、临时候选、签名、幂等与恢复；满足门禁后才做真实安装和启动观察。目标仅为 Antigravity IDE，另一个 Antigravity 桌面应用不在范围内；不提交、推送或发布。

## 允许修改与禁止修改

- 允许：本任务及对应独立审查报告，唯一系统临时目录中的应用副本、隔离配置和证据。
- 真实安装及其备份仅在身份、进程、候选、备份和外部程序门禁全部通过后进入事务。
- 禁止：无关仓库文件、另一款桌面应用、历史备份与用户业务数据；不删除或移动两份 agy 来规避歧义，不放宽身份哈希。

## 当前前置状态

- 源码工作区干净；IDE 2.6.0 / 9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd，已有补丁标记；主进程未运行。
- 真实应用严格深度签名验证退出 0；现有备份 manifest 含 14 项（含活动语言包）。原件及当前哈希仍待逐项核对。
- 两个默认外部 agy 均存在且字节不同；安装 CLI 明确拒绝多个目标。真实写入暂不放行。

## 实现清单与验收

1. [x] 保存身份、备份和当前文件哈希；复现双目标拒绝，证明失败前后未改目标。
2. [x] 从已核验原件重建临时干净样本，运行完整离线测试和治理检查；结果见下，不把失败描述为通过。
3. [x] 隔离应用与用户配置，CLI 实际失败门禁及核心真实 codesign 事务分别验证；不混称完整 CLI 成功。
4. [x] 门禁未通过，明确阻塞条件；未执行真实安装与 UI。
5. [x] 独立复核证据收口；独立确认 P1，真实链路阻塞，不予放行。

## 验证命令与契约

仓库根执行 `npm test`、`npm run governance:check`、`git diff --check`；以显式 `ANTIGRAVITY_SAMPLE_DIR` 指向由版本绑定备份重建的 macOS 干净样本。辅助驱动调用生产 CLI 与系统 codesign，隔离 os.homedir 和应用路径，不能将其描述为真实安装。备份目录与全部生成文件在唯一系统临时目录中，不进入仓库。负向验证复现双 agy 歧义，前后核对目标哈希。主控拥有真实写入，子代理只读检查与报告。

失败时保留日志和副本，标记对应门禁 blocked；不以核心事务测试替代 CLI/外部程序/UI 结论。真实应用运行中、版本变化、哈希漂移或备份不匹配均停止写入。恢复只在精确 manifest 与原件哈希验证成功时执行。

## 验证结果

### 实际使用路径

用户选择 `.gemini/bin/agy` 后进一步查证，安装内 `extensions/agy/vscode/extension.js` 的 `Ub()` 直接构造该路径，没有 `.local/bin` 分支。当天最近启动日志的两个窗口均记录从 `.gemini/bin/agy` 启动，后一次为 1.5.0；旧窗口先使用缓存 1.4.12，启动失败后重验为 1.5.0。核查时无正在运行的目标主进程，因此这是启动日志与当前文件联合证据，不伪称当前 PID 观测。另一个 `.local/bin/agy` 当前为 1.4.12，仅影响补丁自动发现的歧义。

### 实测结果与阻塞

- 当前真实安装 14 项记录（含活动语言包）的备份原件及 patched 哈希全部符合现有 manifest。测试结束复查真实目标 14 项、选定外部程序哈希和应用严格深度签名均保持。
- 在独立应用副本上，用其内置 Electron 调生产 CLI，隔离 `os.homedir()` 返回值而不替换系统 HOME。三组分别为双 agy、仅选定 1.5.0、仅支持的 1.4.12；均退出 1，分别因 target-ambiguous、identity-unrecognized、signature-invalid 拒绝，13 项应用目标及外部程序前后哈希一致。
- P1：`external_agy_transaction.js` 把未带 inline `=` 的 requirement 传给系统 `codesign -R`，被当成文件名，实际失败。仅补 inline 标记的只读反证对两个官方原件均成功。独立 reviewer 已复现。本任务仅测试，未修实现。
- 当前选定程序 1.5.0 的 SHA-512 为 `7b5736881569eab5cf51fb68a55b7f3319e31e0e916eea0c0f7fa4f956e74cd627ac9ae8ffd6c28bcfef91c4b0f4bbdc8daa5413553696d283cc3b4f7cad3e34`，不在固定身份集。其嵌入 main.js 为 11,463,990 bytes / SHA-256 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`，与固定前端不同。此项为离线嵌入资源证据，没有伪称实时 HTTP 已交付。
- 干净样本由逐项核验的 macOS 备份重建，旧版 1.4.12 的嵌入 main.js 为 11,147,908 bytes / SHA-256 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`，符合固定源；仅把该样本放入临时样本目录，不改任何生产身份。
- 五个安装内模块候选分别命中 2067/2067、2141/2141、2236/2236、2/2、20/20。核心事务的临时完整应用安装 changed=true、二次 changed=false、恢复 changed=true；13 项应用内文件恢复哈希完全一致，三个阶段系统 `codesign --verify --deep --strict` 均成功。已安装候选嵌入全部 826 条 Hub 规则；未测试实际 HTTP/UI，活动语言包不包含在此 13 项隔离恢复中。
- `npm run governance:check` 退出 0，20 个关键路径通过。完整 npm test 首轮为 142 tests / 108 pass / 18 fail / 16 skip：16 项因默认临时目录祖先符号链接，2 项因显式样本缺 HTTP 文件。使用物理 TMPDIR 的第二轮为 142 / 124 pass / 2 fail / 16 skip，仅余缺失 HTTP 文件。保留两轮日志。
- 补齐匹配嵌入源后，最终完整 `npm test` 仍退出 1：Node 142 tests / 127 pass / 0 fail / 15 skip；Python 33 tests / 1 failure（`test_all_rules_are_unique_exact_252_sources`）。Mac 原始源码采用 LF，部分规则 source 保留 CRLF，Python 直接 assertIn 未复用生产 `normalizeExactRules`，因此失败；生产五模块候选已实际全命中，不能据此说补丁规则漏配，也不能把完整命令写成通过。未修改测试或样本行尾来制造绿色。
- 另显式配置 `ANTIGRAVITY_HUB_SAMPLE` 与 `ANTIGRAVITY_JSONC_INSTALL_DIR` 对原先跳过的五个测试文件补验：Node 65 tests / 65 pass / 0 fail / 0 skip。此为旧版匹配前端与 JSONC 的定向样本证据，不等于新版本 HTTP 或 UI。完整回归剩余跳过项包含非当前平台 Windows 测试、未提供的独立 HTTP 路径/目录样本；部分已由此定向补验覆盖，未将不同批次数量相加作为唯一总数。

实际命令均从仓库根执行，日志来自源码 HEAD `9699171`：`ANTIGRAVITY_SAMPLE_DIR=<临时样本> npm test`；继而 `TMPDIR=/private/tmp ANTIGRAVITY_SAMPLE_DIR=<完整临时样本> npm test`；补验使用相同物理 TMPDIR 与三个显式样本变量，运行 `node --test tests/test_patch_core.js tests/test_hub_followup.js tests/test_hub_market_labels.js tests/test_hub_reply_labels.js tests/test_hub_conversation_labels.js`。临时应用与隔离 profile 的辅助驱动分别为证据目录中的 `probe-cli.js`、`probe-core.js`，不属于仓库生产实现。未更换系统 HOME。

### 证据与未做事项

系统临时证据目录 `ag260-T20-mac-zZxGX3` 保留 baseline、真实前后哈希、脱敏启动路径摘要、三项 CLI 日志、核心事务驱动/结果、完整测试日志及嵌入源摘要；原始安装、备份和用户配置不入仓库。独立报告见 [T20 审查](../../reviews/2026-11-04/review_20261104_T20_macos-live-test_reviewer.md)。

真实安装/恢复/重签、真实 UI、停止或启动真实 IDE、外部程序改写及 Git 提交/推送/标签均未执行。真实写入被当前门禁阻止，不以旧版样本或核心事务成功宣布 macOS 完整通过。后续若授权修复，应正确解析 IDE 实际目标并保留发布者/固定字节校验，补签名参数回归，再针对 1.5.0 重建前端身份、规则消费与真实链路验收；不得通过删除另一份 agy 或仅追加哈希放行。
