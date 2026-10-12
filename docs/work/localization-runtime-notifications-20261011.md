# T04 通知生产入口与触发建议

日期：2026-10-11
范围：只读追踪 Antigravity IDE 2.5.5 通知生产链路；契约测试记录见 `tests/test_runtime_flow_contracts.js`。本文不记录真实 UI 验收。

## 基线与证据边界

原始样本 `/tmp/ag-ide-T03-state.json` 指向的 clean sample 与 `/Applications/Antigravity IDE.app/Contents/Resources/app` 均报告 IDE `2.5.5`、commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`。两份 `out/vs/workbench/workbench.desktop.main.js` 中的 `Aan` 通知 helper、Agent 特殊事件通知标题/正文和 per-session ID 片段一致。以上来自只读 `product.json` 与生产 bundle 检查。

本轮没有调用 OS 自动化、发出通知、操作 IDE UI、写真实安装或结束进程。bundle 静态证据不证明系统通知权限、桌面呈现或点击后的真实 UI 行为；这些由主控按隔离工作区验证。

## 已确认的生产通知入口

| 场景 | 生产入口与固定文案 | 可达条件与触发建议 |
| --- | --- | --- |
| 会话需要用户批准 | `out/vs/workbench/workbench.desktop.main.js:6586`，`khi.notify(e,i)`。标题取 `Chat: {0}` 或 `Untitled Chat`，正文为 `需要批准才能继续。`。点击后聚焦窗口、显示对应会话并聚焦输入框。 | 在隔离会话中触发 Agent 的确认/审批卡片，并让主窗口不在前台；观察通知及点击后回到会话输入区。 |
| 收到会话回复 | 同文件 `:6792`，`yor._showOSNotification(e,i,n)`。标题取 `Chat: {0}` 或 `未命名会话`，正文为 `收到新的会话回复。`；响应错误详情会追加到正文。仅 `chat.notifyWindowOnResponseReceived` 开启、目标窗口失焦且回复文本非空时通知。点击后聚焦窗口、reveal 会话并聚焦输入框。 | 打开该设置，在隔离会话提交无副作用的短提示；切到其他应用后等待回复，再点通知。错误详情路径可观察但不应人为制造服务故障。 |
| 后台长时终端任务完成 | 同文件 `:7609`，`_handleLongRunningTaskCompletion(e,i)`。正文由 `任务“{0}”已完成，耗时 {1}。` 或 `任务已完成，耗时 {0}。` 与 `'{0} 分 {1} 秒'` / `'{0} 分'` / `'{0} 秒'` 时长组成。`task.notifyWindowOnTaskCompletion` 为 `-1` 时禁用；正值为最短运行时长；来源类型 5、终端不存在或窗口已聚焦时跳过。点击聚焦原终端。 | 将最短时长设为 0 或一个短阈值，在隔离终端运行无副作用的短命令；任务执行期间切到其他应用，观察通知并点击返回终端。 |
| Agent 特殊事件 | 同文件 `:4996`，由 `enableNotificationsForSpecialEvents` 控制；Agent 进入需用户输入与响应完成的状态转换时分别发送 `agent-input-needed-${sessionId}`、`agent-finished-responding-${sessionId}`，固定标题 `Gemini Coder`（产品/品牌专名，按约定保留原样），正文为 `需要用户输入。` / `智能体回复已完成。`。同一会话使用独立 ID；状态变化会撤销相应通知，窗口获得焦点时撤销完成通知。中文正文加保留的品牌专名符合本项文案契约，不视为漏译。 | 开启“Enable Notifications for Agent”，隔离会话中触发需用户输入及正常完成；窗口放到后台，观察两种通知及焦点返回后的撤销行为。 |
| 浏览器系统通知生成器 | 同文件 `:2801`，`hjs` / `Aan(t,e)`。先请求 `Notification.requestPermission()`；只有结果为 `granted` 才构造 `new Notification(title,{body,requireInteraction})`。标题和 detail 中反引号会按生产逻辑转成单引号。返回 click event 与 `dispose`；click 触发事件，close/dispose 清理监听，dispose 关闭实例。 | 前三种路径均调用此 helper；不用直接调用 helper 来声称真实 UI 成功。由真实会话审批、回复和终端完成链路触发后观察系统通知。 |

另有嵌入式 Interactive TSX 桥接服务的 `showNotification(e)`（bundle `:8787`）：按 `severity` 转成工作台 in-app toast；组合 `title` / `message`；用 `id` 对仍打开的通知去重，并在关闭后释放 ID；`primaryAction` 的点击回调打开传入 URL。此路径是工作台 UI toast，不是上表的系统通知 helper。工具摘要分发器对 `notifyUser` 返回 `notificationContent` 原值，其他工具摘要只翻译固定前缀并插入动态 query、路径或 URL；未知 detail 应继续原样传递。

## 文案索引与失败/取消边界

`out/nls.messages.json` 中会显示到系统通知的固定原文和索引为：`5668/5719 Chat: {0}`、`5669/5720 Untitled Chat`、`5670 New chat response.`、`5721 Approval needed to continue.`、`12378 Task "{0}" finished in {1}.`、`12379 Task finished in {0}.`、`12380 {0}m {1}s`、`12381 {0}m`、`12382 {0}s`。候选文案保留所有格式占位符。活动语言包按精确 module/key 合并并保留已有内容：`chatAccessibilityService` 的 `chatTitle` / `chat.untitledChat` / `notificationDetail`，`chatConfirmationWidget` 的同名三项，以及 `abstractTaskService` 的 `task.longRunningTaskCompletedWithLabel` / `task.longRunningTaskCompleted` / 三个 duration keys。这些 NLS 序号是数组索引，不是可从该生产 bundle 读取的模块限定 key；`patch_core.js` 的 NLS 翻译表按英文原文精确匹配。

事实：会话回复通知入口要求响应到达且文本非空；错误详情只是附加到通知正文，没有独立 failure 分支。终端通知入口处理长时任务完成，不包含单独的取消通知调用。推断：若取消没有产生非空 response-received 事件，现有会话系统通知不会触发；失败只有同时满足 response-received、非空文本、设置开启及窗口失焦时才可能通知。真实 UI 的取消、错误和恢复体验仍需主控单独验证，不能由 helper 契约代替。

## 验证记录

- 源码检查：只读比较 clean sample 与真实安装的通知 helper 和 Agent 固定通知片段，三组片段均一致；版本/commit 一致。
- 契约测试：执行 `node --check tests/test_runtime_flow_contracts.js` 和 `ANTIGRAVITY_SAMPLE_DIR='/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA' node --test tests/test_runtime_flow_contracts.js`，结果 6 tests、6 pass、0 fail、0 skipped。测试通过 clean sample 的 `buildCandidates` 验证 NLS 原文与翻译、格式占位符、活动语言包精确 module/key 合并、Agent 特殊事件的固定中文正文与 `Gemini Coder` 品牌标题保留、通知 ID/开关/撤销条件、工具摘要未知通知详情及 URL 保真；并用内存 `Notification` 替身执行生产 helper snippet，验证权限拒绝、options、路径/URL 保真、点击事件、连续调用和 dispose。该检查属于生产候选及生产 snippet 契约，不是系统通知或真实 UI 验收。
- 真实 UI、OS 权限提示及通知中心呈现：本负责人未执行，留待主控隔离会话测试。
