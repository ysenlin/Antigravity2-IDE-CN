# Antigravity 简体中文补丁协作规则

本文件只保存全仓库不变量与路由。目录实现细节由更近的 `AGENTS.md` 说明，当前架构事实见 `docs/architecture/CURRENT.md`。

## 读取顺序

- 从仓库根启动任务时，先读本文件；修改某个子树前，再读取从根到目标文件路径上更近的 `AGENTS.md`。更近规则只覆盖其目录范围，不能放宽本文件的安全与授权边界。
- 目录入口：`.agents/AGENTS.md`、`.agents/skills/AGENTS.md`、`translations/AGENTS.md`、`tests/AGENTS.md`、`scripts/AGENTS.md`、`docs/AGENTS.md`。
- 不为每个目录复制规则。只有当某个子树存在独立真相源、验证方式或安全边界时才增加下沉文件。

## 授权与证据

- 默认简体中文，先结论后证据。调查、审查和规划只授权只读检查；发现问题不自动授权修复、安装、提交、推送、打标签或发布。
- 修改或修复请求授权范围内的本地编辑和非破坏性验证。真实 IDE 写入/回滚、结束进程、上传、推送、标签迁移及其他难恢复操作必须由当前请求明确授权。
- 修改前读取目标规则、相关实现和 `git status`；保留无关或并发改动，不加入无关依赖、抽象、格式化或重构。
- “通过”必须说明证据层级：静态/单元测试、干净样本、临时候选、真实安装、真实 UI、Git 发布。较低层证据不得替代较高层结论；跳过项必须显式报告。
- 可复现缺陷先定位根因和同类影响面，并补最小回归保护；不得用吞异常、模糊替换或空值兜底掩盖上游问题。

## 风险路由

按最高风险项确定等级，不因流程习惯升级任务：

| 等级 | 典型范围 | 任务/角色 | 最低验证 |
|---|---|---|---|
| L0 | 文档、拼写、纯格式或可证明的机械修改 | 不要求任务文件、子智能体或 reviewer | diff/格式定向检查 |
| L1 | 一两个精确补词、局部低耦合修复、现有测试小改 | 任务文件可选；coder 自检，按风险决定快速复核 | 确定性补词核对命中与 diff；有行为疑点时最多做受影响模块定向测试 |
| L2 | 跨文件行为、补丁核心、会话/工作区逻辑、规则或测试架构 | 任务文件 + 独立 reviewer | 受影响契约的正向、负向与回归验证；复用未变范围证据 |
| L3 | 真实安装/回滚、进程与备份门禁、`product.json` 校验机制、Git 发布/tag 迁移或安全边界 | L2 要求 + architect 最终验收；外部写入逐项授权 | 临时候选/真实链路/回滚及发布门禁（按授权执行） |

- 连续两轮返修仍不收敛时停止机械打回，重新检查根因、范围和验证契约。
- P0/P1 真实正确性、安全、构建或关键验收问题阻塞；P2/P3 默认快速修复或记录，不为流程元数据单独返工。
- 新规则只约束生效后的工作，不追溯否定历史任务。
- 全量测试用于大版本更新或用户明确要求；风险等级、修改文件数和附带的提交/tag 操作不自动触发全量。小补词若暴露独立架构问题，保留现象与影响，另行明确处理范围，不能自行扩成重构。

## 角色与 Skill 路由

- 需要角色时使用 `.agents/agents/architect.md`、`.agents/agents/coder.md`、`.agents/agents/reviewer.md`、`.agents/agents/dev-bug.md`；L0/L1 不为凑流程强制启用角色。
- 写任务时使用 `.agents/skills/task-writing/SKILL.md`；实现或审查 L2/L3、修复高风险缺陷时使用 `.agents/skills/implementation-verification/SKILL.md`。
- 实际代码审查使用 `.agents/skills/code-review-checklist/SKILL.md`；涉及 Git 状态、diff、提交、分支或推送时使用 `.agents/skills/git-workflow/SKILL.md`。
- 缺陷根因调查使用 `.agents/skills/defect-investigation/SKILL.md`；代码图仅在 `.codegraph/` 存在且工具可用时按 `.agents/skills/codegraph-navigation/SKILL.md` 使用。
- 版本升级或明确的全量覆盖审计使用 `.agents/skills/auditing-antigravity-localization/SKILL.md`；真实安装、回滚或 Git/tag 发布使用 `.agents/skills/releasing-antigravity-localization/SKILL.md`。
- Skill 按任务渐进加载，不再要求每个编码任务固定加载三项流程 Skill。

## 当前交付不变量

- 2.5.2 起只交付脚本补丁；对外提供仓库源码，tag 发布使用平台自动提供的源码归档；历史 VSIX 是归档，不得恢复为当前实现路径。
- `translations/rules/index.json` 声明五个安装内 bundle 模块及 HTTP 前端有序分片，所列 JSON 分片是精确替换唯一规则源。`agy_hub_web` 对应 1.4.12 前端，`agy_hub_web_macos150` 对应 1.5.0，`agy_hub_web_151` 对应 1.5.1，`agy_hub_web_152` 对应 1.5.2，`agy_hub_web_159` 对应 1.5.9，`agy_hub_web_1514` 对应 1.5.14，`agy_hub_web_1515` 对应 1.5.15，`agy_hub_web_1516` 对应 1.5.16，`agy_hub_web_1517` 对应 1.5.17，`agy_hub_web_1518` 对应 1.5.18，`agy_hub_web_1522` 对应 1.5.22，`agy_hub_web_1527` 对应 1.5.27，`agy_hub_web_1530` 对应 1.5.30，`agy_hub_web_1531` 对应 1.5.31，`agy_hub_web_1532` 对应 1.5.32，`agy_hub_web_162` 对应 1.6.2；跨平台共用模块须经原文哈希确认相同，同内容复用同一源，不复制平台词典。`rules_loader.js`、`patch_core.js` / `patch_cli.js` 必须将真实原文哈希与对应规则同时绑定，未知前端不得模糊注入。内置扩展文案只维护在 `translations/extensions/*.i18n.json`。
- 保留第三方动态 payload、命令/模型 ID、URL、路径、变量和占位符；禁止短裸词或模糊替换。规则声明数、源码命中数和真实 UI 覆盖率是三种不同证据。
- `product.json` 只能 JSON 解析后更新已存在的 `checksums` 键并保留其他字段；不得整体覆盖，也不默认屏蔽官方更新。
- 受管 agy 的准入策略和前端映射由源码维护。Windows/macOS 由可信 CLI 验证固定官方产品来源/摘要和原生 Google 签名，再将实际原件、运行件及前端/缓存摘要内嵌到 IDE；macOS 须区分官方归档与 raw 原件，本地未知原件也须绑定官方产品。generation manifest 只能选择内嵌 tuple，不能扩权。运行时保证已准入字节不变，不将清单自报哈希当作签名证明；未知前端仅保留原文，旧代所需身份和原始备份不就地改写。
- 同一前端原文的规则修订使用独立缓存身份，源码保留已授权历史组合及旧 profile。当目标 IDE 声明了源码固定摘要与版本地址的官方指定 `agy`（`PINNED_TARGET_AGY`）时，默认安装自动收敛至该已确认版本（优先离线校验复用经完整摘要与原生签名验证的本地原件，不依赖陈旧共享槽），已是指定版本时仅刷新前端并继续锁定受管槽位；旧代仍保持离线可校验与回退，显式 `--update-managed` 与 `--rollback-managed` 保持独立，不就地改写历史摘要或复制旧词典。
- Windows 受管启动、缓存交付和只读更新提示的冷/热路径不调用 PowerShell、编译器或更新下载。受管路径的原生探测不可用时明确拒绝，不回退到 PowerShell；显式更新与 active 切换保持独立。
- 真实安装写入前必须通过版本/commit、进程、临时候选、语法/JSON、marker 和版本绑定备份校验；状态不明即拒绝写入。只能结束与目标安装路径精确匹配的 IDE 进程，禁止按进程名全局强杀。
- 禁止直接修改 `.git/`、`node_modules/`、`dist/`、`build/`；Git 操作使用 Git 命令，只处理当前任务文件。

## 治理更新机制

以下事件触发一次最小治理复核：交付架构或目标版本改变；目录、角色或 Skill 增删；发生一次安全/安装事故；同类问题在两个独立任务中重复。单次补词、单张截图或偶发工具失败不自动升级为全局规则。

复核顺序：

1. 先修实现或测试，再判断是否存在可复用契约。
2. 跨目录不变量写本文件；目录边界写最近的 `AGENTS.md`；可重复操作流程写 Skill；当前可变事实写 `docs/architecture/CURRENT.md`；可执行契约写测试。
3. 不复制同一强制条款，不绑定具体模型，不把历史报告改写成现行事实。
4. 运行 `npm run governance:check`；若行为或发布路径同时变化，再运行相应测试/门禁。

治理责任归属当次改变上述结构或重复问题的任务；没有触发事件时不做周期性文档翻修。
