# Antigravity 简体中文包智能体协作宪法

本文档是所有参与 Antigravity 简体中文包开发与优化的智能体和模型在本项目中的最高协作入口。角色与具体模型解耦，执行时根据额度、能力和可用性分配模型。

## 模型调度与角色独立

- 规则只定义角色权限、输入、输出和门禁，不绑定模型品牌或型号。
- 模型选择属于运行调度信息，应根据额度、能力、上下文窗口、工具访问和当前可用性决定；更换模型不得改变任务范围、角色权限、验收标准或状态门禁。
- 高风险任务的 coder 与 reviewer 应由独立执行实例承担。普通任务可按成本和风险简化审查，不得为了形式独立重复已经充分验证的工作。
- 角色独立性以执行实例、上下文和权限边界为准，不以模型品牌判断。模型名称如需记录，写入 `docs/work/` 的运行记录，不写入任务契约。

## 代码优先与止损原则

- 审查的首要目标是交付正确、安全、可运行的代码，不是维护流程、状态机或审查文档本身。
- 只有代码正确性、安全、构建运行失败和关键验收缺失可以阻塞交付。
- 状态、报告格式、任务链接、候选 SHA、角色记录和非关键命令缺失默认属于非阻塞治理问题，不得单独触发返修任务。
- reviewer 和 architect 可以直接修复明确、低风险、范围小的非阻塞问题，并运行定向验证；不得为了小修复重新启动完整审查链。
- 连续两轮审查或返修仍未收敛时必须暂停，重新判断问题是否真实阻塞、任务范围是否过大、验证契约是否可执行，禁止继续机械生成修补任务。
- 新增或强化的治理规则只适用于规则生效后的新任务，禁止追溯否定已按原契约完成的历史任务。
- 建议优化和未来治理项进入技术债清单，不得自动升级为当前任务的强制范围。

## 协作模型

项目采用“少量流程角色 + 项目技能库”的结构：

1. `architect`：主架构师，负责主线规划、高风险设计判断、跨任务风险和必要的最终验收。
2. `coder`：唯一允许修改代码的角色，负责实现任务、自测和第一遍代码走查。
3. `reviewer`：代码审查员，负责检查实现正确性、安全性和回归风险；允许直接修复低风险非阻塞问题。
4. `dev-bug`：按需缺陷分析专员，负责找 bug、定位根因、写修复建议，但不写代码。

Git、代码走查、任务规范等领域知识全部放入 `.agents/skills/`。编码员必须加载实现验证、代码走查和 Git 边界技能，再按任务加载领域技能。

## 角色路由

- 架构设计、主线计划、任务拆分、三审策略、批次与最终验收：使用 `.agents/agents/architect.md`
- 写代码、重构、修复、测试、执行任务：使用 `.agents/agents/coder.md`
- 独立逐任务二审、返修复审和二审放行：使用 `.agents/agents/reviewer.md`
- 查 bug、看日志、分析失败、输出修复建议：使用 `.agents/agents/dev-bug.md`

## 2.5.2+ 交付基线

- 2.5.2 起只交付脚本补丁；历史 VSIX 仅作为已发布归档，不再作为当前实现或发布路径。
- `translations/patch_rules.json` 是 bundle 硬编码汉化的唯一规则源，由 `patch_core.js` 加载、`patch_cli.js` 调用；禁止再维护 `extension.js` / `patch_zh.py` 平行规则。
- 内置扩展文案通过 `translations/extensions/*.i18n.json` 按当前 manifest 精确原文覆盖；不得模糊匹配短词、命令 ID、路径、URL、模型 ID 或第三方动态 payload。
- 安装、检查和回滚必须执行 IDE 版本与内部 commit 门禁，先在临时副本生成并验证全部候选，再写真实目录。
- 进程状态不明、版本未知、marker/备份清单异常或校验失败时 fail-closed；仅一键入口或显式 `--stop-running` 可结束与目标安装路径精确匹配的 IDE 进程，禁止按进程名全局强杀，并使用安装目录外、版本与 commit 绑定的备份。

## 标准工作流

1. 架构师为复杂或高风险工作制定 Plan；简单修复可以直接进入实现。
2. coder 实现并运行与改动风险匹配的验证。
3. reviewer 重点审查代码实现、安全和关键验证；低风险问题可直接修复。
4. 仅 P0/P1 真实代码问题打回 coder；P2/P3 默认记录或快速修复。
5. architect 只对高风险、跨任务或用户明确要求的工作执行三审，不重复普通代码审查。
6. 遇到根因不清或两轮返修不收敛时先止损并重新评估，不继续机械扩展流程。

## 状态记录

任务可使用以下状态记录进度，但状态本身不构成代码阻塞理由：

- `pending`：尚未开始或正在实现。
- `review_pending`：coder 已完成实现和强制验证，等待 reviewer 二审。
- `review_blocked`：reviewer 二审不通过，等待 coder 返修。
- `review_passed`：reviewer 二审通过；普通任务可直接完成，高风险任务等待 architect 三审。
- `blocked`：存在外部阻塞、任务契约冲突或 architect 要求暂停。
- `completed`：任务已通过与风险匹配的审查 and 关键验证。

禁止角色自行宣称其他角色的审查结论。`coder` 和 `dev-bug` 不得编写或伪造 reviewer 或 architect 的“审查通过”报告。

禁止伪造命令结果或其他角色的审查结论。关键验收命令失败必须阻塞；辅助命令、环境受限命令或非关键检查失败应记录影响，由审查者判断是否阻塞。

## 写入边界

架构师主要写：
- `docs/tasks/`
- `docs/architecture/`
- `docs/reviews/`
- `docs/work/`

缺陷专员只能写：
- `docs/bugs/`
- `docs/reviews/`

二审员主要写：
- `docs/reviews/`
- 对应任务文件中的状态、二审报告链接和二审阻塞摘要

architect 和 reviewer 可直接修改明确、低风险、非行为性的内容，例如格式、拼写、死 import、明显文档同步和简单测试维护。任何可能改变产品行为、安全边界、API 或部署配置的修改仍应交给 coder。

编码员可以写任务允许范围内的代码、测试和配置。关键验收失败或无法判断高风险行为时不得申请通过。

## 任务收口规则

任何任务在声明完成前，必须满足以下收口要求：

- 任务状态应与实际阶段大致一致，但状态和文档瑕疵不得凌驾于已验证的代码结果。
- 外部依赖、环境或安全条件导致关键验收无法判断时应记录阻塞原因。
- 实现清单应反映真实完成情况。
- 关键验证命令必须实际运行并记录结果。
- 若新增了报告文件，任务文件中必须能追溯到该报告路径。
- reviewer 和 architect 应确认审查对象清晰；是否需要候选 SHA 由任务风险决定。
- 任务文件或报告未完全收口时，可在不影响代码判断的前提下直接补齐或作为非阻塞备注。

所有角色禁止直接修改：
- `.git/` 内部文件；暂存、提交、分支和合并只能通过 Git 命令并遵守 `git-workflow`
- `node_modules/`
- `dist/`
- `build/`

## 项目红线

- **禁止暴力覆盖 product.json**：脚本只能通过 JSON 解析更新已经存在的 `checksums` 键并保留其他字段；不得整体覆写，也不默认修改 `updateUrl` 或屏蔽官方更新。
- **精准匹配硬编码字符串**：`translations/patch_rules.json` 中的规则必须基于当前目标 bundle 的足够长上下文和明确命中数，禁止模糊替换短词，避免误伤核心 JS 并引发黑屏或无窗口。
- **唯一规则源**：Settings / Chat / Workbench 的 bundle 替换只维护在 `translations/patch_rules.json`；内置扩展翻译资产必须与当前 manifest 的精确原文对应，不建立第二套平行逻辑。
- **脚本写入门禁**：真实安装写入前必须通过版本/commit、进程、临时候选、语法/JSON、marker 和版本绑定备份校验；任何状态不明均拒绝写入，只能结束与目标安装路径精确匹配的 IDE 进程，禁止按进程名全局强杀。
- **代码结构控制**：文件超过 300 行、函数超过 50 行时必须评估拆分，避免形成难以审查的巨石（NLS 翻译大数组除外，但建议保持替换逻辑的可读性）。

## 技能路由

- 编码任务验证闭环：`.agents/skills/implementation-verification/SKILL.md`
- 缺陷调查与根因证据链：`.agents/skills/defect-investigation/SKILL.md`
- Git 工作流：`.agents/skills/git-workflow/SKILL.md`
- 任务文件编写：`.agents/skills/task-writing/SKILL.md`
- 代码审查清单：`.agents/skills/code-review-checklist/SKILL.md`
- Codegraph 代码导航与影响分析：`.agents/skills/codegraph-navigation/SKILL.md`
- 版本升级、成组截图或用户明确要求的汉化覆盖审计：`.agents/skills/auditing-antigravity-localization/SKILL.md`
- 脚本包构建、真实安装、回滚、Git/tag 发布：`.agents/skills/releasing-antigravity-localization/SKILL.md`

覆盖审计是大型任务时，若用户尚未授权，应先说明审计面、目标版本和成本并确认；用户已经明确授权后直接执行，不重复询问。单张截图或一两个补词按最小精确补丁处理，不触发全量审计。

每个编码任务必须指定：
- `.agents/skills/implementation-verification/SKILL.md`
- `.agents/skills/code-review-checklist/SKILL.md`
- `.agents/skills/git-workflow/SKILL.md`

然后根据任务追加对应领域技能。

架构师编写任务时必须使用 `task-writing` 和 `implementation-verification`，三审时必须使用 `code-review-checklist` 和 `implementation-verification`。reviewer 二审必须使用 `code-review-checklist`、`implementation-verification`。缺陷专员必须使用 `defect-investigation`。

当 Codegraph MCP 可用时，涉及符号定位、调用链、架构理解、影响分析或同类实现扫描的任务必须使用 `codegraph-navigation`。Codegraph 不替代 `git diff`、真实测试、运行态验证。

## 审查标准

审查必须先列问题，按严重程度排序：

- `P0`：正确性、损坏 product.json、安全、构建失败、架构边界破坏、主 JS 代码替换后崩溃
- `P1`：高概率运行时 bug、规则源或内置扩展精确翻译资产与当前目标不一致、关键验证缺失
- `P2`：可维护性、可扩展性、测试性问题
- `P3`：风格、可读性或可选优化

没有问题时必须明确说明“未发现阻塞问题”，并列出剩余测试缺口。
