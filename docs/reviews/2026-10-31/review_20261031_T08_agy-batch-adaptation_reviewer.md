# T08 agy 1.4.12 加载方式与批量候选审查

2026-10-31。[任务与范围](../../tasks/2026-10-31/task_20261031_T08_agy-batch-adaptation.md)。当前接受源码与离线候选，完整 UI、冷启动和恢复验收待桌面互斥。T06 的 UI 阻塞继续保留。

## 当前结果

- 生产规则源增加 `agy_hub_web`，8 个分片、245 条精确规则，覆盖 246 处原始区域。设置、权限说明、导航、会话输入与动作、模型菜单、用量和重置倒计时已进入当前批次。规则数量属于本批次证据。
- `hub_loader.js` 工厂及索引规则嵌入既有 `out/main.js`，沿用其原始备份事务。没有新增安装目标文件，也没有修改官方 agy 二进制。
- 现有请求安全检查的 webview/file/SVG 拒绝链保持；仅在最终允许分支处理已核验 IDE 子后端的 `GET /main.js`。静态脚本端点使用不同回环 IP `127.0.0.2`、随机路径、JS MIME、nosniff、no-store；不读取、记录、反射请求头。
- 页面 origin 和其余 API/WS 保留官方路径。原文整体 SHA、后端 SHA-512、IDE `ideVersion`/commit、监听进程及带完整 UTC ticks 的父链均校验；假后端、错误父链、PID 时序倒挂、版本漂移、原文漂移和超时拒绝候选。
- 重定向提交前失败保留原生资源。提交后若静态交付再次验证失败，会返回 503，当前页可能加载失败；正常重载重新门禁。诊断只含固定状态或已知资源哈希、规则数量。

全 HTTP 协议接管原型已弃用。Electron 39 会重建 Request，无法据 bypass 参数保证 credentials、redirect 和 Origin 等状态全部保持。当前方案仅复用原安全 handler 的最终分支，不另注册会覆盖原 listener 的处理器。实现依据为该版本官方源码和实际隔离样本。[Electron 39 protocol 实现](https://github.com/electron/electron/blob/v39.2.3/lib/browser/api/protocol.ts)、[Electron 39 net fetch 实现](https://github.com/electron/electron/blob/v39.2.3/lib/browser/api/net-fetch.ts)、[WebRequest 契约](https://github.com/electron/electron/blob/v39.2.3/docs/api/web-request.md)

## 来源和冻结身份

IDE 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，Windows agy 1.4.12，后端 SHA-512 沿用 T07 已验证原件。实际 HTTP 原文 SHA-256 为 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。最终批量脚本的独立合成 SHA-256 为 `be7ad191bf7d714c533b21a2f81cf87d1fb29148a9c63bfdeb709746c510bc47`。

本机证据根为 `%TEMP%/ag260-T07-da6325cea9/t08/`。冻结源码快照与试验产物均保留在仓库外。UI 原图、profile 与日志可能包含用户亲自操作后的身份信息，保持本机私有，仓库只保存脱敏描述。

- `clean-sample/` 含 17 份原始 IDE 文件与 `agy_hub_web/main.js` 原始 HTTP 样本，18 份文件另有 T08 哈希清单。虚拟 HTTP 路径只用于审计，不属于安装文件。
- `reviewed-source/` 含 140 个清单项，另有 SHA 清单。清单 SHA-256 为 `bd7527b855ce74f85756c17f9ecf7b8a5f4630b1b56bb96b26bfab0855660187`。包含 CLI、core、运行时工厂、loader、所有分片、测试、治理与四个包装入口。新依赖与六模块 245 条 HTTP 规则已在快照中实际加载。收口文档可在冻结后更新，产品源码差异必须重验。

## 实际验证

| 命令或链路 | 当前证据与结果 |
|---|---|
| `npm test` | 仓库根、显式 18 文件样本，APPDATA/LOCALAPPDATA 指向独立测试根，Python UTF-8 且禁写 pyc。Node 74 passed / 0 failed / 0 skipped；Python 33 tests / OK，116.673 秒；整体退出 0。见 `full-test-final.log/.exit`。 |
| `node --test tests/test_hub_loader.js tests/test_hub_integration.js` | 运行时身份、父创建时序、单次回调、规则真实消费、超时/漂移、静态阶段再验与关闭均覆盖。实际主程序安全 handler 被提取后执行，三个原拒绝分支不进入 helper，非脚本请求不触发后端读取。完整原文经过正式工厂输出后按经典脚本解析。均纳入标准 npm 命令。 |
| `node scripts/audit_patch_rules.js --sample-dir <clean-sample> --json` | 包含独立前端；全批次精确命中，零未命中。见 `final-rules-audit.json`。 |
| 隔离 Chromium 网络 probe | 合成 classic script 跨回环主机重定向，Cookie/CSRF/POST 与 worker/WS 保留原目的地；静态端点未收到合成 Cookie/Authorization，严格 CSP 正常阻止跨源脚本。见 `network-proof.json`。这是原生重定向语义探针，没有替代完整 handler/UI 验收。 |
| 正式 CLI 隔离安装 | 在独立环境恢复纯源码后，IDE 自带 Node 22.21.1 执行仓库 CLI，临时候选校验通过并退出 0。该次仅含 5 条验证规则，非最终整批验收。见 `cli-apply.log/.err/.exit`。 |
| 独立源码临时副本事务 | reviewer 在纯源码临时安装验证安装、幂等、语法及精确恢复，1/1 通过；未启动真实 IDE，未替代 UI。 |
| 治理与差异 | `npm run governance:check` 20 个关键路径、层级路由与污染检查通过；`git diff --check` 通过，暂存区为空。 |

首轮全量测试因 Python 测试将 HTTP 样本路径当作磁盘安装候选而中止。测试已明确分离安装路径与规则样本路径；HTTP 产物由正式 runtime factory 的真实样本测试负责。随后完整标准命令通过。安装生成器曾将序列化代码中的 `$&` 当作 replacement 语法，marker 唯一性门禁在写入前拒绝；已改为回调插入并补回归。两项均已修正。

## 独立审查

加载链由独立 Sol xhigh / code_complex 复核，针对 session、安全 handler、身份、时序及备份事务的交互。独立运行新模块/集成 20 项、核心事务 43 项和临时事务 1 项，均通过；后续全量中的新增批量工厂测试由主控统一执行。模块当前没有未解决的源码 P0/P1。P2 记录为首次两入口加载的成本，需实屏阶段测量 212 MB 文件哈希与多次进程查询的耗时。

规则由独立 Sol medium / code_moderate 复核真实原文与目标差异。修正两处策略当前显示和选项不一致的 P2 后，独立执行 57 个策略选项回传检查；Usage 已知/未知标签、特殊键回退、倒计时边界和动态字段保护通过。整合搜索提示及工作树增量后，独立确认 245 条规则、246 个区域无重叠，经典脚本可解析，无新增 P0–P3。静态译文可能改变原遥测表达式中派生的显示标签值；事件 ID、结构、枚举及动态第三方 payload 保留，未声称所有遥测字节不变。

## 尚未接受的运行范围

用户报告两个会话 Computer Use 冲突，并明确要求桌面仍占用时仅继续离线。本会话停止 UI 输入、IDE 启停与实屏验收，保留现场。

早期签名保留原型曾显示两处中文。正式生成器安装后，侧栏搜索显示中文；中央页曾出现“无法加载此视图”。此现象仍待独占桌面后复现，不能归因并发，也不能用离线全绿关闭。第一步应在新鲜窗口观察中区分脚本请求、身份诊断、页面连接与重试时序，记录耗时/内存，再做双窗口、冷暖启动、整批设置/会话/模型用量页面及真实恢复。

日常安装的即时只读观察另存 `daily-observed.json`。观察时其 main.js 已含 5 条试验规则的新加载器，后端匹配 1.4.12，但没有本批 245 条规则。本会话没有执行该日常安装写入，保留外部状态。磁盘中存在加载器不能证明运行时成功。

本轮未提交、推送、打标签或发布。macOS 后端加载方式未验证。完整 UI 和 T06 最终安装接受保持待办。
