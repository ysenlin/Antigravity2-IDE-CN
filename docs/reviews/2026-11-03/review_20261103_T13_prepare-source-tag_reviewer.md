# T13 源码标签准备独立审查

状态：最终运行源码归档复核通过，所审范围无未关闭 P0/P1；正式 2.6.0 标签仍由 architect 汇总全部发布门禁后决定。独立 reviewer 按指派使用 Sol medium；发布准备与安全边界审查采用实际代码读取、隔离反证、文件哈希和操作系统签名验证。

## 当前结论

正式 `2.6.0` 标签须等待全部正式发布门禁通过。RC 命名不会改变安装行为，不能用标签级别豁免既有数据或签名风险。本任务后续按正式标签标准复核，不以源码快照替代完整发布验收。

## 已独立核实的风险

### P1 — 既有 locale 配置可能被覆盖丢失（源码修复已独立复核）

- 位置：`patch_cli.js` 的 `ensureLocaleConfigured()`。
- 首次审查时，现有实现先用正则删除 `//` 后内容，再 JSON.parse；解析失败被吞掉并保留空对象，随后写出 locale。字符串值中的 URL 即可触发误删。
- 独立反证：抽取实际函数到 VM，mock fs 输入 `{locale:'en',customUrl:'https://example.invalid',preserve:'keep'}`。两个目标均被写成仅含 locale 的对象，其他字段丢失；全程零外部写入。
- 正式发布验收：含 URL、转义、注释及非法输入时保留无关字段；无法可靠解析应拒绝覆盖。实际修复及测试由主控负责，本文不提前认定通过。
- 后续独立复核：当前实现使用目标 IDE 自带 `jsonc-parser`，仅编辑顶层 locale，保留 BOM 和其他原文字节；解析失败、重复 locale、非对象或无 parser 时保留原文件并报告。已用真实 IDE parser 运行定向回归，覆盖 URL、注释、BOM、尾随逗号、嵌套同名键、大整数、非法内容和重复键。此项关闭到源码/定向回归层，最终归档仍待验证。

### P1 — 自动 agy 改写需独立事务及签名/恢复验收（源码事务已修复，真实链路由主控汇总）

- 首次审查时，CLI 在核心 apply 成功后自动扫描用户目录 agy 并原位替换 title prompt；恢复同样在核心事务之后执行。`--install-dir` 不限制这些外部目标，核心 manifest 和回滚不覆盖它们。
- 需要版本/原始哈希、外部备份、现存备份冲突拒绝、当前哈希检查、失败恢复及真实签名结果；不能把核心 14 文件事务成功推导为 CLI 全事务安全。
- 本机当前 agy 为 1.4.12、212941464 字节。SHA-512 为 `c6d2f63ea6f1057c8c0262c977e27d7ddb4d34f8ddd0584efee2fd9145699c790d6e3fdbc6189f557e8e9d5656d40694ee769385b35f947d2f6c1e303bd98afe`，`Get-AuthenticodeSignature` 实测 `HashMismatch`。
- 当前二进制含唯一一份已本地化的 attachments prompt。独立仅在内存恢复该模板，得到精确原版 SHA-512 `6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082`。
- 经主控明确授权，将精确匹配的原版写入唯一临时目录 `%TEMP%/ag-t13-review-signature-a772b96c2c0b48c7a6d3532bc426a778/agy-original.exe`，独立实测 Authenticode 为 `Valid`，签名主体 Google LLC，DigiCert Trusted G4 签发并有 DigiCert 2026 时间戳。没有运行 EXE，也没有修改日常原件。
- 因此 c6d2…是官方 6f44…原版单处等长提示词改写的派生形态；不能称它仍保持有效官方签名。恢复验收应回到原版完整字节及 `Valid`。

## 原生规则审计语义

首次审查记录中的 700 项是 out_main 206、jetski_main 265、workbench 229 对 source 静态包含关系。不是 700 个已复现运行故障或 UI 漏词。

`replaceExact()` 用合并正则一次替换，并以原文 includes 统计 matched；Hub 则进一步检查每项实际 consumed 与 expected 相等。因此不能把 Hub 的消费失败推导直接套到原生模块，也不能以原生 matched 全数命中证明每条包含规则都被消费。正式发布仍须按当前门禁消除/处理实际冲突并独立验证候选语法、消费与显示；标准审计 exit 1 不得记为通过。

## 平台、归档和敏感材料

- 当前宿主 Windows 11 AMD64。未发现 `sw_vers`、`xcrun`、`codesign` 可用；有 SSH 客户端不证明存在可用 Mac 验收主机。未读取 SSH 配置、个人密钥或凭据。
- 首次检查未在版本记录中找到三枚 darwin SHA-512 的来源和原版/重签关系；macOS 二进制及真实签名、恢复仍待独立证据。
- 初扫已跟踪源码与当前新增文件名，未见明显 `.env`、密钥、运行日志、二进制安装包或备份；常见凭据模式扫描未命中。它是有限检查，不是完整秘密扫描。
- 需整理的路径类材料：`README.md` 与 `package.json` 的私网仓库地址、历史 `CHANGELOG.md` 的本机 file URI，以及少量历史任务/审查中的本机路径。只报告种类及文件，不复制账号或内部标识。
- `docs/image/image.png` 已实际查看，仅含 Compacting 提示，未见账号或业务内容。
- 源码冻结必须纳入索引声明的新分片与测试调用的 helper；首次检查它们仍有未跟踪文件，不能直接对旧 HEAD 做 archive 后声称覆盖工作树。

## 待最终冻结复核

完整归档内容、最终 README/CHANGELOG/Skill、标准 npm test 与 rules:audit/governance 输出、真实样本核心事务、实际 Hub HTTP 候选及冻结 SHA、Windows 自动改写备份/签名/恢复、macOS 验收、注释标签剥离提交一致性。

真实安装与真实 UI 当前沿用 T10 证据；T12 的 SHA `2c13faaf9895ae4a2251666212754ad6849bdb60c466de2e753c1a0479882000` 是离线生产 HTTP 候选，不能冒充已装入日常 IDE。

本 reviewer 未暂存、提交、打标签、推送或改变真实安装；唯一额外文件写入为明确授权的临时原版签名样本及本报告。尚未运行最终归档验收，以上待关闭项仍阻止正式标签放行。

## 第二阶段工作树复核

复用 reviewer 实例，按指派继续 Sol medium；场景为已界定的 CLI/core 事务及发布文档复核，方法独立选择实际源码、定向反证和失败注入。没有委派其他代理。

用户最新明确的 Windows 接受条件为：本机执行、沿用本机已有信任；固定官方原件 SHA-512 与 `Valid`，唯一已知本地变换 SHA-512 与如实披露的 `HashMismatch`，恢复回到原件 SHA-512 与 `Valid`。修改后有效官方签名、签名服务、导入或分发新证书不是本次 Windows 发布前提。macOS 接受本机 ad-hoc 加 strict 验证；保留正式标签，仍需实际验收。

- 独立运行 `node --test --test-name-pattern='locale setup|IDE JSONC|macOS ad-hoc|CLI hooks|macOS.*wrapper|macOS.*entry' tests/test_patch_core.js`，显式指向本机 IDE 自带 jsonc-parser：5 passed、0 failed、0 skipped。包含 core 在进程拒绝时不调用外部 hook、签名 hook 失败时安装/恢复回滚及 manifest 不变。此测试没有冒充完整 CLI 事务或 macOS 实机签名。
- 独立运行 `node --test tests/test_native_rule_audit.js`：4 passed、0 failed、0 skipped，验证真实 native matcher 对部分/完整遮蔽、正则字面量及换行的消费与诊断一致；含 overlap 的规则审计仍失败，未放宽原生发布门禁。
- 独立运行 `npm run governance:check`：通过。四项 Skill 的修改将错误的 target 包含约束改为 source 原文区间和实际消费，将经典脚本与 ES 模块语法检查区分，增加实际 HTTP 交付、fixture 与真机证据边界；未发现这些流程修正降低正式标签门禁。
- macOS wrapper 现在把签名职责统一放入 bundled CLI；仅 CLI 成功才 open，失败退出码向上传递。`resignMacApp` 通过系统 codesign 做 ad-hoc，最后 `--verify --deep --strict`；异常传播到 core 的写后验证 hook，并进入资源回滚。该源码和注入失败测试通过，但 Windows 上的命令替身不能证明真实 macOS 签名和恢复成功。
- README、CHANGELOG、CURRENT 已区分 T11 真机/T10 规则、T12 789 条规则的 HTTP 候选和 T13 未通过门禁，披露 Windows HashMismatch 与 macOS ad-hoc。原报告中的“真实安装与UI沿用T10”应理解为 T11 操作安装 T10 冻结候选，不能误读为 T12 已真实安装。
- 外部 agy 事务模块仍在收敛，尚不放行；待冻结后核对 CLI/core 与外部事务整体的成功、幂等、拒绝、失败恢复及准备态资源释放。

本阶段不新增实现修改，不创建标签；尚未验证最终归档和 macOS 真机，正式标签继续等待。

## 冻结树复核：60777afa8e08ee736916135153e2fa8b2448134f

主控提供的 `accepted_candidate/源码 检查` 目录来自 Git ZIP 归档解压。独立检查 182 个 tree blob：3 项原字节匹配、179 项仅 CRLF/LF 差异，无实质内容差异。最初据此推断为 checkout 不准确；主控确认其来源为 Git for Windows archive，另行补显式 LF 归档验收。

独立在该冻结目录运行 `node --test tests/test_title_prompt_patch.js`：17 passed、0 failed、1 skipped（未设置真实 Windows binary 样本）。包括已知原件变换、HashMismatch 披露、备份/恢复、未知及歧义状态、备份污染、执行前漂移、两处失败注入、外层事务失败回滚与 macOS 命令替身。完整标准套件、真实 Windows 副本及 GUI 由主控并行验收，本报告不冒充独立执行。

### P1 — 外部事务锁后未重验，旧计划可撤销另一笔已成功事务

- 文件：`external_agy_transaction.js`，`executeTitlePromptTransaction()` / `restoreBefore()` / `rollbackTitlePromptTransaction()`。
- 证据：execute 在 lock 前检查 target 和 previousManifest；拿到锁后直接创建备份/覆盖 journal。restoreBefore 则先写入 before 字节，之后才检查当前 manifest ID 是否仍属于自身。
- 独立反证：在归档真实模块及其 synthetic fixture 上准备 A、B 两份同起点计划。B 完成锁前检查后，插入 A 完整安装，再让 B 拿锁继续。A 返回成功，B 返回 `target-changed`、`partial:false`、`rolledBack:true`，最终目标却从 A 的成功候选被恢复为原版，A 的 manifest/backup 也被 B 接管后删除。全部写入限 synthetic 临时夹具。
- 风险：并行 CLI 或旧计划与新事务交错时，一笔已报告成功的安装可能被另一笔失败请求撤销，事务所有权失效。同类 rollback 路径可能先覆盖新事务目标才报告 ID 变化。
- 修复边界：取得锁后、任何备份或 journal 持久写入前重验目标及 previousManifest；写目标前确认当前 journal 的 ID/所有权仍属于本计划。失败应拒绝接管其他事务，不能以回滚覆盖另一笔已成功状态。
- 验收：保留上述双计划交错回归，以及旧 rollback 计划遇到同身份新 manifest 时不得改写目标/metadata 的反证。此 P1 关闭前正式标签阻塞。

冻结树的常规 staging 清理测试通过，准备阶段结束前删除临时副本；未知身份、多个自动发现目标、签名异常、运行状态不明均拒绝。macOS 仍只有源码和系统命令替身证据，不能据此声称真实 ad-hoc、strict 或自举启动通过。

## 并发 P1 返修独立复核

本段复核后续工作树，覆盖上段冻结树的并发缺陷；最终归档标识由主控另行冻结。

- execute 取得锁后重新检查目标、进程状态及 previousManifest，之后才处理备份和 journal。rollback 取得锁后先检查当前 journal ID、有效性和目标，再进入 restoreBefore；restoreBefore 本身也在第一条目标写入之前检查所有权。
- 独立重跑 reviewer 原先两个首败脚本，未依赖新增测试的结论。A 安装成功后 B 拿锁的交错现在返回 `target-changed`、`partial:false`、`rolledBack:false`，A 候选保持；替换为同身份其他 manifest ID 后旧计划 rollback 返回 `manifest-changed`、`partial:false`，目标及 foreign manifest 原字节保持。
- 独立运行当前 `node --test tests/test_title_prompt_patch.js`：19 passed、0 failed、1 skipped（真实 Windows 样本未设置）；包括新增两个确定性交错回归。常规失败回滚和临时 staging 清理仍通过。
- 定向 `git diff --check` 通过，仅有换行转换提示。以上并发 P1 在当前工作树修复关闭，未发现该范围其他 P0/P1；不将此结论替代最终归档、真实 Windows binary 副本与完整 CLI/core 验收。

仍未改真实安装、运行真实 agy 或执行 Git 发布。macOS 无实机验证，正式标签由主控结合最终冻结门禁判定。

## 最终运行源码归档复核

目标 tree 为 `eac4c1b0b0e467540a198612db22e04ebbb22ec5`，检查目录为 `%TEMP%/ag-t13-gates-5cc6a3ae/verified/源码 检查`。来源为主控明确关闭 autocrlf 后的 Git archive，Python zipfile 原样解压。

独立按 Git blob 头与内容计算 SHA-1，逐项核对 182 个条目：180 文件字节完全一致；两份 BAT 仅有 `.gitattributes` 声明的 CRLF 转换，无缺失或其他差异。核心 `patch_core.js`、`patch_cli.js`、`external_agy_transaction.js`、Mac signer 与外部事务测试，和已独立重跑两个首败后的源码逐字一致（忽略 checkout 换行）。因此并发 P1 修复已进入该最终运行归档；locale P1、外部事务所有权 P1 均在源码范围关闭，无新增 P0/P1。

主控当前通知的结果为：Node 124 项中 123 passed、0 failed、1 macOS skip；生产 Hub 候选 SHA-256 保持 `2c13faaf9895ae4a2251666212754ad6849bdb60c466de2e753c1a0479882000`、市场来源 67/67；真实 Windows 外部 binary 副本 23/23；隔离汉化版工作台 `ready=complete` 且 DOM 出现中文。以上为主控提供的验证状态，本 reviewer 此阶段没有独立重跑该整套命令；Python 完整结果及整机还原当时仍在运行，不提前写成通过。

结论限于该冻结归档的源码、归档来源及 P1 修复一致性。原生标准审计、完整套件、真实入口与还原的最终门禁仍由主控汇总；macOS 没有实机，README 当前如实标注发布验收尚未完成。未执行提交、标签、推送或真实安装写入，不能从本文推出正式标签已获放行。
