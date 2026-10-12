# 2026-10-11 IDE 汉化深度审计与相邻项目迁移评估

## 结论

当前 IDE 汉化已经覆盖主要设置、会话状态、工具摘要、权限与部分错误外壳；隔壁项目的主要增益是补齐稳定界面文案、收紧动态模板边界、完善通知通道和过程验收。建议延续当前四模块精确替换架构。

这次是只读调查与报告交付。主控和三个独立子任务分别负责样本/基线、相邻能力对照、当前动态界面、验证契约反证。没有修改生产规则、补丁实现、真实 IDE 或语言服务，没有安装、启动/停止进程、清缓存、打包、提交、推送或发布。

发现四项 P2 边界问题：模型说明前缀匹配丢失未知后缀、定时器未知格式部分翻译、相同译文掩盖缺失原文、MCP detail 中代码/路径/URL 子串被改写。另有两条活动中文 NLS 通知设置说明未译。未发现本次证据足以确认的 P0/P1。当前版本的既有规则全部命中，不等于整个产品或动态 UI 全覆盖。

## 当前证据与版本绑定

| 对象 | 当前证据 |
| --- | --- |
| 本仓库 | `dev`，HEAD `0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`；开始时工作区干净 |
| 对照仓库 | `antigravity2-cn`，HEAD `da44c8df401fb4f8dd8a82c15f110d2fe5f31a28`；开始时工作区干净；package 声明 2.22.0 |
| 目标 IDE | 实际 `product.ideVersion=2.5.5`，commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`；VS Code 基座 `version=1.107.0` 不能误当 IDE 版本 |
| 干净样本 | 本机版本绑定的原始备份，13 个文件 SHA-256 全部等于 manifest 的 `originalSha256`，JS 无汉化 marker，product 版本/commit 一致；不是本轮重新下载的官方包 |
| 本机补丁状态 | 四个 bundle 都有 `2.5.5.1` marker；四个当前生产规则候选与真实安装逐字节一致，NLS 候选也一致；因此 marker 相同却内容落后的可能性已作反证 |
| 代码图 | 两仓没有 `.codegraph/`，当前无 CodeGraph 工具；通过源码调用链、精确扫描和可执行反例检查 |

### 既有规则审计

| 模块 | 声明规则 | 原文出现次数 | 零命中 | 多命中规则 |
| --- | ---: | ---: | ---: | ---: |
| out_main | 1,186 | 1,554 | 0 | 218 |
| jetski_main | 1,254 | 1,681 | 0 | 259 |
| workbench | 1,391 | 1,893 | 0 | 303 |
| antigravity_extension | 2 | 2 | 0 | 0 |
| 合计 | 3,833 | 5,130 | 0 | 780 |

这是“每条已声明 source 至少出现一次”的源码证据。多命中只是报告项；它不证明每条仅出现一次，也不表示 UI 覆盖率。当前审计入口与候选生成是两个不同的门禁，前者直接查原文，后者有下文的相同 target 反例。

### 相邻词典全量交叉扫描

使用隔壁当前 `loadDictionary()` 的有效规范化词典，对四个干净 bundle 及当前生产 `buildCandidates()` 输出搜索完整单双引号字面量：

- 有效词典键 2,908 个；1,390 个在干净源码中找到完整字面量。
- 其中 624 个在当前候选里不再保留原英文完整字面量，766 个仍有残留；另外 1,518 个未在干净源码中精确匹配。
- 这些数字是词典键与源码字面量的交集，不是 766 个 UI 漏译。残留包含内部枚举、日志、条件比较、映射键、NLS fallback 和受功能开关控制的界面；未命中也可能是版本差异或动态拼接。
- `Other (write your answer)` 等英文仍用于精确比较，但输出分支已经中文，已排除这类假阳性。已有 NLS 翻译的英文 fallback、工具/命令 ID 和路径也不能按残留直接迁移。

人工精选的 38 条源码级迁移候选见 [可读清单](localization-direct-candidates-20261011.md)与[候选 JSON](localization-direct-candidates-20261011.json)。19 条属于固定 literal，19 条需要保留状态/通知/错误/校验 seam；两类都可借用译文，但具体 source pair 均须按当前模块构造。清单保留目标模块、原文/余留次数、精确上下文及隔壁词典来源，真实 UI 均标为未测。

## 可迁移内容与适配边界

| 分类 | 内容 | 处理方式 |
| --- | --- | --- |
| 可以直接复用译文 | 完整稳定 UI 文案，如 `Creating terminal...`、`Loading worktrees...`、`Share Conversation`、`Conversation History` 等；当前 JSX/tooltip 源码位置仍有英文 | 借用中文文案，按各模块实际 source 建精确 pair，核对原文出现次数和目标语境；词典加载器及整表不迁入 |
| 可以复用验收场景 | 思考→工具运行→等待→完成，权限拒绝/重试/取消，已知→未知→恢复，路径/命令/服务名/空白保持；连续通知与 API 参数保持 | 将输入、期望和反例落到当前 helper 或 render seam；隔壁 DOM/API fixture 需要适配后才是本项目的证据 |
| 动态数量、计时、活动 | 隔壁 `lib/runtime-labels.js`、`lib/renderer/dynamic-*` 的完整模板识别、单复数和整句回退 | 保留本项目编译后长上下文，补窄范围动态映射；优先改已有 helper，不增加第二套全局字典/观察器 |
| 复合错误/MCP | 隔壁 `lib/composite-errors.js` 的固定外壳与未知 detail 保持原则 | 当前 MCP 外壳已有汉化，服务器状态 detail 有六项全局片段替换风险；适配时保留服务名、协议/错误码、URL、调用参数及未知 detail |
| 浏览器/原生通知 | 隔壁 D06/D07 的标题/正文一致性、连续调用、options、权限、实例/事件/点击保持 | 追踪 IDE 当前实际通知调用入口，分别适配和验收；设置说明被汉化不代表通知正文已验收 |
| 运行时漏译闭环 | 默认关闭、本地限量、敏感内容过滤、来源分类、partial/missing 与版本基线 | 先借分类和人工验收方法；采集器是新增运行时/隐私功能，需要独立设计与验证，不能作为词条移植顺带加入 |
| 语言服务标题/角色 | 隔壁标题跟随用户语言、中文用简体、Role 仅改显示名称的提示词策略 | 当前二进制存在两个相同英文模板，值得独立评估；修改涉及新文件面、备份、等长替换、哈希和签名，属于 L3 |
| 不适合迁入当前交付 | 隔壁 ASAR 解包/重包、preload DOM 遍历、Electron API 包装、EXE 完整性和平台安装/重签生命周期 | 保留本项目 `index → shards → rules_loader → patch_core → patch_cli` 与已有安装事务；这些属于不同产品交付拓扑 |

### 当前已有能力，避免重复建设

- `Thinking for`、`Thought for`、`Worked for`、后台进程数量、搜索结果数、文件查看/编辑状态、运行命令、发送输入/终止请求等已有源码 seam。
- `Used MCP tool: ${server}/${tool}`、搜索查询、路径、URL、子智能体名称等稳定外壳已有汉化，动态参数保留。示例见 `translations/rules/out_main/00-runtime-actions-mixed.json:18-108` 与 `jetski_main/00-runtime-status-mixed.json:35-36`。
- 当前 MCP toast 的 `MCP error: ${detail}` wrapper 和工具名/服务名占位符已有翻译；服务器状态行保留 `n.spec.serverName`，但对 `n.error` 做六项全局 `replaceAll`，具体风险见 P2-04。`tests/test_patch_regressions.py:560-572` 仅证明 target 中仍有该字段、特定词串不在 source，不能证明原始 detail 内容不变。
- 问卷英文选项条件比较保留原文，显示“推荐/其他/未提供答案”等分支已有中文；不能因原文仍在代码中重复添加全局规则。
- `Compacting` 已按文字节点汉化并保留独立动画。会话/工作区恢复的两条扩展行为规则维持原范围，本次没有借迁移之名扩展行为。

## 已复现的问题

### P2-01：模型说明前缀匹配会丢弃未知服务端文字

位置：`translations/rules/out_main/03-lifecycle-settings-mixed.json:36`、`jetski_main/04-access-editing-mixed.json:80`、`workbench/03-clipboard-settings-mixed.json:308`。

实际从三份生产 target 中提取 `_agZhModelText` 并在 Node VM 执行：

```text
输入：Within each group, models share a weekly limit. New service wording: supports 3 tiers.
输出：固定的现存中文配额说明；New service wording... 完全消失。
反证：A new model description  stays  unchanged. 可按原空白完整回退。
```

根因是 `startsWith` 命中后直接返回固定整段中文，并非通用 unknown fallback 故障。该路径处理响应的 description，同版本服务端说明变化也可能触发；反例证明信息丢失，但本次没有抓取实际云端响应或证明当前用户已经遭遇。固定输出还包含 5 小时额度说明，不能以共用前缀判定任意后续政策均相同。

修复契约：仅对完整已知说明或可完全解析的模板翻译；未知追加句整体回退或完整保留。测试要执行生产 helper，覆盖完整已知句、新增后缀、新模型/额度文字、连续空白；现有测试 `test_dynamic_account_text_uses_current_render_seams_once` 主要检查函数/词条存在，未证明这个边界。

### P2-02：未知 Timed 模板会部分翻译

位置：三个主模块各首片的第 1 条 `_agZhTimerTitle` 规则，`out_main/00-runtime-actions-mixed.json:4` 为代表。

```text
Timed 2 seconds → 已计时 2 秒
Timed 2 seconds while checking widgets → 已计时 2 秒 while checking widgets
Timed novel future state → 已计时 novel future state
New unrelated status  remains. → 原文完整保留
```

根因是宽泛 `Timed + 任意内容` 分支未要求整个时长/句型完全认可。此反例没有丢失 payload，也没有本版本真实运行输出该未知句的证据；属于混排和未知格式边界。合法 task ID、名称应保持原样，不应把技术标识中的英文也当漏译。

修复契约：已知计时模板完整解析后翻译，未知长句整句回退；保留现有任务名/ID 正向用例。隔壁 `time.js` 和 `dynamic-boundaries` 的“整段可解析才输出”原则可以借鉴。

### P2-03：相同 target 可能使缺失 source 被误报为命中

位置：`patch_core.js:253-275`；独立最小复验与完整脚本见 [独立反证报告](../reviews/2026-10-11/review_20261011_T01_localization-depth_reviewer.md)。

取两条真实生产规则 `children:"Sign in"`、`children:"Sign In"`，二者 target 均为 `children:"登录"`；临时 bundle 只含第一条 source。`buildCandidates` 实际仍返回 `ok:true, matched:2, total:2, missing:[]`。另一规则刚生成的 target 被当成缺失规则已完成的证据。

同类影响面：重复 target 组数 out_main 16、jetski_main 17、workbench 20。当前干净样本的 3,833 条 source 直接审计全部有命中，因此不把该反例表述为当前漏译或版本门禁被绕过；它会削弱规则漂移时的报告可靠性。Python 辅助替换器也接受 `target in output`，难以独立拦住同类问题。

修复契约：分别报告 source 的真实命中与已验证的幂等状态；其他规则产生同一 target 不能代替本规则。增加同 target/仅一个 source 的失败回归，保留首次应用、重跑、最长优先、干净样本和精确回滚验证。

### P2-04：MCP 错误 detail 的片段替换会改写诊断代码、路径和 URL

位置：`translations/rules/out_main/03-lifecycle-settings-mixed.json:168`、`jetski_main/04-access-editing-mixed.json:208`、`workbench/03-clipboard-settings-mixed.json:484`。

动态审计发现 `n.error` 被直接执行六项 `replaceAll`。主控随后从三个生产 target 提取实际表达式，在 Node VM 执行，结果一致：

```text
输入：CONFIGURATION_ERROR: inspect /tmp/CONFIGURATION_ERROR/config.json; https://example.invalid/CONFIGURATION_ERROR
输出：配置错误: inspect /tmp/配置错误/config.json; https://example.invalid/配置错误

输入：Unknown detail: Connection refused label is inside /tmp/Connection refused.log
输出：Unknown detail: 连接被拒绝 label is inside /tmp/连接被拒绝.log

反证：Unknown detail  with  preserved  spaces → 原文与空白保持。
```

根因是对整个未经格式约束的动态 detail 作子串替换，无法区分固定错误标签与技术参数中的相同字节。服务器名仍不变；不含六个触发串的未知 detail 在探针中保持原样。这是合成输入上的生产表达式行为证据，未触发实际 MCP 或 UI，也不声称当前用户已经遇到诊断损坏。

修复契约：仅翻译受控本地 wrapper 或完整认可的错误结构，原始错误码和未知 detail、参数、路径、URL 原样保持；如需要中文代码解释，应同时保留原码。加入已知短错误、未知嵌入代码/URL/路径、连续空白、调用方法和三个实际入口的回归。现有测试只检查 source/target 文本，未验证返回的 detail。

## 通知与活动 NLS 专项

已覆盖的开关、通知系统设置入口、权限与工具参数/输出标签可保留。IDE 的通用 `Notification` 路径动态接收标题和 `detail`，没有证据支持对任意正文进行全局翻译；应该逐个核对产品生成的固定调用模板。

候选清单已经确认 `User cancelled agent execution.`、`Agent execution failed.` 位于会话状态通知调用参数，译文可直接参考隔壁，触发条件和调用方法须保留。浏览器/原生 OS 通知标题、正文、连续事件、options、权限 API、实例/点击行为仍需分别验证。

复核活动中文语言包后，105 条选定的通知相关 NLS 文案中 103 条已译，两条仍与英文原文完全相同。基座 fallback 文件里残留的 69 条通知相关英文不能直接算成漏译；语言包已有对应译文。两条未译说明是高置信度的源码/活动资源缺口，真实设置 UI 未操作：

| NLS 索引及实际 module/key | 完整原文 | 建议译文 |
| --- | --- | --- |
| 5577；`vs/workbench/contrib/chat/browser/chat.contribution` / `chat.notifyWindowOnResponseReceived` | Controls whether a chat session should present the user with an OS notification when a response is received while the window is not in focus. This includes a window badge as well as notification toast. | 控制窗口未聚焦时，会话收到回复是否向用户显示操作系统通知。包括窗口徽标和通知横幅。 |
| 12522；`vs/workbench/contrib/tasks/browser/task.contribution` / `task.NotifyWindowOnTaskCompletion` | Controls the minimum task runtime in milliseconds before showing an OS notification when the task finishes while the window is not in focus. Set to -1 to disable notifications. Set to 0 to always show notifications. This includes a window badge as well as notification toast. | 控制窗口未聚焦时，任务完成后显示操作系统通知所需的最短任务运行时间（毫秒）。设为 -1 禁用通知；设为 0 始终显示通知。包括窗口徽标和通知横幅。 |

原始 workbench 的第一处为 `[Qo.NotifyWindowOnResponseReceived]:{type:"boolean",default:!0,description:p(5577,null)}`；第二处为 `"task.notifyWindowOnTaskCompletion":{type:"integer",markdownDescription:p(12522,null),default:6e4,minimum:-1}`。主控从当前 `out/nls.keys.json` 复核了 module/key；数值索引只是这版证据，不适合作为全局替换锚点。沿用 `patch_core.js` 的 NLS/活动语言包映射，保留单位、未聚焦条件、`-1`/`0` 和默认值。

P3 观察项：`jetski_main/00-runtime-status-mixed.json:807-808` 对已知事件类型有中文，对未知 `eventType` 用下划线分词生成人类化英文标题。未证明 2.5.5 已产生未覆盖值；保留原始 ID，后续按真实事件值补映射，不把未来兼容性假设列成当前 UI 漏译。

## 语言服务的只读证据

实际只读检查 IDE 2.5.5 的 macOS arm64 `language_server`：131,368,464 字节，SHA-256 `9dea4758b661f2ec210aa5ec389ec15a1d75b8e827cbc91ed635b7003eb33548`。这不是本轮官方下载或新二进制备份/回滚证据。

| 隔壁完整模板 | 当前英文命中 | 当前汉化命中 |
| --- | ---: | ---: |
| 普通会话标题提示词 | 1 | 0 |
| 含附件会话标题提示词 | 0 | 0 |
| 子智能体 Role 描述 | 1 | 0 |
| 通用 toolSummary 描述 | 0 | 0 |
| 命令 toolSummary 描述 | 0 | 0 |

标题生成器同族前缀只找到 1 处，Role 字段 1 处，隔壁命令摘要的 runtime 字段 0 处。前两项可以借鉴提示词意图；后三项必须重新找 IDE 的生成来源。英文提示词不证明输出必然英文，真实新会话标题/角色 UI 尚未触发。当前补丁仅管理四个 JS bundle，新建二进制补丁面不可与静态词条批次混合实施。

## 验证记录

| 实际命令/检查 | 当前结果 | 证据层级 |
| --- | --- | --- |
| 13 个原始备份文件 SHA-256、marker 与 product | 全部匹配 | 本地版本绑定干净备份 |
| `node scripts/audit_patch_rules.js --sample-dir <已核定样本> --json` | 3,833 条有命中；0 零命中，780 条多命中规则 | 原始源码静态 |
| 显式样本的 `npm test` Node 阶段 | 40 collected / 38 passed / 0 failed / 2 skipped | 单元与干净样本临时集成；两项跳过为 Windows PowerShell 打包 |
| 同一次 `npm test` 最终状态 | exit 127：宿主无 `python` 命令 | 标准入口环境限制，不能记 npm test 整体通过 |
| `ANTIGRAVITY_SAMPLE_DIR=<已核定样本> PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 -m unittest discover -s tests -v` | 24 tests，OK，324.371 秒，无跳过 | 与 npm 同一 Python 回归集，包含样本/临时候选语法与幂等 |
| `node --check patch_core.js / patch_cli.js / rules_loader.js`（分别运行） | 通过 | 补丁源码语法 |
| `npm run governance:check` | 20 个关键路径与路由通过 | 静态治理 |
| 隔壁 8 个动态/通知/审计领域套件 | 78 passed / 0 failed / 0 skipped | 生成脚本和合成 DOM/API/ASAR fixture |
| 主控另行运行隔壁 dynamic-acceptance、dynamic-boundaries、renderer-safety、native-dialogs-216 四套 | 52 passed / 0 failed / 0 skipped | 与前述部分重叠，不相加为 130 个独立测试 |
| 三模块生产 helper/MCP detail 表达式 VM 反例、同 target 临时 bundle、loader 外链反例 | 四类边界问题复现；外链被 loader 拒绝 | 安全临时/函数行为反证 |
| 活动中文 NLS 105 条通知相关文案；`out/nls.keys.json` 索引映射复核 | 103 条已有中文，2 条原样英文；module/key 已定位 | 活动资源/源码检查，UI 未测 |
| 四候选 bundle 与真实安装、NLS hash | 一致 | 只读安装内容；不是本轮 UI/安装事务验收 |

干净样本集成实际完成临时副本补丁应用、四 bundle 语法、第二次无变化和原始哈希精确回滚。未写真实 IDE，也未借用旧测试结果声称通过。

## 建议实施顺序与待验收

1. 先处理模型说明未知后缀、MCP detail 技术内容保真和相同 target 命中报告，增加最小生产规则回归；这是 L2 行为修复，需独立 reviewer。
2. 按精选清单分小批次迁入稳定译文，优先常见加载、会话/工具提示；每模块确认命中数，避免为开发/内部功能优先增加大量规则。纯补词按 L1，含行为 seam 按最高风险处理。
3. 收紧 timer 等动态模板，借鉴隔壁完整解析/整句回退测试；补已知→未知→恢复与参数不变的实际 helper 用例。
4. 分别核查 IDE 原生、浏览器和进程间通知的真实生成入口与 UI；中文语言包/设置文案不能替代通知标题、正文、事件和点击验收。源码级残留先记录，不泛化为全部通知未汉化。
5. 将语言服务标题/Role 单列为 L3 研究和候选任务，先解决原始二进制、平台、唯一模板、备份、等长、哈希与重签契约，再决定实施；未命中的三个模板不照搬。

待验收：实际新会话/子智能体、瞬时状态序列、工具交互/失败重试、操作系统通知横幅和点击、远程/WSL/开发开关功能、Windows 实机与包装打包、本轮云端公告/模型说明、二进制修改与回滚。它们均未在本轮操作验证；只读安装状态和源码通过不能替代这些结论。

本轮新增的仓库内容仅为审计报告和候选证据，不改现行架构或治理契约，不把审计建议记录成已实现能力。
