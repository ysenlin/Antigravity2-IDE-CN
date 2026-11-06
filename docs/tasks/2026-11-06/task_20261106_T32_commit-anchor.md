# T32 - 提交前缩短反馈规则锚点

> 状态：completed（锚点清理、验证及独立复核完成，纳入本轮本地提交）
> 风险等级：L2（规则摘要与历史 tuple 绑定）
> 审查策略：独立 reviewer；只复核本轮机械增量，不重跑健康安装范围
> 需要技能：implementation-verification、git-workflow、code-review-checklist

用户要求本地提交 T28–T31。提交前扫描发现新 151/152 反馈成功规则各一条，上下文包含上游接口 API Key 字面量。两条规则只截去成功分支之前的公共前缀，从真实 `if(...ok)` 分支开始；不修改官方原文、请求数据或生成脚本。

允许修改：两版 `09-feedback.json` 各零基规则 9、`managed_agy_profiles.js` 新增当前规则摘要 tuple、两个 `test_hub` 摘要/历史 tuple 断言，以及当前架构和本任务。禁止修改已实装文件、旧 tuple、原件/缓存身份、安装/准入逻辑、用户数据或发布远端。

1. [x] 缩短两条精确 UI 锚点，完整官方样本新旧生成字节相同，完整语法通过。
2. [x] 新规则摘要优先，所有历史 tuple 保留；现有 151/152 缓存摘要不变。
3. [x] 定向消费/审计、历史兼容和独立复核完成，纳入本地提交。

## 验证契约

- 两版完整规则仍为 835/868，每条唯一消费，无重叠。现有缓存 151 `545bc1…f389`、152 `63a0d4…c2ac` 逐字节不变；因此复用 T31 真实安装/UI/回退证据，不再安装或重启。
- 新 rules SHA-256：151 `b1b32f52a047521b893cff19f1bde731af0cc4adbe0bb2a38d3a3228013f6e18`；152 `3f2512d12f054449f199807849b0418ebb8afb1502917dda647402075524eabd`。旧固定 profile 和历史 tuple 均不改。
- 在仓库运行两版显式官方样本的 `node --test tests/test_hub_151.js tests/test_hub_152.js tests/test_native_rule_audit.js`；定向生产规则审计、源码扫描和 `git diff --check`。不输出或提交被截去的值。
- 私有证据由 `/tmp/agy152-commit-anchor-path` 指向；初次辅助脚本误写 151 样本名下划线，改为真实连字符文件名后完整比对通过，无生产代码/原件变化。

## 当前证据

- `anchor-proof.json`：两版完整生产候选分别逐字节相同，完整语法通过；不是只比较摘要常量。
- `tests.log`：显式官方双平台 151/152 raw 和前端样本，38 passed / 0 failed / 0 skipped。
- `audit.log`：151 为 835 声明/出现，152 为 868 声明/出现，均无缺失/重复/重叠。五原生模块显式空列表，非全仓审计。
- 私有证据目录标识 `2026-11-06-T32-commit-anchor-td8decl4`；被截去值只在原始官方样本/私有起始证据，当前待提交规则不包含它，不记录值或其明文 diff。
- [独立审查](../../reviews/2026-11-06/review_20261106_T32_commit-anchor_reviewer.md) 有界通过，无 P0/P1；主控接受该机械增量，当前实装与缓存输出保持。
