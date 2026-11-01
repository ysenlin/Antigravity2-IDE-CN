# T08 Settings 加载失败独立调查

## 范围与结论

- 场景：`code_moderate`；执行模型/档位：GPT-6.1 Sol / medium。选择理由：已知入口的有界异步加载诊断；审查方式：主控独立对照原始源码、实测和真实 UI 收口。
- 本阶段只读调查及本报告编辑；未操作桌面、启停 IDE、修改实现或写入真实安装。共享工作区其他变动不属于本报告。
- **结论**：生产 owner 校验有显著冷启动延迟，足以跨过原版 watchdog 的错误显示门槛；但不能据此确认持续失败根因。原版 watchdog 允许超时后的晚到消息恢复。

## 事实

1. `hub_loader.js` 的重定向前与静态交付各执行一次 `validate()`；每次两次 owner 校验，并读取校验二进制、获取源文、消费翻译规则。首次完整交付共四次 owner 校验、两次二进制及源文处理。`jobs` 仅合并仍在进行的重定向前任务。
2. 原版干净样本 `extensions/agy/vscode/extension.js` 的 `kq`：400ms 首次检查，每次间隔 700ms；1800ms（attempt 3）重设 iframe.src，3900ms（attempt 6）显示错误。
3. `showError()` 不设置 `isExplicitError`。超时后来自当前 iframe 且 source 正确的消息仍可 `markConnected()`、隐藏错误并显示 iframe。host 的 `onConnectTimeout` 只记录遥测，不重建页面或停止后端。显式 `showError/recovering` 才将 iframe 清空并阻止晚消息，其来源是后端恢复状态处理。
4. 原版父 webview CSP 允许 HTTP/HTTPS frame；父级 script-src 不直接约束 HTTP 子文档的外部脚本。主控只读原生 HTTP 对照：`/settings` 返回 200，HTML CSP 仅有 frame-ancestors、无 script-src；`/main.js` 返回 200、11147908 字节，约 91ms。此项为主控实测转交，非本调查独立请求。
5. 原版实际前端可作为 classic script 解析；无 `import.meta`、`document.currentScript`、静态 import/export。唯一 `import(` 子串位于错误文案中，不是动态导入。重定向 classic script 的 URL 本身不改变 iframe 的文档 origin 或 window.location。
6. 主控 exact PowerShell owner 探针四次耗时 3187 / 3029 / 2915 / 3089ms；212941464 字节二进制读取及 SHA512 约 347ms。记录位于临时 T08 `load-latency.json`；本调查已读取核对。四次 owner 合计 12220ms，尚未包含其他处理。
7. 主控完整受控复现 `full-delivery-timing.json`：生产 factory 不变，冻结旧批次 245 条规则；读取真实后端无凭据静态资源，owner adapter 只将 Node 的 PID/exe 改为实际 IDE root PID/exe，product adapter 指向实际安装。重定向前耗时 7889ms，静态交付完成耗时 15215ms，返回 200、11147331 字节；四次 PowerShell 耗时 3357 / 3634 / 3449 / 2974ms。这证明一次成功交付也会跨过错误显示门槛，不证明截图持续失败。

## 已执行验证与反证

- 临时 `ag260-settings-watchdog-independent-7421.cjs` 抽取实际原版 `kq`，以最小 DOM 和确定性定时器运行：3900ms 超时后，5000ms 合法连接消息可恢复；显式 showError 后相同消息不能恢复。断言全部通过。该反证排除“跨过 3900ms 本身必然永久卡死”，不模拟浏览器网络取消。
- 设置干净样本后运行 `node --test tests/test_hub_integration.js`：3 collected、3 passed、0 failed、0 skipped。覆盖实际主进程 handler 抽取、完整规则消费、HTTP 输出和 classic script 语法；owner 与二进制使用合成 adapter，不是浏览器执行证据。
- 只读过滤现有日志未找到足以确立当前 CSP、脚本异常或重定向失败的记录；日志观测不足，不能将未命中当作排除证据。

## 推断、待证假设与最小修复契约

- **推断**：慢 owner 探针是已证性能缺陷及强促成因素；错误页出现与持续失败必须分开解释。
- **待证**：重定向后静态 503、导航取消、后端显式错误/恢复或握手缺失是否阻止晚到恢复。当前证据不能确定其中任何一项。
- 保留精确 IDE、二进制、源文、规则消费及 listener ancestry 校验；不能以 PID 或单纯 TTL 缓存替代身份校验。
- 处理翻译交付超预算时的原生前端恢复路径，尤其当前重定向后的静态 503 已无法通过原回调回退；不能只提高 timeout 或隐藏外层错误。
- 最小回归应包含：超时后晚消息恢复、attempt 3 重载与进行中任务、交付前后 owner 改变、慢/失败静态交付的原生恢复，以及 Settings/sidebar 并发回调恰好一次。
- 可行的最小方向是缩短仍保持同一安全契约的 Windows owner 探针，或将重处理移出首屏临界路径并提供及时原生回退；不可删除必要的交付时身份复核。应先用真实网络 trace 定位持续失败，再选实现。原生页面没有 script-src 的对照削弱“页面 CSP 必然拒绝 127.0.0.2 脚本”的猜测；仍须观察实际重定向请求，不能据此替代浏览器执行证据。

## 待收口

真实桌面被另一会话占用，本阶段未做 GUI 验证。需主控锁定最终实现后，关联网络状态、脚本错误、握手及显式后端控制消息时间线，验证 Settings 与侧栏的真实恢复。本文不构成修复完成、独立验收通过或发布许可。
