# T34 Windows agy 1.5.2 实机独立复核

## 范围与调度

- 基线源码 `e30940a275686e26d34b64a40a0e3db38b77181d`，IDE 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，从既有受管150代验证官方Windows152准入、切代、回退与最终运行。
- scene_id=`code_moderate`；实际 `gpt-6.1-sol medium`；独立上下文复用，previous同档。理由：沿用T33 Windows生产安装安全上下文，新范围集中官方152产品身份和切代。单独选择的复核方法：读取实际探针/原始输出，对照准入和事务源码契约，必要时少量隔离验证，不重复未变全套。
- reviewer仅写本报告；不安装、不关闭真实进程、不修改active、共享槽、Git或业务数据，不递归派出。本次没有commit/tag/push授权。

## 计划复核

计划边界合理。必须将实际官方清单、下载raw摘要、有效Google签名、生产动态profile、前端source/rules/cache与最终runtime绑定；可选标题修改的签名状态另报。临时150→152→150→152→完整恢复先验证；真实每次写前须证明精确目标IDE与受管进程已停。回退后的真实进程/HTTP须重新验证，不能仅凭active指针下结论。旧150全部代字节、原备份、共享槽与argv为持续保护对象。最终选择已验152应使用生产rollback-managed，不隐式下载其他版本。

## 证据与结论

**通过本次Windows152实机独立复核，无未关闭P0/P1。** 2026-11-07用户恢复交互桌面并明确最终保留152后，主控完成真实152→150→同一152代的运行闭环。最终保留152；L3仍由主控architect最终验收。未继承或执行Git发布授权。

### 独立原件与探针核验

- reviewer运行 `Get-FileHash -LiteralPath <外部官方152原件> -Algorithm SHA512` 和 `Get-AuthenticodeSignature -LiteralPath <同一原件>`：SHA-512为 `d0b00af82e3fd882f83efbe97905222c80afc4283d74fbfbe362b4e5bb6cab6fa0d3188d3851b2b31d45fbd6312feb54f22321e146f0972ed9583fb38efb7276`，与保存的官方清单一致；签名 `Valid`，发布者 Google LLC，证书指纹 `607A3EDAA64933E94422FC8F0C80388E0590986C`。
- 已直接读取外部 `proof.cjs` / `runner.cjs`：临时 install/root/home/backups/locale/shared均隔离，读取共享150仅作输入不写；生产真实动作前精确IDE进程门禁，生产CLI继续负责受管进程和事务检查，父 `spawnSync` 捕获实际退出码。步骤后核验14目标/原备份、26保护对象，回退150还要求active字节完全还原。未发现探针越界或绕过产品准入。
- 已读取 `prepare.json` 和 `hub152-test.log`：真实Windows前端11,784,948字节，source `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`；868条规则全部消费，完整语法通过；cache11,826,837字节、`63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`。定向21 collected /20 passed /0 failed /1 skipped（缺macOS raw，未代称跨平台原件一致性通过）。

### 临时完整链路与当前真实状态

- 直接读取 `temp-proof.json` / `runner-temp.json`：真实bundled Electron退出0、stderr为空，install150→update152→repeatUnchanged→rollback150→select152→exactRevert六步通过，26项真实保护对象保持。临时152 original SHA-512与上述官方pin一致；title applied；runtime SHA-512 `1538438e7abb9bc9e0bbcb3fe9045f2f0929dde56c47085182839597c1b6a09ba0a57885d27b08970e4ed8a63c3d933aacff01bc3575523ac5021879f0f1eb8e`。
- `temp-inventory-signature.json`记录完整13项app相对路径/摘要清单恢复一致，运行件签名 `HashMismatch`、发布者 Google LLC。该运行件经过标题修改，不能描述为签名有效；原件独立验证仍为Valid。这符合现有本机标题修改交付边界，不新增信任根或扩权。
- 2026-11-06真实窗口关闭曾受桌面环境阻断：`GetCursorPos ... 0x80070005`，重新定位后的capture仍报 `CreateForMonitor ... 0x80070057`。当时未真实更新，`live-check150.json`证明原150及14/26保护仍保持。主控等待用户恢复桌面，没有绕过门禁。此历史阻断在2026-11-07解除，不作为产品缺陷或残余阻塞。

### 2026-11-07真实链路最终复核

- 本阶段复用同一 `code_moderate / gpt-6.1-sol medium / independent_context`，previous同档；原因是同一源码与Windows生产链、原始证据连续，无产品变更。复核方法仍独立读取原始产物并只读确认最终GUI，不追加健康全套。
- 已直接读取 `runner-update.json` / `runner-repeat.json`：bundled Electron实际退出0、stderr为空，真实update `changed=true`，重复install `changed=false`。真实152 generation为 `447e9c6617fe5887088a2a4088a622b96f3459b571591e148e25cd02f338e149`，source/cache与上述152 pin一致、title applied、14项当前/备份和26项保护对象通过。
- 已直接读取 `runner-rollback150.json` / `runtime-150.log`：生产回退退出0、`changed=true`，回到原150 generation `1a146dfd6f62ccc94bb77ba8532e4df71ea04a1db7e01f06b268bb3ea26a992f`；proof同时断言active字节恢复baseline。重开后原生探针证明实际运行该代exe、精确目标IDE祖先、HTTP 200 /11,463,990字节及150 source `b883ff…71dd9f`，cache `11b933…29c29cf`，不是只改active的模拟回退。
- 已直接读取 `runner-select152.json` / `runtime-152-final.log` / `live-check152.json`：再次选择同一447e代，退出0、`changed=true`。重开实际进程归属该代、祖先精确；HTTP 200 /11,784,948字节、source `feeac4…7e5878`，cache `63a0d4…ccc2ac`。最终14项目标/原备份、26项保护对象仍通过。
- `hub-stages-152-first.json`、`hub-stages-150.json`、`hub-stages-152-final.json`分别绑定启动会话 `20261107T075509`、`20261107T075747`、`20261107T075956`：三轮均redirect/served_200各2，owner/revalidate成功，无native保留、拒绝、timeout或503。直接GET证明官方原文来源；生产阶段日志与实际GUI共同证明中文交付，不把官方原文GET冒充中文响应正文。
- `final-runtime-signatures.json`证明真实152原件与临时官方raw SHA-512完全相同且签名Valid，真实运行件与临时确定性标题变换SHA-512完全相同、签名HashMismatch。保留并明确该既有边界。
- 已读取首轮/最终152的预设中文标签布尔记录；reviewer另用computer-use `sky.list_apps/get_window/get_window_state`只读定位唯一目标窗口，独立确认当前“模型与用量”“您的套餐”“升级”“Gemini 模型”“Claude 和 GPT 模型”“每周剩余额度”“5 小时剩余额度”七项全部存在。没有UI输入、设置变更或账号/业务内容输出。

## 问题分级

P0/P1/P2/P3均无新增产品问题。桌面环境阻断已按门禁等待并解除；运行件HashMismatch为已声明的现有标题修改边界，不代表官方原件签名失败。不得把本次有限页面观察写成全UI覆盖。

## 未执行项

未执行Git发布、真实完整卸载、macOS验证、全部业务动作或业务消息；1项跨平台原件对比跳过。完整恢复只在临时副本验证，GUI覆盖限本次实际可见页面。复用T33未变Windows安全与恢复证据，未追加全仓测试。

## Git-only跟进复核（2026-11-07）

沿用 `code_moderate / gpt-6.1-sol medium / independent_context`，previous同档；本阶段单独选择文档候选和引用计划只读复核，不重跑产品测试或实装。已核对不可变候选tree `611e961a18cc246fa7463c037f2cc4f0120e1ed5` 相对 `e30940a275686e26d34b64a40a0e3db38b77181d` 仅含CURRENT及T34 task/work/review四份文档，暂存diff检查通过；T31 Mac与T34 Windows实测证据复用、签名/跳过/UI有限覆盖边界准确。此前未授权Git为实机阶段快照，新增用户提交/迁移tag授权及用户自行正式发布的说明清晰，无P0/P1阻塞。

认可主控计划：main仅快进到已验dev新提交，annotated `2.6.0`须peel到该main；以旧tag object `da7dcb5ade8cea6415d9fe3e3a043716a51d68d6` 的精确lease原子同步dev/main/tag，保留其他历史tag。上述tree为本段追加前已审快照；追加本段不改变产品或验收结论。实际提交/远端refs结果由主控核验，reviewer没有stage/commit/tag/push。
