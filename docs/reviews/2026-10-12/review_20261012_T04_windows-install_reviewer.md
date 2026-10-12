# T04 Windows 安装独立审查

日期：2026-10-12

审查范围：Windows 用户级 Antigravity IDE 2.5.5 的安装前门禁及安装后只读核对。复用 2026-10-12 T04R3 源码审查结论；不重复完整 Python/Node 回归，不操作 IDE、通知设置、会话或安装文件。

## 结论

安装文件完整性独立核验通过：13 项实际目标与冻结候选、版本绑定 manifest 一致，目标检查入口通过。但主控随后进行的空用户目录启动验证捕获了 P1，IDE 没有进入可检查 UI；因此本轮启动/UI 验收不通过。安装哈希结论仍成立，不能替代启动证据。

## 问题

### P1 - out_main 的相对时间 helper 在严格 ESM 初始化中未定义

- 文件：`translations/rules/out_main/03-lifecycle-settings-mixed.json:816`；安装目标 `resources/app/out/main.js:4047:5945`。
- 事实：目标 `package.json` 指定 `main: ./out/main.js` 和 `type: module`。新增规则把原 `AQe=e=>...` 替换为 `_agZhRecentTimeText=e=>{...},AQe=e=>_agZhRecentTimeText(...)`。实际 bundle 位置的前缀是 `...,f1r={...},`，helper 因而成为逗号表达式中的未绑定赋值；既有模块绑定表包含 `f1r`、`AQe`，没有 `_agZhRecentTimeText`。严格 ESM 初始化会在 helper 标识符处抛出 `ReferenceError`。jetski/workbench 对应插入点前有 `var` 声明列表，同样的 helper 赋值在那里具有变量绑定，不能据此推断 out_main 安全。
- 启动证据：空用户目录启动的 `stderr.log` 报 `ReferenceError: _agZhRecentTimeText is not defined`，位置正是上述 bundle 坐标；调用链随后中断于 `sidebarWorkspacesTopic`、`windowsMainService` 和 `app.js` 初始化。目标进程未形成可定位主窗口。此错误发生在当前提交新增的 out_main 规则处；基线 `0f8e3e5` 不含该规则或 helper。安装后文件哈希正确不改变此运行时结论。
- 定向反证：用规则中的原始 source 在严格函数上下文执行不报错；用完整 target 放入 out_main 的逗号赋值上下文会复现同一 `ReferenceError`；jetski/workbench target 放入其 `var` 声明列表上下文不报错。将 helper 声明局部放入 `AQe` 函数体的候选形态不再抛错，且定向 formatter 输入仍输出 `2 分钟前`。这验证了绑定上下文是差异点；该候选只是诊断，不是已修改的产品实现。
- 现有回归只检查生成字符串形态并单独运行 helper，没有执行 out_main 的完整初始化接点；`node --check` 也不能发现这个语法有效、运行时报错的问题。最小修复契约是让 helper 在 out_main 的同一严格模块作用域内有真实绑定，或把 helper 限定在 `AQe` 函数体内；保留原 formatter 参数和函数体。最小回归应从真实规则目标构造 out_main 初始化上下文并断言严格模式初始化不抛错，再验证 `AQe` 的既有相对时间样例；不能只单测 helper 或对三种 bundle 套用同一种 `var` 上下文。
- 级别与验收：P1，阻塞 IDE 启动和 UI 检查。安装哈希、`--check`、候选语法通过均不能解除此阻塞；需修复后重新生成并核验候选，再进行启动/UI 验收。

### P2 - 候选生成后、首次写入前没有再次检查目标进程

- 文件：`patch_core.js:662-668,701-704`
- 证据：`applyPatch` 在构建候选及运行 bundle 语法检查之前检查进程；随后直接进入备份和目标文件写入，没有在首次 live write 前再次查询。CLI 的进程识别按可执行文件精确路径匹配，查询失败会报错；`--stop-running` 也只停止精确目标路径的进程。
- 风险：若目标 IDE 在候选生成期间启动，安装事务仍可能写入正在运行的安装目录。
- 修复边界/验收：未来可在首次目标写入前重新查询精确目标进程，并在状态未知或目标仍运行时停止；测试须证明另一安装不阻塞、目标运行时写入前失败。本项不阻塞本次安装：预检时目标进程为空，主控记录写入前再次确认为空；安装后 13 项文件均与冻结候选一致。

## 安装前独立核验

- 当前源码 HEAD 与候选报告的 source 均为 `f48cf55c1672f880b385d3d6aaa9202b8e35c3bc`。指定的用户级 `resources/app` 存在，产品字段为 IDE `2.5.5`、commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`；该精确目标预检时没有匹配的 `Antigravity IDE.exe` 进程。命令使用显式 `--install-dir` 可避免自动探测其他安装；源码版本/commit 检查也会拒绝不匹配的安装。
- 版本绑定 manifest、13 个实际目标文件与 13 个原始备份逐项复算：当前目标均匹配 manifest 的 patched SHA-256，备份均匹配 original SHA-256；manifest 的目标、备份相对路径与 13 项文件集一致。外置语言包目标解析到当前配置的 zh-cn 资源。
- 用当前 HEAD 的 `buildCandidates` 只读重建后，报告中的 13 项候选哈希全部吻合；候选目录中 12 项字节也逐项吻合，外置语言包候选由内存生成结果与其配置目标核对。候选 4 个 bundle 均以唯一 marker 开头且 marker 只出现一次；4 个 `node --check` 全部通过，9 项 JSON 资源可解析。
- `product.json` 相对原始备份的非 checksum 字段一致；checksum 键集合保持不变，11 个已有键中仅 2 个按候选 bundle 更新，两个值均与产品 checksum 算法复算相符。候选报告的四模块规则均无 missing。
- 预检期间只读 `node patch_cli.js --check --install-dir <已授权的用户级 resources/app>` 退出码为 0，识别为受支持版本且完整应用补丁。预检报告记载完整 Node/Python 套件与临时升级/回滚结果；本 reviewer 未重新运行这些耗时验证。

## 安装后独立核验

- 安装报告所列源码、目标、13 项文件集及 IDE 检查结果与本机状态一致；安装退出码为 0，IDE `2.5.5` / 指定 commit，四个 bundle 均完整标记。
- 独立对比安装后的实际文件、冻结候选报告、安装后 manifest 与安装前 manifest：13/13 实际目标 SHA-256 匹配冻结候选和 manifest patched 值；13/13 原始备份字节与安装前 original 值一致；13/13 目标绑定、备份绑定和报告布尔项均通过。安装后版本绑定 patch version 为 `2.5.5.1`。
- 再次只读运行 `node patch_cli.js --check --install-dir <已授权的用户级 resources/app>`，退出码为 0，显示目标版本正确且补丁已完整应用。

## 未验证项

- 本 reviewer 没有启动或关闭 IDE，也没有操作或检查系统通知设置。主控的真实启动尝试被上述 P1 阻断，没有可定位窗口；界面文案、系统通知横幅/点击及设置还原未由本报告验证。
- 未重复完整 Node/Python 回归、临时升级/幂等/回滚套件、规则审计或真实 UI；Git 提交、推送和发布不在本审查范围。

## T04R4 最小修复独立复审（2026-10-12）

### 结论

R4 候选中的 out_main helper 绑定修复通过本次定向源码复审；未发现该最小修复的 P0/P1 源码阻塞。此前 P1 记录仍适用于已安装的 R3 文件状态：候选报告显示只有 `out/main.js` 与当前安装不同。R4 尚未重装或完成真实启动/UI 检查，因此不得据此宣称实际安装或 UI 验收通过。

### 复审证据

- 冻结绑定：候选 `sourceIdentity` 为 `4474912b2a7f05408a030ba578230f8a271fd4b80ab4f59c5d3749622d68359d`，source HEAD 为 `f48cf55c1672f880b385d3d6aaa9202b8e35c3bc`。逐项复算 `candidate-report.json` 的 33 个源码/测试输入哈希，冻结 `source/` 快照与当前工作树均为 33/33 匹配。
- 差异边界：本次产品/测试差异仅涉及 `translations/rules/out_main/03-lifecycle-settings-mixed.json` 与 `tests/test_patch_regressions.py`。规则只改 AQe 的 target，source、参数 `e`、原 formatter body 与单次 `sOo(e)` 调用保持不变；helper 现在由 AQe 函数体内的 `let` 绑定。其他 12 项冻结候选与当前安装哈希相同；四个模块规则均无 missing。候选报告记载 13 项输出中只有 `out/main.js` 改变，完整候选语法及 JSON 检查通过。
- 严格 ESM 定向复现：从 `f48cf55` 读取旧 target，在实际 out_main 的严格初始化函数上下文中执行，复现 `ReferenceError: _agZhRecentTimeText is not defined`；执行 R4 target 不抛错，输出 `2 分钟前`、`刚刚`、`2 小时前`、`about 2h`，底层 formatter 调用 4 次且 `globalThis` 没有 helper 属性。追加 `21mx`、`opaque label` 两个未知文本也原样保留。独立逐字比较确认 AQe 参数签名与原 formatter body 一致，原 `sOo(e)` 调用在 target 中仍恰好一次。
- 新增严格 ESM 回归覆盖初始化、四种输出、调用次数与无全局泄漏；既有 helper 样例继续覆盖未知值。R4 的完整 `npm test` 由主控执行中，本 reviewer 未重复全套或做真实 IDE 操作。

### 剩余验收

此复审只清除 R4 候选源码层面的 helper 绑定缺陷。主控仍需完成授权范围内的 R3→R4 安装事务、幂等与精确还原核验，再以实际 R4 安装完成启动/UI验证；安装哈希、语法检查和本次 Node 定向复现都不能替代该证据。

## T04R4 安装后独立复核（2026-10-12）

### 结论

本节记录上节源码复审之后的安装状态，更新当时“尚未重装”的结论。R4 实际安装的文件完整性独立复算通过：13/13 live 文件哈希同时匹配冻结候选和 R4 当前 manifest 的 `patchedSha256`；安装前记录的 13 份原始备份均未变化。历史 P1 对应的 R3 字节已由修复后的 R4 候选替换，但真实 R4 启动尚未验证，不能据此宣称启动/UI验收通过。

### 复核证据

- 冻结候选与安装报告的 `sourceIdentity` 一致。R4 当前 manifest、安装前 manifest、候选报告及安装验证报告的 13 项相对文件键集合一致；IDE 版本为 `2.5.5`、commit 为 `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，patch version 为 `2.5.5.1`。
- 独立从实际目标文件计算 SHA-256：13/13 等于 `candidate-report.json` 冻结哈希，且 13/13 等于 R4 当前 `manifest.json` 的 `patchedSha256`。安装报告的每个 `liveHash` 与复算值一致，13 项 `candidateMatched`、`manifestMatched` 和 `originalBackupPreserved` 均为 true；检查结果为完整应用且未部分应用。
- 逐项对照 `pre-install-manifest.json` 和 R4 当前 manifest：13/13 的 `originalSha256`、target 与 backup 相对绑定均保持一致；从版本绑定 backup 目录独立读取的 13 份备份字节，其 SHA-256 全部等于安装前 `originalSha256`。
- 主控报告 R4 安装退出码为 0，并报告完整 `npm test` 为 Node 47/47、Python 33/33、零跳过；本 reviewer 未重复完整套件。此前 R4 候选报告只显示 `out/main.js` 相对 R3 安装有变化，本次 live 哈希已与该冻结 R4 候选匹配。

### 尚未验证

本 reviewer 未启动或关闭 IDE，也未操作或检查系统通知设置。真实 R4 启动、窗口/UI、通知展示与设置还原仍由主控验证；本次安装哈希和测试结果不替代这些实机证据。

## T04R5 三条模型提示候选独立复核（2026-10-12）

### 结论

R5 三条完整提示的候选层复核通过，未发现候选源码 P0/P1 阻塞。该结论只覆盖冻结候选和局部 helper 行为；当前实际安装仍为 R4，R5 未安装，本 reviewer 未进行启动、窗口/UI 或系统通知验证。

### 复核证据

- 冻结候选 `sourceIdentity` 为 `37cd015dd873c6990a367f3af37d387646b7e9474fa0a2b04873cc8de1a73592`，source HEAD 为 `f48cf55c1672f880b385d3d6aaa9202b8e35c3bc`。逐项复算 R5 报告的 33 个输入哈希，冻结 `source/` 与当前工作树均为 33/33 匹配；相对 R4 的输入变化仅为测试文件和三个现有 bundle helper 规则分片。
- 三个 helper 各自仅新增三条完整句子映射：Gemini 3.8 Flash 推荐提示、Sonnet 5.5 付费方案/第三方模型访问提示、GPT-OSS 下线提示。逐字比较确认旧键与译文未变，helper 前后及其余规则项未变；中文译文保留模型名、方案名和日期，并准确表达原句含义。
- 在隔离 Node 上执行三个冻结 helper：三条完整句均命中预期译文；追加 ` Updated service wording.` 后原文后缀保持不变；Gemini 3.9 未知提示、GPT-OSS 的 2026-11-03 日期变体及 `gemini-3.1-pro` 均原样返回。三个候选 bundle 的既有 title、description 与 tooltip 渲染接缝计数仍为 `[2, 1, 1]`；将 R4/R5 bundle 中对应 helper 文本替换为同一占位符后，三个 bundle 字节完全相同。
- R4 的 out_main 严格 ESM formatter target 在 R5 冻结源中与 R4 相同。再次以 `node --input-type=module` 执行，四个时间样例输出为 `2 分钟前`、`刚刚`、`2 小时前`、`about 2h`，底层 formatter 调用 4 次且无全局 helper 泄漏。
- R5 候选报告的 13 项输出中，只有 `out/main.js`、`out/jetskiAgent/main.js`、`out/vs/workbench/workbench.desktop.main.js` 和 `product.json` 相对 R4 安装不同，其余 9 项标记为 `sameAsInstalled`。四个完整候选 bundle 均以唯一 `2.5.5.1` marker 开头且各通过 `node --check`；候选目录中的 8 个 JSON 文件均可解析；四模块规则均无 missing。候选 `product.json` 非 checksum 字段一致，11 个 checksum 键集合不变；两个变化值均按现有 SHA-256/Base64 算法复算匹配候选 bundle。
- 主控报告 Node 测试 47/47 通过；Python 33 项套件当时仍在运行。本 reviewer 未重复完整测试套件，独立验证限于以上冻结哈希、候选结构及 helper 行为。

### 尚未验证

R5 尚未重装；真实 R4/R5 启动、模型提示 UI、通知横幅/交互和系统设置状态均未由本节验证。候选哈希、语法与局部 helper 行为不能替代真实安装或 UI 验收。

## T04R6 耗时文案候选独立复审（2026-10-12）

### 结论

R6 冻结候选的最小源码复审通过，未发现 P0/P1 阻塞。确认三个 bundle 的完整 Opus 5.5 提示和九条耗时格式/标题规则保留动态文本、参数与计算语义。此结论仅覆盖 R6 候选；实际安装仍为 R5，R6 安装、真实 UI 和通知验证均未进行。

### 复审证据

- 冻结候选 `sourceIdentity` 为 `7d59685c7df9983615b6587737db518c0fe89465dec150540e424fd212cf2720`，source HEAD 为 `f48cf55c1672f880b385d3d6aaa9202b8e35c3bc`。独立复算 33 项源码/测试输入哈希，冻结快照与当前工作树均为 33/33 匹配；相对 R5 的输入差异仅为测试文件及三个模块各自的首分片和 helper 分片。
- 三个既有模型提示 helper 各仅新增一条 Opus 5.5 完整提示映射。中文译文保留 Pro、Ultra 和日期，并表达付费方案自 2026 年 11 月 2 日起不再提供第三方模型访问。隔离执行三个冻结 helper 均命中；附加后缀保持原文，未知 Opus 版本、日期变体和模型 ID 均不翻译。
- 三个首分片各增加三条精确规则：一个耗时 formatter 和两个动态标题模板。逐项比较确认只把原单位字面量替换为中文，计算、参数、分支和阈值不变；两个标题只翻译固定英文前缀，时间戳表达式不变。独立运行模型提示、所有既有耗时调用点和严格 ESM 初始化三项定向 Python 测试，3/3 通过；边界输入保持 `8 秒`、`1 分钟`、`1 小时 1 分钟` 等预期格式，标题分别显示 `处理了 1 分钟` 和 `停止前运行了 1 分钟`。严格 ESM 回归仍通过。
- 33 项输入冻结匹配之外，候选报告列出的 13 个输出中仅三个 bundle 和 `product.json` 有变化；R5/R6 候选 bundle 以已改规则和 helper 文本归一化后字节一致，未发现其他产物差异。四个候选 bundle 均有唯一版本 marker 且通过 `node --check`；8 项 JSON 均可解析。`product.json` 非 checksum 字段和 checksum 键集合保持不变，仅既有 checksum 值随候选 bundle 更新。主控报告规则审计 `ok=true`、3974/3974 命中；Node 回归 47/47 通过。
- 主控报告 Python 完整回归当时仍在运行；本 reviewer 未重跑完整套件。上述定向测试和候选检查不等同于完整离线回归、安装或 UI 验收。

### P2 范围备注：专用轨迹调试视图保留细粒度英文耗时单位

`jetskiAgent` 的 `pse` formatter 及五处调用仍输出 `ms`、`s`、`m`：包括 Thinking duration 提示和 Step Timing 时间轴的总计、分段、悬浮提示与图例。调用链位于独立的 `Trajectory Debug View`，具体为选中 step 后的检查器；不是普通会话消息/耗时卡片路径。该链路未发现 `debugMode.enabled` 状态门控，因此这里只能确认它属于专用调试视图，不能断言它仅在该开关为真时渲染。R6 未修改这些细粒度标签；这不阻塞本轮普通会话耗时格式范围，但若验收扩展到所有调试视图，应另行纳入。

### 完整离线回归收口

- 主控提供的 `npm-test.log` 绑定 R6 冻结候选；其 `sourceIdentity` 为本节记录值，33 项输入快照已逐项与当前工作树匹配。标准 `npm test` 退出码为 0：Node 47 通过、0 失败/取消/跳过，耗时 73.373 秒；Python 34 项通过、0 跳过，耗时 937.949 秒，结果为 `OK`。
- 结合上节 3 项独立定向测试和本次完整离线套件，R6 源码/候选层验收通过。完整离线测试不构成实际安装或 UI 证据。

### 尚未验证

R6 尚未安装；本 reviewer 未操作 IDE、进程、系统设置或通知。用户后续实机验证前，不将候选/源码检查写作启动、模型提示 UI、通知或 T04 整体通过。

## T04R5 安装后独立复核（2026-10-12）

### 结论

本节更新前述候选复核时的安装状态：R5 已由主控完成真实 CLI 安装。本 reviewer 独立复算 13 项 live 文件、R5 冻结候选、当前版本绑定 manifest 与原始备份，文件完整性通过；此结论不扩展为启动、UI、通知或整个 T04 验收通过。

### 复核证据

- `installed-verification-report.json` 与候选报告的 `sourceIdentity` 均为 `37cd015dd873c6990a367f3af37d387646b7e9474fa0a2b04873cc8de1a73592`；再次复算候选记录的 33 个输入哈希，冻结源快照与当前工作树均为 33/33 匹配。安装报告记载 CLI 退出码为 0，目标检查成功，IDE 版本/commit 与安装前 manifest 相符，patch version 为 `2.5.5.1`。
- 独立读取当前 13 项目标文件并计算 SHA-256：13/13 同时匹配冻结候选对应哈希、当前 manifest 的 `patchedSha256` 和安装验证报告的 `liveHash`。候选、安装前 manifest、当前 manifest 与安装报告的 13 项文件键集合一致；逐项核对 target/backup 相对绑定及 `originalSha256`，安装前后保持不变。
- 从版本绑定备份目录逐项读取 13 份备份字节并计算 SHA-256，13/13 均与安装前 manifest 的 `originalSha256` 和当前 manifest 对应值一致。安装验证报告中的 `candidateMatched`、`manifestMatched`、`originalBackupPreserved` 对 13 项均为 true。
- 主控报告安装后的只读 `--check` 退出码为 0，并报告完整 `npm test` 退出码为 0、Node 47/47 与 Python 33/33、零跳过（Python 用时 1069.112 秒）；本 reviewer 未重复 CLI 或完整测试套件。

### 尚未验证

本 reviewer 未启动或关闭 IDE，也未检查窗口、提示渲染或系统通知。主控仍在执行 R5 实机 UI 观察，目前没有通知横幅或点击证据；安装文件与备份完整性不能替代这些验证，也不表示 T04 整体完成。

## T04R6 实际安装后独立复核（2026-10-12）

### 结论

R6 在指定用户级 IDE 安装中的文件完整性独立复算通过：13/13 live 文件匹配冻结候选、当前版本绑定 manifest 和安装验证报告；13/13 原始备份与安装前记录一致。安装与显式 `--check` 均退出 0。此结论仅覆盖安装文件完整性和 CLI 检查，不表示 IDE 已成功启动、UI/通知已验收或 T04 整体完成。

### 复核证据

- `install-result.json` 与 `installed-verification-report.json`、`installed-check-result.json` 的 source identity 均为 `7d59685c7df9983615b6587737db518c0fe89465dec150540e424fd212cf2720`；安装报告绑定的 IDE 版本/commit 为 `2.5.5` / `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，patch version 为 `2.5.5.1`。安装目标与本任务授权的用户级 `resources/app` 完全一致。安装与显式 `--check` 退出码均为 0。
- 独立从实际安装目录读取 13 项目标并计算 SHA-256：13/13 同时匹配 R6 `candidate-report.json`、当前活动 manifest 的 `patchedSha256` 和安装报告的 `liveHash`。候选报告、安装前 manifest、当前 manifest 与安装报告的 13 项键集合一致；目标/备份绑定无多余或缺失项。
- 独立读取版本绑定备份目录中的 13 份原始备份并计算 SHA-256：13/13 同时匹配安装前 `pre-install-manifest.json` 与当前活动 manifest 的 `originalSha256`。候选目录的 13 项物理候选（含活动语言包）也逐项匹配冻结候选报告；安装报告的源码输入计数为 33、候选/manifest/原始备份通过计数均为 13。
- 以上安装复核不重复 R6 完整离线套件；该套件结果已在本报告 R6 候选节记录为 Node 47/47、Python 34/34，零跳过。

### 尚未验证

本 reviewer 未重启或关闭 IDE，也未操作 UI、窗口或系统通知。主控按授权后续重启测试工作区，真实界面由用户验证；通知横幅、点击行为和系统设置均不在本节证据内。P2 专用 `Trajectory Debug View` 耗时单位范围备注仍适用。
