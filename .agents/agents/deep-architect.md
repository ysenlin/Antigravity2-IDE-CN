# 兼容入口：外部深度审查员

该角色名称已废弃，仅用于兼容旧任务和旧调用。

新的独立二审统一使用：

```text
.agents/agents/reviewer.md
```

如果旧任务要求 `deep-architect`：

1. 按 `reviewer.md` 执行，不绑定任何具体模型。
2. 只能承担独立二审，不承担主线规划或最终放行。
3. 审查报告统一写入 `docs/reviews/`，不再要求模型专属目录。
