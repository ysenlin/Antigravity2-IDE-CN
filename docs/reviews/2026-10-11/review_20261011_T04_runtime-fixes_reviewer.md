# T04 运行时模型提示与通知修复独立审查

日期：2026-10-11

审查对象：T04 冻结 `6f88ab27cac00ccb4e61b46fcea7bddffbee26dd2ebfe56dd1592fc62c59a591`；冻结清单 90 项与工作树逐项哈希一致。T02 冻结用于区分既有改动；本报告只评价 T04 运行时修复，不把 T02/T03 变更归入本轮。

## 问题

### P2 - 自动回归未锁定活动语言包 key 与版本 key 表的对应关系

- 文件：`tests/test_runtime_flow_contracts.js:143-154,195-220`；对应映射在 `patch_core.js:161-180`。
- 证据：`tests/test_runtime_flow_contracts.js:143-154,195-220` 用仅含 `existingKey` 的合成 `contents`，证明候选添加 11 个指定 module/key、保留已有值并不改无关 module；该测试本身不能阻止后续 module/key 拼写错误。reviewer 随后按指定范围只读校验了版本绑定的 `out/nls.keys.json`、原始语言包备份与 T04 临时候选：3 项 SHA-256 均匹配 `/tmp/ag-ide-T04-real-nls-keys.json`，11/11 module/key 存在于原始 key 表，原始语言包有 1/11，候选包 11/11 均为预期中文值。
- 风险：当前冻结候选映射正确；但自动回归若在后续修改中把 module/key 写错，合成 pack 会照样接收新键，导致测试不能发现活动语言包映射失效。`out/nls.messages.json` 的 11 个英文索引与占位符另有干净样本断言。
- 修复边界/验收方式：将来若维护此映射，宜在回归中使用与目标版本绑定的 key 清单或等价 fixture，断言全部 module/key 都由清单声明；本轮无需改变产品代码。

## 结论

代码审查通过；未发现 P0/P1 问题。T04 对模型提示的改动只把动态 `tagTitle`、`tagDescription` 和 warning 文本交给精确完整字符串 helper；helper 对未知字符串、非字符串和原型属性名保持原值。通知规则只替换 workbench 的两条固定正文，`Gemini Coder` 标题、逐会话 ID、通知门控、发送/撤销条件及 focus 处理保留。`patchNlsMessages` 仍通过英文完整字符串精确映射，占位符 `{0}`、`{1}` 保留；未见 API 或通知调用控制流改动。版本绑定 `nls.keys` 的独立只读复核确认新增 11 个 module/key 当前均真实存在，P2 仅涉及自动回归未来防拼错能力，不影响本冻结候选。

## 独立验证

- `ANTIGRAVITY_SAMPLE_DIR='/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA' node --test tests/test_runtime_flow_contracts.js`：6/6 通过，0 跳过。覆盖生产候选的 NLS 值/占位符、活动语言包合并、特殊事件通知标题/正文/ID/门控、未知通知详情和 URL、Notification 权限/options/click/连续调用/dispose。内存 Notification 替身不等同于真实系统通知/UI。
- `ANTIGRAVITY_SAMPLE_DIR='/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA' PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 tests/test_patch_regressions.py PatchRegressionTests.test_model_menu_notice_render_seams_use_exact_known_text_helper PatchRegressionTests.test_fixed_agent_notification_bodies_localize_without_changing_contract PatchRegressionTests.test_model_description_localizes_only_complete_known_text`：3/3 通过。
- `node --check patch_core.js`、`node --check tests/test_runtime_flow_contracts.js`：均通过。另用 `buildCandidates` 从干净样本生成临时候选，对三份候选 bundle 分别运行 `node --check`，均通过；候选 NLS JSON 可解析且代表性通知文案与占位符存在。
- `node scripts/audit_patch_rules.js --sample-dir '/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA' --json`：`ok=true`、`errors=0`、四模块 `zeroMatchCount=0`；规则/源码命中计数分别为 out_main 1228/1597、jetski_main 1297/1725、workbench 1434/1936、antigravity_extension 2/2。T04 新增或改写的各规则源在样本中的命中数符合预期，模型标签、说明、warning 接点及两条固定通知正文均有原始源码命中。
- 只读语言资源对照：`/tmp/ag-ide-T04-real-nls-keys.json` 所列三个资产的 SHA-256 全部匹配；逐项比较原始 `out/nls.keys.json`、版本绑定原语言包与 T04 临时候选语言包，11/11 key 对应原始 key 表，候选 11/11 值与实现相符。原始语言包已有 1 项，其余 10 项由候选补入。只读取这三份语言资产，未读取会话存储或操作真实安装。

## 测试缺口

- 本 reviewer 未执行真实安装、进程操作、桌面通知、模型菜单或真实 UI；契约测试及临时候选不能证明 OS 通知呈现、点击返回或实际菜单可见。T04 的真实链路和最终 L3 收口仍由主控/architect 按授权完成。
- 未重复主控完整 Node/Python 套件；本报告列出的是本 reviewer 实际执行的定向验证。

## 2026-10-12 第二轮独立复审（T04R2）

审查对象：T04R2 冻结 `d768d44b4c8fa492438e939b8dfae61240e00f9aba941ba7e6e838cd3f7bfe3c`。与 R1 冻结逐项比对后，增量仅为 `tests/test_patch_regressions.py` 和 out、jetski、workbench 三个规则分片；上述四个文件的 R2 冻结哈希均与当前工作树一致。

### 结论

未发现 P0/P1；R2 运行时代码审查通过，可进入既有真实安装门禁。没有执行 R2 安装或真实 UI 检查，因此不把 R1 已观察到的模型标签 UI 结果外推为 R2 证据。

三份 bundle 规则均以完整 Gemini 3.8 warning 为精确键，目标文案保留 Gemini 型号、2 倍速度和 70% 成本信息。回归验证已知整句翻译，而追加后缀和 Gemini 3.9 文案保持原值；helper 仍对未知字符串和非字符串原样返回。干净 2.5.5 样本中的三条 formatter 原始规则各精确命中一次。

`AQe`、`xCe`、`bzt` 的箭头函数签名及原 formatter 函数体在规则目标中逐字保留，只将原返回值交给 `_agZhRecentTimeText` 一次；原参数仍原样传给底层 formatter。包装器仅识别 `now` 和锚定的 ASCII 整数加 `m|h|d|w|mo|y` 单位，`mo` 在 `m` 前匹配；小数、其他格式或未知单位不会被部分改写。workbench 欢迎页仍从 `a.lastModifiedTime` 调用 `bzt`，标题仍为 `a.summary`，未发现对原始时间戳或用户标题的规则改写。

### P2 - 相对时间回归只执行 helper，未断言 formatter 包装的完整输出

- 文件：`tests/test_patch_regressions.py:768-831`。
- 证据：测试断言生产候选中包装标记只出现一次，并单独执行 `_agZhRecentTimeText`；它没有执行 `AQe`、`xCe`、`bzt` 完整包装函数，因此未来若包装表达式错误地改变底层 formatter 的输出，现有测试可能仍通过。
- 当前状态：这属于测试覆盖缺口，不是本冻结的运行时缺陷。本 reviewer 将三份实际规则目标分别装入 Node VM，以恒等底层 formatter 执行完整包装，对 `now`、分钟/月/小时/天/周/年、秒、未知复合文本及未知单位共 11 种输入逐一验证，三者均符合预期；并逐字比较源函数体与包装中的函数体，保持一致。建议后续把该调用层断言纳入自动回归；不阻止本轮进入已授权安装门禁。

### 本轮定向验证

- 冻结复核：R1→R2 仅 4 个目标文件有变化，均位于本轮范围；4 个当前文件哈希均与 R2 冻结一致。
- `ANTIGRAVITY_SAMPLE_DIR='/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA' PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 tests/test_patch_regressions.py PatchRegressionTests.test_model_menu_notice_render_seams_use_exact_known_text_helper PatchRegressionTests.test_welcome_recent_items_translate_only_exact_relative_time_labels`：2/2 通过，7.542 秒。
- 从三条实际规则目标提取完整 helper 与 formatter 包装，在 Node VM 执行 11 项输入：`AQe`、`xCe`、`bzt` 均 11/11 通过；对照源规则验证箭头函数签名和底层 formatter 函数体逐字一致，底层 formatter 调用各保留一次。
- R2 新增模型 warning 契约测试覆盖完整已知句、已知句后缀、未知 Gemini 版本；欢迎页契约仍检查 `lastModifiedTime` 数据流和 `title:a.summary`。未重复主控正在运行的完整 Node/Python 套件，也未执行 R2 真实安装、进程操作或真实 UI 检查。

### R2 完整候选复验补充：撤回安装前通过结论

**更正：上文“未发现 P0/P1；可进入既有真实安装门禁”的结论已撤回。R2 冻结候选存在 P1 语法错误，安装必须阻塞。** 上一轮 Node VM 只执行了被提取的 helper 与 formatter 片段，遗漏生产 bundle 中的 `var` 声明上下文；该验证不足以证明完整 bundle 可解析。

- 复验方法：使用 R2 冻结根目录的 `patch_core.js` 与规则、干净 2.5.5 源样本调用 `buildCandidates`，将四个完整候选 bundle 写入自动清理的临时目录，再使用 Node v24 `--check` 逐个校验。
- 结果：`out/main.js` 与 extension 候选语法通过；`out/jetskiAgent/main.js`、`out/vs/workbench/workbench.desktop.main.js` 语法失败，错误为 `SyntaxError: Unexpected token 'function'`。候选中 formatter 声明上下文成为 `var function _agZhRecentTimeText...`，helper 的函数声明插入在逗号分隔的 `var` 声明列表内部，导致整个 bundle 无法解析。
- 级别与门禁：P1，阻塞安装。此前片段 VM 的 11 项输入结果仍可说明 helper 的局部映射行为，但不能作为完整候选正确性的证据。等待修复后的新冻结，再对完整候选语法及 formatter 声明上下文重新独立复审；R2 本身不通过安装门禁。

## 2026-10-12 第三轮独立复审（T04R3）

审查对象：T04R3 冻结 `8afb9a9141590962bd4b3149f91a89cd1beee445c9daabbcf71679f25bc2a835`。R2→R3 增量仍仅限 `tests/test_patch_regressions.py` 和三个 formatter/Current 规则分片；四个当前文件哈希均与 R3 冻结一致。

### 结论

R2 的 P1 候选语法问题在 R3 中已解除。以 R3 冻结包和干净 2.5.5 样本重新生成四个完整生产候选，再以 Node v24.16.0 `--check` 校验，out、jetski、workbench、extension 四份均通过；未再生成 `var function _agZhRecentTimeText`。R3 的 helper 使用变量列表中的箭头函数赋值，随后保留 formatter 的原变量赋值位置，修复与此前完整候选失败直接对应。

`AQe`、`xCe`、`bzt` 的参数签名和原 formatter 函数体与各自源规则逐字一致；底层 formatter 仍只调用一次，并接收原参数。R3 的 helper 只对 `now` 和精确的整数加 `m|h|d|w|mo|y` 结果翻译；将三个完整规则目标作为变量声明装入 Node VM 后，各自 11/11 输入符合预期。

Workbench 新增的 `Current` 规则只将固定 label 改为“当前会话”，保留对象中的 `cascadeIds:r`。完整原始 bundle 中规则命中一次，out/jetski 原始 bundle 中没有该源码；新增测试检查生产候选中翻译后的 label 与 ID 字段仍在。因此 R2 P1 已解除，可继续执行既有安装门禁；本 reviewer 未执行真实安装或 UI 验证。

### 非阻塞测试缺口

R2 提出的 P2 仍部分存在：R3 回归现在验证 helper 的变量列表上下文、formatter 的变量列表接线、无函数声明残留，并通过完整候选 `node --check`，但相对时间的值测试仍只执行 helper 本身，没有在自动回归中调用完整的 `AQe`/`xCe`/`bzt` 包装。本轮独立 Node VM 执行了完整变量声明与 wrapper，当前实现 3×11 项均通过；这不是当前运行时缺陷，也不阻塞安装门禁，后续可把 wrapper 输出断言并入自动测试。

### 本轮定向验证

- 冻结比对：R2→R3 只有测试文件和三个指定规则分片变化；四项 R3 冻结哈希均与当前工作树一致。
- 以 R3 冻结根中的 `patch_core.js` 和规则、T03 干净 2.5.5 样本调用 `buildCandidates`，在自动清理的临时目录生成四份完整候选。Node v24.16.0 `--check`：四份均通过，0 失败。
- `ANTIGRAVITY_SAMPLE_DIR='/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA' PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 tests/test_patch_regressions.py PatchRegressionTests.test_welcome_recent_items_translate_only_exact_relative_time_labels PatchRegressionTests.test_search_history_current_group_translates_only_its_label PatchRegressionTests.test_rules_apply_idempotently_to_temporary_copies_and_parse`：3/3 通过，67.849 秒。
- 三个完整 formatter 规则目标分别以原变量列表形式在 Node VM 执行：`AQe`、`xCe`、`bzt` 各 11/11；逐字比较源 formatter body 与 wrapper 内 body，均一致。三条 formatter 源规则在干净样本中各精确命中一次。
- Current 规则源在 workbench 样本命中一次，target 只改 `label` 并保留 `cascadeIds:r`；out/jetski 中没有该源。未重复主控完整 Node/Python 套件，也未执行 R3 真实安装、进程操作或真实 UI 检查。
