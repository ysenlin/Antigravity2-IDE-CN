# Skill 编写规则

- Skill 的 `description` 只写可判定的触发条件；正文保存执行该工作真正需要、且不易从代码直接推断的契约。
- 保持精简和渐进披露。长参考放入本 Skill 的 `references/`，脚本放入 `scripts/`；不复制根规则、角色说明或当前版本事实。
- 不从单次故障、单张截图或一个工具失败泛化通用流程；同类问题跨两个独立任务重复，或安全/交付架构改变时再更新。
- Skill 不绑定模型品牌，不引用仓库中不存在的角色、Skill、脚本或命令。
- L0/L1 只加载直接命中的 Skill；`implementation-verification`、`code-review-checklist`、`git-workflow` 按实际工作触发，不作为所有编码任务的固定套餐。
- 修改后检查 frontmatter、相对链接和触发边界，并运行 `npm run governance:check`。新增 Skill 前优先扩展现有主题，确有独立工作流时才新建。
