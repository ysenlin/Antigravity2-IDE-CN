# T09 独立功能复核

结论：本批通过，无 P0/P1 阻塞项。此结论限于当前源码、固定 HTTP 样本和临时副本，不代表真实 IDE/UI 或发布验收。

## 范围与方法

- 对照 T09 原始目标、实际规则 diff 和测试实现检查额度、时长/相对时间、活动行、回复按钮、项目菜单、设置/发送、模型提示和官方插件市场展示；附带检查实证原生 MCP aria 锚点。
- 审查实例：Sol medium；独立于实现实例。使用 code-review-checklist、implementation-verification 和 git-workflow。没有递归派出，没有修改产品、测试或任务状态。
- 保留现有工作区改动；没有将其他任务已存在的 diff 归为本次新增工作。.codegraph 不存在，使用实际源片段及调用点分析。

## 独立运行证据

设置 ANTIGRAVITY_SAMPLE_DIR 指向主控提供的 2.6.0 干净临时样本，ANTIGRAVITY_HUB_SAMPLE 指向其 agy_hub_web/main.js。

| 检查 | 实际结果 |
|---|---|
| `node --test tests/test_hub_followup.js tests/test_hub_reply_labels.js tests/test_hub_market_labels.js tests/test_hub_integration.js tests/test_live_sample_integration.js` | 退出码 0；19 tests / 19 pass / 0 fail / 0 skipped |
| Python unittest：生产候选可见原文检查、截图相邻运行值、USS 设置、搜索历史当前组，共 4 项 | 退出码 0；Ran 4 tests，OK |
| 自写只读 Node 检查：按顺序应用完整 Hub 规则，完整 `vm.Script`，SHA、相对时间边界、冻结退出码原对象 | 退出码 0 |
| `git diff --check` | 退出码 0；仅有换行提示 |

Python 精确测试方法为 `PatchRegressionTests.test_direct_audit_ui_literals_are_removed_by_production_candidate`、`test_screenshot_delta_seams_preserve_adjacent_runtime_values`、`test_uss_quick_settings_use_exact_contextual_rules`、`test_search_history_current_group_translates_only_its_label`，通过 `python -X utf8 -m unittest` 执行（PYTHONPATH=tests）。

Hub 原始脚本 SHA-256 为 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。完整候选 661 条规则消费 669 处，无区间重叠且完整解析成功；独立按顺序替换的候选 SHA-256 为 `0c3457737cceb162ef5a0f56e1fc79910428f705e2c45e472e6f619f2cf2473b`，与交付记录一致。

## 风险复核

- 时长只在两处 Worked for 展示模板转换，真实 xw 输出及其余调用保持原值；36 分钟、秒、跨天通过。相对时间独立追加 54m、1h 2m、2mo 及未知字符串检查，未知格式保留原有 `ago` 行为。
- 额度使用完整提示格式与锚定正则，合法双单位正确显示，颠倒或未知格式透传；没有把整个运行态 payload 全局替换。
- 活动行通过工具标识和 metadata 双重约束调用；write_file 还要求实证的 file/fileDiff 结构。MCP 冒名、工具标识不一致、不匹配结构保留原值。退出码仅处理 run_command 最后一段完整状态文本，负数及大整数字符串保留，不改命令描述、路径、markdown 或原对象；冻结原对象的独立复演通过。
- 项目菜单保留 callback、禁用/可用分支和外部提供的 archive label；回复按钮保留 onClick、positive/negative 控制值及 aria-pressed；发送快捷键原值保留。
- 市场只翻官方分类展示值和完整声明，第三方卡片、目录字段、名称/描述及链接数据路径保持原值；未知声明透传，隐私链接和回调与原函数一致。
- MCP aria 拆分锚点在生产候选上的三模块动态求值验证通过，保留服务器名、点击、禁用和相邻状态。回归从手工 apply_rules 切换到 buildCandidates 有实际意义：生产路径使用原生最长匹配，out_main 还嵌入 Hub 原文键；测试排除 bootstrap 数据区后检查原生显示代码，未以隐藏显示残留规避失败。
- 独立干净样本测试实际执行临时副本安装、幂等、语法和精确回滚；Hub 集成测试实际走完整 HTTP 脚本消费和 CSRF 保留，不只是检查规则字符串存在。

## 问题与限制

没有发现本批 P0/P1，亦无需要返修的 P2/P3。

全仓规则审计报告仍有原生 out_main / jetski_main / workbench 的 206 / 265 / 229 个静态包含对。本次读取该报告并核对消费实现：原生使用最长匹配，Hub 才执行 expected/consumed 门禁；不能据此宣称全仓审计通过，也不能把这些原生既存包含对直接当作当前 Hub 加载失败证据。没有删除或弱化门禁。

未独立重跑全套 npm/Python 和全仓 rules:audit（由主控执行）；未访问个人活动数据，依任务脱敏结构复演。未执行真实 IDE 安装、真实 UI、提交、推送或发布。真实界面的最终显示仍需按授权另行确认。
