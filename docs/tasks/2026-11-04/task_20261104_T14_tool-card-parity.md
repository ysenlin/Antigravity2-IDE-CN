# T14 - 常用会话卡片译词对齐与会话悬浮补译

> 角色：coder
> 负责人：Hub 前端显示
> 需要技能：task-writing、implementation-verification、defect-investigation、git-workflow、agents-route、native-delegation、ponytail；独立审查使用 code-review-checklist
> 状态：completed（本地适配与离线候选范围）
> 风险等级：L2
> 审查策略：完成关键验证后，由独立上下文 reviewer 审查

## 目标

在 IDE 当前受支持的 HTTP 前端中对齐桌面端已验证的常用工具、耗时、过程汇总与任务完成译词，补齐截图中的会话列表和悬浮提示，同时保留动态载荷。

## 背景

桌面端 2.29.0 的未提交工作区提供译词与组件入口参考，不能直接复制其混淆符号、安装器或压缩预算。IDE 仍以有序 JSON 分片为唯一规则源。当前源码身份为 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`，官方枚举为 RUNNING=2、DONE=3、WAITING=9、CANCELED=6、ERROR=7、INTERRUPTED=12。

工作区原有 5 个未提交文件必须保留；其中 test_hub_followup.js 的额度/模型退役用例属于原有改动。桌面参考仓库只读。

## 允许修改

- `translations/rules/agy_hub_web/00-navigation-display.json`（子代理独占）
- `translations/rules/agy_hub_web/12-task-execution-git-tools.json`
- `translations/rules/agy_hub_web/13-context-menus-cards-dialogs.json`
- `tests/test_hub_tool_cards.js`、`tests/hub_tool_card_contract.js`、`tests/fixtures/hub-tool-cards-260.txt`
- `tests/test_hub_conversation_labels.js`（子代理独占）
- `tests/test_hub_followup.js`、`tests/test_hub_reply_labels.js`、`tests/test_hub_integration.js`
- `tests/hub_activity_contract.js`、`tests/hub_overview_activity_contract.js`
- `package.json`（只注册新增测试）
- 本任务文件、`docs/work/2026-11-04-T14-tool-card-parity.md`、对应独立审查记录

## 禁止修改

- 桌面参考仓库、真实 IDE/agy 安装、用户配置与历史数据库
- 安装器、进程/备份/校验机制、版本绑定、提示词补丁与发布入口
- 与本任务无关的已有改动；不提交、推送、创建标签或发布

## 实现清单

1. [x] 基于 IDE 官方完整前端固化失败回归，覆盖真实数字枚举及最终显示叶。
2. [x] 仅在可信工具/通知字段转换显示，保留拒绝、取消、中断优先级与自定义标题；对齐耗时和过程汇总。
3. [x] 补齐会话列表/悬浮固定标签，保护同名项目、会话标题、回调与时间值。
4. [x] 完成定向、完整离线、完整 HTTP 候选与隔离安装/精确恢复验证，并独立审查。

## 验收标准

- 常用工具在 React 创建前得到中文；未知工具、未知状态、同名用户载荷、富标题和自定义工具名原样保留。
- 退出状态只在已确认的 run_command、DONE、原 Ran、至少两段标题且独立末段完全匹配时转换，负号和前导零不变。
- 完成后缀只对 task_notification 的纯 title、无前缀/标题分段形态转换；不全局替换 finished。
- 原始对象、协议字段、命令/路径/摘要/错误正文及 title/aria 属性保持不变。
- 精确规则在官方样本中全部消费、不重叠；缺失/歧义拒绝。完整候选语法有效，原有安装/恢复机制不变。
- 分别报告源码/fixture、备份校验样本、HTTP 候选、临时候选、真实安装和真实 UI 的证据；不得从测试数量推导全 UI 一致。

## 验证命令

```powershell
node --test tests/test_hub_tool_cards.js tests/test_hub_conversation_labels.js tests/test_hub_followup.js tests/test_hub_reply_labels.js tests/test_hub_integration.js
npm test
npm run rules:audit -- --sample-dir "$env:ANTIGRAVITY_SAMPLE_DIR"
npm run governance:check
git diff --check
```

## 验证契约

- 命令执行目录：仓库根。
- 前置条件：显式 ANTIGRAVITY_SAMPLE_DIR、ANTIGRAVITY_HUB_SAMPLE 和可用 Python；样本原件逐项校验备份 manifest，HTTP 字节独立匹配现有固定 SHA-256。
- 是否会修改运行态数据：否；安装/恢复测试仅使用独立临时副本，APPDATA/LOCALAPPDATA 隔离。
- 安全隔离方式：独立临时根、原件只读；不得结束进程、启动日常 IDE 或写入其安装。
- 成功判据：定向与离线回归通过，Hub 全量无缺失/重叠且语法有效；原生全仓审计的既有遮蔽问题单列，不放宽门禁。
- 失败时任务状态：blocked；连续两轮返修不收敛时复核根因和范围。

## 派工记录

- `conversation_labels / local_fix`：new，`gpt-6.1-terra / medium`；截图对应的两个固定显示字段与已有样本，适合局部修复。子代理独占 00 分片及其专用测试；主控独占集成注册与其余文件。review_mode=independent_context，reviewer 候选 `gpt-6.1-sol / medium`，在集成后检查未知载荷与真实变换。
- 主控负责其余适配、整合与证据；独立审查派出前补登记实际选档和范围。
- `tool_card_parity_review / code_moderate`：new，`gpt-6.1-sol / medium`；既有精确替换契约下的有界组件显示变更，重点检查真实数字状态、未知载荷、最后标题分段及完整候选。review_mode=independent_context，独立于两个实现上下文，不冒称跨模型审查；只写对应审查报告。
- 同一 reviewer 的 P2 定向复验：reuse，previous_model/current_model=`gpt-6.1-sol`、previous_effort/current_effort=`medium`；仅未知状态携带真实拒绝标志的边界发生变化，保留独立上下文能直接核对旧反例与新门禁。review_mode=independent_context，不重做无关审查。

## 当前证据

初版定向 21/21；独立审查提出的 P2 已修复，最终受影响定向 16/16，加生产 HTTP 1/1，均无跳过。最终完整 `npm test` 退出 0：Node 137 项中 136 通过、1 个 macOS owner probe 平台用例跳过，Python 33 通过；包含样本副本安装、幂等与精确恢复。Hub 812 条规则消费 826 处，零缺失/重叠。全仓 `rules:audit` 仍因既有三个原生模块的 206/265/229 对重叠退出 1；未放宽门禁。治理及 diff 检查通过。

详细来源、命令、候选字节、两侧差异及未测范围见 [T14 验证记录](../../work/2026-11-04-T14-tool-card-parity.md)。

[独立审查报告](../../reviews/2026-11-04/review_20261104_T14_tool-card-parity_reviewer.md)：最终复验通过，旧 P2 关闭，无剩余审查问题。真实安装/UI、macOS、性能及 Git 发布未执行，不包含在本地交付结论中。

## 收口要求

关键验证后申请独立审查；P0/P1 阻塞，P2/P3 快速修复或记录。报告必须列出两侧差异与未测范围，不替代真实 IDE UI 验收。

## 风险

共享标题组件上的通用翻译可能误改第三方或用户字段；测试须走可信调用方至最终文本叶，而不能只检查第一层 props。IDE 与桌面版本、HTTP/ZIP 交付和宿主完整性边界不同；本轮不迁移架构。
