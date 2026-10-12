# T06 - 合并 main 并迁移当前版本标签

> 角色：coder
> 负责人：主控 Git 发布事务
> 需要技能：git-workflow、releasing-antigravity-localization、implementation-verification；独立审查使用 code-review-checklist
> 状态：review_passed（主控已验收；本文件为推送前快照）
> 风险等级：L3
> 审查策略：独立 reviewer；主控 architect 最终验收

## 目标与授权

用户明确要求“把最新的提交压入main分支，tag标签迁移到最新的提交上来”。保留远端 main 的独立治理提交，将 dev 的九条规范提交合并到 main；把当前版本的附注标签 `2.5.5` 迁移到最终 main 提交，并原子推送两项 ref。历史 `v2.0.4`、`v2.1.1` 和远端 dev 保持原位。

## 允许修改

- Git main ref、合并索引/提交、`refs/tags/2.5.5` 及对应远端 refs。
- 本任务及 `docs/reviews/2026-10-12/review_20261012_T06_main-tag-migration_reviewer.md`。
- 在临时目录保存原 refs、Git bundle 和命令结果。

## 禁止修改

- 不新增产品、测试或规则改动，不丢弃 main 已有治理提交。
- 不改其他版本标签、远端 dev、真实 IDE、进程、通知或安装备份。
- 不上传自定义归档、不创建发布页面、不把 Git 发布描述为完整 UI 验收。

## 实现清单

1. [x] 刷新远端，核实工作区干净及精确旧 refs；保存并验证恢复 bundle。
2. [x] 将本地 main 快进到远端 main，再无冲突合并 dev；检查索引和差异。
3. [x] 验证产品/测试与已测试 R6 完全一致、main 治理改动保留；运行治理检查。
4. [x] 独立 reviewer 审查候选，主控最终验收通过；随后创建合并提交和附注标签。
5. [ ] 推送前再次核对完整远端 refs，以 main 和标签的精确 lease 原子推送。
6. [ ] 核验远端 main、标签对象及 peeled commit、dev/历史标签和工作区状态。

## 验收标准与验证契约

- 执行目录为仓库根；前置条件是当前请求授权、干净工作区、远端旧对象一致。只写授权 Git refs 和上述文档，不写 IDE。
- 正向：最终 main 同时包含原远端 main 和 dev 的历史；九条拆分提交保持，附注标签 peeled commit 等于最终 main。
- 负向/边界：原子推送启用两个精确 lease；旧 ref 变化、合并冲突、未审查改动或产品哈希变化时停止，不执行无保护强推。
- 回归：合并带入的产品和测试文件与 dev/R6 冻结内容一致，复用已经实际通过的 Node 47/47、Python 34/34；治理改动运行 `npm run governance:check`。
- 真实链路：实际 `git ls-remote` 独立核验分支、标签对象和 peeled commit；不外推 UI。
- 恢复：原 main、dev、三个标签已保存于外部唯一 Git bundle，Git 命令验证通过。失败时保留候选和日志，禁止盲目强推或自动回滚远端。
- 成功判据为独立复核通过、原子推送退出 0、远端目标/保护 refs 精确一致、工作区干净。关键失败则标记 blocked。

## 验证命令与当前候选

标准命令：`git fetch --no-tags origin main dev`、`git merge-tree --write-tree origin/main dev`、`git bundle verify <恢复文件>`、`git diff --cached --check`、`npm run governance:check`、`git merge-base --is-ancestor <父提交> main`、`git ls-remote --heads --tags origin`。

辅助哈希比较只证明输入不变，不替代已有离线测试或真实 UI。

- 远端 dev：`5c2193124c1c654c2676222828ad787c7a253b7f`。
- 原远端 main：`6ac2e267671332153880d5cda0c9da5014468fe5`；保留其四项治理/仓库地址变更。
- 原标签对象：`c5defcbba79126ec6df4fa5c03448ef1714703cf`；peeled commit：`0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`。
- 无冲突合并树（未加入本任务文档）：`c8d51557f3f7eef5d2915509944bee086054eae7`。
- `npm run governance:check` 退出 0；`git diff --cached --check` 通过。33 项 R6 输入中 32 项原始 SHA-256 一致；唯一差异是保留 main 的 `package.json.repository.url`，其脚本及其余字段与 dev 相同。所有产品、规则、入口脚本和测试均无差异，复用既有完整离线结果。
- T04 模型提示/动态计时的用户 UI 验证仍在进行；本任务只完成 Git 发布事务。

## 收口要求与风险

独立审查报告记录真实检查和剩余边界；主控只在 P0/P1 清零后更新标签并推送。标签迁移会改变同名源码归档，已有标签检出者需刷新本地标签。最终远端结果记录在外部事务报告及最终回报，不为记录自己的提交 SHA 再制造提交。

## 主控最终验收

独立 reviewer 报告：[T06 发布候选审查](../../reviews/2026-10-12/review_20261012_T06_main-tag-migration_reviewer.md)，未发现 P0-P3。主控接受保留双亲历史、32 项原始输入哈希及 package 元数据例外、测试复用依据、可恢复 bundle 和精确双 lease 的发布边界。授权只覆盖 main 与当前版本标签；实际远端完成情况由提交后独立核验及外部事务报告收口。本文件刻意保留推送前状态，避免为记录自身最终 SHA 再新增提交。
