# T60 agy 1.5.31 独立代码审查

通过。审查范围为 `docs/tasks/2026-12-16/task_20261216_T60_agy1531.md` 对应的本地差异与新增分片、测试。初审的三项 P2 均已关闭，复审未发现 P0/P1。结论适用于精确前端适配与离线候选，默认受管版本仍为 1.5.30。

## 初审发现

### P2 模型回退分支用译文匹配英文后缀

`02-hardcoded-ui.json` 翻译了 `FGc` 的返回值，但官方 `SGc` 通过该函数识别后端英文模型名末尾的思考级别。提取真实原文及候选内的 `FGc` 和 `SGc`，以 `label: 'Unknown model High'`、`modelId: 'unknown-high'` 并让注册表、已解析 base 均缺失，原文返回 `name: 'Unknown model'`，候选返回 `name: 'Unknown model High'`。保留用于匹配的官方标签、只翻译显示层，并覆盖模型 ID 后缀回退。1.5.30 有相同缺口。

### P2 官方语言表未纳入新版升级命令的强制结果

`scripts/check_hub_upgrade.js` 的主流程依赖 `tests/test_hub_1531_locale.js` 的场景结果。两份语言表的环境变量都缺失时，该文件用合成表运行三个具名检查，官方语言表全检也不注册。以 Windows 干净样本复现，移除 `ANTIGRAVITY_HUB_1531_EN` 和 `ANTIGRAVITY_HUB_1531_ZH` 后执行 `npm run hub:upgrade:check -- agy_hub_web_1531 <sample>`，仍退出 0，报告 12/12。要求新版的正式门禁提供两份摘要绑定的语言表，且缺任意一份时命令失败，同时保留普通回归的合成用例。

### P2 已安装和组织托管插件包的状态摘要仍有三条英语

官方样本插件包详情内的 `Ba.summary` 直接拼接 `Managed by your organization.`、`Managed by your organization. Disabling the bundle turns off its plugins.` 和 `Disabling or removing the bundle applies only to the ones it installed.`，候选正文仍各出现一次。此处应处理展示分支，保留 `j4` 本地化计数、组织治理判断、启停与卸载处理。1.5.30 有相同缺口。

## 复审验证

- 两端分别运行 `npm run hub:upgrade:check -- agy_hub_web_1531 <sample>`，同时提供各自的 `ANTIGRAVITY_HUB_1531_EN` 与 `ANTIGRAVITY_HUB_1531_ZH`。均退出 0，558 条规则全部单次消费，4/4 必需场景和插件市场专项通过，13/13 检查通过。最终规则 SHA-256 为 `6ec3822ff8099090b9915e2c04b055d02ef0aa156b85acbfedc9f8f6134e99bd`，最终缓存为 `3d50d42ab3f4c0e41638104f68c9dac57baac910ced0b8e65c3e749c22b12edb`。
- 用最终候选执行模型消费者 `UGc`，英文末尾、带括号的英文末尾以及没有末尾标签的同一模型都得到 `Unknown model 高`，原模型名中的 `High Fidelity` 保留。另独立提取并执行 `SGc` 的初审复现，`name` 恢复为 `Unknown model`。
- 五种官方语言表反例均让正式门禁退出 1。两表缺失由 `i18n-bootstrap/official-catalogs` 的跳过状态拒绝，分别缺少英文或中文表均报缺失，将对方语言表作为输入的两种错误摘要均拒绝。具名全表检查已纳入独立门禁要求。
- 执行真实候选中的 `Ba.summary` 和 `SId`，组织只读、组织可停用、个人已安装三条分支均显示中文，空白占位与添加未安装成员的计数仍正确。`rXd` 的工具数与登录提示可执行。插件详情加载错误只替换 `u(...)` 的可见错误，原 `MARKETPLACE_DETAIL_FETCH_FAILED` 记录及结构化字段保持。新增第 06 分片的模板差异限于中文语序和移除英语单复数分支，抽查保留 PDF 路由、按钮处理及许可证、密码提示等流程标识。
- 以 Windows 新样本、1.5.30 干净样本复跑两个版本和门禁单测，49 通过、0 失败、0 跳过。升级残余扫描新增回归 0，`npm run governance:check` 与 `git diff --check` 通过。开发期间测试还保留旧 `FGc` 译文预期时曾失败，更新为真实模型消费者断言后已复跑通过。

## 初审验证

- 复算 macOS arm64 和 Windows x64 传输文件的 SHA-512，与各自官方清单一致。用仓库的 `extractMainJS` 从两端 raw 原件重新提取并比对，`main.js` 各 15,042,590 字节，SHA-256 同为 `a389c23caf6e85c90bd2ecc427cd01c463abdfa788fc6a728538777e60a2619f`。英文与中文语言表也各自逐字节相同。复算初审缓存 SHA-256 为 `c27c2a523deeb7a78c2b819d17cbc6d4dc36bd069280764be77dc577d11eec9f`。
- 设置 `ANTIGRAVITY_HUB_1530_SAMPLE`、`ANTIGRAVITY_HUB_1531_SAMPLE`、`ANTIGRAVITY_HUB_1531_EN`、`ANTIGRAVITY_HUB_1531_ZH` 指向 1.5.30 干净前端和 Windows x64 解包资料，运行 `node --test tests/test_hub_1530.js tests/test_hub_1531*.js tests/test_hub_upgrade_gate.js`，49 通过、0 失败、0 跳过。独立验证包括精确消费、完整语法、绑定缓存、回环交付、双语言表 7,001 个 ID 及占位符和 ICU 结构。
- 运行 `check_upgrade_regression.js --phase end` 对照 1.5.30 和 macOS arm64 1.5.31，残余英文新增回归 0。确认 `Failed to delete plugin.` 在新版独立用于诊断，显示分支由官方消息 ID 取值，保留上游返回的自定义错误；门禁的豁免要求精确的调用对和原文摘要。
- 追查市场的普通、精选、成员、已安装、详情、远程与分类消费者。分类仍以 `h.id` 上报原始值并以原对象选择，插件卡仍使用原始路由、ID、图标和遥测 `placement`。词典对 catalog 匹配市场、ID、类型、名称和英文，远程分支保留各自身份字段。
- 对照桌面迁移表的 761 项，25 项直接补译候选及 57 项术语候选均有相同修订值，另有 7 项同值来自其他分类。对表格中以 `'` 保护的前导 `+` 按实际消息对照。独立核对全语言表仍需使用 IDE 的样本摘要与占位符校验。
- `npm run governance:check` 与 `git diff --check` 通过。默认受管 1.5.30 固定来源和旧代 profile 保持，新增前端配置进入既有显式更新原生准入链。

## 证据边界

审查使用官方解包样本、编译候选、回环交付与片段级执行。Windows Authenticode、真实安装、新版启动和真实 IDE 市场展示仍需实机验证。
