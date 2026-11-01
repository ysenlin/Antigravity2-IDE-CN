# T01 - 2.6.0 执行入口与目标迁移

> 角色：coder
> 负责人：补丁目标、规则加载与版本门禁
> 需要技能：implementation-verification、auditing-antigravity-localization、git-workflow
> 状态：completed
> 最终验收：2026-10-30，独立复审与主控 architect 接受源码/离线范围；[整批证据与结论](../../reviews/2026-10-30/review_20261030_T05_upgrade-260_reviewer.md)。T06 未执行。
> 风险等级：L3
> 审查策略：编码完成后交独立 reviewer；整批由 architect 作高风险最终验收。coder 不自签通过。

## 目标

把补丁、审计及测试统一迁移到 IDE 2.6.0 的真实布局，保持版本绑定和失败不写入；本文件同时是本批任务的唯一执行入口。

## 背景与任务入口

依据 `upgrade-2.6.0-architecture.md` 初步方案及 2026-10-30 对抗审查。原方案保留为调查快照，以下任务替代其执行范围、顺序和验收表；不修改历史报告。源码基线为 `25b9a3c58b139d5192289c4f2d1c67ebb13b9a6d`，开始执行时重新核对工作区，不重置并发修改。

| 任务 | 内容 | 依赖与阶段门禁 |
|---|---|---|
| [T02](task_20261030_T02_upgrade-260-evidence.md) | 干净样本、候选完整性及扩展范围判定 | 首先执行；证据可复现后进入 T01 |
| T01 | 版本、路径、最小扩展资产、门禁与测试常量 | T02；只要求本阶段定向测试 |
| [T03](task_20261030_T03_upgrade-260-rebase.md) | 既有规则与 seam 测试共同重基线 | T01、T02；定向回归及规则审计 |
| [T04](task_20261030_T04_upgrade-260-localization.md) | 新增 UI、NLS、manifest 与子扩展通知 | T03；合并原方案 T04 和 T05a |
| [T05](task_20261030_T05_upgrade-260-offline-validation.md) | 完整离线回归、隔离事务与审查交接 | T01–T04 实现汇合，所有关键验证通过后交独立审查 |
| [T06](task_20261030_T06_upgrade-260-live-acceptance.md) | 真实安装、启动、UI 与恢复 | T05 独立审查及 architect 放行，另有明确授权；本批不执行 |

### 本批共同授权与所有权

- 用户安排另一执行会话完成本地源码、测试及非破坏性离线验证，完成后由本审查会话复核。按上表顺序连续推进，不要求每完成一个文件就请求确认；阶段自检不是独立接受。
- 真实 IDE/活动语言包/用户配置/原始备份写入、关闭或启动 IDE、真实恢复、提交、推送、标签和发布均未授权。T06 只作为后续准入任务。
- 单一 coder 顺序拥有任务所列文件。不要自行增加并行 writer；不是唯一工作者，必须保留他人改动。遇到同文件并发修改先协调。
- 读取根和目标目录 `AGENTS.md`、coder 角色及实际触发的技能。存在 `.codegraph/` 且工具可用才使用 codegraph-navigation；当前无索引，不主动建立。
- 共同允许更新本批六个任务的真实状态与记录，以及 `docs/work/upgrade-260-evidence.md` 的自己负责章节。不另建竞争性总体计划。
- coder 可填写 `in_progress`、`blocked`、`review_pending`，不得填写 `review_passed`、`completed` 或代写 reviewer/architect 报告。阶段可在作者验证通过后继续，最终审查统一在 T05 冻结版本上进行；P0/P1 实质失败阻止依赖阶段。
- 两轮有依据的返修仍不收敛，暂停相关路径，报告根因、边界及验证契约冲突；不靠删测试、跳过样本或放宽匹配制造通过。

### 共同验证环境

仓库根为命令执行目录，使用 PowerShell、已有 Node/Python/npm。样本不入库，不写真实安装。原会话产物位于用户本地 Antigravity brain；以下仅定位样本，T02 必须继续核验版本和 SHA-256。若匹配不唯一，停止样本依赖步骤并报告候选，不猜路径。

```powershell
$upgradePlans = @(Get-ChildItem -LiteralPath (Join-Path $env:USERPROFILE '.gemini/antigravity/brain') -Filter 'upgrade-2.6.0-architecture.md' -Recurse -File)
$upgradeSamples = @($upgradePlans | ForEach-Object { Join-Path $_.DirectoryName 'scratch/clean-2.6.0' } | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'SHA256SUMS.txt') } | Select-Object -Unique)
if ($upgradeSamples.Count -ne 1) { throw '无法唯一定位 2.6.0 原始样本，请核对本机证据位置' }
$env:ANTIGRAVITY_SAMPLE_DIR = $upgradeSamples[0]
$env:PYTHONDONTWRITEBYTECODE = '1'
node --version
python --version
npm --version
git status --short
```

样本丢失时，只读获取同版本/commit 的干净副本至唯一临时目录，重建哈希清单并记录来源；不修改真实安装来制造干净样本。后续命令必须显式沿用这个环境变量，不能静默回退到旧版本备份。

## 允许修改

- `patch_core.js`：版本/commit/marker、目标路径、必需扩展 ID、删除已证实失效的 NLS/语言包项；不重构事务算法。
- `rules_loader.js`：同步 `MODULE_PATHS.antigravity_extension`；`scripts/audit_patch_rules.js` 仅限迁移所需的路径消费/断言。
- `translations/rules/index.json`、`translations/rules/antigravity_extension/*.json`：移除两条旧行为规则，建立当前 dist 扩展的已核实精确 UI 规则。
- `translations/extensions/google.antigravity.i18n.json`、`google.antigravity-browser-launcher.i18n.json`、`google.google-antigravity.i18n.json`：迁移/删除旧资产及建立可加载、原文全命中的最小新资产。
- `tests/test_patch_core.js`、`tests/test_live_sample_integration.js`、`tests/test_runtime_flow_contracts.js`、`tests/test_patch_regressions.py`：本阶段版本、路径、fixture 和门禁相关断言。
- `package.json`、`README.md`、`CHANGELOG.md`、`docs/architecture/CURRENT.md`：仅迁移事实和证据边界，不提前宣告发布或 UI 通过。
- `AGENTS.md`、`translations/AGENTS.md`：仅同步实际模块清单及已移除的旧会话行为说明，保留安全与授权规则。
- 若 T02 证明 dist 扩展无任何稳定可译 UI，按原 D2 整体移除该模块并同步上述消费方和模块清单；不得用占位规则或 source=target 维持假命中。

## 禁止修改

- 三个主 bundle 的翻译规则和 seam 行为实现（归 T03/T04），安装/恢复包装脚本的非必要改动、其他项目和历史报告。
- 真实安装、活动语言包、用户缓存、原始备份及仓库 `.git/`、`node_modules/`、`dist/`、`build/`；不新增依赖、第二规则源或多版本分支。

## 实现清单

1. [x] 读取 T02 证据；确认目标 `2.6.0`、commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`、补丁 `2.6.0.1`。只支持单目标，2.5.5 用户继续使用历史 tag。
2. [x] 同步核心和 loader 的扩展路径到 `extensions/agy/dist/extension.js`，必需扩展 ID 到 `google.google-antigravity`，迁移对应 fixture 和消费方；增加生产/审计路径一致性回归。
3. [x] 移除旧跨工作区会话恢复行为补丁及只为该旧实现服务的测试，不重建业务行为；会话功能的任何新需求独立处理。
4. [x] 旧扩展 overlay 不可仅改文件名保留失配原文；依据新 manifest 迁移有效项，删除已移除的 browser-launcher 资产。完整新增覆盖由 T04 补齐。
5. [x] 核验并删除新样本中不存在的 `&&Editor Settings`、`Open Browser (Preview)`、`Send Terminal to Chat` 三个旧 NLS 源和失效 `browserToolbarAction` 模块，保留仍有效映射。
6. [x] 维持版本/commit、进程、marker、备份、文件集合、哈希及 product 校验门禁；同步文档为源码迁移状态。

## 验证记录

- 2026-10-30：
  - `node --test tests/test_patch_core.js`：42 tests passed, 0 failed, 0 skipped（耗时 10.5 秒）。
  - `python -X utf8 -m unittest tests.test_patch_regressions.LocalizationRuleCoverageTests -v`：4 tests passed, 0 failed, 0 skipped。
  - `npm run governance:check`：退出 0，20 个关键路径全部验证通过。
  - `git diff --check`：退出 0，无空白或换行错误。
- 门禁与负向测试已在 `tests/test_patch_core.js` 中固化并验证通过：旧 2.5.5/2.5.2、错误 commit、旧扩展布局、缺 agy 扩展、同机非 IDE 产品目录均被拒绝，拒绝路径无备份与安装写入。
- 详细迁移事实与路径证据已归档至 `docs/work/upgrade-260-evidence.md`。

## 验收标准

- 正向：合成的新版本/新布局 fixture 可生成并应用、幂等、恢复；审计与生产读取同一模块/路径集合。
- 负向：旧 2.5.5、错误 commit、旧布局、缺 agy 扩展、同机另一个 Antigravity 产品均被拒绝；拒绝路径无安装/备份写入。
- 边界/回归：运行状态未知、部分 marker、旧版本或另一安装路径绑定备份仍拒绝；只更新已有 checksum 项，保留新 `product.json` 其他字段。
- 不把尚未重基线的 1076 条旧规则失配视为门禁应放宽的理由。T01 只验自身契约，完整新样本测试在 T05 汇合验收。

## 验证命令

```powershell
node --test tests/test_patch_core.js
npm run governance:check
git diff --check
```

## 验证契约

- 命令执行目录：仓库根；前置条件：T02 样本核验完成，T01 所有 fixture/常量同步。
- 是否会修改运行态数据：否；单元测试只能使用自建临时 fixture、备份和语言包。
- 成功判据：上述命令退出 0，记录实际 passed/failed/skipped；本阶段不运行完整样本集成作为准入条件，也不声称完整 `npm test` 通过。
- 失败时任务状态：`blocked`，保留失败输出。若测试仍依赖旧 seam，具体归属转 T03 并记录，不能将 T01 门禁测试本身标为跳过。

## 收口要求与风险

在证据报告 T01 章节列出路径消费方、反例结果和未覆盖项。T01 作者验证通过可继续 T03，独立接受留至 T05。不要把改版本常量当成完成适配；不要复制历史测试数字。
