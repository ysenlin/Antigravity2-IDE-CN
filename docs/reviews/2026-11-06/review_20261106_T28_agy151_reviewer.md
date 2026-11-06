# T28 agy 1.5.1 独立代码审查

## 结论

**1.5.1 代码适配范围通过；当前无未解决的 P0/P1。** 首轮发现的协议键误译与候选摘要不同步均已修复，权限遥测字段误译也已一并修复。冻结后的官方 macOS 临时 CLI 日志已核对通过，可交主控作 L3 最终验收。此结论不代表本机 1.5.0 英文交付故障已修复，不代表真实安装、真实 UI 或 Windows 原生签名/GUI 通过；T28 整体仍为 `in_progress`。

审查基线为 `HEAD=5cc5099` 加本轮未提交改动。reviewer 仅新增本报告，没有修改产品代码、真实 IDE、active、共享 agy、用户配置或进程，也没有提交、推送或发布。

最终代码快照：

| 项目 | 最终值 |
|---|---|
| 规则模块 | `agy_hub_web_151`，17 个索引分片，835 条规则 |
| 原文 SHA-256 | `aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706` |
| 规则 SHA-256 | `46db2e8d902d8b19883c0d07f05a1857a6ba84559f60856738a074b316cb2af7` |
| 缓存 SHA-256 | `545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389` |
| 缓存长度 | 11,681,747 bytes |

## 已修问题

### P1 - 将后端结果键 Skipped 当作文案翻译

- 初始位置：`translations/rules/agy_hub_web_151/12-task-execution-git-tools.json` 首条规则 target。
- 证据：官方源码的 `Ica` 解析器中，`a=f=>c?.data?.[f]...` 是结果数据访问器；候选将 `a("Skipped")` 改成 `a("已跳过")`。独立 VM 执行实际原文与生产编译候选：`result.data={Skipped:"true"}, args={}` 时，原文 `skipped=true`，候选为 `false`；`args.Skipped="true"` 的另一输入通道仍为 `true`，确认是单侧协议字段破坏。
- 违反契约：协议字段与动态 payload 必须原样保留。旧词典中存在同条目不能证明新版本迁移正确。
- 修复：从新 1.5.1 模块移除整条非 UI 规则；未修改旧版本词典。
- 验收：新增实际解析器回归覆盖两个输入通道、字符串/布尔数据、false/缺失/中文伪键、其他协议字段及直接对象分支。完整生产候选还断言整个 `Ica` 函数与官方原文逐字节相同。最终独立验证通过。

### P1 - 规则与受管 profile 摘要未同步

- 初始位置：`managed_agy_profiles.js` 的新 frontend tuple 与 `darwin-arm64-1.5.1` tuple。
- 证据：前端规则曾更新到 `cc2e1753…` / `aa41667f…`，profile 仍指向前一份 `b5b6bbc8…` / `309178b9…`。`prepareGeneration` 会按 `rules-identity` 拒绝该组合；此前临时 CLI 日志不能覆盖变更后的规则。
- 修复：本轮返修后两处 tuple 统一为上表最终摘要。
- 验收：reviewer 使用官方原文和生产 `compileHubSource` 重新计算规则及缓存摘要，与 frontend tuple、macOS raw profile 均一致。旧 6 个 frontend tuple、9 个 managed profile 对象逐一与 HEAD 比较，全部保持不变。

### P2 - 权限回调误译纯遥测参数

- 位置：`agy_hub_web_151/03-permissions-projects.json` 中六处 `onItemChange:oa(...)`。
- 证据：`oa → qa=w7a → logEvent("SETTING_CHANGED", …)` 将参数写入 `extra.setting/tab/field`，没有 UI 显示消费者。原候选翻译了这些稳定字段。
- 修复：六处回调参数全部恢复官方英文；可见 label/description 保持中文。
- 验收：新增 added/removed 行为回归；reviewer 另比较完整生产候选与原文的六组参数，完全一致。

## 独立验证

使用证据目录中的显式官方 darwin arm64 / Windows amd64 raw、严格提取的 1.5.1 前端及原 1.5.0 干净前端；未执行 Windows EXE。

| 检查 | 实际结果 |
|---|---|
| `node --test tests/test_hub_151.js tests/test_hub_macos150.js tests/test_native_rule_audit.js`，显式设置两平台 raw、新旧前端样本环境变量 | 31 tests / 31 passed / 0 failed / 0 skipped |
| 1.5.1 官方双平台 raw 提取 | 同一原文，11,639,965 bytes；哈希为上表值 |
| 1.5.1 完整生产编译 | 835/835 消费，每条原文唯一；完整 `vm.Script` 解析通过；未知 source 与缺失规则拒绝 |
| 1.5.0 干净前端回归 | 866/866 消费；完整候选解析通过 |
| 新旧辅助函数对照 | Acorn 提取十个 `_agZh` 函数完整范围，1.5.1 与 1.5.0 target 逐字相同 |
| fixture 原文核对 | 新测试所有字符串上下文、权限行均存在于官方 1.5.1 原文 |
| 官方传输资产摘要 | 两平台传输 SHA-512 分别与保存的官方清单一致；macOS raw SHA-256/SHA-512 与新增固定身份一致 |
| `node --check managed_agy_profiles.js`、`node --check rules_loader.js`、`git diff --check` | 退出码 0 |
| `npm run governance:check` | 退出码 0，20 个关键路径检查通过 |

静态调用链检查确认：索引分片仍为唯一词典源；`rules_loader` 仅新增模块路径；未知前端不能取得新翻译授权；Windows 继续经固定官方产品来源、清单摘要及原生 Google 签名准入，新版本没有新增绕过该路径的静态 Windows profile。仓库没有 `.codegraph/`，采用源码与 `rg` 追踪，未主动索引。

## 核对主控最终隔离证据

以下是 reviewer 只读核对主控实际输出，并非 reviewer 重跑；均绑定上表最终 835 条规则与缓存摘要。

- `mac-official-cli-validation-protocol-fixed.log`：2 tests / 2 passed / 0 failed / 0 skipped，72,018.5175 ms。覆盖官方签名样本、不可变受管 generation，以及真实 bundled Electron 下临时 app 的 install、幂等、精确 revert、共享槽不跟随和物理副本清理。这是临时副本事务证据，未写入用户真实 IDE。
- `151-production-http-factory.json`：隔离生产 HTTP 工厂返回 200、`Cache-Control: no-store`、11,681,747 bytes 与最终缓存摘要；完整 classic JS 解析通过。managed/owner 为合成适配器，不能代替真实 GUI 请求链。
- `source-snapshot-final.json`：记录 HEAD 与 26 个代码、测试、规则资产文件的摘要，用于界定本次冻结候选。

## 证据缺口与保留风险

- 本机 1.5.0 设置页先中文、重汉化后英文的根因仍未知，真实运行态取证受 CUA 连接故障限制。`t28-hub-delivery-investigation.md` 已反证将长时有效缓存实验直接当成本机故障原因；不得把本次 1.5.1 适配称为该故障修复。
- reviewer 未重复运行完整 macOS 原生签名/临时 CLI 事务；已核对主控冻结后 2/2 日志。冻结前的 3/3 日志仍属于旧候选，不作为本次最终缓存的通过证据。
- 当前 macOS 环境不能证明 Windows 原生验签、原生运行、真实安装或 GUI；双平台 raw 提取一致只证明前端字节一致。
- 主控受影响测试集出现两项 CLI 合成 fixture 失败；其隔离 `git archive HEAD` 基线日志复现相同 `invalid macOS application bundle path`，属于既有 fixture 漂移。本报告未将该测试集描述为全绿，也未建议放宽生产路径门禁。
- 旧词典按回退契约保持原样；本轮修复的新 1.5.1 协议键与遥测误译不得反推旧版本已获得同项修复。

未执行真实 IDE 安装/回滚、真实 UI reload、切换运行版本、结束/启动进程或 Git 发布。
