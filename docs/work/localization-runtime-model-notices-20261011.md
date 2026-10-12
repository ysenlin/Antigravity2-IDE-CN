# T04 模型菜单提示与固定通知规则修复

日期：2026-10-11

## 范围

本记录覆盖模型菜单标签/说明/警告提示的精确汉化接点，以及 workbench 中两条固定智能体通知正文。动态服务端文本只通过现有 `_agZhModelText` 完整文本表处理；未知字符串和非字符串仍原样返回。未写入真实安装、未结束 IDE 进程、未执行 UI 操作。

原始样本使用 T03 状态文件 `/tmp/ag-ide-T03-state.json` 的 `sampleDir`，含 12 个原始文件；原始来源为 `out/main.js`、`out/jetskiAgent/main.js` 与 `out/vs/workbench/workbench.desktop.main.js`。任务输入另提供当前安装的 13 项 manifest 与版本绑定原始备份 hash 已核验；该事实不代表本子任务进行了安装或 UI 验收。

## 根因证据

事实：三份原始 bundle 都把模型选项的 `tagTitle`、`tagDescription` 放进模型菜单组件；它们来自选项对象字段，而不是 bundle 中的静态标签文本。对应的标签和说明是运行时数据。三份 bundle 的 warning tooltip 组件也都直接渲染 `modelWarning` 字段。

- `out/main.js`：模型标签组件 `tKe` 使用 `e.tagTitle` / `e.tagDescription`，警告组件 `VRr` 直接渲染 `modelWarning:e`。
- `out/jetskiAgent/main.js`：对应组件 `wVt` / `qDn`。
- `workbench.desktop.main.js`：对应组件 `s5n` / `Caa`。

事实：workbench 的标签/说明渲染此前已调用 `_agZhModelText`；out_main 与 jetski_main 仍直出这两个字段。三份 bundle 的 `_agZhModelText` 都使用完整字符串键查找，未知字符串回退为原文，但映射表此前没有 `Leaving Soon` 和 `Notice` 两个精确键。原始模型服务端值不写在静态 bundle 中，因此只在源码里增加 UI 字面量规则无法覆盖这两个标签。

推断：截图中的 `Leaving Soon`、`Notice` 是模型选项的运行时标签；其英文来自动态字段在映射表中未命中，或来自此前未接 helper 的 bundle seam。此判断由字段流向、现有 helper 和下述候选回归共同支持。

反证检查：在干净样本中，`Leaving Soon` 不是 bundle 内的静态界面字符串；`Notice` 的静态命中属于其他 UI 文案，模型菜单仍通过 `tagTitle` 字段显示。候选回归同时确认完整未知后缀、模型 ID、URL 和服务端对象不会被部分翻译。

## 固定通知证据与修复

事实：同一固定通知调用仅在 workbench bundle 中出现；out_main 与 jetski_main 对 `agent-input-needed-`、`agent-finished-responding-`、`Gemini Coder` 和两条固定正文均无命中。workbench 用 `enableNotificationsForSpecialEvents` 门控“需要用户输入”和“智能体回复已完成”通知，按会话 ID 构造动态 notification ID；输入状态变化和窗口 focus 路径会分别发送或 dismiss。其他两个 bundle 没有这条同族 UI/固定通知调用。

修复只改 workbench 固定 body：

- `User input is needed.` → `需要用户输入。`
- `Agent response finished.` → `智能体回复已完成。`

`Gemini Coder` 标题、动态 ID、设置门控、状态条件、通知调用、dismiss 和 focus 处理保持原样。没有对任意 `notificationContent` 或未知远端正文增加翻译。

## 修改内容

- 三个主 bundle 的现有索引分片：为 helper 增加精确 `Leaving Soon` → `即将下线`、`Notice` → `提示`；为 modelWarning tooltip 接入 helper；为 out_main/jetski_main 的标签和说明接入 helper。workbench 已有的标签/说明规则保留。
- `workbench/00-runtime-artifacts-mixed.json`：只替换上述两条固定通知 body。
- `tests/test_patch_regressions.py`：新增基于原始样本生产候选的模型提示和固定通知回归。覆盖两条精确映射、完整已知模型说明、未知后缀、模型 ID、URL、对象与 null 回退；校验通知 title/动态 ID/门控/dismiss/focus 保持。

## 验证

样本环境取自 `/tmp/ag-ide-T03-state.json` 的 `sampleDir`：`/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA`。

| 命令 | 结果 |
|---|---|
| `ANTIGRAVITY_SAMPLE_DIR=/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 tests/test_patch_regressions.py PatchRegressionTests.test_model_menu_notice_render_seams_use_exact_known_text_helper PatchRegressionTests.test_fixed_agent_notification_bodies_localize_without_changing_contract PatchRegressionTests.test_model_description_localizes_only_complete_known_text` | 退出码 0；3 tests passed。两个新增测试通过 `production_candidates()` 运行生产候选构造。 |
| `node scripts/audit_patch_rules.js --sample-dir "/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA" --json` | 退出码 0；`ok=true`、`errors=0`。原始样本规则审计：out_main 1228 rules / 1597 source occurrences / 0 zero matches；jetski_main 1297 / 1725 / 0；workbench 1434 / 1936 / 0；antigravity_extension 2 / 2 / 0。 |
| `git diff --check -- translations/rules/out_main/03-lifecycle-settings-mixed.json translations/rules/jetski_main/04-access-editing-mixed.json translations/rules/workbench/00-runtime-artifacts-mixed.json translations/rules/workbench/03-clipboard-settings-mixed.json tests/test_patch_regressions.py docs/work/localization-runtime-model-notices-20261011.md` | 退出码 0；无空白错误。 |

本子任务没有真实安装或真实 UI 结果。主控负责后续实机复验；未由本记录宣称截图 UI 已通过。

## 2026-10-12 实机反馈跟进：模型警告与欢迎页最近项时间

主控提供的实机观察：此前冻结身份 `6f88ab27...` 的安装中，`Leaving Soon` 与 `Notice` 已分别显示为“即将下线”和“提示”；同一模型菜单新出现完整 warning `Use Gemini 3.8 Flash! As a newer model, it delivers more intelligence at 2x the speed for 70% less cost than Gemini 3.1 Pro.`。欢迎页最近会话项显示 `now`、`21m`，历史搜索结果中的“51 秒前”已是中文。此处记录的是主控提供的实机观察；本轮改动尚未重装。

### 根因与精确修复

事实：三个 bundle 的模型 warning 渲染都已接入 `_agZhModelText`，本次原文是模型服务提供的完整运行时 tooltip，不是静态 bundle 字面量。仅对给出的完整句子新增字典项，译为“推荐使用 Gemini 3.8 Flash！作为更新的模型，相比 Gemini 3.1 Pro，它更智能，速度提升至 2 倍，成本降低 70%。”模型名和数字语义保留；其他版本、已知句子追加后缀或任意未知文本继续命中原 helper 的原文回退。

事实：三个 bundle 都有现成的相对时间 formatter：out_main 的 `AQe`、jetski_main 的 `xCe`、workbench 的 `bzt`。workbench 欢迎页最近项组件 `k5u` 读取 trajectory summary 的 `lastModifiedTime`，经 `bzt(...)` 后渲染到副标题；用户标题使用独立的 `a.summary` 字段。formatter 原先将相对时间压缩成英文 `now`、`21m` 等短标签。

修复在 formatter 的完整输出处调用 `_agZhRecentTimeText`：只匹配 `now` 和完整的 `数字+m/h/d/w/mo/y`，分别显示为“刚刚”或带中文单位的“前”时间；其他字符串和对象保持原样。规则同时覆盖三个同族 bundle 的 formatter，未触碰会话标题、ID、时间戳来源或历史搜索的独立输出路径。

### 本轮修改与验证

- `translations/rules/out_main/03-lifecycle-settings-mixed.json`、`translations/rules/jetski_main/04-access-editing-mixed.json`、`translations/rules/workbench/03-clipboard-settings-mixed.json`：在现有 `_agZhModelText` 映射中加入完整模型 warning；分别为 `AQe`、`xCe`、`bzt` 的完整 formatter 输出增加 exact-match 时间翻译。
- `tests/test_patch_regressions.py`：扩展生产候选模型提示回归，覆盖完整已知 tooltip、已知句子后缀和未知 Gemini 版本；新增欢迎页生产渲染接点与时间正反向回归，覆盖 `now`、`1m`、`21m`、`2h`、`3d`、`4w`、`2mo`、`1y`，并确认未知后缀、复合短文本、对象和 null 不变、用户标题仍来自 `a.summary`。
- `ANTIGRAVITY_SAMPLE_DIR=/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 tests/test_patch_regressions.py PatchRegressionTests.test_model_menu_notice_render_seams_use_exact_known_text_helper PatchRegressionTests.test_model_description_localizes_only_complete_known_text PatchRegressionTests.test_welcome_recent_items_translate_only_exact_relative_time_labels PatchRegressionTests.test_fixed_agent_notification_bodies_localize_without_changing_contract`：退出码 0；4 tests passed，基于原始样本构建生产候选。
- `ANTIGRAVITY_SAMPLE_DIR=/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 tests/test_patch_regressions.py LocalizationRuleCoverageTests.test_index_reassembles_ordered_shards_without_legacy_aggregate PatchRegressionTests.test_all_rules_are_unique_exact_252_sources`：退出码 0；2 tests passed。
- `node scripts/audit_patch_rules.js --sample-dir "/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA" --json`：退出码 0；`ok=true`、errors=0。out_main 为 1229 rules / 1598 source occurrences / 0 zero matches；jetski_main 为 1298 / 1726 / 0；workbench 为 1435 / 1937 / 0；antigravity_extension 为 2 / 2 / 0。三个新 formatter 规则各命中原始样本 1 次；模型 warning 来自运行时数据，由候选 helper 回归验证，不在原始 bundle 静态命中计数中。
- `git diff --check -- translations/rules/out_main/03-lifecycle-settings-mixed.json translations/rules/jetski_main/04-access-editing-mixed.json translations/rules/workbench/03-clipboard-settings-mixed.json tests/test_patch_regressions.py docs/work/localization-runtime-model-notices-20261011.md`：退出码 0。

本轮没有写实际安装、运行 IDE 或做 UI 操作。真实 UI 对本轮新增 tooltip 和最近时间映射的复验仍由主控在重新冻结和安装后执行。
