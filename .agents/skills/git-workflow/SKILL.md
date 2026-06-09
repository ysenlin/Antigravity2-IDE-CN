---
name: git-workflow
description: 当查看 diff、暂存、提交、管理分支和总结完成工作时使用。
---

# Git 工作流

## 规则

- 修改或提交前先查看 `git status`。
- 不回滚用户或其他智能体的无关改动。
- 提交尽量与任务文件对应。
- 标记任务完成前必须审查 `git diff`。
- 除非是必要产物，不提交生成文件。
- 开始任务、申请审查和提交前分别记录一次 `git status --short` 与精确任务文件清单。
- 并行工作区中只暂存已通过当前任务审查的文件；无关改动必须保持未暂存。
- 高风险任务申请审查前应形成清晰候选提交或不可变快照；普通任务只需确保 diff 范围清晰。
- 实现或关键验证变化后，审查者应复核受影响范围，不要求因纯文档或流程元数据变化重新完整审查。
- 仅高风险任务最终合并或发布前要求 architect 三审。

## 常用命令

```bash
git status --short
git diff --stat
git diff
git add <files>
git commit -m "type(scope): summary"
```

## 提交信息格式

```text
feat(T##): 简短说明

- 细节一
- 细节二

Verification:
- command
```

比 `feat` 更准确时，使用 `fix`、`refactor`、`test`、`docs` 或 `chore`。

## 提交前门禁

- `git diff --check` 对任务范围通过。
- `git diff --cached --name-only` 只包含任务允许文件。
- 关键验证在最终代码上通过。
- 候选提交或审查快照只能包含任务允许范围和必要收口文档。
- 高风险任务记录候选 SHA 或快照标识；普通任务不强制。
