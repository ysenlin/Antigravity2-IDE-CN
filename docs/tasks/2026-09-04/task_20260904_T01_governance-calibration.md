# T01：校准智能体治理与规则验证边界

> 日期：2026-09-04
> 状态：completed
> 风险等级：L2
> 负责人：architect / coder / reviewer

## 背景与目标

历史开发中反复出现两类成本：简单补词沿用完整多角色流程，以及规则“存在”被误当成真实界面“完整命中”。本任务在不改变 2.5.5 交付形态的前提下，建立按目录渐进披露、按风险分级、可自动检查的治理入口，并补齐规则审计与测试可移植性。

## 范围

- 精简根 `AGENTS.md`，增加 L0-L3 路由、逐层规则读取约定和事件驱动更新机制。
- 在 `.agents/`、`.agents/skills/`、`translations/`、`tests/`、`scripts/`、`docs/` 下增加必要的 `AGENTS.md`。
- 校准角色和通用 Skill：去除其他项目残留、统一审查记录约定、避免 L0/L1 被强制升级为完整工作流。
- 新增当前架构事实页与无外部依赖的治理校验命令。
- 增强规则验证：区分“规则声明存在”“源文本实际命中”“真实 UI 已验收”，关键样本不可用时不得静默给出完整通过结论。

## 非目标

- 不启动新一轮全量汉化覆盖审计。
- 不修改目标 IDE 版本、安装目录、发布包、真实 IDE 或备份。
- 不迁移 `main`、`2.5.5` 标签，不强制更新任何 Git 引用。
- 不把历史报告按新规则追溯返工。

## 允许修改

- `AGENTS.md`
- `.agents/AGENTS.md`
- `.agents/agents/*.md`
- `.agents/skills/AGENTS.md`
- `.agents/skills/*/SKILL.md`
- `translations/AGENTS.md`
- `tests/AGENTS.md`
- `scripts/AGENTS.md`
- `docs/AGENTS.md`
- `docs/architecture/CURRENT.md`
- `docs/tasks/2026-09-04/task_20260904_T01_governance-calibration.md`
- `scripts/validate_governance.js`
- `scripts/audit_patch_rules.js`
- `package.json`
- 与规则审计、样本跳过语义直接相关的 `tests/*`

## 验收标准

- [x] 根规则只保留跨目录不变量，并明确根启动任务如何加载目标子树规则。
- [x] L0/L1/L2/L3 的任务文件、子智能体、reviewer 和验证要求无冲突。
- [x] 项目角色/Skill 不再出现 Factory Twin 或不存在的 Skill 路由。
- [x] `npm run governance:check` 可离线运行并检查关键路径、路由和治理污染。
- [x] 规则审计能报告实际出现次数和多命中规则，不把静态声明数量表述为 UI 覆盖率。
- [x] 真实样本集成测试支持显式样本目录；缺少样本时将缺口明确暴露，而非被误读为完整验收。
- [x] `npm test`、`git diff --check` 通过；独立 reviewer 未发现 P0/P1。

## 实现与验证记录

- 根治理入口压缩为跨目录不变量；新增 6 个下沉入口和 `docs/architecture/CURRENT.md`。
- 角色与 Skill 已按 L0-L3 校准；清除跨项目残留与失效路由，8 个 Skill 通过结构校验。
- 新增 `governance:check` 与 `rules:audit`；真实样本测试改用显式 `ANTIGRAVITY_SAMPLE_DIR`。
- `npm run governance:check`：20 个关键路径、路由、引用和污染检查通过。
- `npm test`：Node 33 passed / 1 skipped / 0 failed；Python 4 passed，真实样本测试类 1 skipped。跳过原因是常规测试未显式提供干净样本。
- 显式 2.5.5 干净样本：JS 临时副本 install/idempotency/syntax/revert 1 passed；Python 全规则精确源检查 1 passed。
- 规则审计：3612 条规则零缺失；多命中分别为 out_main 208、jetski_main 249、workbench 290、antigravity_extension 0。多命中仅报告，不等于错误或 UI 覆盖。
- `git diff --check`：通过；仅输出工作区换行转换提示。
- 独立二审：`docs/reviews/2026-09-04/review_20260904_T01_governance-calibration_reviewer.md`，初审 P1/P2 均已关闭，结论为未发现剩余 P0/P1。

## 证据边界

- 单元测试与静态审计只证明源码合同，不替代真实 IDE 安装和 UI 截图验收。
- 本任务不运行安装、回滚或发布链，因此不得声明“可发布”或“真实 UI 全部汉化”。

## 回滚边界

本任务只修改仓库源码与文档。若验证失败，停止推送，保留工作区差异供定向修复；不得通过删除备份、重装 IDE 或移动标签处理。
