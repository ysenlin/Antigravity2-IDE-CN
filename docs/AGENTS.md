# 文档目录规则

- `architecture/CURRENT.md` 只记录当前可验证架构与证据边界；版本或交付拓扑变化时同步更新。
- `tasks/`、`reviews/`、`bugs/`、`work/` 和历史日报是当时快照。旧文档中的 VSIX、Python、完成率或发布结论不得当作现行规范，也不按新规则追溯返工。
- 新任务统一为 `tasks/YYYY-MM-DD/task_YYYYMMDD_T##_short-name.md`；只有 L2/L3 强制任务文件。
- 新审查报告统一为 `reviews/YYYY-MM-DD/review_YYYYMMDD_T##_short-name_reviewer.md`；L0/L1 可只在最终回报中记录自检。
- 文档必须区分事实、推断、假设及未执行项；静态规则数、测试、候选、安装、UI 和发布证据不得混称。
- 不在文档中保存真实安装备份、凭据、敏感路径清单或生成包。
