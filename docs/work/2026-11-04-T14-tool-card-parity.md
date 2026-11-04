# T14 常用会话卡片对齐与截图补译

日期：2026-11-04。本地适配、离线候选验证及独立审查完成；未修改真实安装、配置或会话数据，未提交或发布。

## 范围与来源

参考桌面端 `antigravity2-cn` 当日未提交工作区中的 tool-card-labels、tool-card-source-2290、tool-card-headers-2290、runtime-labels/time 与适配记录。只吸收已明确的语义和显示边界，不复制其安装器、混淆符号、官方哈希或内嵌 ZIP 布局。参考仓库只读。

IDE 输入为版本 2.6.0、commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd` 的 13 个备份原件，逐文件匹配现有 manifest 的 originalSha256 后复制到独立临时样本。HTTP 前端另从允许的 agy 原件只读解出，独立匹配仓库固定的 SHA-256 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。这属于已校验备份/完整前端样本，不是新下载官方安装包的独立认证。

开始时已有 test_hub_followup.js 及四份 JSON 的未提交改动。四份 JSON 的字节哈希保持不变，原有额度/模型退役测试保留。

## 事实、根因与反证

- 官方枚举实际为 RUNNING=2、DONE=3、WAITING=9、CANCELED=6、ERROR=7、INTERRUPTED=12。受影响的旧测试曾使用另一组代用数值；本轮同时冻结真实声明并在完整 HTTP 候选回放。
- 原规则在共享 `q_` 标题组件入口无来源地翻译 prefix、content 和 customTitle。实际组件到 `p_` 文本叶的复现中，第三方的 `Created` 被变成“已创建”；任意 `Read finished`、任务描述或消息式标题也可能被同一通用路径误改。
- 反证不是只测翻译 helper：将同名内容经完整标题/文本叶渲染，要求第三方前缀、摘要、自定义标题、富控件、title、aria-label 和回调保留。修复前失败，撤去共享组件的转换并改用可信调用方后通过。
- 时间反例 `1h unknown 2m` 原先会被局部改成混合语言；新增整串格式门禁后原句保留。`Rejected` 反例也证明必须传入真实拒绝标志，而不能仅凭同名字符串转换。

## 最终实现

- 四类 generic 工具：运行、分析、编辑、写入/创建；工具名与 metadata 必须相符，状态及 read/write/edit 标题结构经过限制，保留官方拒绝→取消→中断优先级与 taskDetails 行为。
- 命令独立末段：仅 run_command、DONE、原 Ran、无拒绝/错误、至少两段且最后为完全匹配的独立文本时，显示“· 退出代码 {原码}”。负号、前导零、首段命令及原始 renderInfo 均保持。
- 系统完成标题：仅 task_notification、纯 title、无 titlePrefix/有效 titleParts、非空任务名加精确 ` finished` 后缀时，显示“任务名 已完成”。未知事件、富标题、标题分段和名字内部的 finished 均保留。
- 两处实际存在的 Worked for 改为“已工作 {中文时长}”；复用官方 xw 的 s/m/h/d 输出，未知格式整句回退。Working/Thinking 及已探索、已运行、已编辑汇总采用首选词，保留 IDE 原有文件计数结构。
- 截图中的独立会话列表固定标题显示“会话”；悬浮卡片按 outside-of-project 项目标识显示“项目外”，同名用户项目和会话标题不变，时间值不变。

所有生产改动仍在索引声明的 00、12、13 分片。安装器、hub_loader、patch_core、外部提示词和版本/哈希门禁未改。

## 当前验证

| 检查 | 实际结果 | 证据层级 |
|---|---|---|
| 定向 Node 回归 | 初版 5 个入口 21/21；P2 返修后受影响 4 个入口 16/16，加完整 HTTP 用例 1/1，均无失败/跳过 | 冻结官方片段 + 显式完整前端 |
| 完整生产 HTTP 交付 | 812 条规则消费 826 处；零缺失、零重叠，完整经典 JS 解析通过 | 实际加载器交付的临时 HTTP 候选 |
| HTTP 候选 | 11,188,885 字节；SHA-256 `59b8064add23039e479b9f9f6abf67f6fffea5fd419184e900a9e22493165070` | 候选字节，不是真实窗口实际解析源 |
| npm test | 最终 P2 修复后退出 0：Node 收集 137，136 通过、0 失败、1 个 macOS owner probe 平台用例跳过；Python 33 通过 | 隔离资料目录；样本副本安装/幂等/精确恢复与 Windows 签名原件恢复通过 |
| rules:audit | 退出 1；Hub 无重叠；原生 out_main/jetski_main/workbench 仍有 206/265/229 对包含重叠，六模块零源码缺失 | 静态出现/重叠审计，不能据此推导 UI 漏译 |
| governance:check / git diff --check | 通过；diff 有原先混合换行文件的 Git CRLF 提示 | 源码与治理 |
| 独立审查 | 通过；初审的一项 P2 已先红后绿修复并由同一独立 reviewer 复验关闭，无剩余审查问题 | [T14 二审报告](../reviews/2026-11-04/review_20261104_T14_tool-card-parity_reviewer.md) |

验证在仓库根执行，显式设置 ANTIGRAVITY_SAMPLE_DIR、ANTIGRAVITY_HUB_SAMPLE；完整测试另使用隔离 APPDATA/LOCALAPPDATA、有效 Python、只读 agy 原件与 IDE JSONC 库。临时根中的输入记录、先红后绿日志和最终日志按 `ag260-T14-*` 留存，不将本机安装备份或运行数据加入仓库。

最终日志为 `final-full-tests.log`、`review-fix-targeted.log` 和 `review-fix-http.log`；规则源未变化的全仓静态审计记录为 `rules-audit.log`。最终完整测试再次验证上述候选字节与哈希。治理检查及 diff 检查在最终代码、审查报告上通过。

## 两侧差异与未测范围

- 桌面端 2.29.0 有三处耗时，本 IDE 固定前端只有两处；不添加不存在的桌面入口。IDE 汇总已有计数函数，只补首选词，不引入桌面的通用名词/时间工厂。
- 桌面端有 Electron/ASAR/内嵌 ZIP 和 DOM 兼容回退；IDE 本路径通过固定来源的 HTTP 精确替换交付，共享标题原生渲染。IDE 规则中没有这一套 DOM 回退，因此无需复制桌面 skip 标记或 MutationObserver。
- 桌面备用 helper 压缩测算已读取，仅作为后续分析参考。其 368 字节不是 IDE 的通用空间限制；本轮未实施裁剪，也未改动桌面兼容回退。
- IDE task_notification 的字段组合由官方消费入口和参考端已确认形态共同验证，未对 IDE 历史 RPC/数据库重新采样；合成输入回放不能冒称该事件的 IDE 实机验收。
- 未执行真实 IDE 安装、进程操作、冷启动、历史会话窗口或悬浮实机验收；未测新任务全过程、系统通知实际触发、性能和 macOS。未改写历史数据，也未验证新生成摘要的持久化语言。
- 未整批复制桌面的 97 条通用补词，不声称两个客户端的所有 UI 已一致。当前原生审计问题继续阻止把本轮结果宣称为全仓审计通过或正式可发布。
