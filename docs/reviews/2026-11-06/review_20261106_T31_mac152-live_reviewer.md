# T31 - 本机 macOS 1.5.2 实装与回退独立审查

> 状态：review_passed。真实安装、运行、回退与最终恢复证据已完成独立复核；L3 最终验收由主控 architect 承担。
> 唯一可写范围：本报告。reviewer 未写真实安装、备份、受管代或用户配置，未控制进程。
> 私有证据标识：`2026-11-06-T31-mac152-live-owpjctoi`。

## 当前结论

**通过独立 reviewer 审查。** 已核对主控真实执行的 151→152→151→152 事务、三次实际运行与原生 UI 观察记录；最终启用原先安装的同一个 152 代，14 项 current/original 校验与严格 app 签名通过。reviewer 另独立只读重验最终生产 `check`、14 项摘要、29 个保护对象和源身份，均通过；未发现本轮新增 P0/P1/P2/P3。实际 GUI 响应体摘要未直接捕获，Windows 原生验证延期，不将局部中文观察提升为全 UI 覆盖结论。

首次官方归档下载超时后，主控使用已保存官方归档继续生产校验，固定官方 manifest 在线读取、归档摘要/raw 相等和 Google 签名门禁均保留；续跑完整退出 0。该已解决的环境失败保留在原始日志中，没有放宽门禁或修改产品源。

## 审查边界与复用

- 对照 T31 任务、根与 docs 规则、reviewer 角色，以及 code-review-checklist、implementation-verification、releasing-antigravity-localization、git-workflow。
- 目标仅为 `/Applications/Antigravity IDE.app`；Windows、Git 提交/推送/tag/发布不在本轮范围。
- 复用 T29 动态官方准入和 T30 最终前端的独立审查；不重新运行健康全量测试，不把此前临时 app/合成 owner 的 HTTP 证据表述为真实 UI。
- 冻结源码为 T30 的 `source-repaired-_i3j06_w`；source manifest SHA-256 为 `6e0aab84dac5e7cb668955d36512cba98011d380506fa94886110a62b7e7c1bc`。最终 152 cache 为 `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`。

## reviewer 独立只读验证

以下命令实际退出码均为 0；未创建第二套临时安装。

| 检查 | 结果与证据层级 |
| --- | --- |
| Python 逐项 SHA-256 对照 T30 `final-owned-files.json` 和 source manifest | 26 个所有权文件 current/frozen/manifest 一致；另核对 5 个关键生产调用文件 frozen/manifest 一致。 |
| 实际 bundled Electron 调用冻结 CLI `runInstallation('check', { installDir, packageDir, localeDirs: [] })` | `ok:true`，IDE `2.6.0` / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`；active 为 `1.5.1` / `ec869f1a6ccdb62faa5b5e9050814118219be2979b90572e2d60bdd5e7f32c6e`，10 个 profile。属于真实只读安装检查。 |
| Python 读取真实版本绑定 manifest，逐项重算 current/original SHA-256 并对照 `before.json` | 14 项全部一致；当前 `product.json` 去除 `checksums` 后，与原始备份逐字段相等。 |
| 读取真实 151 代的四文件摘要 | `main.js` 为既有 `545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389`；原件为既有 `5ce7fbe126eb9abdc78634332a0a1bdd428327fba37ef7d1aeba7553eec55f3f`。未改写这些文件。 |

`before.json` / `preflight.log` 的主控基线显示 14 项 current/original 和严格 app 签名通过，初始 `processRunning:true`。主控随后报告已通过原生 CMD+Q 正常退出，且不会在其临时 Electron 探针仍运行时开始真实写入；最终无进程状态仍需在每次事务前重验。

## 生产调用与隔离计划复核

- 已完整读取 `live.cjs`：固定真实目标、冻结源码、`localeDirs:[]`；`update-managed` 使用显式保存的官方 152 raw；`rollback-managed` 精确选择 `before.json` 的旧 151 generation。无 PATH CLI、locale 配置写入、业务消息或自行结束进程。
- 追踪冻结 `patch_cli.js` 的 `runInstallation` → `runManagedInstallation`。生产路径在准备前和发布前检查 IDE/受管 agy，进程查询失败即拒绝；签名候选、版本绑定备份、事务恢复与 active 最后提交由已审实现承担。`check` 本身不等同于进程已停止。
- 已完整读取 `temp-upgrade.cjs`：唯一私有 app/home/backups/root；从 151 生产安装开始，按最终 tuple 更新 152、回退旧 151 精确 pointer、更新同一 152 并验证幂等及旧代四文件不变，最后完整 app inventory 恢复与严格签名。真实进程探测和签名未被 mock。成功后仅删除本次唯一临时目录；失败现场保留。
- 首次隔离运行只完成 `old_151_installed`。随后生产官方归档 fetch 的 `AbortSignal.timeout(30000)` 触发，`runInstallation('update-managed', ...)` 返回失败，外层成功断言失败，未生成 `temp-proof.json`。该日志不能记为通过。应先核对失败返回与临时 151/事务状态，再有界重试或说明网络限制，不放宽官方身份、进程或签名门禁。

### 隔离续跑与写入前放行

- reviewer 完整读取 `temp-resume.cjs` 和 `live.cjs` 的增量：仅增加已有 `transportSourcePath` 选项；复用本轮已创建的私有 temp app，先由生产 `check` 确认原 151 完整，再继续未完成阶段，不重复旧安装。
- 追踪 `managedOptions` → `findOfficialSource` → `macOfficialSource` → `extractMacProduct`：未知 152 raw 仍从固定官方地址在线读取 manifest，校验官方平台/版本/资产地址，再用其 digest 校验保存归档；提取 raw 与显式原件逐字节比较，并验证 Google 原生签名。没有 mock 网络、改产品源、放宽超时或绕过身份门禁。
- `temp-resume.log` 末尾与 `temp-proof.json` 一致；主控确认实际退出码 0。五阶段为失败后 151 完整、更新最终 152、151 精确 pointer 回退、同一 152 幂等且旧代四文件不变、完整 app inventory 恢复与严格签名。最终 cache 精确为 `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`，`realIDEWritten:false`。
- 以上为主控执行、reviewer 只读复核的隔离生产事务证据；不冒充 reviewer 重跑或真实 UI。首次下载超时作为已解决环境记录保留。

## 问题与待验项

- P0/P1：当前已审范围未发现。
- P2/P3：本轮无新增具体代码问题。复用 T30 的插件失败 fallback、权限请求无障碍播报英文两项 P3。
- 当前范围无阻塞项。以下真实证据已收口；GUI 响应体摘要、Windows 和全 UI 覆盖的限制继续保留。

## 真实事务与运行结果的最终复核

### 主控执行、reviewer 核对的证据

已读取 `live.cjs`、`runtime-proof.cjs`、`protected-check.py` 及相应结果/日志，复核三组 UI 脱敏观察记录。主控报告各真实调用及运行探针退出 0；对应结果与日志末尾一致。

| 阶段 | 已核对的实际结果 |
| --- | --- |
| 写前停止状态 | `stopped-prewrite.json` 为原 151、14 项/签名通过、精确 IDE `processRunning:false`；生产路径另检查受管 agy，状态未知即拒绝。正常 CMD+Q 退出和重开由主控执行，reviewer 未控制进程。 |
| 首次真实 152 | `installed152-result.json` 为 `ok:true / changed:true`；active 为 `96ade2d009c05e1472e7d36c3ca103ae79b05ab0c6e4c115db4386503841aa02`，translated、最终 cache `63a0d4…c2ac`，14 项摘要与严格签名通过。 |
| 真实幂等 | `idempotent152-result.json` 为 `ok:true / changed:false`，代与 cache 不变。 |
| 真实回退 151 | `rollback151-result.json` 为 `ok:true / changed:true`；精确选择既有 `ec869f…c6e`，cache `545bc1…f389`；14 项/签名通过，旧 active 与 `before-active.bin` 字节相等。 |
| 最终恢复 152 | `final152-result.json` 为 `ok:true / changed:true`；代、完整 manifest 和 14 条记录与首次 152 相等，签名通过。重开后留在账户页，未改设置或发送消息。 |
| 保护边界 | 安装、回退、最终三组 `*-protected.json` 均为 29 项不变；包括旧代 12 文件、原始备份 14 文件、locale 配置 2 文件及共享槽 1 文件。`product.json` 非 `checksums` 字段保持。 |

三组 `*-runtime.json` 均严格验证：只有一个精确 active agy 可执行进程、祖先进程为目标 IDE、实际 runtime SHA-512 与代清单一致。读取的是实际后端 `/main.js`：152 为 HTTP 200 / 11,784,948 bytes / `feeac4…5878`；151 为 HTTP 200 / 11,639,965 bytes / `aaf995…a706`。三次运行各记录 `decision_redirect:2 / served_200:2`，acquire/owner/revalidate 各 3；没有拒绝、native fallback、timeout 或 503 事件。

reviewer 对照 `hub_loader.js` 确认 `served_200` 在重新验证 owner、runtime 和 candidate 后发送候选完成时记录。这支持真实 owner/交付路径成功；`identities:[]`，未直接捕获实际 GUI 收到的中文响应 body/hash，不能把 `expectedCache` 字段当作实际响应抓包。最终候选与 HTTP 精确 body 的隔离证据仍按 T30/T31 原层级复用。

原生 UI 由主控通过 CUA 实际观察并记录，reviewer 只读复核其脱敏记录：首次 152 的通用、账户、遥测/营销/套餐、模型菜单中文；回退 151 的设置导航、账户及遥测/营销中文；最终 152 重开后的设置导航、通用、账户、遥测/营销/套餐中文。所有阶段记录未改账户/模型/其他设置、未发送业务消息；这些是所观察页面的验收，不是全部界面或辅助技术体验审计。

### reviewer 最终独立只读验证

以下均实际退出 0，没有重跑安装或健康全量测试：

- 用真实 bundled Electron 再调用冻结生产 `runInstallation('check', { installDir, packageDir, localeDirs: [] })`，断言 IDE `2.6.0` / `9e3a…ccdd`、active `1.5.2` / 同一 `96ade2…aa02` 和完整最终 cache hash。
- Python 重算真实 manifest 的 14 项 current/original，全部正确，original 与 `before.json` 一致；重算 29 个保护对象，全部保持；当前/原始 `product.json` 去除 `checksums` 后逐字段相等。
- Python 对照三次 runtime 结果，断言各有两次 redirect/200 且无拒绝/fallback/timeout/503；确认首次/最终 152 的 generation、完整 manifest 和 14 条记录相等；再次核对冻结源码 26 个所有权文件与 T30 manifest 一致。

最终放行范围为本机授权的真实 152 启用、所列中文页面观察、真实旧 151 回退与最终同 152 恢复；没有源码发布、Windows 原生链路或全量覆盖结论。

## 未执行事项

reviewer 未执行真实写入、进程控制、安装/回退、Windows、业务消息、账户/模型/权限设置、Git 提交/推送/tag/发布，也未修改产品、词典、测试、任务或他人报告。L3 最终验收仍由主控 architect 承担。
