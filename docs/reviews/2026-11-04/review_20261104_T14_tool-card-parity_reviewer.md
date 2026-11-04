# T14 独立代码审查

日期：2026-11-04。结论：**通过；旧 P2 已修复并独立复验关闭，未发现 P0/P1 或剩余问题。**

## 范围与方法

- 场景 `code_moderate`；实际执行 `gpt-6.1-sol / medium`，独立于主控及截图实现上下文。审查方法 `independent_context`，不称跨模型审查；未递归委派。
- 对照任务文件、原始派工需求、实际工作区 diff、冻结片段及固定 SHA-256 完整 HTTP 源码，审查 00/12/13 三个 Hub 分片、注册项和关联测试。读取 reviewer、code-review-checklist、implementation-verification、git-workflow 与 ponytail 规则。
- `.codegraph/` 不存在，使用源码片段及调用链静态检查。仅写本报告；既有四份 JSON 和额度/退役补测未修改。

## 主要判断

- 通用 `q_` 转换已移除，可信 generic 调用方完成前缀转换。新契约回放实际 `t_b → q_ → p_` 文本叶，并检查原始 metadata/renderInfo 不变、第三方同名内容、自定义工具名、富控件属性和回调保留。
- 官方数字枚举与完整样本一致；拒绝、取消、中断及 taskDetails 的官方优先级保留。四类工具仅在名称与 metadata 相符且已知状态/对应标题结构满足时转换常规前缀。
- 退出末段转换调用方限制为 run_command、DONE、无拒绝/错误；helper 进一步限制原 Ran、至少两段、独立末段 text 和完整正则，保持命令正文、负号及前导零。
- task_notification 后缀限定纯 title、无前缀/分段、非空名字加精确 ` finished`；名字内部、未知事件、大小写变体及 badge 属性保留。
- 两处 Worked for 使用官方 xw 输出，格式未识别时整句回退；共享 xw 本体未改。过程汇总和已有计数结构保持。
- 会话固定标题只命中 standalone 字段；项目外悬浮字段通过官方项目身份 hook `pS` 判断，同名用户项目与会话标题、回调及时间值保留。
- 规则仍来自现有索引分片，未改安装器、加载器、patch_core、版本/哈希门禁或桌面仓库。

## 问题

### 已关闭 P2 - 未知状态携带拒绝标志时未整项回退

- 文件：`translations/rules/agy_hub_web/12-task-execution-git-tools.json:476`。
- 初审证据：独立提取返修前候选的 `_agZhHubGenericPrefix` 执行 `('run_command', {toolCall:{name:'run_command'}}, 99, 'Rejected', {}, 'Ran', true)` 得到 `已拒绝`；同为 99、无拒绝标志的 Ran 保持原文。原因是拒绝分支先于状态门禁。
- 与“未知状态原样”绝对表述存在一个窄边界差异。该路径仍须有真实拒绝标志，显示语义正确，不修改协议、控制流或用户载荷；当前官方枚举没有 99，故不作为 P0/P1 阻塞。
- 主控确认严格回退后，在 helper 入口增加数字类型及官方枚举成员校验。最终测试经四类工具的实际 `t_b` 覆盖 99、字符串 DONE、null 与真实拒绝标志，均保留官方计算的 Rejected；PENDING、GENERATING、WAITING、ERROR 的真实拒绝仍显示已拒绝，原取消/中断拒绝优先级用例继续通过。
- 已读取 `unknown-status-red.log`，确认新增反例在修复前以“已拒绝 !== Rejected”失败。独立复验最终源码与完整 HTTP 候选通过，本项关闭。reviewer 未代改产品或测试。

## 独立验证

执行目录为仓库根；显式设置 `ANTIGRAVITY_HUB_SAMPLE`、`ANTIGRAVITY_SAMPLE_DIR` 指向主控提供的已校验临时样本。样本身份由测试重新匹配固定 SHA-256 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。

| 命令 | 实际结果 | 证据层级 |
|---|---|---|
| `node --test tests/test_hub_tool_cards.js tests/test_hub_conversation_labels.js tests/test_hub_followup.js tests/test_hub_reply_labels.js` | 退出 0；16 收集、16 通过、0 失败、0 跳过 | 冻结源码/完整官方前端样本、最终文本叶；包含截图测试最终 `replaceExact` 版本 |
| `node --test --test-name-pattern "real HTTP frontend consumes" tests/test_hub_integration.js` | 退出 0；1 收集、1 通过、0 失败、0 跳过 | 生产加载器实际交付的临时 HTTP 候选及完整经典 JS 解析 |
| `git diff --check` | 退出 0；仅已有混合换行文件的 Git CRLF 提示 | 工作区 diff |
| 未知状态拒绝反证 | 99/Rejected/true → 已拒绝；99/Ran/false → Ran | 初审候选 helper 执行，支持上述旧 P2；关闭证据见下节 |

首次 HTTP 候选为 11,188,816 字节，SHA-256 为 `8a0fc736d5ef84eaba9d061a8448a740861690bbd4aa3e1d933aee511ecc8da4`。首次定向测试确认 812 条规则消费 826 处、无缺失/重叠；生产 HTTP 用例执行四工具及最终文本叶契约。

## P2 最终定向复验

复用派工：`code_moderate / gpt-6.1-sol / medium / independent_context`，仅复验同一未知状态边界及完整候选，不重做其余已健康范围。

| 命令 | 实际结果 |
|---|---|
| `node --test tests/test_hub_tool_cards.js` | 退出 0；1 收集、1 通过、0 失败、0 跳过；包含四工具未知状态及已知拒绝优先级 |
| `node --test --test-name-pattern "real HTTP frontend consumes" tests/test_hub_integration.js` | 退出 0；1 收集、1 通过、0 失败、0 跳过；最终完整候选语法及文本叶契约通过 |

最终独立 HTTP 交付候选为 **11,188,885 字节**，812 条规则，SHA-256 为 `59b8064add23039e479b9f9f6abf67f6fffea5fd419184e900a9e22493165070`，与主控最终标识一致。入口门禁直接使用真实官方数字枚举，不引入另一份状态表；未发现本次修复的新回归。

## 证据限制与未执行项

- 本审查未重跑完整 npm、签名、安装/恢复和全仓规则审计；这些由主控日志提供，不计作 reviewer 独立通过。全仓原生审计既有重叠问题不因 Hub 通过而解除。
- 未执行真实 IDE 写入、进程操作、冷启动、历史窗口、悬浮实机验收、实际通知触发、macOS 或性能验证；不声称全 UI 覆盖、真实安装通过或可发布。
- 未提交、推送或发布，未修改产品、测试及任务状态。
