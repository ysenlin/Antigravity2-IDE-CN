# T05 提交历史重组独立审查

日期：2026-10-12
审查对象：`codex/split-localization-20261012-3etnyg` 的 8 个源码与证据提交，tip `ede4df5783b592ca7e7f66797fa21fa37fbf40de`。
基线：`0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`；重组前 `dev`：`f48cf55c1672f880b385d3d6aaa9202b8e35c3bc`。

## 审查结论

8 个源码/证据提交通过独立历史、分组和定向验证审查，未发现 P0/P1 阻塞。`f48cf55` 的 42 个改动路径均已覆盖；T01 审计 JSON 独立保留；T02–T04 的产品改动和相关回归测试按任务同行。候选树与完整恢复快照树完全一致。

第 9 个 T05 收口提交以及主控将本地 `dev` 切换到候选 tip，尚未纳入本次审查，需由主控完成后单独核对。远端、`main` 和 tag 不在本次变更范围。

## 核对证据

- 候选以 `0f8e3e5` 为祖先，且不包含 `f48cf55`；备份提交 `5091ab03bb2da4b108b0df0d7d51ec47179700cb` 的父提交为 `f48cf55`，因此原提交和 R6 快照均可从备份分支恢复。
- 候选 tip 与备份快照提交的 tree 均为 `e20cbe804cabccf7e251db32785e2e8046f722ba`。候选共有 45 个相对基线变化路径：原混合提交的 42 个路径全部包含，另有 3 个 R4–R6 Windows 证据文件；与恢复快照无路径或字节差异。
- 实际 `git diff-tree` 路径及 `git show --numstat` 与 `split-report.json` 中 8 个提交的 `files`/`stats` 完全一致。8 个提交的 `git show --check` 均以退出码 0 结束；提交标题均符合 `type(T##): 简短说明`，并附有变更摘要和 `Verification` 段。
- T01 的 2391 行 `docs/work/localization-direct-candidates-20261011.json` 单独提交，未按行数机械拆分；从候选提交读取后用 PowerShell `ConvertFrom-Json` 解析通过。审计结论、review 和 Markdown 索引另在下一条 T01 文档提交。
- T02 将 `patch_core.js` 原文覆盖门禁、规则数据和正负向回归放在同一提交；T03 将 ZIP 入口删除、`package.json`、相关集成/核心测试和交付文档放在同一提交；T04 的运行时及严格 ESM 修复与测试、R5 三条完整提示与测试、R6 Opus/耗时规则与测试分别同行，Windows 验证和交接证据单独成组。
- 在本次只读检查时，本地 `dev` 与 `origin/dev` 仍指向 `f48cf55`，本地 `main` 为 `0f8e3e5`；live origin 的 `dev`/`main` 也分别为 `f48cf55`/`6ac2e26`。三个 tag 与审查前 state 记录一致。本 reviewer 未改写任何 ref、索引或产品文件。

## 验证状态与缺口

本 reviewer 独立检查了本地临时验证报告对应的实际日志，所有日志均绑定到相应候选提交；各项退出码为 0，失败和跳过均为 0：

| 提交 | 命令 | 实际结果 |
|---|---|---|
| T02 `8ebc560` | `node --test --test-name-pattern='raw source coverage|nested sources|notification settings' tests/test_patch_core.js` | 3/3 通过 |
| T02 `8ebc560` | `python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v -k test_direct_audit_ui_literals_are_removed_by_production_candidate -k test_audit_state_seams_preserve_counts_conditions_and_payloads -k test_model_description_localizes_only_complete_known_text -k test_mcp_server_error_expression_preserves_runtime_payload -k test_dynamic_timer_step_titles_are_localized_at_the_generic_renderer` | 5/5 通过，116.839 秒 |
| T03 `09c87ac` | `node --test tests/test_patch_core.js tests/test_live_sample_integration.js` | 41/41 通过 |
| T04 `8458735` | `node --test tests/test_runtime_flow_contracts.js` | 6/6 通过 |
| T04 `8458735` | `python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v -k test_model_menu_notice_render_seams_use_exact_known_text_helper -k test_out_main_recent_time_formatter_initializes_in_strict_esm_context -k test_welcome_recent_items_translate_only_exact_relative_time_labels` | 3/3 通过，18.596 秒 |
| T04 R5 `9c295d1` | `python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v -k test_model_menu_notice_render_seams_use_exact_known_text_helper` | 1/1 通过，17.906 秒 |
| T04 R6 `2dde90e` | `python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v -k test_model_menu_notice_render_seams_use_exact_known_text_helper -k test_conversation_elapsed_time_uses_chinese_units_at_all_ui_callers` | 2/2 通过，17.339 秒 |

既有 R6 完整套件结果复用 T04 报告：Node 47/47、Python 34/34，零失败、零跳过；未重复运行完整 Python 套件。本地验证报告记录 33 项 R6 输入哈希匹配冻结 `sourceIdentity` `7d59685c7df9983615b6587737db518c0fe89465dec150540e424fd212cf2720`；T04 reviewer 报告也记录了冻结快照与当前工作树的 33/33 匹配。本 reviewer 没有操作真实 IDE；R4–R6 的启动、UI、通知边界继续以 T04 记录为准。

## 问题

无 P0/P1/P2/P3 发现。
