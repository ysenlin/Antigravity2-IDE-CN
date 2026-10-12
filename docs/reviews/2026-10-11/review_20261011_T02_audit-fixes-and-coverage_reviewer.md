# T02 独立二审：审计修复与漏译补齐

日期：2026-10-11。任务：[`task_20261011_T02_audit-fixes-and-coverage.md`](../../tasks/2026-10-11/task_20261011_T02_audit-fixes-and-coverage.md)。审查实例：`audit_fixes_independent_review`。

**状态：独立二审通过，可进入 architect 安装前验收。** 产品代码、规则与测试已冻结，完整离线回归和以下独立定向、生产候选与临时事务验证均通过。审查者只读产品代码、原始样本和已安装 NLS 元数据，仅写本报告与临时测试副本；未操作真实 IDE、进程或 Git ref。

## 问题

### P1 - 活动语言包补充映射遗漏实际 NLS key 前缀（已关闭）

- 文件：`patch_core.js` 的 `ACTIVE_LANGUAGE_PACK_PATCHES`；`tests/test_patch_core.js` 的通知设置测试。
- 初审证据：实现写入 `notifyWindowOnResponseReceived` / `NotifyWindowOnTaskCompletion`；独立读取目标 IDE 的 `out/nls.keys.json`，实际 key 分别为 `chat.notifyWindowOnResponseReceived` / `task.NotifyWindowOnTaskCompletion`。活动语言包中已有 `chat.notifyWindowOnConfirmation` 也使用完整前缀。初版 fixture 只断言无前缀 key，因而不能证明 loader 会查询到译文。
- 风险与违反契约：活动中文语言包产生未被 NLS 查询的孤立 key，任务要求的两条活动说明不能生效；此为关键验收失败。
- 同类影响面：本次新增 chat/tasks 两个模块。基座 `NLS_TRANSLATIONS` 的原文映射正确。
- 关闭证据：返修后使用上述完整 key，并保持 `task.NotifyWindowOnTaskCompletion` 的大小写；测试断言完整 key 的译文，同时排除两个无前缀孤立 key。审查者独立运行通知定向测试，1/1 通过。两条译文保留未聚焦条件、毫秒和 `-1` / `0` 语义。

### P2 - 定时器任务名词典可命中继承属性（已关闭）

- 文件：三个主 bundle 规则中的 `_agZhTimerTitle`。
- 独立 VM 证据：`Schedule timer for constructor: Timer expired` 在三个模块均输出 `为 function Object() { [native code] }设置定时器：定时器已到期`；`Schedule timer for __proto__: Timer expired` 均输出 `为[object Object]设置定时器：定时器已到期`。普通 `task-82` 能保持。
- 根因与影响面：`{tests:..., ...}[n.toLowerCase()] || n` 接受继承属性，导致动态任务名丢失；三个 helper 同类。该实现先前已存在，但本轮正收紧同一 helper 的完整模板与动态参数保持边界。
- 修复边界：只接受词典自身键，未声明的任务名逐字保留；加入继承名和普通 ID 回归。
- 关闭证据：返修采用自身键判断。审查者独立执行三个生产 helper，每个模块验证 `constructor`、`__proto__`、`toString`、普通 ID、含错误码的路径、URL 和已知 `tests` 共 7 项；未知任务名逐字保持且无 native code，已知标签仍汉化。未要求改变既有标点间距。

### P2 - T01 四项反例的关闭复核

| T01 问题 | 最终实现与独立反证 | 状态 |
| --- | --- | --- |
| 缺少原始 source 被共享 target 掩盖 | `replaceExact` 只从原始 `sourceContent.includes(source)` 计算覆盖。用生产 `Sign in` / `Sign In` 两 source 同 target 的精确规则构造缺少其一与只有中文 target 两种负例，分别为 1/2、0/2，均拒绝候选且不写安装/备份；最长一次非级联、嵌套原始 source 覆盖和原始备份升级仍通过 | 已关闭 |
| 已知模型前缀吞掉未知后缀 | 仅接受已知完整说明，自身键判断；生产 helper VM 验证完整已知值、未知后缀、继承键、空值和对象引用，三模块共 36 项通过 | 已关闭 |
| 未知计时后缀被局部翻译 | 只翻译完整已知模板；生产 helper 验证三个已知格式、未知后缀/空白变化及未知任务名/路径/URL，三模块共 45 项通过 | 已关闭 |
| MCP 外部详情的路径、URL、错误码被替换 | 本地包装继续翻译，详情直接使用 `n.error`。三模块共 24 项 payload 值/引用保持断言通过，含字符串、路径、URL、对象、空值和数值 | 已关闭 |

未发现未解决的 P0/P1/P2/P3 产品问题。完整离线回归已通过；L3 真实安装仍须 architect 安装前验收。

## 冻结范围与独立证据

- 最终冻结 identity：`bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`，基于 HEAD `0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`。91 项文件哈希逐一与最终副本及工作区核对一致；44 项产品/规则/测试/验证文件形成该 identity。
- 与初次冻结 `ca024c1c63139c392c654405c174c4e0412ec3ab434ebd5046535a6ee1c7c01f` 相比，唯一变化为 `tests/test_patch_regressions.py`，最终 SHA-256 为 `20b158420c42746ab8f8e9446fbb50eef0806c7d67bc453fb138e304b3b1e84f`；产品、规则及其他测试逐文件不变。因此初次冻结的生产候选、Node 和临时事务证据仍适用。
- 审查范围为 `patch_core.js`、两项测试文件与六个既有规则分片。索引、版本/commit、marker、安装事务架构及唯一规则源保持原有契约；新增 119 条规则分别为 39/40/40，既有规则只有模型/计时/MCP 的 9 个 target 按本轮修复改变。

- 已读取根/相关目录规则、reviewer 角色、代码审查/实现验证/Git 工作流技能、T02 契约、T01 总报告与独立反证报告。仓库不存在 `.codegraph/`，使用源码调用链与可执行探针核对。
- 核心初审定向：共享 target 负例、最长单次非级联、嵌套 source 原始覆盖、二次应用幂等、既有 manifest 校验共 6/6 通过（含初版通知 fixture，不能作为正确 key 的关闭证据）。另独立运行既有原始备份翻译升级用例，1/1 通过。
- 原始样本：版本绑定备份 manifest 的 13 个文件独立 SHA-256 全部等于 `originalSha256`；备份与 product 均为 IDE 2.5.5、目标 commit。原始文件保持只读；报告不记录私人备份路径。
- HEAD 候选基线：主控提供临时运行时与候选后，审查者将 29 个运行时文件逐一与 `git show HEAD:<file>` 对比哈希；再独立重建候选，11 个候选文件均等于保存的字节哈希，3,833 条规则结果一致。
- 历史候选计数：按 `candidate.id` 取记录，用 `JSON.stringify(candidate.source)` 搜索完整双引号 literal；38 条 × 4 模块的 152 项原始/余留计数全部与清单吻合。原始完整 literal 共 137 处，HEAD 候选余留 131 处。三项容易混淆的边界如下（每个主模块相同）：

| 候选 ID | 原始完整 literal | HEAD 余留完整 literal | 解释 |
| --- | ---: | ---: | --- |
| 8 | 2 | 1 | 一处已被旧规则覆盖 |
| 12 | 1 | 1 | 单纯 substring 为 2/2，额外一处属于更长的 aria 文案，不计入这条 literal |
| 15 | 2 | 1 | 旧规则已覆盖 children，余留是 notifier 参数 |

候选 12 的相关 aria 补齐另计，不能扩大或混淆 131 个清单余留落点。

- 最终生产输出：独立使用冻结的 `buildCandidates` 对原始样本构建，11 项内部候选逐文件哈希与保存的生产候选一致；3,952/3,952 原始 source 存在。38 条 × 4 模块的 152 项完整 literal 检查，从原始 137 处、HEAD 余留 131 处降至最终余留 0。此为已核实源码 UI 落点的补齐证据，不是全 UI 覆盖率。
- 新增 119 个精确 source/target 对逐一检查：除字符串内容外代码骨架相同，所有模板插值表达式保持；相关分页 aria、会话复数提示保留 shown/total/count。生产表达式另做 24 项 VM 状态检查，覆盖会话数量 0/1/7/4096、分页条件与计数、外部详情非空值及空值本地兜底。
- 避免最长替换遮蔽旧覆盖：对 HEAD 生产输出与最终生产输出比较全部 3,833 个旧 target；扣除本轮有意改变的 9 项后，3,824 项旧 target 的出现数无下降。该检查以实际生产输出为准，不以 Python 顺序替换或 source 命中声明代替。
- 通知说明：独立只读目标 IDE 的 NLS 模块/key，将最终活动语言包译文与基座消息索引 5577/12522 核对相同，消息数组长度不变。工作台配置的默认 `true`、`60000`、minimum `-1` 保持；说明的毫秒、`-1` 不显示和 `0` 一直显示语义完整。读取活动包前后哈希相同，候选构建未创建真实备份。
- 独立干净样本集成：`node --test tests/test_live_sample_integration.js` 在冻结副本及唯一临时目录执行，1/1 通过；生产候选四个 JS bundle 语法通过，临时安装后二次 `changed=false`，11 项原始文件回滚 SHA-256 全部精确恢复。该原始样本缺少未被补丁修改的 git 扩展 manifest，故独立样本事务为 11 项；完整目标的 13 项证据见下表。

## 完整测试与真实链路证据层

| 证据 | 实际结果与来源 |
| --- | --- |
| 完整 Node | 主控冻结副本日志 `/tmp/ag-ide-T02-npm-test.log`：43 collected、41 passed、0 failed、2 Windows PowerShell 打包条件跳过；审查者读取实际日志。最终仅 Python 测试预期变化，Node 文件未变化 |
| npm 包装入口 | 整体退出 72：Node 已通过，但宿主 `python` 临时 symlink 被 macOS xcode-select 按入口名拒绝。未把 `npm test` 记为通过；按任务既定 `python3` 入口执行同一 unittest |
| 初次完整 Python | 28 项、238.109 秒，唯一失败为旧测试要求英文 `aria-label:Insert in terminal`，与清单第 23 项的中文补齐冲突；产品规则没有返修 |
| 测试预期关闭 | 三模块改为完整中文按钮条件/回调/类名/图标上下文，增加旧英文缺失断言；其他邻接契约与 `Copied!` 保持。主控 3 项定向 112.398 秒通过；审查者在实际生产输出独立做 9 项断言全部通过 |
| 最终完整 Python | 最终冻结副本使用任务声明的 `python3 -X utf8 -m unittest discover -s tests -v` 入口，28 项、329.941 秒，`OK`、exit 0；审查者读取 `/tmp/ag-ide-T02-python-final.log`，已失败的旧断言用例也通过 |
| 完整 13 项临时事务 | 主控证据 `/tmp/ag-ide-T02-complete-chain-result.json` / `.log`：旧补丁升级通过，实际改变三个 bundle/NLS/product/活动包共 6 项，语法由 core 校验；二次 `changed=false`，活动包缓存失效，13 项 revert 原始哈希全部恢复。审查者核对 identity 及实际结果，未并发操作该临时根 |
| 规则源与治理 | 规则审计 `/tmp/ag-ide-T02-final-rule-audit.json`：`ok=true`、缺失 0；主控治理检查通过；审查者最终 `git diff --check` 退出 0 |
| 真实安装前只读核验 | 主控 `/tmp/ag-ide-T02-real-preflight.json`：最终 identity，IDE 2.5.5 / commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，13 项原始/当前哈希有效，候选语法/JSON 和 product 其他字段保持。记录时目标 IDE 仍运行，尚不构成真实安装通过 |

## 结论与证据缺口

- **独立二审通过。** 四个 T01 P2、完整 NLS key 的 P1 和计时器继承键的 P2 均有关闭证据；38 条清单余留补齐，生产非级联输出及旧覆盖没有观察到回退，完整离线回归与临时事务通过。放行范围为进入 architect 安装前验收，不是宣布真实安装或完整任务已完成。
- 本报告的静态、回归与临时副本证据不替代真实安装或 UI。真实操作由主控在 architect 安装前验收后执行，安装前仍需按现有门禁处理精确目标进程并复查候选；本实例未执行真实写入、进程操作、签名、提交、推送、标签或发布。
- Windows 专属打包两项未运行；通知、低频错误和不可达工具流的真实 UI 未触发，不能宣称已观察。完整任务的真实安装/启动/可达 UI 收口由主控另记。

签署：独立 reviewer `audit_fixes_independent_review`，2026-10-11；对应最终冻结 identity `bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`。
