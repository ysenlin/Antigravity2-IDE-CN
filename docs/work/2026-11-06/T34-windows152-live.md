# T34 Windows agy 1.5.2 实机验证证据

## 基线与边界

- 源码 `e30940a275686e26d34b64a40a0e3db38b77181d`；IDE 2.6.0 / `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，patch 2.6.0.1。原active为1.5.0 / `1a146dfd6f62ccc94bb77ba8532e4df71ea04a1db7e01f06b268bb3ea26a992f`。
- 用户授权本次Windows152实机测试；包括生产显式切代、精确目标关闭/启动及旧150回退验证。2026-11-07用户明确选择最终保留152，150仅用于回退验证。不提交、不迁移tag、不推送；不改共享agy、独立应用、账户/安全/模型开关，不发送业务消息。
- 外部唯一证据目录名 `ag-T34-452ce2e699084480969be4b39bb0eff2`，位于系统Temp。原始绝对路径、进程标识与业务/账户信息不复制进仓库。

## 官方产品与前端

- 固定生产Windows清单实际version=1.5.2；官方资产URL为 `https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.2-4951595792859136/windows-x64/cli_windows_x64.exe`，222,561,944 bytes。
- raw SHA-512 `d0b00af82e3fd882f83efbe97905222c80afc4283d74fbfbe362b4e5bb6cab6fa0d3188d3851b2b31d45fbd6312feb54f22321e146f0972ed9583fb38efb7276` 与清单一致。主控和独立reviewer分别原生验证Google LLC Authenticode Valid，证书thumbprint `607A3EDAA64933E94422FC8F0C80388E0590986C`。真实安装时仍须经过生产动态准入，保存清单不能自行授权未知字节。
- 严格提取原文11,784,948 bytes，SHA-256 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`。868条规则完整消费；rules SHA-256 `3f2512d12f054449f199807849b0418ebb8afb1502917dda647402075524eabd`，中文cache 11,826,837 bytes，SHA-256 `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`，完整classic JS解析通过。
- `ANTIGRAVITY_AGY152_WINDOWS_RAW=<official-152.exe>`、`ANTIGRAVITY_HUB_152_SAMPLE=<main-152.js>`，执行 `node --test tests/test_hub_152.js`：21 collected /20 passed /0 failed /1 skipped。跳过为缺Mac原件的双平台原文对比；真实Windows消费和消费者保护已运行。未变Windows安全/事务/冷热路径复用T33证据，不重跑全仓。

## 保护与隔离链路

- `proof.cjs prepare`以生产inspect/已安装可信配置校验14条manifest当前/原件摘要，再重建临时干净样本；冻结26项原备份/旧代/共享与独立agy/语言配置。
- `runner.cjs`使用Node spawnSync启动IDE自带Electron，设置`ELECTRON_RUN_AS_NODE=1`，捕获真实退出码与stdout/stderr；每个步骤保存结构化结果。
- 临时app/home/root/backups/locale/shared隔离；生产CLI install150→update152→重复unchanged→rollback150→select152→完整revert，全部通过，Electron真实退出0、stderr为空。`temp-proof.json`、`runner-temp.json`保存六阶段断言；旧150代与假共享槽不变，26项真实保护对象保持。
- `temp-inventory-signature.json`另以完整相对路径/摘要清单验证恢复后的13个app文件与初始完全相同。152标题组件applied，运行件SHA-512 `1538438e7abb9bc9e0bbcb3fe9045f2f0929dde56c47085182839597c1b6a09ba0a57885d27b08970e4ed8a63c3d933aacff01bc3575523ac5021879f0f1eb8e`；运行件Authenticode为HashMismatch、发布者仍Google LLC，这是既有标题修改策略，不能描述为修改后签名Valid。官方原件始终为Valid并保持原始摘要。

## 真实安装与 UI

临时链路通过后准备正常关闭两个精确目标窗口。首次Alt+F4输入返回`GetCursorPos failed: access denied (0x80070005)`；只读重新定位仍有两个目标窗口，捕获恢复尝试返回`IGraphicsCaptureItemInterop.CreateForMonitor ... (0x80070057)`。桌面交互不可用，已请用户解锁/恢复远程交互会话；没有用原生强制结束绕过UI失败，当时未执行真实152切代、active仍为150，不能称实机152通过。

2026-11-07用户确认解锁并明确最终保留152，继续执行。重新核对当前150、原始raw摘要和14/26保护对象均一致；实际捕获已恢复。通过sky分别正常关闭两个精确目标窗口，退出中一次进程查询身份不确定，等待2秒后生产查询确认targetRunning=false且没有IDE/agy目标进程。未使用强杀。

真实生产Electron `update-managed`退出0、stderr为空、changed=true，进入152 / generation `447e9c6617fe5887088a2a4088a622b96f3459b571591e148e25cd02f338e149`，标题组件applied，source/cache与固定152 tuple相同；14目标/原备份摘要校验和26保护对象保持。原始证据为`live-update.json`、`runner-update.json`。重复生产install退出0、changed=false，`runner-repeat.json` / `live-repeat.json`；启动后`live-check152.json`仍验证14/26和固定tuple。

首次152启动（20261107T075509）：`runtime-152-first.log`原生查询验证真实generation exe SHA-512、精确IDE祖先及监听端口；官方`/main.js`为HTTP200、11,784,948 bytes、feeac4…源pin，中文cache为63a0…pin。直接GET属于官方原文，不当作GUI中文正文。

`hub-stages-152-first.json`实际生产日志计数：hook_active1、target_seen/eligible_ok/frame_ok各2，acquire/owner_before/revalidate/owner_after各3，decision_redirect/served_200各2；无native、拒绝、timeout或503。实际窗口通用页中文可读；点击模型导航后套餐/升级/额度说明及Gemini、Claude/GPT配额数据完成中文加载，`ui-152-first.json`预设7标签全部true。无黑屏或新崩溃观察；没有改账户/模型/权限或发送业务消息。GUI中文响应正文未另行提取，不作全UI覆盖或性能结论。

正常关闭首轮152窗口后，生产`rollback-managed`到原150退出0、changed=true，14/26核验通过，原active文件字节与起始一致；`live-rollback150.json`及`runner-rollback150.json`。重开150（20261107T075747）的`runtime-150.log`证明实际运行件来自原150代、精确IDE祖先及HTTP200原文11,463,990 bytes、b883…pin，旧中文cache11b9…pin；`ui-150.json`六个通用设置标签全部true。`hub-stages-150.json`亦有redirect/served_200各2，无native、拒绝、timeout或503。该验证是受管代回退，非真实卸载整个补丁。

正常关闭回退窗口后，生产`rollback-managed`重新选择已存在的同一152代，退出0、changed=true；不再下载或读取共享槽选后端。`live-select152.json`及`runner-select152.json`。最终重开（20261107T075956）的`runtime-152-final.log`证明真实运行件仍为447e9c…代，IDE祖先、监听HTTP原文和cache均符合152 pin；`hub-stages-152-final.json`再次redirect/served_200各2且无上述拒绝状态。最终模型导航一次工具点击缺少geometry，刷新截图定位后重试成功；界面随后配额数据完成加载，`ui-152-final.json`7个预设标签全部true。此为工具状态恢复，不是产品候选/安装失败。

`final-runtime-signatures.json`对真实152代独立核验：official original SHA-512与d0b00a…官方raw相同、签名Valid；runtime SHA-512与153843…临时标题输出逐字节相同、签名HashMismatch。最终生产check仍为152，14目标/原备份一致、26旧代/备份/共享与独立agy/argv保持。实际窗口留在152模型页开启。

## 审查与最终状态

独立reviewer复用gpt-6.1-sol medium、independent_context，[最终二审](../../reviews/2026-11-06/review_20261106_T34_windows152-live_reviewer.md)通过，无新增P0-P3，独立只读GUI确认最终模型/配额7标签全true。主控architect核对真实官方准入、临时完整恢复、三轮真实运行/交付、14/26保护和签名边界后最终验收通过；不将有限页面验收扩大为完整UI或业务结论。

最后一次UI操作后生产check仍通过；`governance:check`20关键路径通过，diff检查通过。HEAD和2.6.0 peeled保持`e30940a275686e26d34b64a40a0e3db38b77181d`，tag object保持`da7dcb5ade8cea6415d9fe3e3a043716a51d68d6`；未提交/tag迁移/推送。当前仅T34 task/work/review及CURRENT证据边界文档未提交；产品源码未改动。实机最终152保持开启。

## 未执行范围

未向模型发送业务消息；不验证完整UI/辅助技术覆盖、性能提升或所有新152业务操作。未知动态payload保持原样；已知少量历史错误卡/辅助标签英文不以规则数掩盖。真实完整卸载只在临时副本验证，实机回退仅为旧受管代选择。未提取GUI已翻译响应完整正文，官方原文GET、中文cache固定摘要、生产served_200和真实中文UI分别保留。

## Git收口（2026-11-07追加授权）

用户随后授权提交及迁移tag，并自行负责正式发布。本轮提交仅CURRENT与T34 task/work/review共4份文档；此前“未提交/tag迁移/推送”为实机验收结束时的历史快照。产品源码未变，Mac [T31](../../tasks/2026-11-06/task_20261106_T31_mac152-live.md)与Windows本任务的实装/真实回退证据复用，不因Git引用变化重装或重跑全量。

计划将dev/main快进到含本记录的已审提交，annotated `2.6.0`从旧object `da7dcb5ade8cea6415d9fe3e3a043716a51d68d6`迁移，并以精确旧值lease原子同步远端；其他历史tag保持。提交前状态与暂存白名单、文档治理、diff、候选内容和引用门禁核验后由主控执行，实际结果以本次最终回复和远端refs为准。Release页面、附件及自定义运行包不由本轮创建。
