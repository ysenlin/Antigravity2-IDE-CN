# T08 加载耗时与安全差异独立审查

## 结论与范围

**组合候选已通过源码及离线独立复核，当前未发现 P0/P1。** 首轮 loader-only 的 P1 导航问题已在组合源码中修复，当前结论见文末“组合返修复核”。真实 UI、安装、恢复、签名及 L3 最终接受仍由主控完成，本报告不代表这些层级已经通过。

- 场景 `code_complex`，主控声明模型/档位 Sol xhigh；理由为 Windows listener/祖先身份与创建时间精度、双阶段并行校验、iframe 导航取消及超时生命周期互相影响。由独立于 coder 的实例执行只读审查，不递归委派。
- 对比基线为 T08 `reviewed-source` 的旧工厂；范围仅 `hub_loader.js`、`tests/test_hub_loader.js` 及最小调用链。未修改产品代码，唯一仓库写入为本报告；临时独立探针位于 `%TEMP%/ag260-t08-review-latency-8f6c.cjs`。
- coder 冻结快照位于 `%TEMP%/ag260-owner-probe-69e0f411cdf6/final-source`。当前工作文件与快照一致：`hub_loader.js` SHA-256 `06f7dcf29ad6af8b9b646d31e2a9abe291f1db067462444be84813ac242f86e1`；`tests/test_hub_loader.js` SHA-256 `ebeb3782989d5f6cc9b524eb22f724a7c59f41b32635d9318b76af61dbeac3e5`。

## 问题

### 首轮 P1 - 预校验先完成时，1800ms 导航会重新开始整条交付链（组合源码已修复）

- 文件：`hub_loader.js:200`、`hub_loader.js:220`；干净样本 `extensions/agy/vscode/extension.js` 的实际 `kq` watchdog。
- 证据：`jobs` 在 `target()` 完成、产生重定向 URL 后即删除；它只合并预校验，不能合并正在进行的静态交付。原版 `kq` 在 1800ms 的第三次检查无条件重设 `iframe.src`。若预校验早于 1800ms、完整交付晚于 1800ms，新导航会取消旧静态请求并触发新的预校验和静态校验。
- 独立最小复现：将实际自包含 factory 放入新 VM，保留生产双阶段逻辑，使用确定性 OS/网络适配器。预校验在 1350ms 完成，1800ms 取消静态请求后重开，最终交付在 4500ms、累计 8 次 owner 查询；无重载时同一操作预算为 2700ms。该反例证明“1800ms 时预校验仍在途”的合并测试不能覆盖预校验已经完成的 warm 路径。
- 实测交叉证据：已读取 coder 的 `reload-final-results.json`。准确取消/重开场景 cold 为 3436ms，两个 warm 为 4704/4657ms，warm 均未合并且各 8 次 owner 查询；普通交付为 3273/2722/2708ms。这些性能数据由 coder 运行，不冒充 reviewer 的真实 UI 观察。
- 违反契约与风险：正常交付虽明显变快，仍存在可重复跨过原版 3900ms 错误显示门槛的入口。安全门禁通过、HTTP 200 或最终晚到恢复均不能证明用户所报加载错误已修复。Settings 与侧栏共享该 watcher/加载器，均在影响面内。
- 修复边界：保留每阶段 fresh binary/source hash、两次 owner 校验、原版 3900ms 错误判定、手动重试及晚到恢复。主控提出仅在 hub loader 启用的候选中精确移除第三次检查的盲目导航，属于可接受的最小方向；尚未在本报告审查或接受其实现。通用翻译分片和 native-only 候选不应因此变化。
- 验收方式：从实际 `kq` 抽取运行，验证 3 秒合法连接不被导航打断、3900ms 无连接仍报错、晚到合法消息可恢复、手动重试和显式 `showError` / `recovering` / `serverChanged` 保留；同时覆盖 pin 拒绝后原请求继续 native 的路径，再由主控完成两个真实入口的重复打开与恢复。

## 已通过的安全差异检查

- 固定 SystemRoot 下执行 netstat；统计目标端口的全部 TCP LISTENING 行后，只接受唯一 `127.0.0.1`。独立运行生产 PowerShell 解析和身份门禁，仅替换 OS 查询：有效 IPv4 行旁并列 IPv6、其他 IP、非数字 PID、额外字段或缺 PID 均拒绝；netstat 非零退出同样拒绝。预审发现的并列坏 PID 行漏计已在冻结前修复并重测。
- WMI 点查仍要求后端精确路径、每级 IDE 可执行路径、当前 IDE root PID、最多 8 级、无祖先循环及父创建时间不晚于子进程。实际 PowerShell 进程的 CIM 与 WMI DMTF 转换所得 UTC ticks 完全相同；独立合成门禁验证微秒精度、时区等价、较晚父进程与循环拒绝。
- 二进制和源码读取均在第一次 owner 成功后开始，两支全部成功才执行最后 owner 校验及交付。独立反例覆盖任一支先拒绝、另一支晚完成、dispose、超时及静态请求在途销毁：无晚到重定向、无静态内容泄漏、回调恰好一次、无未处理 Promise rejection。
- 缓存仅复用已匹配 fresh source SHA-256 和相同规则/计数键的纯文本候选；每次阶段仍读校验 fresh binary 和 source，并执行 owner 前后检查。规则变更、计数变更、source 漂移、binary 漂移与 owner 变化均有负向保护；dispose 清缓存，迟到 source 不再重填缓存。
- `patch_core.js` 仍以 `createHubLoader.toString()` 嵌入工厂。独立探针实际在新 VM 中执行工厂及其生成的 PowerShell，而非只检查源码字样。无凭据 source GET、12MB 限制、禁止重定向、独立回环静态端点及原请求安全拒绝链保持。

## 本次实际验证

| 命令/探针 | 结果与证据层级 |
|---|---|
| `node --test tests/test_hub_loader.js`（冻结版本） | exit 0；20 tests、20 passed、0 failed、0 skipped；单元/本机 PowerShell 解析契约 |
| 显式 `ANTIGRAVITY_SAMPLE_DIR=%TEMP%/ag260-T07-da6325cea9/t08/clean-sample` 后 `node --test tests/test_hub_integration.js` | exit 0；3 tests、3 passed、0 failed、0 skipped；实际主进程 handler 与真实 HTTP 原文/classic-script 输出，owner/binary 使用 fixture |
| `node %TEMP%/ag260-t08-review-latency-8f6c.cjs`（冻结 SHA） | exit 0；独立 VM 身份/并行/1800ms/超时/dispose 反例全部断言通过，另成功复现 4500ms/8-owner 的静态阶段重载问题 |
| 真实当前 PowerShell 进程 CIM/WMI 只读比较 | UTC ticks 相等，保留 DMTF 微秒；未操作目标 IDE |

## 首轮剩余风险与未执行项

P1 导航耦合尚待组合修复。取消盲重载的方案需明确区分：pin 拒绝仍是 `cancel:false` 继续原生资源；真正首次导航失败则保留 3900ms 错误与用户手动重试。无需为这一区分新增 main-to-webview 状态通信，但必须测试和披露少一次自动导航的取舍。

未操作桌面、启停 IDE、写真实安装或重跑完整 npm。真实 UI、安装/恢复、签名及 L3 architect 最终接受由主控承担；本报告不授权提交、推送或发布。

## 组合返修复核（当前结论）

**通过源码及离线独立复核；无当前 P0/P1。** 主控已报告隔离真实 UI 中 loader-only 仍在 4.562 秒显示错误。本 reviewer 只核对该截图存在及文件元数据，没有读取账户内容，也未将主控观察表述为独立 UI 验收。随后主控实现组合修复，本轮仅复核其已冻结的源码与测试。

- 复用路由仍为 `code_complex` / Sol xhigh：条件化 watcher 行为补丁、native 回退、跨平台及包兼容边界与生命周期互相影响。审查方法为独立差异检查、实际 `kq` VM 与候选差分反证；未修改产品代码。
- 新冻结文件：`patch_core.js` SHA-256 `21c5192a577b40470a9dfd0883327dcd22dfc4e7beb83b1fb1c03c36d3fb1b9f`；`tests/test_hub_integration.js` SHA-256 `a04097370564770fa322c88cf878f583d2a18b25279acd52ca0149dfdcbfe5f6`。loader 及其单测保持前述冻结 SHA。
- 相对先前 reviewed-source，产品差异仅新增 `preserveHubNavigation`、Windows hub 候选调用及导出。helper 要求当前 marker 和唯一精确三行片段，支持 LF/CRLF，只移除 attempt 3 的盲目 `iframe.src` 重设；未知或重复片段拒绝候选。未更改计时常量、错误显示、手动重试、晚到消息校验及显式后端恢复分支。
- 条件边界成立：仅索引启用 `agy_hub_web` 且目标 platform 为 `win32` 时处理 watcher；darwin watcher 不变。实际干净样本的 Windows/darwin 候选差值恰为该 helper 输出；候选生成未写入 profile 或备份。索引禁止空分片，因此“空 hub 数组被误视为启用”的假设已由新旧相同拒绝结果排除。
- native-only 兼容反证：独立临时探针复用现有 `test_patch_core.js` 的原五模块 fixture，与旧 reviewed-source 核心逐一比较全部 `files` 和 `externalFiles`，结果完全相同。该 fixture 的 watcher 没有目标三行片段而当前候选仍成功，也排除了意外调用 helper。
- 独立 VM 补充反例验证：LF/CRLF 只发生精确目标变化；再次处理已处理文本拒绝；两次手动重试后只保留新的 3900ms deadline，旧 timer 不重复报错；3800ms 显式 `showError` 取消 watchdog，普通 iframe 消息不能清错；显式 `recover` 后仍保留 3900ms 门槛；错误 `data.source` 拒绝，合法晚到消息恢复且重复消息只上报一次 connected。
- 失败降级已区分：独立实际 loader 的规则锚点缺失反例返回 `cancel:false`，原生资源路径仍继续；同一已修改 watcher 可在 3 秒接收原生连接且不触发盲导航或超时。此项为合成组合契约，不冒充真实浏览器 native 资源读取。

本轮实际命令与结果：

| 命令/探针 | 结果与证据层级 |
|---|---|
| 显式相同 clean sample 后 `node --test tests/test_hub_integration.js` | exit 0；5 tests、5 passed、0 failed、0 skipped；包含生产候选 Windows/darwin 差分及实际 watcher VM |
| `node %TEMP%/ag260-t08-combo-review-d3f1.cjs` | exit 0；原五模块候选与旧核心全部输出逐字相同；独立 LF/CRLF、重复 retry、显式恢复、错误消息源及 pin 拒绝回落反例通过 |

剩余取舍：启用 Windows hub 的候选整体少一次 1800ms 自动导航，包括运行时 pin 拒绝后继续 native 的情况。真正首次导航失败仍在原 3900ms 显示错误，用户可手动重试；没有为此新增跨进程状态信号。该取舍与根因相符，现有恢复机制保留。

未操作真实 UI、IDE 或真实安装，未独立重跑完整 npm；真实两个入口的重复打开、性能、恢复、签名与 L3 最终接受仍待主控，本轮只解除源码及离线层面的 P1 阻塞。
