# 智能体配置目录规则

本目录只维护项目角色和可复用 Skill，不保存产品实现事实；当前事实写入 `docs/architecture/CURRENT.md`，可执行行为写入测试。

- `agents/` 定义角色权限、输入和交付边界，不绑定模型。L0/L1 不强制启用角色；L2 使用独立 reviewer；L3 再由 architect 最终验收。
- `skills/` 定义按场景触发的可复用流程。编辑 Skill 前继续读取 `.agents/skills/AGENTS.md`。
- 同一规则只保留一个权威位置：跨仓库约束在根 `AGENTS.md`，角色职责在角色文件，具体流程在 Skill。
- 角色和 Skill 不得引用其他项目概念、已删除入口或不存在的 Skill；修改后运行 `npm run governance:check`。
- `deep-architect.md` 仅为历史兼容入口，新任务统一路由到 `reviewer.md`。

审查报告统一放在 `docs/reviews/YYYY-MM-DD/`；任务是否要求报告由风险等级决定，L0/L1 不为生成报告而升级流程。
