# T01 治理校准独立二审

> 日期：2026-09-04
> 审查范围：`d6492aa` 上相对 HEAD 的 T01 工作区改动
> 结论：通过；未发现剩余 P0/P1 阻塞问题

## 问题

### P1 - 规则审计曾允许重复 source 和未知模块（已修复）

- 文件：`scripts/audit_patch_rules.js`、`tests/test_patch_core.js`
- 初审证据：构造四个合法模块后，在 `out_main` 同时加入 `Alpha -> 甲`、`Alpha -> 冲突`，并加入 `unexpected` 顶层模块；初审版本仍返回 `ok: true`、`errors: []`。运行时 `patch_core.js` 使用 `new Map(rules)`，重复 source 会静默采用最后一个 target，审计绿色与实际替换语义不一致。
- 风险：治理门禁会把歧义规则描述为有效，且默认无样本测试不会运行 Python 中依赖真实样本的唯一性断言。
- 修复：新增 `validateRuleDocument`，严格检查顶层模块集合、规则二元字符串结构、非空 source 和模块内 source 唯一性；无效规则不再进入出现次数统计。
- 关闭证据：原反例现返回 `ok: false`，同时报告 `未知规则模块: unexpected` 和 `重复 source`；`node --test --test-name-pattern="rule audit CLI" tests/test_patch_core.js` 为 1 passed；完整测试和当前 2.5.5 样本审计均通过。
- 状态：已关闭，不再阻塞。

### P2 - 当前架构图曾未显式列出内嵌 NLS 映射（已修复）

- 文件：`docs/architecture/CURRENT.md`
- 证据：当前“真相源与数据流”列出 `patch_rules.json` 与扩展 i18n 资产；`patch_core.js` 仍内嵌 `NLS_TRANSLATIONS`、`ACTIVE_LANGUAGE_PACK_PATCHES` 等 NLS/语言包映射。
- 风险：不会改变运行行为，根规则也已将“唯一规则源”准确限定在 bundle 精确替换和扩展 manifest；但新智能体只看架构图时，可能需要额外检索才能定位 NLS 映射。
- 修复与关闭证据：数据流图和说明现已明确 `out/nls.messages.json`、活动语言包补充映射位于 `patch_core.js` 的 `NLS_TRANSLATIONS` / `ACTIVE_LANGUAGE_PACK_PATCHES`，并要求修改时同步测试；`npm run governance:check` 复跑通过。
- 状态：已关闭，不阻塞。

## 验收复核

- 分层规则：根 `AGENTS.md` 明确要求根启动任务在修改子树前读取更近的 `AGENTS.md`；六个下沉入口只覆盖各自目录，最大读取链尺寸远低于默认指令预算，未发现放宽根安全边界的条款。
- 风险路由：根规则、角色和 Skill 对 L0/L1 均不再强制任务文件、子智能体、独立 reviewer 或三项固定流程 Skill；L2 使用任务文件与独立 reviewer，L3 再增加 architect 最终验收。
- 治理检查：当前仓库 20 个关键路径、根路由、`.agents` 引用及已知跨项目污染检查通过；合成负向用例能拒绝缺失引用和 `Factory Twin` 污染。
- 规则审计：报告每条 source 的静态出现次数、零命中和多命中，并明确声明不是 UI 覆盖率；零命中和模式错误返回非零退出码，多命中只报告、不误判为错误。
- 样本语义：默认无显式样本时 Node 与 Python 均清楚显示跳过；显式 2.5.5 干净样本包含 `extensions/antigravity/dist/extension.js`，临时副本生成、四模块规则断言、幂等、JS 语法和精确回滚均通过。扩展 manifest 由目标扩展 ID 发现并复制，缺失或漂移由候选生成 fail-closed。
- 平台边界：Python 测试使用 `-X utf8`；新增 Node 脚本使用 UTF-8 和 `path` API，无固定用户名路径或真实安装写入。
- 合并完整性：当前 `dev` 合并提交 `d6492aa` 同时包含远端 `ccf9fd8` 的个性化配置汉化和本地 `c92f08e` 的跨工作区会话补丁；静态回归分别覆盖用户可见缺口与两条 `antigravity_extension` 会话规则。

## 独立验证

| 命令 | 结果 |
|---|---|
| `npm run governance:check` | 通过；20 个关键路径、层级路由与污染检查通过 |
| `npm test` | 通过；Node 33 passed / 1 skipped / 0 failed；Python 4 passed，真实样本类 1 skipped |
| 显式设置 `ANTIGRAVITY_SAMPLE_DIR` 后运行 `node --test tests/test_live_sample_integration.js` | 1 passed / 0 skipped；临时副本 install、idempotency、syntax、revert 通过 |
| 显式样本下运行 `PatchRegressionTests.test_all_rules_are_unique_exact_252_sources` | 1 passed |
| 当前 2.5.5 样本调用 `auditRules` | 3612 条规则零缺失；多命中：out_main 208、jetski_main 249、workbench 290、antigravity_extension 0 |
| 重复 source + 未知模块反例 | `ok: false`，两类错误均被报告 |
| `uv run --with pyyaml .../quick_validate.py`（8 个 Skill） | 8/8 valid |
| `git diff --check` | 退出码 0；仅有工作区未来 LF/CRLF 转换提示 |

`.codegraph/` 不存在，因此按项目规则使用 `rg` 和文件读取完成等价静态检查。

## 测试缺口与证据边界

- 常规 `npm test` 有意不猜测本机安装路径，因此真实样本类默认跳过；本次已另外用显式干净样本补足离线样本证据。
- 多命中报告是原始 source 的静态出现次数，不判断每条规则的预期命中数量，也不证明运行时可见位置全部正确。
- 未写真实 IDE、未结束进程、未做真实 UI 截图验收，未打包、提交、推送或迁移标签；本报告不据此声明可发布。

## 结论

初审 P1 已由回归测试和原反例关闭，当前未发现剩余 P0/P1。T01 可进入 `review_passed`，后续只应按用户已授权的范围处理提交与 `dev` 推送；`main`、`2.5.5` 标签、真实安装和发布仍不在本次二审结论内。
