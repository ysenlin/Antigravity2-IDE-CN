# T17 - 登录与设置未认证界面补译

> 角色：coder
> 负责人：截图文案补译
> 需要技能：implementation-verification、git-workflow、ponytail；独立审查使用 code-review-checklist
> 状态：completed（源码审查及随 T16 安装完成；截图由用户实测）
> 风险等级：L2（原生扩展与 HTTP 前端同批精确补词）
> 审查策略：有界实现后由独立 reviewer 审查，随 T16 安装

## 目标与授权

用户在安装进行中补充两张截图，要求修复漏译；保留 T16 安装目标，新增截图补词后一并安装。范围为设置编辑器标签、未认证卡片的标题/说明/打开面板、Google 登录标题/按钮/帮助链接，以及会话历史侧栏的新建会话提示和会话标题。保留品牌、动态会话名、登录和帮助操作、命令/URL、状态分支，不代用户登录。

用户随后追加 MCP Servers、工具数量、Authenticate、Restart/Disable/Delete 菜单，以及插件入口 Create 按钮。固定显示文案同批补译；服务/工具名、地址、协议字段与服务端动态报错原文保留。后续截图由用户提供，主控不再操作界面截图。

## 允许修改

- `translations/rules/agy_hub_web/*.json` 与 `translations/rules/agy_vscode_extension/*.json` 中最接近的既有分片，只新增精确展示规则。
- `tests/test_auth_screenshot.js`、`package.json` 的测试注册及本任务的实现/验证记录。
- `tests/test_hub_followup.js` 可追加 MCP/插件独立用例，保留主控已补的 P2 负向回归和所有原用例。

## 禁止修改

- 不改核心、进程、备份、安装器、身份/登录逻辑、现有别的词典规则、其他项目或真实应用。
- 不恢复 DOM 汉化，不用裸短词；不递归派出、不提交或发布。

## 实现清单

1. [x] 从当前固定版本官方源码定位截图叶节点/HTML/标题，固化正向和回调/命令等负向回归。
2. [x] 精确补词并验证每条实际命中，原有规则不重叠/失消费。
3. [x] 定向测试、完整 HTTP/原生候选语法，记录完整离线验证交主控整合。
4. [x] 源码已独立审查并随 T16 实装；真实截图、登录与业务操作由用户负责。

## 验收与验证契约

执行目录为仓库根，原始样本由 ANTIGRAVITY_SAMPLE_DIR 与 ANTIGRAVITY_HUB_SAMPLE 显式指定。先运行新回归确认旧英文，再修复；新增规则对固定源码全量消费、输出可解析，中文在对应显示叶/HTML/title 上成立。认证/帮助按钮回调、URL、命令 ID 与条件保持原样；同名动态用户字段不做全局转换。

```powershell
node --test tests/test_auth_screenshot.js
node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js
# 完整 npm test 由主控在合并候选上运行；规则审计按影响模块运行并记录已有遮蔽诊断
```

本任务不操作真实应用；关键验证失败时保留未完成状态，查根因而非删断言。两轮返修不收敛时重查边界。独立报告并入 T16 对本批源码与真实安装的审查记录。

## 实现与验证记录

- 原生编辑器标签来自 `SettingsEditorProvider.resolveCustomEditor` 的 `b.title=``${m} Settings``；仅将固定后缀译为“设置”，保留动态品牌前缀。`agy_vscode_extension/00-notifications.json` 中该规则对固定样本命中 1 次。
- 固定 HTTP 样本包含未认证卡片、Google 登录按钮及帮助链接；`agy_vscode_extension` 两个 JS bundle 均不含这三段卡片 HTML，因此卡片规则只写入 `agy_hub_web/08-screenshot-followup.json`。按钮回调、动态品牌参数、快捷键和会话名保持原样。
- 第二张图的新建提示对应 `standaloneHeaderActions` 的 `outside-of-project` 按钮和上方 Tooltip。Conversations 标题由当前分组表达式 `Ea=f===...` 生成，已有 08 分片的完整较长规则已将其映射为“会话”；新增短规则会被该最长匹配规则遮蔽，故不重复添加。
- 显式设置 `ANTIGRAVITY_SAMPLE_DIR` 为固定版本干净样本、`ANTIGRAVITY_HUB_SAMPLE` 为其中 `agy_hub_web/main.js`，`node --test tests/test_auth_screenshot.js`：1 passed、0 failed、0 skipped。验证原生候选与 HTTP 实际响应的显示叶子、关键回调/动态字段保留，并解析两份候选 JS。
- 同一固定样本下，`node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js`：1 passed、0 failed、0 skipped；HTTP 819 条规则全消费，响应 SHA-256 `c29b56c3435fc2078164c09f23539a1f7426f42688865d7dde910acfa5213e56`，CSRF 标识保留。
- `node scripts/audit_patch_rules.js` 退出码 1：本任务影响模块 `agy_vscode_extension` 为 20/20 次源码命中、0 零命中、0 重叠；`agy_hub_web` 为 819 条规则、833 次源码命中、0 零命中、13 条多命中诊断、0 重叠。全局失败来自未触碰模块 `out_main` 206、`jetski_main` 265、`workbench` 229 条既有规则子串重叠；已交主控整合处理。
- 未运行完整 `npm test`；由主控在合并候选统一运行。独立审查、真实安装与真实 UI 检查仍待主控随 T16 完成。

### 追加 MCP 与插件按钮截图

- 固定样本 HTTP 前端中，MCP 分组标题来自 `Q3` 分组，工具数、Authenticate 操作、Restart/Disable/Delete 菜单和错误展示来自 `nhc/ohc` 行组件；插件创建按钮来自 `svc`。本批只把组件固定叶子补为“MCP 服务器”“N 个工具已启用/停用”“认证”“重启/禁用/启用/删除”“创建”。
- 动态服务名、工具名与工具数表达式保持原样；按钮、配置、授权、重启、启用状态、删除、工具切换、插件创建的回调和禁用条件保持不变。错误显示只翻译组件固定前缀 `Error: ` 为“错误：”，动态 `a.error` 内容完整保留，包括 initialize/Post/URL/EOF 文本。
- `tests/test_auth_screenshot.js` 增加真实 HTTP 候选组件渲染回归：模拟 0/1/3 个启用工具、认证与配置按钮、重启/禁用/删除/工具回调及参数、待重启和管理员限制条件、原始后端错误文本，以及插件创建事件和 prompt 参数；测试不触发真实业务操作。
- `node --test tests/test_auth_screenshot.js`（固定样本和 HTTP main.js）：2 passed、0 failed、0 skipped。
- `node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js`（固定样本）：1 passed、0 failed、0 skipped；HTTP 826 条规则全消费，响应 SHA-256 `b648d5de281220c1c5f6ba6c4a807007c0c559a7b82cd198b174cb62349cc0fe`。
- 影响模块静态审计：`agy_hub_web` 826 条规则、840 次源码命中、0 零命中、13 条多命中诊断、0 重叠、0 失消费。全树旧 native 重叠诊断沿用前述记录，本批未改动或处理。
- 主控将在本批冻结快照上运行最终完整 `npm test`；独立审查、真实安装和真实 UI 检查仍待随 T16 完成。

## 调度

独立源码审查：Sol medium cross-model 复核通过，无 P0–P3 新增问题。独立验证 2/2 截图回归、1/1 完整 HTTP、6 组原组件/冻结候选动态数据与 disabled 对比、54 个冻结生产文件与 root 一致。报告并入 [T16 reviewer](../../reviews/2026-11-04/review_20261104_T16_live-install-counting_reviewer.md)。真实安装及 UI 尚未由此结论验收。

T17-auth-labels / scene_id=code_clear：luna_high（gpt-6-luna / high），new / fork_turns=none；有界截图、既有规则通道和确定源码，适合精确实现。cross_model 审查由 sol_medium（gpt-6.1-sol / medium）执行；主控独占核心与安装资源。原工作区有 T14/T15 及更早未提交内容，必须保留。

追加截图复用同一实例，previous/current_model/effort=gpt-6-luna/high，scene_id=code_clear，reuse：同一固定前端与规则管道的已知 UI 字符串，沿用上下文可减少重复定位；继续由 Sol medium 独立 cross_model 审查。主控不再写 test_hub_followup，05 helper 继续由主控独占。
