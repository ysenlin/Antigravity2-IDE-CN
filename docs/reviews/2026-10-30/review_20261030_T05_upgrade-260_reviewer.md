# T05 - 2.6.0 独立审查与返修记录

> 日期：2026-10-30
> 审查对象：基线 `25b9a3c58b139d5192289c4f2d1c67ebb13b9a6d` 上的 T01–T05 未提交交付
> 当前结论：通过。原交付发现的 2 项 P1、4 项 P2 及 1 项 P3 均已关闭；T01–T05 在源码与离线范围 completed，T06 仍等待明确授权
> 证据层级：静态、冻结源码、干净样本、独立离线测试；无真实安装/UI 或发布

## 原交付独立验证

- 当前源码/规则/测试与作者快照清单对应项一致；作者后续只改过 T05 文档和证据报告。
- 干净样本 17 文件哈希全部匹配；原快照 117 项哈希匹配，连清单自身实际为 118 文件。
- 独立 `npm test`：Node 49 passed、0 failed、0 skipped，62.208 秒；Python 33 tests、OK，133.672 秒；整体退出 0。临时隔离 APPDATA/LOCALAPPDATA，明确指定干净样本，未写真实安装。
- 原交付实际规则数：1038 / 1063 / 1191 / 2 / 18，共 3312；规则审计零未命中，治理检查与 diff 空白检查通过。
- 作者终态 3098 规则与冻结源码不符，不作为最终证据；T04 历史统计不能替代终态。

## 发现与修复契约

### R1 / P1 - 工件审阅策略的译文引用旧枚举

涉及 out_main/05、jetski_main/05、workbench/00 的 `resolveOptionToString`。新样本实际策略值使用 qh/Lu/m_，译文仍比较 B0/Fh/D_；这些新版本符号已不是对应策略枚举。真实 TURBO 选项可能显示“请求审查”，与实际自动继续行为相反。

返修要求：依据各模块真实 options 的 value 与 source resolver 同步精确 target；扫描同类被迁移 resolver。用新样本的实际选项执行译后函数，验证 TURBO 与 ALWAYS 显示及值不变、未知输入行为保持。不得只检查中文字符串存在。

### R2 / P2 - 必做安全说明被统一延期

候选中 275 项实际为 deferred，covered=0；不能写为“已有覆盖/延期”。其中含自主模式不再请求新权限、终端允许列表策略、项目数据可能被组织记录、整工作区 Undo 等安全与必做界面说明。通用“低频非核心”理由不足以满足 T04 契约。

返修要求：回查真实渲染上下文，补齐本批必做界面与安全说明；候选逐项对应模块、上下文、规则或具体排除/延期理由。语义不明/第三方 schema 不翻译。新旧同类标签和模板需一并核查，不限于报告样例。

### R3 / P1 - 作者冻结快照不能独立运行

原快照缺 `patch_cli.js`、四个安装/恢复入口和 `.gitattributes`。快照内 `tests/test_patch_core.js` 的 CLI 定向测试已复现 MODULE_NOT_FOUND、1 fail、退出 1。哈希全部正确只能证明文件未变，不能证明依赖完整。

返修要求：保留原快照，新建唯一完整源码快照，纳入所有运行/测试依赖及入口；重建哈希，在新快照内独立运行最终标准命令。

### R4 / P2 - 显式错误样本被 skip 掩盖

两组 Node 样本测试及 Python 回归仍会对显式无效路径、缺文件或污染样本 skip。已复现不存在样本路径时 Node 0 pass、0 fail、2 skipped、退出 0。

返修要求：未配置样本可明确 skip；一旦显式指定，缺文件、错误身份或污染必须失败。保留无配置与合法样本正向，验证错误配置不能成功退出。

### R5 / P2 - 动态载荷与通知动作缺少有效运行回归

Python MCP 错误回归被缩减为通用中文标题存在性检查，另一保护仍筛选已消失的 `View MCP settings`；第五模块按钮文案与动作比较也缺直接运行回归。

返修要求：使用当前样本的真实 seam，验证未知字符串、错误 detail、对象/空值的官方处理、URL/路径不被破坏；通知的各按钮及取消分支执行保持，不能只断言规则包含中文。

### R6 / P2 - 权限动作映射被误判为下线而删除

旧版七项 read_file/write_file/read_url/execute_url/command/unsandboxed/mcp 动作映射在新样本仍存在，别名变为 aNa/Oja/RYd，并新增 escalate_admin。原交付 out_main/jetski 对 read_file 等输出中英混合问句，workbench 连问句 wrapper 也未迁移。独立内存执行确认；custom+verbatim 负向仍保持原文。

返修要求：恢复三个实际映射及 wrapper 后继，覆盖新增 UAC、一次允许及永久规则；未知类型/第三方理由按官方语义保留。与 R1 同批核对，不扩大为业务行为补丁。

### R7 / P3 - Tab 功能名误译为编辑器标签页

`patch_core.js` 的三项 NLS 与三项活动语言包 target 把 Tab Settings 译成“标签页设置”。原样本 NLS 索引 5005–5008 进入 `status.antigravity.quickSettings`，命令为 `workbench.action.showAntigravityStatusBarSettings`。已保留功能名 Tab，改为“Antigravity Tab 设置 / Tab 设置 / 打开 Antigravity Tab 设置”；source、key、占位符及行为不变。主控核对六处文字差异，随最终完整测试验证。

## 本轮安排与所有权

用户要求独立审查并安排剩余收尾，本轮仅安排原任务范围内的本地返修和非破坏性验证，不进入 T06。

- 规则独立审查：`upgrade_rules_review`，scene=code_complex，Sol xhigh。难点是压缩符号绑定、插值及后继语义交互；独立上下文，主控核证。
- 测试/证据独立审查：`upgrade_evidence_review`，scene=code_moderate，Sol medium；独立上下文，主控核证，已返回。
- 待返修代码由另一个 coder 实例负责，reviewer 不直接改 P1 产品行为。共享文件单一写入者，未做项不转为通过。
- 规则返修：`upgrade_rules_repair`，scene=code_moderate，Sol medium，新实例；只写三个主 bundle 规则、必要索引和候选 JSON。既定契约下的精确修复，不改核心算法。主控独立复核。
- 测试返修：`upgrade_tests_repair`，scene=code_moderate，Sol medium，新实例；只写四个现有测试文件，修显式样本门禁及枚举/MCP/通知动作回归。主控独立复核，最终整批验证只在汇合后执行。
- 同一规则 coder 另获授权仅修正 `patch_core.js` 的 R7 六处 target；无其他 writer。两名原独立 reviewer 分别复审规则与测试，主控负责冻结、标准验证和整批 architect 判断。

## 返修复审结果

| 问题 | 实际修复与复核 | 当前状态 |
|---|---|---|
| R1 / P1 | 保留官方 options.find().label，仅翻译回退；真实枚举、数组及 resolver 三模块执行，2/1 分别显示“始终运行/始终询问”，未知值仍走原回退语义 | 独立复审接受 |
| R2 / P2 | 补齐安全说明和本批必做邻域；逐项回填来源、偏移、规则与排除依据；纠正 Payload UI 误排除及 Fix with Agent 相邻规则重叠 | 独立复审接受 |
| R3 / P1 | 新建含 CLI、四包装入口、所有运行/测试依赖的完整快照；在其中运行标准测试，前后哈希一致；保留原不完整快照 | 独立执行通过 |
| R4 / P2 | 三组显式样本入口先校验文件、版本/commit、marker，错误配置失败；无配置才可见跳过 | 独立复审接受 |
| R5 / P2 | MCP 真实 mapper、guard、join、fallback 与 raw 对照；六类通知的按钮、取消、参数均从 raw/candidate 提取执行 | 独立复审接受 |
| R6 / P2 | 三模块八项权限动作、一次/永久规则、未知类型和 custom/verbatim 保持 | 独立复审接受 |
| R7 / P3 | 六处 Tab 固定译文纠正，source/key/结构不变 | 主控文字复核接受 |

独立规则 reviewer 核对候选的 1,278 份证据、1,698 个原样本偏移及 1,086 个规则引用，零不一致。原八项安全说明的 24 个模块位置均已覆盖。测试 reviewer 只读核验实际源码提取与断言，未把 coder 的定向测试当作独立执行；主控在最终快照中重跑标准命令。

### R2 重叠反证与止损范围

第一返修快照虽通过 53 项 Node 和 33 项 Python，仍残留 `Fix with Agent` 可见按钮。根因是 aria 规则末尾与按钮规则开头共享 `onClick` 字符区间，单次最长替换消费了前者后，后者不会生效；raw 命中 1 次不等于生产输出已译。

三处按钮规则已改为从不重叠的 `icon:` 起点匹配，变量和控制逻辑不变。新增回归读取真实 production candidate，覆盖四个指定反例及相邻控制参数；同一新增测试在旧不可变快照上失败（4 个断言），在修复源码上通过。独立 reviewer 另核验 12 组最终生产输出，英文残留均为 0。

有界扫描本轮候选引用规则的 1,209 个原始 occurrence：1,186 次直接消费，17 次由更长规则包含同一译文，另 6 次为“暂无说明/暂无描述”的等义覆盖；未发现其他实质重叠漏译。没有因此扩展为新一轮无界 UI 审计。

## 最终源码身份与独立验证

- 环境：Windows，Node `v24.14.0`、Python `3.13.14`、npm `11.9.0`。
- HEAD 仍为 `25b9a3c58b139d5192289c4f2d1c67ebb13b9a6d`，所有改动未提交；HEAD 不单独代表本候选。
- 证据根：`%TEMP%/ag260-independent-review-69bce28a064c4ffcb99d6c40d45c9dca/`。
- 最终测试快照：证据根下 `reviewed-source/`，125 个清单项，另有 `SHA256SUMS.txt`，实际 126 文件。清单 SHA-256：`ee42ced85226b9151c0786eac3a9df3b52f8583f308d3a2da8f1753b6f6e33c9`。
- 快照包括 `patch_cli.js`、`patch_core.js`、loader、package、规则/扩展资产、四测试、治理/审计脚本、`.gitattributes` 和四个安装/恢复入口；不含 `.git`、依赖目录或真实安装。
- 干净样本按 T01 唯一定位，17 文件在冻结前及测试后全部校验一致；其 SHA256SUMS 文件 SHA-256 为 `e84aa97867ed704d6661be0295b5e748a47ba12262b77524bf7446990d53b624`。
- 标准命令全部在 `reviewed-source/` 执行，显式设置 `ANTIGRAVITY_SAMPLE_DIR`、`PYTHONDONTWRITEBYTECODE=1`、`PYTHONUTF8=1`；APPDATA/LOCALAPPDATA 指向证据根下的 `accepted-guard-app/`、`accepted-guard-local/`。候选、备份、语言包与缓存测试沿用独立临时根，原样本只读。

| 命令 | 退出码 | 结果 | 日志 |
|---|---|---|---|
| `npm test` | 0 | Node 53 passed、0 failed、0 skipped，71.456 秒；Python 33 tests、OK，174.450 秒，无跳过记录 | `accepted-npm-test.log` / `.exit` |
| `npm run rules:audit -- --sample-dir "$env:ANTIGRAVITY_SAMPLE_DIR"` | 0 | 4154 条规则，五模块 zero_matches 均为 0；无重复 source | `accepted-rules-audit.log` / `.exit` |
| `npm run governance:check` | 0 | 20 个关键路径及污染检查通过 | `accepted-governance.log` / `.exit` |
| `git diff --check`（原工作区） | 0 | 空白检查通过；新增 12 个 Markdown/JSON 文件另查尾随空白与 JSON 解析 | 工作区命令输出 |

工具没有提供单独的 warnings 计数。规则多命中是已报告的源码出现次数，分别为 239 / 240 / 278 / 0 / 0，不是重复 source 或 UI 覆盖率。最终测试日志 SHA-256：`fd98a408ba9b50bd1cb1a1d20fd5ccc73531cd424cc908b70caec1415838b679`；原始退出码与哈希核验保存在证据根的 `accepted-verification.json`。

旧 `final-source/` 与 `final-*` 日志是第一返修证据，因后来发现重叠问题，不能替代上述最终快照。快照包含收口前的任务状态；验证完成后仅在工作区更新任务状态和本报告，不修改已测快照。

## 最终范围与剩余阶段

最终规则数为 out_main=1317、jetski_main=1343、workbench=1474、antigravity_extension=2、agy_vscode_extension=18，合计 4154。候选共 472（原 376 加相邻 96），translated=358、covered=16、excluded=98、deferred=0。零延期仅指这份有界清单；排除项保留上下文与理由，不代表全 UI 已译或全产品覆盖率。

主控以 architect 身份接受 T01–T05 的源码与离线交付：独立规则/测试复审无未解决 P0/P1，最终标准命令全部退出 0，125 项快照及 17 项原样本哈希复核一致，生产源码/测试与工作区无漂移。仅任务状态和证据报告在验证后收口更新，全部实现保持冻结。

T06 保持 blocked，阻塞仅为尚无真实安装及进程/恢复操作的明确授权。下一阶段按 T06 重验唯一目标、版本/commit、进程、候选、marker 和版本绑定备份，再在授权范围做安装、启动、逐界面观察及恢复；本结论不自动授权这些动作。Git 提交、推送、标签与发布不属于本批。

## 未做与风险

真实安装、IDE 启停、UI/macOS 实机、Git 提交/推送/发布均未执行。当前证据限静态、单元、干净 Windows 样本和临时事务；真实界面、IDE 自带运行时及平台兼容性仍由 T06 或另行平台验收确认。
