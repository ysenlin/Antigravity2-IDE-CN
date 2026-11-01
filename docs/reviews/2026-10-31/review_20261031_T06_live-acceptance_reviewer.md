# T06 - 2.6.0 真实安装、恢复与 UI 独立审查

> 日期：2026-10-31
> 任务：[T06](../../tasks/2026-10-30/task_20261030_T06_upgrade-260-live-acceptance.md)
> 结论：安装、真实恢复及最终重装事务接受；完整 T06 因 P1 UI 缺口保持 blocked
> 最终状态：目标 IDE 已启动并保留中文补丁；无提交、推送、标签或发布

## 授权与执行身份

用户明确授权本机 Antigravity IDE 2.6.0 真实安装、目标进程启停、UI 和恢复验证，最终保留中文补丁。主控独占真实写入和 UI 操作；独立 reviewer 只读核验。

- 唯一目标 exe：`%LOCALAPPDATA%/Programs/Antigravity IDE/Antigravity IDE.exe`；安装根为同目录的 `resources/app`。
- IDE `2.6.0`，commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`；补丁 `2.6.0.1`。
- 执行源码：沿用 [T05 接受快照](../2026-10-30/review_20261030_T05_upgrade-260_reviewer.md) 的产品源码、规则和测试；清单 SHA-256 为 `ee42ced85226b9151c0786eac3a9df3b52f8583f308d3a2da8f1753b6f6e33c9`。本轮只更新收口文档。
- 首次现场核对 17 份安装文件与干净样本一致；目标 IDE 未运行，无 `app.asar`；同机另一 Antigravity 产品的进程保持运行，未结束或写入。
- 活动语言包由 `%APPDATA%/Antigravity IDE/languagepacks.json` 解析；版本绑定备份为 `%LOCALAPPDATA%/Antigravity IDE Chinese Patch/backups/2.6.0-9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd/`，首次执行前不存在。
- 安装、备份、语言包及当前 commit 缓存的路径祖先已检查；独立 reviewer 核验 41 个现存祖先，无 reparse 点。
- 本机证据根：`%TEMP%/ag260-live-T06-mw4zznte/`。以下证据名均相对此根；截图和可访问性树含本机账户/项目内容，仅留本机，不进入仓库。

## 实际安装与恢复证据

在实际目标自带 Node `v22.21.1` / Electron `39.2.3` 下，先复制实际文件和语言包到独立临时根，显式绑定候选、备份、语言配置与缓存；真实目标只读。候选验证 4,154 条规则全部命中，14 个目标安装成功，二次 apply 返回 `changed=false`，恢复后哈希还原且真实目标未变。证据：`prepare_candidate.cjs`、`candidate-result.json`、`baseline-targets.json`。

该候选辅助脚本最初由 PowerShell 直接调用 GUI exe，外层未捕获退出码；`candidate.exit` 如实记为未捕获。候选结论依据脚本全部 API 断言后的结果文件及独立哈希复算，不声称该次启动退出 0。真实安装的所有标准 CLI 调用均改用 `Start-Process -Wait -PassThru` 捕获实际退出码，并分存 stdout / stderr / exit。

真实命令在仓库根执行：通过上述唯一 exe 设置 `ELECTRON_RUN_AS_NODE=1` 运行 `patch_cli.js`，显式传入 `--install-dir` 指向上述唯一安装根；GUI 启动前清除该环境变量。

| 阶段 | CLI 参数（除固定安装根外） | 实际结果 | 证据前缀/文件 |
|---|---|---|---|
| 安装前检查 | `--check` | 退出 0，未打补丁 | `live-before-check.*` |
| 首次安装 | 无其他参数，写入前目标进程为零 | 退出 0 | `live-install.*`、`live-install-process-gate.json` |
| 安装后检查 | `--check` | 退出 0，patched=true、partial=false | `live-installed-check.*`、`first-install-verification.json` |
| UI 后校验 | 只读辅助 verifier | 14 个目标仍为 patched 哈希 | `before-revert-verification.json` |
| 真实恢复 | `--revert --stop-running` | 退出 0；仅关闭精确目标 IDE | `live-revert.*`、`before-revert-processes.json` |
| 恢复后检查 | `--check` 与只读 verifier | 退出 0，14 个目标均为原始哈希，5 个 bundle 无补丁 marker；目标 IDE 进程为零 | `restored-check.*`、`restored-verification.json`、`after-revert-processes.json` |
| 最终重装 | 无其他参数，沿用同版本备份 | 退出 0 | `final-install.*`、`final-install-verification.json` |
| 最终检查与启动后校验 | `--check` 与只读 verifier | 退出 0；启动后 14 个目标仍为 patched 哈希 | `final-check.*`、`final-running-verification.json` |

`verify_live.cjs` 独立校验 14 个目标、14 份原始备份、manifest 的实际路径和原始/patched 哈希、5 个 marker、JSON 解析与 `product.json`。后者非 checksum 字段和 checksum 键集合保持，只有预期既有项更新；恢复后 product 与原始哈希一致。该辅助校验补充标准 CLI，未替代标准命令。

## UI 观察与 P1

### R1 / P1 - 新版 Agent 和设置页来自未覆盖的独立 agy 前端

真实安装检查通过后，IDE 主窗口正常加载，工作台菜单、资源管理器、欢迎页、设置选择入口及“Tab 设置”已显示中文。但 Agent 的 Ask anything、Search Conversations、New Conversation、Add context、Select model 等，以及设置页的 General、Global Permissions、Tool Permissions、Plan Review Policy / Always Proceed 仍为英文。

实际窗口 iframe 指向回环 HTTP 服务。监听进程为 `%USERPROFILE%/.gemini/bin/agy.exe`，其父进程为目标 IDE；实际 `/main.js` 与五个 patched bundle 均不相同，也不含补丁 marker。这是资源来源缺口，不能用现有 4,154 条命中或 `--check` 成功解释为已经覆盖。

| 实测时点 | 后端版本 | 实际服务脚本 | SHA-256 |
|---|---|---|---|
| 首次安装后 | agy 1.4.10 | `/main.js`，11,101,655 字节 | `dda8fa31580c6a6f41f5558e7db4949e43b8bd9222767fe5da38ce0de47771a3` |
| 最终重装并启动后 | agy 1.4.12 | `/main.js`，11,147,908 字节 | `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913` |

最终启动时观察到 IDE 自身下载、校验并更新 Antigravity Backend，由 1.4.10 变为 1.4.12；主控未手动下载或修改外部 agy。最终二进制 SHA-512 为 `6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082`，与本机版本元数据相符。此次官方后台更新不属于补丁的 14 个写入目标，也未宣称被这 14 份备份恢复。

反证检查：更新后重新抓取实际服务脚本、核验监听进程和父进程、再观察 Agent，并重新核验 14 个安装目标与备份。目标仍完整 patched，新的 Agent 前端仍英文，因此不是沿用首次旧截图、补丁未写入或恢复未重装导致的假象。最终设置页未再次打开，其英文观察绑定首次 1.4.10；最终 1.4.12 的 Agent 英文已经足以继续阻塞完整 UI 验收。

证据：`ui-origin.json`、`served-main.js`、`final-ui-origin.json`、`final-served-main.js`、`final-ui-process-origin.json`、`final-running-verification.json`。

| 本机 UI 证据 | 已观察 | 边界 |
|---|---|---|
| `ui/01-workbench-agent.png` 与同名 `.txt` | 工作台中文、Agent 英文 | 不代表全部菜单或会话动作通过 |
| `ui/02-settings-general.png` 与同名 `.txt` | 设置、权限及审阅策略仍英文 | 只查看，未修改安全权限或执行请求 |
| `ui/03-final-running.png` 与同名 `.txt` | agy 更新后工作台正常、Agent 仍英文 | 证明最终运行状态；不包含最终设置页复验 |

### 后续修复契约

1. 先只读确认 agy 的资源打包、分发、更新及可支持的本地化入口；绑定 IDE 版本/commit、agy 版本/二进制和实际服务前端哈希。不能直接把压缩二进制当作普通 bundle 做字节替换。
2. 明确用户级后端是否被其他客户端共享、目标进程归属、支持的写入面及版本绑定备份/恢复；未确认前不扩大真实写入和进程停止范围。
3. 依据实际运行的 Agent / 设置资源补齐精确文案和安全动作契约，继续保护第三方 payload、ID、路径、URL、变量和占位符。旧 bundle 中存在相似字符串不等于新的运行界面已覆盖。
4. 新实现先验证临时候选、正负向及恢复，再在明确目标上验证实际 served 资源、关键 UI 和真实恢复；通过后才可关闭本 P1。维持现有 T06 为最终实机验收入口，不用另一个计数报告替代。

## 独立复核与最终接受范围

独立 reviewer `upgrade_evidence_review` 使用 Sol medium / `code_moderate`，只读核验；主控负责实际写入及 UI。reviewer 独立复算首次与最终 14 个目标和备份、恢复窗口内 14 个原始哈希及目标进程为零；另核验最终 agy 二进制、服务前端哈希、监听进程与父进程，并查看三份实际截图。

reviewer 结论为“文件事务接受、完整 T06 blocked”，无新增安装事务 P0/P1。主控 architect 接受这一结论：最终中文补丁保留，IDE 已启动，版本备份完整；R1 / P1 不予放行。

收口检查：重新比对 T05 快照的 125 个清单项，仅 README 与 9 份文档有收口差异，产品源码/规则/测试无漂移；本轮 5 份文档的 12 个本地链接有效。`npm run governance:check` 退出 0（20 个关键路径及层级路由/污染检查通过），`git diff --check` 通过，暂存区为空，HEAD 仍为 `25b9a3c58b139d5192289c4f2d1c67ebb13b9a6d`。未重复运行未变源码的整套 T05 离线测试。

未验证项：权限变更、MCP/业务请求、有副作用的扩展通知触发、插件/自主模式/引导迁移等其余逐界面动作；不将 T05 单元测试算成这些实机操作通过。没有 macOS 实机验证，没有外部 agy 补丁实现，没有提交、推送、标签或发布。官方后端自更新已单独记录，其他产品未被结束或写入。

## 后续主控接受附注（不属于首次 reviewer 的实机结论）

2026-10-31 T08 已由其他独立实例接受最终加载安全组合及 330 条显示规则，主控随后亲自完成 Windows 设置 / Agent 中文、三次设置重开、隔离双窗口、日常 14 文件恢复 / 重装和最终签名验证。当前实际 served 候选为 `a2cd913f87bebc7b165899b460836c743e3ef94c848670d02bdfb565b89f1994`。主控 architect 在本批范围解除 R1 / P1，T06 整体改为 partial，业务副作用及剩余 UI 不据此通过；详见 [T08 最终证据](../../tasks/2026-10-31/task_20261031_T08_agy-batch-adaptation.md) 和 [T06 当前接受](../../tasks/2026-10-30/task_20261030_T06_upgrade-260-live-acceptance.md)。首次审查及失败证据保持不变，未提交或发布。
