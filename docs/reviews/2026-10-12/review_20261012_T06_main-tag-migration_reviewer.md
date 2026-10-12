# T06 合并 main 与迁移标签独立审查

日期：2026-10-12
审查对象：本地 `main` 上由 `dev` 候选形成的未提交合并索引。
基线：原 main `6ac2e267671332153880d5cda0c9da5014468fe5`；dev `5c2193124c1c654c2676222828ad787c7a253b7f`；候选树 `c8d51557f3f7eef5d2915509944bee086054eae7`。

## 审查结论

未发现 P0/P1 阻塞。候选的历史、输入一致性、恢复和治理检查均符合 T06 边界，可交由主控完成 architect 最终验收后创建非 squash 合并提交、迁移附注标签并执行原子推送。最终提交/tag 尚未生成，本审查不代表推送已完成。真实 UI 验证仍待用户完成。

## 核对证据

- 当前 `HEAD` 为原 main，`MERGE_HEAD` 为 dev；`git ls-files -u` 无未合并路径。`git diff --cached --check` 退出码为 0。合并索引相对 dev 恰有四项：`.agents/AGENTS.md`、删除 `.agents/agents/deep-architect.md`、`README.md`、`package.json`。其余产品和测试路径均与 dev 相同。
- `package.json` 相对 dev 的唯一内容差异是 `repository.url`；私有验证记录确认解析后的其余字段及 `scripts` 一致。R6 的 33 项冻结输入中，32 项原始字节哈希相同，唯一差异是该仓库地址元数据。README 与治理规则的其余 main 变更均保留在候选树。
- `npm run governance:check` 退出码为 0（20 个关键路径）。产品与测试树和已验证的 dev 完全一致，因此复用绑定到 dev 的离线结果 Node 47/47、Python 34/34，零失败、零跳过；本次未重跑约 16 分钟的 Python 全套。
- 外部恢复 bundle `pre-main-tag.bundle` 的 `git bundle verify` 通过并报告完整历史；其中保存原 main、dev、`origin/main` 与三个标签。
- 本次刷新读取的远端 refs 与事务记录一致：dev `5c2193124c1c654c2676222828ad787c7a253b7f`，main `6ac2e267671332153880d5cda0c9da5014468fe5`，`2.5.5` 标签对象 `c5defcbba79126ec6df4fa5c03448ef1714703cf`，`v2.0.4` `5527042193549aa65116298bc2ef8d31f6db4f09`，`v2.1.1` `023430187fcae3547798f33fd66eefd526ed1b98`。当前 `2.5.5` peeled commit 仍为原目标 `0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`；迁移尚待最终合并提交产生。

## 推送前边界

主控须在推送前再次刷新完整远端 refs，并按任务中的 main 与 `2.5.5` 精确旧值配置两个 lease，以显式 refspec 原子推送；若任一旧值变化，停止推送。应保持 `dev`、`v2.0.4`、`v2.1.1` 不变。Git 合并、测试和标签证据不构成真实 UI 验收。

## 问题

无 P0/P1/P2/P3 发现。
