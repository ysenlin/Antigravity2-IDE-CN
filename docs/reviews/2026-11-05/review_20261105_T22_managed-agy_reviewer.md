# T22 受管 agy 独立二审

## 结论

**最终 v5 独立复审通过：5 项 P1 及同根边界均已闭合，当前无未修复 P0/P1。** v4 真实安装/新启动/UI 与 HTTP 缓存链路已有主控成功证据；v5 transport/raw 分离、旧提示缓存迁移及与既有安全链连接已通过本 reviewer 有界独立验证。唯一 OS key 的回滚例外继续有效。本 reviewer 没有修改产品实现，没有写真实 IDE、共享 agy 或真实备份，没有结束进程、提交或发布。最终标准门禁与默认官方网络更新的真实验收由主控另行完成，详见末尾记录。

## 范围与证据基线

- T21 dirty 基线：`/private/tmp/ag260-T22-managed-x2bIhB/baseline` 与 `baseline-inventory.json`。
- 首轮冻结候选：同目录 `candidate-source` 与 `candidate-inventory.json`（224 files）。审查使用基线到候选的增量，没有把 T21 既有翻译规则等改动算入 T22。
- 实现重点：`managed_agy.js`、`managed_agy_profiles.js`、`managed_runtime.js`，以及 `patch_cli.js` / `patch_core.js` / `hub_loader.js` 的集成。翻译规则未在 T22 增量中改动。
- `.codegraph/` 不存在，按调用点、完整函数及同类分支进行等价静态追踪。

## 问题

以下为首轮发现的历史记录，最终均已按文末契约验证闭合。

### P1-1：核心层先局部回滚，绕过完整受管 journal 的恢复预检

- 文件：`patch_core.js` 首轮候选 970-997、1070-1091；`patch_cli.js` 555-580；`managed_agy.js` 376-384。
- **事实 / 最小复现**：独立脚本 `reviewer-counterexamples.cjs` 第一段创建包含全部 core targets 和一个签名额外文件的受管事务；`verifyWrittenFiles` 发布额外文件后模拟第三方内容并抛出最终验证错误。`applyPatch` 返回失败且 `partial: false`，此时 core `out/main.js` 已恢复成 before；随后完整 `recoverTransaction` 才以 `recovery-conflict` 拒绝，额外文件保留 foreign 内容且 fence 留存。
- 实际输出：`coreAlreadyRestoredBeforeFullRecoveryPreflight: true`、`foreignExtraPreserved: true`、`fullRecoveryRejected: "recovery-conflict"`、`fenceRetained: true`。
- 根因：受管事务完整写集由 CLI 建立，包含签名 extras、metadata、外部文件与备份；core catch 只认识 core entries/manifest，却仍执行自己的回滚。CLI 外层的完整 journal 预检发生在这些恢复写入之后。
- 违反契约：恢复必须先完整预检所有目标仍属 before/after/声明不存在集合，出现第三方改动应保留现场并拒绝任何恢复写入。
- 风险：签名额外文件存在第三方改动时，已经发生 core 子集恢复，事务成为混合状态；core 的 `partial: false` 也无法描述外层事务的真实状态。当前 fence 能阻止受管启动，但不能补回“预检失败前不恢复”的契约。
- 同类影响面：`revertPatch` 的 catch 存在相同局部预检后恢复逻辑；正常安装、升级迁移和卸载失败路径均须覆盖。此次动态复现为 apply，revert 同因由静态分支确认。
- 修复边界：只有持有完整 journal 的层负责受管恢复；CLI 受管调用应明确让 core 报告失败而不自行恢复。非受管/Windows 路径继续保留原有 core 回滚，不用空 catch 或全面关闭回滚规避问题。
- 验收方式：apply/revert 分别制造 signature-extra 或 metadata 的 foreign 冲突并触发最终验证失败，断言 outer 完整预检拒绝前所有非 foreign 文件保持原现场、active/manifest/fence 不被局部改写；无 foreign 的对应失败仍能由外层精确恢复全部 before；committed 中断仍完成已声明 after。

### P1-2：CLI 与运行时的目录、所有者和执行权限契约不一致

- 文件：`managed_agy.js` 首轮候选 17-29、63-70、145-168、185-208、242-275；`managed_runtime.js` 35-48、72-108。
- **事实 / 最小复现**：独立脚本第二段使用真实支持目录中的官方 agy，只在唯一临时根内生成 generation。预先建立 `0755` managed root 后，`prepareGeneration → beginTransaction → activateTransaction → finishTransaction → inspectManaged` 全部成功；相同配置的冷运行时 `acquire()` 以 `managed agy: directory identity` 拒绝。将 root 改为 `0700`、运行 agy 改为 `0600` 后，CLI `inspectManaged` 仍成功，运行时以 `managed agy: file identity` 拒绝。
- 根因：运行时校验 private directory、uid、普通文件不可 group/world 写以及运行文件 owner execute；CLI 的现有 `regular` 只检查普通文件与链接，递归 `mkdir(mode: 0700)` 也不会改变已存在目录的 mode。CLI 的 prepare/reuse/activate 验证因此不能证明首启可用。
- 反证结果：定向测试中的正常 `0700` 新根与可执行 agy 可以启动；root 从 `0755` 修正为 `0700` 后原 directory 拒绝消失，改为明确的非可执行 file 拒绝，排除了 profile/hash/source 身份错误。
- 违反契约：合法候选与 active 必须满足运行时相同的身份和权限要求；不能安装/切换成功后在第一次真实运行必然失败。
- 风险：预存宽权限目录、已有 generation 权限变化或失去 execute 的运行文件会被 CLI 视为可用，可导致重装、显式回退或幂等检查成功但受管启动失败。私有根宽权限也削弱受管存储边界。
- 同类影响面：root、generations、generation，manifest/cache/runtime 的 uid、链接和写权限；运行 binary 的 execute；正常 prepare、复用 active、显式 rollback、check/幂等均需同等拒绝。外部只读官方来源无需位于私有目录。
- 修复边界：在 generation 创建/选择和 app 第一条写入之前拒绝既有非法权限/所有者；新建目录和文件按既定权限创建。不要通过隐式 chmod/chown 修改用户既有非法状态，也不要放宽运行时校验。
- 验收方式：对上述目录/文件分别覆盖宽权限、非 owner（可安全模拟）、链接、失去 execute；断言 CLI 在激活/app 写入前失败且保留 active/app/旧备份；正常私有根与只读官方来源仍成功，CLI 成功的 active 应可由同配置冷运行时获得。

## 独立验证

| 命令 / 检查 | 结果 | 证据层级 |
|---|---|---|
| `ANTIGRAVITY_MANAGED_AGY_SOURCE=/private/tmp/ag260-T21-mac-jnf6rO/agy-original node --test tests/test_managed_agy.js tests/test_managed_runtime.js` | 23 tests / 23 pass / 0 fail / 0 skip，退出 0 | 合成 fixture + 显式官方真实 agy 样本的临时 generation；不是安装/UI |
| `node /private/tmp/ag260-T22-managed-x2bIhB/reviewer-counterexamples.cjs` | 两项 P1 按上述断言复现；退出 0 | 独立故障注入 + 官方样本临时 generation |
| 基线/候选 inventory 对比、调用链审查 | T22 变更范围清晰，唯一翻译规则源未被改写；支持摘要来自源码 catalog，manifest 不能扩充摘要 | 静态 |
| 只读检查当前 macOS `ps -ww ... comm=` | 实际主进程/Helper 可执行路径与 runtime/Hub 的当前名称集合及精确路径形式一致 | 当前进程身份观察；不是新候选运行/UI |

独立命令输出保存在 `/private/tmp/ag260-T22-managed-x2bIhB/reviewer-managed-tests.log`、`reviewer-counterexamples.log` 和 `reviewer-counterexamples.json`。反例脚本原先以旧行为成功断言，返修后应改为验证新契约，不能将旧脚本断言失败直接当作新缺陷。

阅读了主控的完整 app 隔离演练与 runtime sample proof；它们支持正常安装、幂等、未知共享槽隔离、代回退、签名、恢复与精确 app 回退，但属于主控证据，不冒充本 reviewer 独立运行。该演练没有覆盖上述两项反例。

## 已核对的非阻塞边界

- 受管 acquire 在官方 acquisition 调用前返回，清除旧 preflight 状态；READY 后更新查询是异步提示。冷进程读取 binary/cache 完整内容；仅同进程按含 ctime/inode 的指纹复用，未以持久 stat 替代摘要。
- Hub 受管分支直接使用预编译 candidate，未调用原 main.js fetch 或实时翻译；路由仍随机、30 秒 TTL，每次服务重新检查 owner 与受管身份。
- 更新支持性仍由源码 catalog 与官方摘要确定；未知来源不会成为新可信 generation；保留共享槽、旧 backup 与所有代。
- pointer 最后提交、durable journal 的明确 committed 状态决定恢复方向；现有测试覆盖 journal-before-fence 与 terminal cleanup。首次迁移的旧 runtime 不识别 fence 仍按任务披露，安装期间保持 IDE 关闭并重查。
- Windows 旧独立分支未被切换为受管实现；没有 Windows 真实运行证据。已接受的更新提示 lease 窄竞态最多造成重复只读查询，仍作为既定 P2，不要求本次扩展为通用锁框架。

## 首轮标准门禁与剩余缺口（历史）

- 主控首轮完整 `npm test` 中 Node 有旧 bootstrap 形式断言失败，随后修复该测试并通过显式样本定向验证；主控最新一轮 Node 为 190 tests / 181 pass / 0 fail / 9 Windows skip，但 Python 仍有等价旧 bootstrap 断言待修。**本轮标准命令尚不能称全绿**，返修后须以主控最终完整输出为准。
- 本 reviewer 未重复完整 npm；没有执行 T22 真实安装、真实启动或真实 UI，也没有执行 Windows 平台真实验证或发布。两项 P1 修复、受影响定向回归、最终完整离线门禁与 architect 验收完成后，才可由主控推进授权范围内的真实链路。
- 正常模式备份/manifest mode 与 journal after mode 的一致性另已提示实施者核对，当前未完成独立复现，不作为本报告第三项阻塞结论。

## 返修状态

首轮结论已反馈主控，主控已分别分派完整 journal 唯一恢复与权限一致性返修。此文件记录首轮事实；后续复审应追加实际结果，不将待修项改写成已修复。

### 第一轮返修复审（中间结果）

- 独立执行 `node --test --test-name-pattern 'journal-owned' tests/test_patch_core.js`：4 tests / 4 pass / 0 fail / 0 skip。apply 与 revert 均保留完整现场到 outer journal 预检，foreign extra 阻断时不再先恢复 core；post-manifest 失败也保留已发布 manifest。P1-1 的原始因果路径已闭合。
- 独立执行带官方样本的 `node --test tests/test_managed_agy.js`：19 tests / 19 pass / 0 fail / 0 skip。既有非法目录/文件权限、owner、失去 execute 均拒绝，正常官方来源、generation 激活与选择成功；CLI 现已显式启用 defer 标志。
- 继续检验同一文件身份/精确 mode 契约时，确认两个未闭合边界，已立即反馈主控：
  1. `before: 0644` 文件经 `after: null` 删除后，恢复进程为 umask `077`，恢复返回 `ok/restored` 并清 fence，但实际重建为 `0600`。根因是内部 durable 再次让创建 umask 过滤 journal 的精确 mode。证据：`reviewer-umask-counterexample.json`。此问题同时影响新 after 文件与 committed completion 的重建。
  2. 既有 dangling symlink 被 `existsSync` 误当不存在。临时 optional target 的 dangling symlink 可被 begin 接受、发布覆盖；恢复认为 before 不存在而删除目标，返回 `ok/restored`，原链接丢失。必需 app bundle 的 inspection 可挡部分路径，但新 backup/allowed target 没有该上游保护。根因是 `noLinks` / `fileState` 以 `existsSync` 决定是否 lstat。证据：`reviewer-dangling-counterexample.json`。
- 两项均属于 P1-2 的文件身份与 mode 契约，仍阻塞；不要求扩展存储框架。修复应只操作本事务新建临时 fd 的 mode，在 fsync 前落实精确权限；链接检查需直接 lstat（仅真实 ENOENT 表示缺失），并覆盖 begin 后出现 dangling symlink 的发布与恢复预检。
- 中间日志：`reviewer-core-p1-recheck.log`、`reviewer-store-p1-recheck.log`。最终返修冻结后另跑独立修复契约，最终结论以之后追加的复审记录为准。

### mode 与链接返修复审（中间结果）

- manager `5e491ff9b80e3c574622f8d76612baa12f6fdfd939f0222d5379741a7d0f7a4d` 的独立 `reviewer-fixed-contracts.cjs` 通过：原局部回滚反例保持 after、非法 root 在 generation 写入前拒绝、合法 generation 可冷 acquire、失去 execute 在 CLI/runtime 同时拒绝；umask `077` 下 deleted before `0644`、new after `0755` 与 committed 重建 `0755` 均精确。
- `reviewer-dangling-contracts.cjs` 通过：store begin/publish/recover 三阶段均拒绝 dangling symlink 并保留原链接；recover 在完整预检拒绝前没有恢复其他已发布文件。
- **P1-2 尚未闭合实际 core 写入链**：`reviewer-core-link-counterexample.cjs` 使用 production `coreBackupPlan → beginTransaction → applyPatch → activate/finish`。journal 建立后，在 core `beforeWrite` 末尾（等价于 CLI baseline 检查已结束）注入 optional backup dangling symlink，core 仍返回 `ok: true`，备份变为普通文件且原链接丢失，outer activation/finish 也成功。证据：`reviewer-core-link-counterexample.json/.log`。
- 根因是 core app/backup/manifest 经 `patch_core.writeAtomic` 直接发布，没有经过 store `writeState` / `noLinks`。同样晚出现的 foreign regular 内容也有盲覆盖风险。修复契约应覆盖 apply/revert 的每个真正 atomic 写入：由 CLI 完整 journal 对目标 membership、before/after hash/mode 和 no-links 作写时守卫；guard 失败必须 defer 给 outer 恢复，不能局部恢复或覆盖未知状态。禁止只以 store 内部测试绿替代生产路径验证。
- 以上为同一文件身份/未知内容保护 P1 的继续复审，真实安装仍等待该路径闭合，没有扩展功能或新增框架要求。

### 最终写入边界复审：通过

审查冻结实现身份：

- `managed_agy.js` SHA-256：`bf64e3b5e7523615f87f2575b56368199ea8b371b8f0ab9247e8067caa2c3dd6`。
- `patch_cli.js` SHA-256：`407e0f4cc1fc4b7e06b6bb8ee3c611b3e7a353bdd638d46433cfb2f7278e9dfb`。
- `patch_core.js` SHA-256：`21e725ea0835cc7b79291129f503431643b9cf0eaab8979d87cba5e5ce9a92c6`。

**P1-1 闭合。** CLI 受管调用明确设置 `deferManagedRollback: true`；apply/revert 失败只返回 deferred 状态，完整 app/signature/metadata/manifest 写集由外层 journal 唯一负责恢复。foreign extra 时不存在 core 先局部恢复。

**P1-2 闭合。** CLI 对受管目录/文件执行与 runtime 一致的 owner、private、no-links、写权限和运行 execute 校验；既有非法状态在发布前拒绝而不隐式修改。内部新临时 fd 在 fsync 前落实 journal 精确 mode，active pointer 也记录和恢复 mode。`noLinks` 直接 lstat，dangling 不再被视作不存在。

最后的生产写入链修复没有停在 store 内部：`patch_cli` 将 `beforeAtomicReplace` 接到完整 journal 的 `assertTransactionWrite`，core 的 backup/app/manifest/revert 在 temp 完成并 fsync 后、rename 紧前调用该守卫；准备时缺失而后来出现的 backup 也在 exists-skip 分支执行守卫。守卫验证目标声明、待发布 image 摘要与当前 before/after 摘要/mode，并拒绝链接。store rename/unlink、pointer、各恢复写及 metadata 同样在实际变更前重新检查；恢复完成后终验精确 hash/mode，再清 fence。非受管路径保留原行为。

最终独立验证（均为冻结实现上实际执行）：

| 命令 / 检查 | 结果 |
|---|---|
| `node /private/tmp/ag260-T22-managed-x2bIhB/reviewer-core-link-fixed.cjs` | 退出 0；原 core 真实写链反例现在拒绝，原 dangling link、其他现场和 fence 保留，完整恢复预检没有局部恢复 |
| `node /private/tmp/ag260-T22-managed-x2bIhB/reviewer-fixed-contracts.cjs` | 退出 0；原两项 P1 修复契约、正常官方样本 generation 冷 acquire、非法 root/execute 拒绝、umask `077` 下 before `0644` / after `0755` / committed `0755` 精确重建均通过 |
| `node --test --test-name-pattern 'journal-owned\|production core publication\|fresh' tests/test_patch_core.js tests/test_managed_agy.js` | 14 tests / 14 pass / 0 fail / 0 skip，退出 0；覆盖 apply/revert 唯一恢复、backup dangling/foreign、app foreign（含 temp 完成后）、manifest foreign、正常提交与 shared guard |
| `node --test --test-name-pattern 'publication deletion' tests/test_managed_agy.js` | 1 test / 1 pass / 0 fail / 0 skip，退出 0；null 删除与恢复写入紧前出现 foreign 时均保留未知内容 |
| 最终实现与报告定向 `git diff --check`、报告空白检查 | 通过 |

日志分别为 `reviewer-core-link-fixed.log`、`reviewer-fixed-contracts-final.log`、`reviewer-final-write-boundary-tests.log`、`reviewer-final-delete-recovery.log`，位于上述临时证据根。

本 reviewer 另读取了 coder 提供的完整 app 生产 CLI 三项签名故障演练结果（backup dangling / app foreign / revert foreign）；该证据与真实 CLI 接线一致，但不当作 reviewer 独立运行。主控正在最终冻结候选上执行带全部样本的标准 npm/治理与隔离演练，最终输出由主控另行记录。本次独立复审不重复完整 npm，也不将中间失败日志改称最终成功。

该阶段证据边界：本 reviewer 未执行真实 T22 安装/启动/UI、Windows 真实运行或 Git 发布。当时两项代码 P1 已闭合；后续真实入口发现的新问题另记如下。

### v2 标准门禁成功、真实 bundled Electron 入口阻断（历史）

- **已核实主控日志**：`full-test-v2.log` 退出 0，Node 219 tests / 210 pass / 0 fail / 9 Windows skip，Python 34/34。没有将 Windows skip 表述为平台真实验证。
- `rehearsal-v2.log` 与 `rehearsal-results.json`：完整 app 11 项隔离演练成功，`exactAppRestored`、`unknownSharedPreserved`、`legacyManifestUnchanged`、`generationHistoryPreserved` 均为 true。此演练运行于普通 Node。
- **P1-3 事实**：实际命令入口以 `ELECTRON_RUN_AS_NODE=1` 运行 IDE bundled `Contents/MacOS/Electron`。`real-install-v2.log` 显示临时 app 已签名，但清理时 `fs.rmSync` 对 `node_modules.asar` 抛 `ENOTDIR ... rmdir`。Electron 的 ASAR 虚拟文件系统使普通 archive 在目录盘点/清理上与物理文件语义不同，之前普通 Node 测试没有覆盖该差异。
- 主控已验证失败发生在真实发布前：真实 14 项当前文件完全匹配 before、deep strict signature 通过；受管根仅有准备好的 generation，没有 active/fence/journal/lock。此处为主控执行证据，本 reviewer 没有操作真实安装。
- 风险与边界：仓库实际 macOS wrapper 使用 bundled Electron，该入口失败是高概率集成中断，不能以普通 Node 样本成功放行。返修仅限 CLI 入口使用物理文件语义，避免将 archive 当目录遍历/删除；应在 require fs 前明确设定，或使用标准 original-fs。不得改变实际 IDE 正常运行的 ASAR 语义。
- 验收契约：用真实 bundled Electron 对完整隔离 app/profile 执行 production install、幂等与 revert；确认 `.asar` 在 inventory/清理中是物理普通文件，clone 临时目录确实清除；同时验证现有 JSONC locale 编辑仍能加载安装内 parser，防止关闭 ASAR 后破坏模块加载。普通 Node/Windows 路径保持原行为。复审仅覆盖该入口差异，前述 P1 合同继续保留。
- 当前状态：v3 入口返修与相应样本验证待复审，真实安装已安全阻断；最终治理待文档/architect 记录收口后由主控重跑，初轮治理已通过。

### v3 bundled Electron 入口复审：通过

- 入口修复仅在 `patch_cli.js` 首次 require 前，对 Electron 宿主设置 `process.noAsar = true`。普通 Node 不进入该分支；受管运行时/IDE 业务 bundle 未加入该设置。CLI 处理 app archive 时使用物理文件语义，JSONC parser 仍从已有物理 `node_modules/jsonc-parser` 加载。
- 最终冻结 `patch_cli.js` SHA-256 为 `8185321bdff6c17f59508c5b6812a77f4fd4ec18e16049f765e021d8e7b70074`；`tests/test_managed_agy.js` 为 `97b49030332155089ef458878526ee07ce5f66750d396b8b96b177756ebafd22`。manager 仍为 `bf64e3b5e7523615f87f2575b56368199ea8b371b8f0ab9247e8067caa2c3dd6`，前述恢复/写入守卫实现未变化。
- **独立实际命令**：显式设置 `ANTIGRAVITY_BUNDLED_ELECTRON` 为当前 IDE bundled executable、`ANTIGRAVITY_MANAGED_APP_SAMPLE` 为只读 clean app 样本、`ANTIGRAVITY_MANAGED_AGY_SOURCE` 为官方 agy 样本，执行 `node --test --test-name-pattern 'actual bundled Electron' tests/test_managed_agy.js`。
- **实际结果**：2 tests / 2 pass / 0 fail / 0 skip，退出 0，69335.900125 ms；日志 `/private/tmp/ag260-T22-managed-x2bIhB/reviewer-electron-v3.log`。
- 第一项通过 production CLI 在实际 bundled Electron 进程中对唯一临时 app/profile 进行安装、幂等与恢复，实际系统签名验签；`.asar` 在 inventory 中为单个普通文件，两个签名 clone 都已物理清除，整个物理 app inventory 精确恢复。第二项及完整 app 断言均验证已有 JSONC argv 确实变为 `zh-cn`，BOM、注释、其他字段与超出安全整数范围的大整数原始文本保留，排除了 parser 失败仅 warning 的假通过。
- **P1-3 闭合**，不再以普通 Node 成功替代 bundled Electron 入口证据。此前 P1-1/P1-2 的已验证合同保持有效；本次没有扩展其他审计或重复完整 suite。
- 最终边界：独立二审通过，未发现当前未闭合 P0/P1。真实安装/启动/UI、最终治理和 L3 architect 验收仍由主控在原授权边界内完成；本 reviewer 未执行这些写入或发布动作。

### v3 真实来源扩展属性差异：P1 阻塞（历史）

- **事实**：主控以 v3 bundled Electron 入口运行实际安装，在临时 app copy/sign 后报 `candidate changed unsupported extended attributes`（`real-install-v3.log`），发生于 `cloneSignedCandidate`、`beginTransaction` 之前。ASAR 修复有效，没有回退。
- 根因边界：实现只特判 quarantine，要求其余全部扩展属性在 copy/sign 前后原值一致。真实来源 app 与之前 T21 clean 样本的 OS 元数据不同；当前拒绝规则尚未区分签名/启动和用户必须保留的属性，与系统自动变化元数据。具体 key 与影响仍待只读取证，不在缺少证据时泛化为可忽略。
- 主控正在复核真实 14 项 before、deep strict signature 和 root 无 active/事务状态。本 reviewer 没有写真实 app，也没有操作真实备份/共享槽或结束进程。
- 修复/验收边界：先只读真实 app，将 copy/sign 全部放在临时 clone，取证只记 relative path、attr key 与前后摘要，不记录原始值。基于这个实际反例制定最小精确策略，用户属性与签名/启动相关属性仍须保留/拒绝未知变化；系统自动属性的处理须有实证，不能泛忽略 `com.apple.*`。candidate 比较与真实 baseline 复查采用一致契约。真实来源完整候选与保留用户属性的负向测试通过后，再复审该边界，不重做全量审计。
- 当前仍为 P1 阻塞，真实安装/UI 链路未完成。

### 扩展属性实证与有界修复意见（待 architect 定稿/实现）

- 独立读取三份 hash-only 证据：`real-metadata-differences.json`、`metadata-copy-only.json`、`metadata-normalize-atomic.json`。19,108 处差异的唯一 key 为 `com.apple.provenance`，全部为同一组 11-byte 前后摘要；source attrs 前后未变。Info.plist 的 copy-only、尚未 codesign 的副本已经发生相同变化。
- 临时对象试图恢复旧 provenance 时命令退出 0，但读回仍是新摘要；标准 cp-p/write/fchmod/fsync/rename 同样留下新摘要。相邻自定义 `com.example.user-preserved` 在 copy 前后长度/摘要一致。这些是本机观察，支持该精确 key 由系统控制的推断，不作为所有系统属性可忽略的依据。
- reviewer 意见：可由 architect 明确将**精确 `com.apple.provenance`** 排除出 byte-equality / 原值回滚承诺；不主动写、删、伪造或把 clone 值灌入真实 app，而接受 OS 在受控 copy/rename 中自行赋值。quarantine 继续原 journal 协议，其他未知/user/签名属性仍严格保留，foreign write-time 保护不放宽。
- 实现须共享一个精确 key 策略用于 candidate 比较与真实 baseline 的两次复查，保留摘要诊断。验证须证明仅该 key 变化可过、其他系统/用户 key 变化仍拒绝，并在真实来源的临时 clone 上签名、发布及恢复。不能据此宣称 Gatekeeper/真实启动没有影响，后续真实 launch/UI 门禁仍保留。
- architect 随后批准更严格的最终边界：仅 candidate 和本事务替换后 rollback 的等价比较例外；source 两次 prewrite baseline 仍对全部原始 attrs 严格比较，其他 key、quarantine 与 user attrs 不变。不承诺该单 key 原值回滚，不称其安全无关；透明保留 presence/length/hash 证据。此最终边界替代上述初步共享 source 归一比较建议。
- 当前等待 coder 的有界实现/证据及复审，未自行放行或扩大属性集合；真实 launch/UI 仍是必需后续门禁。

### v4 精确 provenance 策略复审：通过

- 最终冻结 `patch_cli.js` SHA-256 为 `fb1e8a3be50b9ed556e3a2c9b93696a2fa0bb27236b391c72e0b0d58a5b0ac08`，`tests/test_managed_agy.js` 为 `b87846950c54c7a245a87160a0ccd62658acf1fc0858753c6b945f29bd4b3b1e`。manager `bf64e3...` / core `21e725...` 与已通过的写入守卫版本相同。
- `compareCandidateAttributes` 仅在候选等价比较中排除精确 `com.apple.provenance`，给出 key、policy、分组 count、示例 relative path、presence/length/hash；不返回原值，不对该 key 执行 xattr 写入、删除或规范化。quarantine 仍进入原 journal，其他 attrs 差异仍拒绝。
- **源保护未放宽**：clone 返回的 `attributes` 仍是完整原始 map；真实源在候选准备后、写入前的两次 `applicationAttributes(appPath)` 检查仍严格比较全部原始属性。helper 仅删除局部副本中的候选比较 key，不修改原 map。前述 owner/mode/no-links/hash 和完整 journal 写入/恢复守卫没有变化。
- 独立运行 `node --test --test-name-pattern 'candidate metadata tolerates' tests/test_managed_agy.js`：1 test / 1 pass / 0 fail / 0 skip。验证精确 key 可变、诊断不含原值，而 user / FinderInfo / macl / lastuseddate / provenance.extra 的变化仍拒绝；quarantine 保留原协议。
- 独立以实际 bundled Electron 执行 `reviewer-v4-real-candidate.cjs`：从真实 app **只读**构建完整临时 clone，实际系统签名与 strict 验签通过；触发 19,108 处唯一 11-byte provenance 转换；`sourceRawAttributesUnchanged: true`、`strictCandidateSignature: true`、`cloneCleaned: true`。日志/摘要为 `reviewer-v4-real-candidate.log/.json`，没有记录原始属性值。
- 已读取 coder 的 `metadata-v4-actual-electron.log`：3 tests / 3 pass / 0 fail / 0 skip。该实际 bundled Electron 测试只读复制真实 app、只读校验原始备份后在临时副本恢复官方 baseline，执行 install / 幂等 / revert；`out/main.js` 自定义 user attr 在真实 atomic 替换及恢复后保留，quarantine 精确恢复，JSONC BOM/注释/大整数文本、物理 ASAR、clone 清理及 deep strict 验签均有强断言。此完整链为 coder 执行证据，不混称 reviewer 独立运行。
- **P1-4 闭合**。最终独立二审通过；本次只复核该实际元数据边界，没有重做完整 suite 或扩大属性例外。
- 保留的限制：**不承诺 `com.apple.provenance` 原始字节恢复，不声明它安全无关，也不承诺所有元数据字节完全相同。** 其他属性、文件内容/mode、quarantine 与用户属性仍按原契约保护。真实安装后的 launch/UI、最终治理及 L3 architect 验收由主控继续执行；当前报告不是实际 UI 已验收或可发布的声明。

### v4 真实安装/UI 已有主控证据，更新协议 P1（历史）

- 已读取主控 `real-installed-proof.json`：真实受管 1.5.0 后端、14 项文件及原始备份 hash、strict app signature、共享 agy/legacy 不变、旧 IDE manifest 原字节归档均有证据。该真实写入和检查由主控执行，不是 reviewer 操作。
- `real-ui-http-v4.json` 记录实际 IDE DevTools 重定向请求 HTTP 200、经典脚本语法与 SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`，与受管预编译 cache 一致；`real-ui-v4-observations.json` 记录 fresh GUI / reload 及若干中文设置、模型/用量、升级文案和历史工具状态观察。该 UI 证据不扩称全部界面覆盖。
- **P1-5 事实**：实际 READY 后提示为 `available_unsupported`，版本仍是支持的 1.5.0。`official-manifest-identity.json` 记录官方 manifest URL 指向 `.tar.gz` 发布资产、manifest SHA-512 以 `833a...` 开头，而支持 catalog 的 `officialSha512` 为解包后原始 agy、以 `7b57...` 开头。runtime 的提示匹配和 manager 的显式下载路径都直接比较这两个身份，已支持发布被误判，显式更新也会拒绝。
- 修复契约待 architect 定稿：源码 catalog 应区分 transport 与 raw 身份；只接纳支持 catalog 的固定 transport/格式/固定 entry，先验证发布资产，再有界获取 raw binary，继续原 raw hash、Google 签名、内嵌 ZIP/source、cache/rules 与事务门禁。manifest 不能扩充支持身份，未知资产/entry/raw 必须保留 active。
- 启动 READY 提示仍只能查询 manifest，不能下载或切 active；显式更新才可以下载。需同时检查旧六小时提示缓存，避免新协议修复后仍复用旧 `supported:false` 作为新协议验证证据。
- 随后读取 `official-transport-proof.json` 与 `official-transport-raw-proof.json`：实际下载资产为 61,387,232-byte tar.gz，SHA-512 精确为 manifest 的 `833a...`；唯一 ordinary entry 为 `antigravity`，其 stdout 原件为 201,432,752 bytes、SHA-512 精确为 catalog 的 `7b57...`，Google Developer ID 验证有效。transport/raw 分离已有实际归档内容证据，不仅是根据 URL 后缀推断。
- 当前仅准备这个实际更新接口的有界复审；现有可用 v4 保持运行，不扩展其他业务或重新全量审计。

### v5 transport/raw 与旧提示缓存复审：通过

冻结源码身份：

- manager SHA-256：`89021c028ca4c9d203935f55a1f48bd547252cf6f70c64211c3e2291cc666067`。
- profile SHA-256：`d1c0b2c911dc8c45d4c82d29d98ef211fb2e74c52957907fde5514160ea8ff01`。
- runtime SHA-256：`eb5f858e59dde03e9968fee0514479a291e7372021c1b973fea212b9f93531f7`。
- CLI 保持 v4 `fb1e8a3...`；core 写入/恢复守卫版本未变。

**P1-5 闭合。** 源码 catalog 分别固定 transport SHA-512/SHA-256、tar.gz 格式、固定普通文件 `antigravity`、压缩/原件大小，与官方 raw 双摘要。manifest 的所有非 null 摘要必须匹配同一 raw 或 transport 身份；空缺、无效、交叉或未知身份拒绝。archive 摘要没有加入可执行 runtime 摘要集合，manifest 不能扩充支持目录。

显式更新先按平台/架构/IDE binding 选择支持资产；下载受超时和大小限制。归档先验证双摘要和输入大小，再以 `/usr/bin/tar` 有界列出唯一 ordinary fixed entry，以有界 stdout 获取原件，不在文件系统任意解压。随后仍需 raw 双摘要、Google Developer ID、既有内嵌 ZIP/source、规则/cache、签名 generation 与原事务门禁。内部 `transportSourcePath` 只为本地已下载 pinned archive 测试免网络，不免校验，也没有新增公开 CLI flag；原 raw 导入接口不变。

READY 提示只请求平台 manifest，不请求资产或切 active。持久和内存提示绑定 `hash({policyVersion: 2, profiles})` 与 selected generation。旧合法无绑定缓存（包括错误的 `supported:false`）视为 stale 并查询一次；绑定匹配才在六小时内复用。半绑定/损坏字段仍产生明确 `status_cache`，不伪装更新成功，也不阻断本地 acquire。

最终独立验证：

| 命令 / 检查 | 实际结果 |
|---|---|
| `node --test tests/test_managed_runtime.js` | 11 tests / 11 pass / 0 fail / 0 skip，退出 0；包含双身份、缺失/交叉摘要拒绝、无下载/不切 active、旧 false 缓存迁移、重启/catalog/active context 与损坏缓存 |
| 设置本地官方 archive 后，`node --test --test-name-pattern 'official raw and transport\|pinned tar transport\|archive extracts' tests/test_managed_agy.js` | 3 tests / 3 pass / 0 fail / 0 skip，退出 0；包含唯一普通 entry、链接/重复/越界/未知 archive、tar 错误及错误 raw 拒绝 |
| 实际 bundled Electron 执行 `reviewer-v5-archive-chain.cjs` | 退出 0；复用已下载官方 archive，实际 tar/Google 签名/原 ZIP/cache/generation 完整链通过，cache 为 `361cb5...`，标题 applied；没有网络访问或 active pointer 写入 |
| 最终源码/测试及报告 `git diff --check`、报告空白检查 | 通过 |

日志/摘要分别为 `reviewer-v5-runtime.log`、`reviewer-v5-transport.log`、`reviewer-v5-archive-chain.log/.json`，仍位于同一临时证据根。独立验证只写唯一临时 generation 并清理，没有触碰真实安装或共享槽。

另已读取 coder 的 `transport-update-targeted.log`（4/4，包括实际 bundled Electron 隔离 production CLI update → 幂等 → 未知 archive 拒绝且 active/script 不变）与 `runtime-transport-hint-repair.log`（11/11）。该完整 app 更新链属于 coder 证据，不冒充本 reviewer 独立运行。

最终状态：本次受限协议复审无 P0/P1 阻塞。主控正在最终冻结源码上执行完整离线门禁，随后按已有授权使用真正 `--update-managed` 默认官方 manifest/download 连接与实际 hint/UI 复验；本报告没有将该待执行真实网络更新声明为已完成。Windows 真实运行与 Git 发布仍未由本 reviewer 执行，既定 provenance 单 key 回滚限制不变。
