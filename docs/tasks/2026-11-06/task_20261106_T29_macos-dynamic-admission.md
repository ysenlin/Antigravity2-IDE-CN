# T29 - macOS 官方身份动态准入

> 角色：coder
> 负责人：受管准入实现；主控隔离验证与最终验收
> 需要技能：implementation-verification、git-workflow、ponytail；审查使用 code-review-checklist
> 状态：completed（源码、隔离原生链路与独立审查通过；未实装）
> 风险等级：L3
> 审查策略：独立 reviewer + 主控 architect 最终验收

## 目标与授权

macOS arm64 从固定后端版本目录扩展为官方产品身份动态准入，前端仍按精确哈希选择词典，未知前端原文交付；新代只经显式安装/更新选择，保留旧代及离线回退能力。

用户明确要求“先完成代码和验证”。本轮只允许源码、本地文档和隔离临时 app/home/backups 验证；不得修改、关闭、重开或回滚真实 IDE，不切换本机当前 1.5.1，不写共享 agy、用户配置、真实 active/代/备份，不提交、推送、tag 或发布。

## 背景与执行链

- 当前 `managed_agy.js` 只有 Windows 的新原件官方产品准入；macOS 未命中固定 raw profile 就拒绝。其清单当前给出 tar.gz 摘要，不能当成 raw 摘要或仅凭 Google 签名接纳本地任意程序。
- `patch_cli.js` 读取已安装可信配置、`managed_runtime.js` 原文模式与提示状态等存在 Windows 专属分支，需要一起贯通；manifest 不能自报身份扩权。
- 唯一信任源为固定官方产品清单/资产路径与原生签名验证；准入后的原件、实际运行件、前端模式/原文/规则/缓存 tuple 内嵌到 main 和扩展。已安装可信配置须由双方一致及版本绑定 core manifest 核验；运行期不从 generation manifest 学习新信任。
- T28 所有未提交改动为本轮起始基线，保留既有 1.5.1 词典和诊断；本轮不修历史 fixture 漂移或英文回退的未知根因。

## 允许修改与所有权

- coder：`managed_agy.js`、`managed_runtime.js`、`patch_cli.js`；`tests/test_managed_agy.js`、`tests/test_managed_runtime.js`，必要时新增有界 macOS 动态准入测试及更新测试入口。需要相邻实现改动先说明必要性。
- 主控：本任务、根 `AGENTS.md`、`README.md`、`docs/architecture/CURRENT.md`、临时证据/源码快照及隔离验证。独立 reviewer 只写自身报告。
- 禁止改写旧 profile/tuple、历史词典或旧任务/审查结论，不新增依赖、不引入实时翻译或共享槽启动回退。各文件保持单一活跃写入者，不回滚其他人的改动。

## 实现清单

1. [x] 复用 Windows 准入/前端绑定/事务实现，补齐 macOS 官方归档、原件及签名的准入路径。
2. [x] 贯通已安装可信 tuple 读取、新代运行、原文模式、更新只读提示和旧代回退；固定已知原件继续离线可用。
3. [x] 最小正负向、边界和回归验证，证明未知/篡改清单、资产、签名、压缩入口、原件、缓存和伪造 tuple 无法扩权或切换 active。
4. [x] 真实官方原件/归档 + 原生 codesign，隔离生产 CLI 安装/更新/幂等/回退/恢复；已知前端与未知前端分支分别取证。
5. [x] 冻结源码及独立安全审查，最小治理同步，确认真实安装前后摘要不变，主控最终验收。

## 验收标准

- 固定 HTTPS 官方清单和 darwin-arm 产品资产路径，版本/平台/架构/摘要严格绑定。传输归档与 raw 身份分开；不接受外站、重定向、用户信息、查询参数、伪造平台或不匹配版本路径。
- 归档先验证清单摘要，严格有界提取唯一普通入口 `antigravity`；拒绝多入口、链接、路径穿越、超限和非预期内容。原件经既有原生 Google Developer ID 策略验证。本地未知 raw 也须证明等同于已验证官方归档中的产品原件，签名本身不足。
- 固定已知 profile 继续离线准入；动态 profile 的实际 raw/runtime/front/cache 身份只由可信安装器产生并嵌入。CLI 重开后从一致可信安装读取已准入 tuple，不能通过调用参数或 generation manifest 扩权。历史对象不就地改写。
- 已知前端复用现有规则；未知前端精确原文且空规则，无新翻译授权。提取/语法/签名/规则/缓存失败阻断新代。可选标题组件失败可按既有策略保留原件，不可吞掉安全错误。
- 日常启动、默认重装、只读提示不跟随共享槽/联网下载/自动切换；默认重装只可更新同原件前端规则。显式更新与 active 提交独立，旧代可离线校验和回退，进程、签名、备份与事务门禁不放宽。
- 新动态发现提示只能表示未完成准入验证，不将“清单有新版”称为已支持。旧嵌入配置/提示缓存需正确兼容或失效，不在 GUI 冷热路径增加 codesign、下载或编译。
- 不改变 Windows 已有官方来源/原生签名、固定旧 tuple 和零 PowerShell 运行态契约；非 macOS/错误架构不得旁路准入。

## 验证命令与契约

执行目录为仓库或对应冻结临时源码；不设置指向真实写入的测试样本。普通定向测试不传重负载 app 环境变量。样本路径均显式传入并 canonicalize，官方样本/临时 app 不进入仓库。

```bash
node --test tests/test_managed_agy.js tests/test_managed_runtime.js
node --test tests/test_managed_windows_cli.js
npm run governance:check
git diff --check
```

新增测试按实际文件名补充。原生/CLI 验证用已核验的官方 macOS 1.5.0、1.5.1 样本及 IDE 自带 Electron，全部 app/home/backups/用户语言配置隔离。可在测试专用隔离加载器中移除已有 raw profile/前端映射来证明动态分支，必须明确这是实际官方 1.5.1 的新准入路径测试，不伪装成已验证未来 1.5.2。

关键验收失败阻塞收口；平台跳过、旧 fixture 基线失败与未验项分别记录，不能以辅助脚本成功覆盖标准命令失败。签名或提取能力缺失不得放宽。输入和实现未变范围复用 T28 健康证据，不重跑词典全量审计。

## 风险与恢复

这是准入信任边界扩展，不保证未来 agy 与 IDE API、启动参数或资源结构兼容。真实产品不在本轮写入范围；临时事务失败须恢复其 before-image 或保留证据并停止。旧代及原始备份不可清理或改写；下载临时文件须由拥有者收口，拒绝途中不得泄漏可运行代或切换 active。

## 当前官方样本与起始证据

- 新证据根位于系统唯一临时目录 `agy-macos-admission-xd0yay1u/`，不入仓库。已保存本轮 11 个源文件起始副本与工作区状态，并只读保存真实安装、active、新旧代、备份及用户语言配置共 40 个路径的存在性/摘要；本轮结束需确认未变。
- 只读取得固定官方 darwin_arm64 清单，当前版本实际为 **1.5.2**；清单正文 SHA-256 `c6db6ff1e648af694b1ebba9414257d1ec28e985be5aa396686c8a49ea139803`。官方归档 64,486,606 bytes，SHA-512 与清单一致，严格单普通入口提取原件 206,461,088 bytes，原生 Google Developer ID 严格验证通过；`official-152-artifact-proof.json`。
- 用未修改的 T28 生产提取器严格提取 1.5.2 前端：11,784,948 bytes，SHA-256 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`，完整 classic JS 解析通过，现有前端目录未声明此哈希；`official-152-frontend-proof.json`。本轮不增加 1.5.2 静态 profile 或词典，用其证明真实新后端的动态准入及未知前端原文分支；1.5.1 用于已知前端/旧代回退验证。

## 实现与冻结候选

- coder 所有权五文件为 `managed_agy.js`、`managed_runtime.js`、`patch_cli.js`、`tests/test_managed_agy.js`、`tests/test_managed_runtime.js`。相对本轮 T28 起始副本，产品 `+113/-24`，测试 `+218/-4`；不改静态 profile、历史 tuple、词典、Hub 诊断或依赖。
- macOS 动态归档在内存有界解析，拒绝 PAX/GNU 扩展、链接、路径穿越、重复入口、非零尾部和损坏/超限数据；固定历史归档离线路径保持。未知本地原件比对官方归档后才接受签名身份，临时下载由拥有者清理。
- macOS CLI 从双方一致、core manifest/current 哈希绑定的已安装代码恢复可信 tuple，解析与哈希使用同一捕获字节并重读核对，防止读/哈希竞态。新 macOS 配置使用固定官方清单的 policy3 未验证提示，旧无此字段配置保持 policy2。
- 完整临时源码 259 文件，`source-manifest.json` SHA-256 `09d0050b7f4343d59a450871cad68bf46c612fb80ad82fb97aa2834cada40b0f`，位于证据根的 `source-6f7zafnb/`。产品和测试冻结供独立审查；后续仅更新仓库治理/收口文档，不改变该实现字节。

## 当前验证记录

| 检查 | 实际结果与层级 |
|---|---|
| coder 标准 `node --test tests/test_managed_agy.js tests/test_managed_runtime.js` | 91 tests / 56 passed / 0 failed / 35 skipped；合成正负向和运行时合约，平台/显式样本缺失跳过不算通过；`coder-standard-final.log` |
| 三产品 `node --check`、五文件 `git diff --check` | 退出码 0；静态检查 |
| 主控相邻 Hub / Windows CLI 合约，显式干净 IDE 样本 | 38 tests / 26 passed / 0 failed / 12 skipped，18,861.3195 ms；真实安全 handler/完整 ESM 和确定性回归通过，Windows 原生平台及未提供的 HTTP frontend 样本跳过；`adjacent-contracts.log` |
| 真实官方 1.5.2 原生窄测 | 官方清单/归档准入、原生 Google 签名、可选标题 ad-hoc 签名、未知前端逐字节原文及 JSON round-trip tuple 校验通过；`native-152-admission-proof.json`。早期反馈，最终链路以冻结源码下行记录为准 |
| 冻结源码真实 bundled Electron 隔离生产 CLI | 退出码 0，八阶段全部通过：固定 1.5.1 离线安装 → shared/managedSource 为 1.5.2 的默认安装不切换且零 fetch → 显式 1.5.2 官方产品准入、未知前端 original → 新 temp app Electron 进程校验嵌入 tuple/交付精确原文 → 离线回退 1.5.1 → 新 CLI 进程零 fetch 回退到已准入 1.5.2 → 最终 1.5.1 幂等且共享槽/两代/原始备份不变 → 整个 app inventory 和严格签名精确恢复；`native-cli-proof.json` / `native-cli.log` |
| 实际 native runtime + HTTP factory 交付 | 新临时 app 的真实 Electron 宿主中执行生产 reader，缓存/响应均与官方 1.5.2 原文 11,784,948 bytes 逐字节相同，HTTP 200、完整语法通过；监听 owner 使用合成适配器，没有启动真实后端/业务，也不是真实 GUI 证据；见上述 proof 的 `ownerProbeSynthetic:true` |
| 真实旧安装只读兼容检查 | T29 冻结源码 `check` 和 `readInstalledManagedConfig` 接受本机 T28 的旧 Mac 嵌入配置（无 officialManifestURL），10 profiles、active 1.5.1；`live-legacy-readonly-check.json`。未安装 T29 |

## 独立审查与主控最终验收

- [独立安全审查](../../reviews/2026-11-06/review_20261106_T29_macos-dynamic-admission_reviewer.md)通过，无 P0/P1 或新增 P2/P3 发现；reviewer 独立标准测试为 91 tests / 56 passed / 0 failed / 35 skipped，并补查 24 项 tar/URL 边界反证、真实 1.5.2 签名/归档/前端摘要和语法，核查主控八阶段隔离 CLI 证据。
- `npm run governance:check`：退出码 0，20 个关键路径/层级路由/污染检查通过；`git diff --check` 通过。跨目录不变量更新在根规则，使用说明更新 README，当前可变事实更新 CURRENT；不新增或修改个人 Skill，不改写历史报告。
- `final-boundary-proof.json`：本轮起始 40 个真实安装/active/新旧代/备份/语言配置对象摘要/存在性全部保持；真实 active 仍为 1.5.1。冻结五文件与最终工作区相同；后续仅文档收口。
- 主控 architect 最终验收通过：本轮源码和隔离验证满足官方产品准入、精确前端映射、原文保留、显式切换、旧代离线回退与失败拒绝契约。真实 1.5.2 是未列入固定版本目录的正式样本，未为测试增加静态 profile 或词典。

## 剩余风险与未验项

Windows 原生平台验证未在 macOS 执行；本轮不增加 Windows 行为。没有真实 IDE 安装、真实新后端/GUI/业务动作或启动耗时结论，不保证未来官方 API/资源结构兼容；当前 1.5.2 测试证明动态准入与原文保留，不代表 1.5.2 已完成中文词典适配。未运行仓库全量测试、Git 提交、推送、tag 或发布。当前本机继续使用 T28 已实装的 1.5.1，T29 机制待后续明确授权才可实装。
