# T02 - 干净样本与候选完整性核查

> 角色：coder
> 负责人：样本、规则差异和 UI 候选证据
> 需要技能：auditing-antigravity-localization、git-workflow
> 状态：completed
> 最终验收：17 文件原样本前后哈希一致，候选来源/处置经独立复核；[整批证据与边界](../../reviews/2026-10-30/review_20261030_T05_upgrade-260_reviewer.md)。不代表全 UI 覆盖。
> 风险等级：L1
> 审查策略：作者自检；证据随 T05 交独立 reviewer 核对

## 目标

建立能被后续编码与审查复用的 2.6.0 样本和完整性有边界的候选清单，修正初筛漏标签及子扩展范围判断。

## 背景

先读 [T01 共同契约与环境](task_20261030_T01_upgrade-260-target.md)。本任务先于 T01 实现。原方案的 356 条候选、A/B/C/D 数量和代码形统计是启发式结果，不能作为覆盖率或范围上限。

## 允许修改

- 本任务及 `docs/work/upgrade-260-evidence.md` 的样本/范围章节。
- `docs/work/upgrade-260-candidates.json`：候选、旧规则处置、命中数及证据索引；只作审计产物，不作生产输入。
- 必要时 `docs/work/upgrade-260-analysis.js`：一次性、显式样本输入的辅助分析；复用原型时先改为读取冻结样本，输出限任务证据/唯一临时目录。脚本非必需，不接入生产或 `npm test`。
- 仓库外唯一临时目录中的样本副本和辅助输出；原快照、原始备份保持只读。

## 禁止修改

产品代码、生产规则、真实安装、活动语言包与缓存、原方案的原始分析产物、历史备份。不得运行原型脚本覆盖其已有报告后称为原始证据。

## 实现清单

1. [x] 对 17 文件快照重新验证 SHA-256、product 版本/commit、干净 marker 状态和布局；核对清单中的文件真实存在。记录哈希清单身份，不把本机用户名、敏感路径或私有标识写入仓库。
2. [x] 旧版本原件仅来自版本/commit/哈希绑定的 2.5.5 备份或其他经核验干净样本；旧样本不可得时明确差分证据缺口，不能凭缺失判定功能移除。
3. [x] 复核失配规则，保留完整 source/target 的分片位置、旧/新命中数、候选新上下文及处置理由。短预览只能辅助显示，不能代替规则身份。
4. [x] 在字面量差分之外，覆盖 `children/title/label/placeholder/aria-label`、完整模板字符串及拼接、通知调用、NLS 和 manifest。单词、无标点标签不得因形态直接排除；同文案换位置也要核查。
5. [x] 将 `Enable Recommended Skills`、`Fix with Agent`、`Command Setup Script`、`Plugin update required` 作为提取反例，确认三个 bundle 的真实位置被纳入；这些只是完整契约的样例，不是仅补四词。
6. [x] 清点 `agy/dist` 与 `agy/vscode` 中稳定 UI 调用。已发现的自动保存/内联 diff 冲突、覆盖用户编辑警告、端口变更重载提示属于 UI 路径，不能因无截图排除。记录调用 API、触发条件、动态 payload 与按钮结果比较点。
7. [x] 确定 dist 模块是否有稳定可译 UI；对子扩展给出“纳入 T04 / 延后并说明影响”的清单。高优先级或影响理解权限、用户编辑风险的稳定通知纳入 T04；低频项可延期，但必须显式保留覆盖缺口。
8. [x] 候选分类为待译、已有覆盖、排除、延期；排除/延期有来源和理由。第三方载荷、协议 schema、内部功能或不可达分支应按上下文判断，不能仅凭英文形态判断。

## 验证记录

- 2026-10-30：运行 T02 样本哈希校验，17 个原始快照文件 SHA-256 逐项匹配，`product.json` 确认 `ideVersion: 2.6.0`, `commit: 9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`。
- 检索确认四个提取反例均在三个主 bundle 中各命中 1/2/2/1 次，证明反例跨模块存在。
- 清点 `extensions/agy` 结构，确定 `dist/extension.js` 作为 `antigravity_extension` 模块保留，子扩展 UI 调用在 T04 覆盖。
- 完整证据已写入 `docs/work/upgrade-260-evidence.md`。自检通过，随 T05 提交独立审查。

## 验收标准

- 读同一冻结样本可重现版本和哈希；分析不读取会自动更新的 live bundle 代替快照。
- 候选条目至少包含模块/相对文件、精确上下文或偏移、源文案、命中数、界面面、静态/动态类型、状态与理由；“已译”留待 T03/T04 回填。
- 正向包括单词、无标点多词、带插值模板及重复出现位置；负向包括命令/模型 ID、URL、路径、schema 和第三方错误 detail。新写非平凡辅助逻辑须有小型 assert 自检，并保留运行记录。
- 旧原型的标识符映射不理解完整 JS 作用域和模板语义，只能生成待审候选；代码骨架启发式不是语义等价证明。
- 子扩展范围在 T04 前定下；无需等 T06 截图才判断是否为稳定 UI 路径，静态路径也不宣称已经实机触发。

## 验证命令

先运行 T01 环境定位，再校验所有列出的哈希：

```powershell
$upgradeProduct = Get-Content -LiteralPath (Join-Path $env:ANTIGRAVITY_SAMPLE_DIR 'product.json') -Raw | ConvertFrom-Json
if ($upgradeProduct.ideVersion -ne '2.6.0' -or $upgradeProduct.commit -ne '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd') { throw '样本身份不匹配' }
$upgradeHashLines = @(Get-Content -LiteralPath (Join-Path $env:ANTIGRAVITY_SAMPLE_DIR 'SHA256SUMS.txt') | Where-Object { $_.Trim() })
if ($upgradeHashLines.Count -ne 17) { throw '原始快照文件数不匹配，须解释样本变化' }
foreach ($upgradeHashLine in $upgradeHashLines) {
    if ($upgradeHashLine -notmatch '^([0-9a-fA-F]{64})  (.+)$') { throw '哈希清单格式错误' }
    $upgradeExpectedHash = $Matches[1]
    $upgradeRelativeFile = $Matches[2]
    $upgradeActualHash = (Get-FileHash -LiteralPath (Join-Path $env:ANTIGRAVITY_SAMPLE_DIR $upgradeRelativeFile) -Algorithm SHA256).Hash
    if ($upgradeActualHash -ne $upgradeExpectedHash) { throw "样本哈希不匹配: $upgradeRelativeFile" }
}
git diff --check
```

辅助分析若新建，补记其实际运行命令、参数和自检输出；不虚构尚不存在的脚本命令。样本哈希表验证不能替代候选完整性检查。

## 验证契约

- 目录：仓库根；前置：T01 的样本环境已设置，旧样本来源可追溯。
- 运行态写入：无；只读安装和原件，输出至本任务允许位置。
- 成功：身份/哈希均通过，反例纳入候选，子扩展处置明确；失败状态 `blocked`，仅暂停依赖缺失证据的工作。

## 收口要求与风险

向 T01/T03/T04 提供同一候选清单和报告入口，列出统计口径、残余盲区及调用证据。没有新版本完整官方 macOS 样本时只报告 Windows 样本事实；UI 可达性留待 T06。
