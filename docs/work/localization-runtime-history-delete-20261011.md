# 历史会话删除后重现：只读诊断

日期：2026-10-12（续查 2026-10-11 记录）。范围：只读检查 Antigravity IDE 2.5.5（commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`）的三个生产 bundle、T03 干净样本、T04 候选、当前真实安装和删除相关翻译规则。没有操作 UI 或会话数据；下文的真实 UI 观察由主控报告，本报告作者未执行删除。未读会话内容、未改产品或测试。

## 结论

**事实（高置信度，静态证据）**：干净样本、T04 候选和真实安装中的历史删除控制流一致。三个版本的历史卡片删除回调、乐观 summary 删除与失败恢复、`deleteCascadeTrajectory` 方法名和 `{cascadeId}` 请求字段一致；`deleteHistory`、`updateConversationAnnotations` 等协议/状态字段没有被规则翻译。汉化改动命中的是按钮、确认句和失败提示等固定 UI 文案。当前证据不支持“汉化误改命令或对象字段”这一根因。

**搜索列表是独立的删除路径**：Search all conversations picker 的垃圾桶按钮先从该 picker 的本地 summaries 副本移除当前项，再直接调用 `_lsService.lsClient.deleteCascadeTrajectory({cascadeId})`。这条路径不显示确认框；调用没有 `await` 或 `catch`，而且 LS client 是可选的，未初始化时会静默跳过 RPC。它没有走 `trajectorySummariesProvider.pushUpdate({type:"delete"})`、`agentService.deleteSummary` 或 annotations 更新。主控报告的自建临时会话在点击后立即从列表消失且活动会话仍打开，与本地乐观移除一致；重新打开/重启后的读回结果尚未提供，因此不能判断 RPC 是否成功或是否重现。

**尚未证实的 P2 风险**：Workbench 历史卡片确认回调先推送本地 `type:"delete"`，随即调用 `deleteCascadeTrajectory(cascadeId)`，没有在该回调中等待或处理其结果，然后立刻关闭确认态。summary 删除由另一个异步 thunk 执行，并且只在 `agentService.deleteSummary` 抛错时恢复本地 summary。若 trajectory 删除请求失败而 summary 删除成功，列表可能先消失、后续重新载入时又出现。代码只证明这条失败路径有可能，尚无一次对应的 RPC 失败及重现证据；Workbench 服务包装层是否另外吞并或呈现错误，仍需运行态确认。

**删除语义边界**：Workbench 历史卡片路径的确认文案明确承诺“此操作无法撤销”；Search all conversations picker 的垃圾桶路径则没有确认文案或确认态，但同样调用专用 `deleteCascadeTrajectory(cascadeId)`，并非只做归档、summary 移除或 annotations 更新。静态前端 bundle 不能证明 language_server 对 trajectory 执行物理硬删还是 tombstone，也不能证明服务端持久化和列表读取的一致性。对 Search picker 进行额外真实删除验证前需要人类明确授权限定到自建临时会话；本轮没有此授权，也没有再删除。

## 执行链与精确位置

| 位置（候选/安装行号） | 静态行为 |
| --- | --- |
| `out/vs/workbench/workbench.desktop.main.js:4821` | 历史卡片 `k5u` 点击删除先打开确认态；确认回调执行 `trajectorySummariesProvider.pushUpdate({type:"delete", cascadeId})`、调用 `deleteCascadeTrajectory(cascadeId)`，随后关闭确认态。该路径没有在组件回调中 `await` 或 `catch`。 |
| `out/vs/workbench/workbench.desktop.main.js:4347` | summary 更新分派把 `type:"delete"` 送入 `deleteCascadeThunk`；先从 Redux summary 状态移除，等待可选的 `agentService.deleteSummary({cascadeId})`，失败时恢复原 summary。 |
| `out/vs/workbench/workbench.desktop.main.js:4237` | service wrapper 构造 `deleteCascadeTrajectory(Ut($Qd,{cascadeId}))` 请求。可见 payload 字段为 `cascadeId`。 |
| `out/vs/workbench/workbench.desktop.main.js:8499` | Workbench 命令桥将 `{cascadeId}` 请求交给 `_lsService.lsClient.deleteCascadeTrajectory(...)`。 |
| `out/vs/workbench/workbench.desktop.main.js:4241` | 会话选择器返回 `deletedCascadeIds` 时，前端逐项推送本地删除并调用同一 trajectory 删除方法；这是服务端返回已删除 ID 后的另一条清理路径。 |
| `out/main.js:4079`、`out/jetskiAgent/main.js:3898` | 对话菜单删除路径清理 sidecar/活动会话状态、推送 summary 删除并 `await deleteCascadeTrajectory`；异常时记录 `CONVERSATION_DELETE_FAILED` 并显示失败提示，成功后再清理当前 pane 状态。 |
| `out/jetskiAgent/main.js:3787` | Agent service wrapper 使用 `deleteCascadeTrajectory(ht(wki,{cascadeId}))`；没有将 ID 字段翻译或传入 annotations。 |
| `out/vs/workbench/workbench.desktop.main.js:4820` 干净样本；`:4821` T04/当前安装 | `y3u` 为 Search all conversations picker 的每行生成垃圾桶 iconButton；点击直接 `o(t)`，无确认步骤。 |
| `out/vs/workbench/workbench.desktop.main.js:4995` 干净样本；`:4996` T04/当前安装 | `v7u` 先用 `e.summaries` 建立 picker 局部状态；删除 handler 用 `delete C[b]` 移除当前项，再调用 `n?.(b)`。这里没有向 summary provider 推送更新，也没有等待或处理删除结果。 |
| `out/vs/workbench/workbench.desktop.main.js:8498` 干净样本；`:8499` T04/当前安装 | `conversationPicker.showConversationPicker` 的 `createView` 把 `onDelete` 接为 `const o=this._lsService.lsClient; o&&o.deleteCascadeTrajectory(_r(Bjc,{cascadeId:s}))`。调用被丢弃，不 `await`/`catch`；若 `lsClient` 尚未就绪则不发 RPC。请求对象显式传 `{cascadeId:s}`。 |

Workbench bundle 另含 VS Code 原生 ChatSessionStore 的 `deleteSession`/文件存储路径；它不使用 Cascade 的 `deleteCascadeTrajectory(cascadeId)`，不能和本次 Antigravity 历史列表操作混为一谈。

## 干净样本、候选、安装对照

输入为干净样本 `/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T03-clean-source-0AmEDA`、T04 候选 `/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T04-candidate-kS1JQx` 与 `/var/folders/sf/fjsmkrwx16dbzlytg7j8d4z40000gn/T/ag-ide-T04-candidate-MhO0Jj`，以及 `/Applications/Antigravity IDE.app/Contents/Resources/app` 当前安装。2026-10-12 读取到的三个当前安装 bundle 哈希与两个 T04 候选逐一相同；此前 2026-10-11 报告中的 T02 安装哈希已过期。对照时专门提取删除逻辑，不以整体哈希差异推断行为。

| Bundle | 干净样本 SHA-256 | T04 候选 `kS1JQx` / `MhO0Jj` SHA-256 | 2026-10-12 当前安装 SHA-256 |
| --- | --- | --- | --- |
| `out/main.js` | `6f1a12099ac635d462bd7092357119ec1ec7516988cacb874b7e97691272b104` | `058ea8a57a3f96cd434863efd2d4500493679e26d536c103f1bfa76ba025db10` | `058ea8a57a3f96cd434863efd2d4500493679e26d536c103f1bfa76ba025db10` |
| `out/jetskiAgent/main.js` | `81b8db7396f8ea29604597906d81c820907f99952e7852d8dd55809bbc29d8cc` | `a7722f96196d9144a53b9f7e5970423fc1255caf0fe67eb722427108202223da` | `a7722f96196d9144a53b9f7e5970423fc1255caf0fe67eb722427108202223da` |
| `out/vs/workbench/workbench.desktop.main.js` | `f4bd347d94be4634d2adeec8b3ef65e4d65d7dd0d72281b0e1982fe9c71fe6a7` | `d75d5648227ef18df486ba423fff3f874e0950f7335a25a3ff23ba7f6ec52f73` | `d75d5648227ef18df486ba423fff3f874e0950f7335a25a3ff23ba7f6ec52f73` |

对照提取的 Search picker 删除行渲染函数 `y3u`、列表组件 `v7u` 和 picker host `onDelete` 回调：干净样本与 T04 候选/当前安装的行渲染及 host 回调字节完全一致；`v7u` 中唯一差异是搜索 placeholder 从 `Search all convos...` 变为 `搜索所有对话...`，替换该文案后片段 SHA-256 完全一致。`out/main.js`、`out/jetskiAgent/main.js` 和 Workbench 中此前检查的历史卡片、`deleteSummary` thunk、service wrapper、LS bridge 与菜单 await/delete 错误路径也一致。当前安装与两个 T04 候选三个 bundle 的整体哈希逐一相同。

## 规则影响检查

仓库规则通过 `patch_core.js:287-299` 的最长匹配精确字面量替换应用。删除相关命中均为独立 UI 文本。Search picker 的相关规则也只替换占位符：

- `translations/rules/workbench/00-runtime-artifacts-mixed.json#875`：`Search all convos...` → `搜索所有对话...`；组件除这个 placeholder 外，删除回调与干净样本一致。

- `translations/rules/jetski_main/03-conversation-permissions-mixed.json#75`：不可撤销确认句；`04-access-editing-mixed.json#68, #83, #84`：失败提示、按钮标签和弹窗标题。
- `translations/rules/out_main/02-app-browser-mixed.json#81`：确认句；`03-lifecycle-settings-mixed.json#95, #133`：失败提示和标题。
- `translations/rules/workbench/01-keyboard-shortcuts-mixed.json#54, #55`：删除标签；`02-review-comments-mixed.json#155`：确认句；`03-clipboard-settings-mixed.json#175, #218`：失败提示和标题。

扫描所有规则 source/target，`deleteCascadeTrajectory`、`deleteHistory`、`cascadeId`、`deleteSummary`、`updateConversationAnnotations`、`cleanupDeletedConversation` 的命中数均为 0。`deleteHistory` 在 bundle 中作为历史动作 ID/显示标签出现；删除请求实际通过 `deleteCascadeTrajectory` 发送。确认句与操作按钮的中文目标都存在于 T04 候选和真实安装，规则没有覆盖整段回调或 RPC 请求对象。

## 运行态证据与限制

仅扫描了本机日志中标记为 `20261011T203340` 的日志集合（52 个文件）。其中 `deleteCascadeTrajectory`、`deleteSummary`、`conversation_delete_failed`、`delete-conversation-error` 及 `delete`/`cascade` 同行的错误标记计数均为 0；集合中存在的泛化 trajectory-not-found 文本无法和删除请求关联，不能作为删除失败证据。没有读取或输出会话标题、ID、凭据或 payload。

主控最新反馈：在 R1 恢复后，用自建临时会话验证 Search all conversations 列表：点当前项垃圾桶后该项即时消失，活动会话仍打开，没有确认框。主控正只读检查重新打开搜索/冷重启后的列表状态；结果尚未提供。此前出现过的 LS client 未初始化/trajectory not found 不能归因于本次删除 RPC。未取得本次请求响应、重新加载列表状态或服务端读回证据；静态检查没有进入 language_server 实现。

## P0-P3 与可证伪验证

- **P0：未发现。**
- **P1：未发现。** 没有证据显示汉化改坏了删除 RPC 名称、payload 字段或状态分派。
- **P2：待运行态确认。** Search picker 路径在本地副本即时移除后，通过可选 `lsClient` 发起无 await/catch 的 trajectory 删除调用；若 LS client 未就绪而跳过 RPC，或 RPC 拒绝，后续重载可能重现条目。该控制流已存在于 T03 干净样本，T04/当前安装只改搜索 placeholder；若读回重现并关联 RPC 失败，应归为既有前端失败处理缺口，不是汉化改坏命令。Workbench 历史卡片也有单独的无 await/catch trajectory 调用，并异步删除 summary；两者不能合并为一条路径。确认 Search picker 根因需利用本次已删除的同一自建临时项观察重新打开/冷重启读回状态，并在允许的诊断渠道中确认请求成功/失败类别；不能再删其他会话。
- **P3：未发现需要当前处理的项。**

最小判据：当前自建临时项已经由主控删除，后续只读观察它在重新打开 picker / 冷重启后的状态，不再点击任何删除按钮。若条目回来，优先查本次 `lsClient` 是否存在以及 trajectory RPC 结果；client 缺失或 RPC 失败且本地先隐藏、重载后恢复，支持前端无等待/无失败处理链路；RPC 成功而服务端重新拉取仍含该项，则转查 language_server 删除语义/服务端读一致性；服务端已不含而 UI 仍显示，再查前端缓存刷新。若条目不回来，只能说明这一条临时会话的单次删除未观察到重现，不能证明所有后端路径稳定。测试输出不保留或传播任何真实会话标题/ID。

Workbench 卡片路径的确认框写明不可撤销；Search picker 垃圾桶路径没有确认框或永久性文案，却直接提交 `deleteCascadeTrajectory`，不能视为只删 summary 或 archive。前端静态证据仍不足以判定服务端物理硬删、软删或可恢复窗口。当前没有授权再做实际删除；任何后续需要新增删除动作的复现必须先得到对自建临时会话的明确确认。未运行测试套件、未实施修复，也未判断服务端硬删/软删实现。
