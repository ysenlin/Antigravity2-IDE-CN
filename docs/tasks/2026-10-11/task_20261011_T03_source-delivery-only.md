# T03 - 取消自定义运行时 ZIP，统一源码交付

> 角色：coder
> 负责人：主控本地清理
> 需要技能：git-workflow、implementation-verification、releasing-antigravity-localization；审查使用 code-review-checklist
> 状态：completed
> 风险等级：L3（移除原发布构建路径；不执行 Git 发布或真实安装）
> 审查策略：独立 reviewer；主控 architect 最终核对交付范围及证据

## 目标

对外提供源码，tag 发布使用平台自动生成的源码归档，用户解压后直接运行安装或恢复脚本；取消自定义运行时 ZIP 的构建和验收要求。

## 背景

用户明确取消这项规则，并确认对外交付源代码。原 `package_release.ps1`、npm package 命令、Windows ZIP 测试及集成测试的解压分支均已无用途。

## 允许修改

- 删除 `scripts/package_release.ps1`；修改 `package.json`、`tests/test_patch_core.js`、`tests/test_live_sample_integration.js`。
- 同步 `README.md`、`AGENTS.md`、`scripts/AGENTS.md`、`docs/architecture/CURRENT.md`。
- 清理 `.agents/skills/releasing-antigravity-localization/`、`.agents/skills/task-writing/SKILL.md`、`.agents/skills/auditing-antigravity-localization/SKILL.md`、`.agents/agents/coder.md` 中的自定义打包要求。
- 本任务文件与对应独立审查报告。

## 禁止修改

- T02 产品修复、翻译规则及 Python 回归测试；安装/恢复脚本、CLI、规则 loader 和 core。
- 历史审计/审查记录、真实 IDE、用户数据、备份、`.git/`、`dist/`、`build/`、个人 Skill。
- 不提交、推送、打 tag、上传、重新安装或结束进程。

## 实现清单

1. [x] 删除自定义 ZIP 构建入口和两项专属测试。
2. [x] 干净样本集成从源码加载，保留安装、语法、幂等、精确回滚及独立工作目录验证。
3. [x] 同步当前说明、规则和发布 Skill，保留历史快照。
4. [x] 运行受影响的完整 Node 套件、治理及 diff 检查；独立审查并收口。

## 验收标准与验证契约

- 活跃入口和规范不再引用已删除的构建器；`package.json` 不再声明 package 命令。
- Windows/macOS 都从完整源码目录直接加载补丁，不为测试或安装生成自定义 ZIP。
- 从独立工作目录构建候选成功；干净样本临时安装、二次无变化、语法及原始哈希精确回滚通过。
- 原运行时代码、安装脚本、翻译规则保持 T02 已验收字节；不重复无关 Python/UI 验证。
- 所有验证在仓库根运行。干净样本来源为已经校验的原始备份，仅复制到唯一临时目录；测试只写临时副本，不触碰真实安装。样本缺失或关键检查失败不能报告通过。

## 验证命令

```bash
ANTIGRAVITY_SAMPLE_DIR=<已校验的临时干净样本> node --test tests/test_patch_core.js tests/test_live_sample_integration.js
npm run governance:check
git diff --check
```

另作活跃引用扫描和 T02 运行时文件哈希对照，分别记录当前结果。

## 当前验证结果

- 完整受影响 Node 套件：41 tests / 41 passed / 0 failed / 0 skipped，29.621 秒，exit 0；日志 `/tmp/ag-ide-T03-node.log`。包含独立 CWD 候选及干净样本临时安装、语法、幂等和精确回滚。
- 干净样本由 12 项原始文件构成，复制前逐项核对已验收备份原始 SHA-256；没有生成发布 ZIP 或操作真实安装。
- `npm run governance:check`：20 个关键路径通过；`git diff --check`：exit 0。
- 活跃实现与规范中的 `package_release`、旧 ZIP 文件名、旧解压函数和打包跳过原因引用为 0；历史报告保持原样。
- 与 T02 冻结基线对照，扣除本任务允许修改或删除的 5 项后，其余 39 项文件字节不变，包含全部运行时、翻译规则和 Python 回归测试。未重复运行 Python/真实 UI，也未宣称宿主 `npm test` 入口问题已修复。
- [独立 reviewer 审查](../../reviews/2026-10-11/review_20261011_T03_source-delivery-only_reviewer.md)通过，未发现 P0-P3 问题。报告独立确认核心、安装恢复入口、Python 及规则共 28 项哈希不变，T02 已有 Node 测试未被改写。
- 主控 architect 最终验收通过：源码交付、tag 自动归档、原安装入口及候选/回滚契约一致；候选 identity `a7ee7fc107a16b74f13d1cb1eaf2f1ed6dd882800f6998144869aba15d80aa73` 的 12 项修改和 1 项删除与审查时一致。关键 Node/治理检查通过，任务清单已完成。本次未进行真实安装、Windows 实机、Git 提交、tag 或推送，不扩展验收结论。

## 收口与风险

主要风险是残留引用或误删集成验证。独立 reviewer 检查本次增量，主控 architect 核对源码交付方式和验收边界。P0/P1 阻塞；P2/P3 快速修复或记录。恢复方式为恢复本任务删除的构建器及相关入口，不回滚并发的 T02 改动。
