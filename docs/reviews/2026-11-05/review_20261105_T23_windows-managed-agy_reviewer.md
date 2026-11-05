# T23 Windows 受管 agy 独立审查

## 当前结论

源码定向独立复核通过，三个 P1 均已修复并经独立反例复测关闭，没有剩余已确认 P0/P1。确认的问题为首次备份发布后的恢复允许集缩小、恢复预检后的进程状态变化未被复核、准备期并发提交会丢失已内嵌身份。最终 v2 完整回归和主控架构验收仍待收口，不能用本报告的定向结果替代。

本结论限源码、合成 fixture、真实 Windows NTFS 和临时原件副本；不代表日常 IDE 安装、真实 UI、未来官方 release 或 Git 发布验收。主控保留 L3 最终架构验收。

## 审查对象与方法

- 基线：`dev / b6c066a09da8fd475d125180264d8635f7a05985`，本次实现未提交。
- 初始冻结副本：`%TEMP%/ag260-T23-LLBNeJ/中文 回归/source`；独立重算 `source-snapshot-sha256.json` 全部 233 文件，0 mismatch。
- 修复复核：与上述冻结副本逐文件对照工作区 `patch_cli.js`、`patch_core.js`、`managed_agy.js` 及对应新增回归。P1-3 最终复核对象为 `%TEMP%/ag260-T23-LLBNeJ/中文 回归 v2/source`；独立重算 `source-snapshot-v2-sha256.json` 全部 234 文件，0 mismatch。v2 完整回归仍待主控收口。
- 场景与选档：`code_complex / gpt-6.1-sol / xhigh / independent_context`。难点为官方产品准入到 IDE 内嵌 tuple、manifest/runtime 的权限流，以及 NTFS ACL、原子发布、active/fence/journal 和失败恢复的交叉不变量；与指派匹配，没有按文件数或风险等级代替选档理由。
- 返修复核沿用同一实例与 `sol_xhigh`（previous/current 均为 `gpt-6.1-sol / xhigh`），仅核对 P1-3 原反例、快照输入及锁后检查；理由与当前任务匹配，未扩大已关闭范围。
- 已读根/测试/文档规则、reviewer 角色、任务、code-review-checklist、implementation-verification、git-workflow、defect-investigation。无 `.codegraph`，未索引、未递归委派。
- 仓库唯一写入为本报告；诊断脚本与日志保存在独立 `%TEMP%/ag-t23-review-24ee8304818646d79a9805cc7ac3c4d8`（下称独审证据目录）。未修实现、暂存、提交、推送、下载、控制 UI、结束真实进程或改写真实用户配置。

## 问题

### P1-1：首次安装发布备份后，CLI 显式恢复拒绝合法 journal（已修复并独立复测）

- 文件/链路：初始冻结版 `patch_cli.js` 的 `recover-managed → buildCandidates → coreBackupPlan → allowedTargets → recoverTransaction/loadTransaction`。
- 事实：`coreBackupPlan` 只把当前不存在的备份加入 `plan.files`。首次 journal 原本声明的备份一旦落盘，就不再出现在恢复入口的允许集中；`permittedTarget` 因此拒绝同一个合法 journal。
- 独立复现：`recover-probe.js` 使用小型 IDE/规则 fixture 与生产 NTFS journal。17 个声明目标中，先发布 1 个备份，CLI 返回 `journal-invalid / invalid managed journal record`；发布全部 8 个备份和首个 app 文件、但尚无 core manifest 时，再次返回同一错误。两次均核对全写集哈希保持、fence 留存。第二次 `partiallyPatched=true`，恢复入口重建的 `plan.files` 只余 manifest 1 项。
- 反证：`countercheck.js` 对同一现场使用由固定 producer 目标推导的完整备份路径恢复，得到 `state=restored`，全部 before-image 精确重现并清除 fence。`buildCandidates` 实际能够利用已写备份重建；partial marker 不是本例主根因。
- 风险/同类面：首次安装和新增备份的更新中断后，官方恢复入口无法解除启动 fence；Windows/macOS 共用该入口。
- 修复边界：允许集由固定 producer 目标、全部对应版本绑定备份和 core manifest 构造，不随当前是否已发布缩小；不信任 journal 自报目标，也不放宽整个备份目录。
- 已复核实现：`patch_core.js::managedRecoveryTargets` 复用既有 `allowedRestoreTargets/safeBackupName/versionBackupDir`；CLI 恢复不再重建翻译候选或按缺失备份派生允许集。
- 独立验收：新增生产 CLI 回归 1/1 通过，涵盖已发布备份、部分 marker、manifest 缺失、foreign backup 拒绝且目标不变、合法 restored 与幂等。日志 `fixed-cli-recovery.log`。

### P1-2：恢复预检期间进程变为运行后仍继续改写（已修复并独立复测）

- 文件/链路：`managed_agy.js::publishTransactionFiles/recoverTransactionLocked/activateTransaction → writeState → atomic`。
- 事实：冻结版在批次开头检查停止状态，最终 mutation 回调只复核 journal 声明及目标内容/ACL。完整预检和多次原生查询之后，没有再次查询进程状态。
- 独立复现：`process-race-probe.js` 用真实 NTFS journal，将 `isProcessRunning` 的合成状态在目标首次预检读取后从 `false` 切为 `true`。恢复仍把目标由 `after` 改回 `before`，返回 `restored` 并清除 fence；进程探针仅执行两次，均早于变化。没有启动或结束真实进程。
- 风险/同类面：显式恢复、批量文件发布、active 发布，以及 macOS quarantine mutation；在已出现运行/未知状态后继续修改安装文件，违反停止门禁。
- 修复边界：保留全写集预检，并在最终文件/删除/active mutation guard 和真实 xattr mutation 前重新执行停止检查；`true` 或探测抛错都拒绝写入，保留 journal/fence。
- 已复核实现：`assertJournalImage` 必传 transaction/options 并在目标状态复核后 `assertStopped`；单文件、批量发布、active、before/after 恢复调用均传入。`writeMetadata` 在实际 xattr 写入前执行同一门禁。
- 独立验收：`fixed-process-probe.js` 重跑原反例，现返回 `process-running`，探针为 `[false,false,true]`，目标保持 `after`、journal 保持 `prepared`、fence 留存。主控另提供 publish/recover/active × running/unknown 六变体的实际回归通过日志 `process-mutation-recheck.log`；该六变体计入作者证据，不冒充独审执行。

### P1-3：准备期完成的并发提交被接纳为新 baseline，旧 trustedConfig 会删除新内嵌 tuple（已修复并独立复测）

- 文件：`patch_cli.js`，读取 `configOptions.trustedConfig`、准备 generation、构建候选、`cloneWindowsCandidate` 与 `beginTransaction` 的顺序。
- 事实：trustedConfig 在操作开始读取一次；二进制/前端准备结束后才冻结 clone baseline，并在更后方获取事务锁。若另一 writer 在这段准备窗口完整提交，clone 会接受其新文件作为 baseline，但候选配置仍来自旧 trustedConfig。
- 独立复现：`stale-config-probe.js` 使用小型 IDE/规则 fixture、真实官方 1.4.12 原件和生产 CLI/NTFS 发布。当前 CLI 读旧配置后，在 `prepareGeneration` 返回前，合成另一 writer 用正常 `core.applyPatch` 完整发布含新增合法 tuple 的 IDE/manifest，回读确认 4 个 profiles；当前 CLI 继续通过其余门禁，返回 `ok=true, changed=true`，最终配置只剩 3 个 profiles，新增 tuple 消失。日志 `stale-config-probe.log` 中 `concurrentTuplePreserved=false`。
- 证据边界：新增 99.0.0 tuple 和并发 writer 为可控合成 fixture；当前 CLI 的 1.4.12 原件、签名、generation、NTFS journal 与文件发布使用生产代码。该证据不声称真实未来 release 获得准入，也不声称运行了两个真实并行 CLI 进程。
- 违反契约：已内嵌的旧 tuple 应保留以支持回退；并发或外部安装文件变化应拒绝覆盖，不能因变化早于 clone baseline 而被静默接受。
- 风险/同类面：两个显式更新/安装在准备期交错时，后发操作可能移除刚提交代所需身份；代仍留在磁盘，但未来 rollback 无法选择其 profile。已有 active、幂等切代、恢复后旧身份保留也应检查相同读配置到提交的窗口。
- 最小修复边界：将读取可信 IDE 配置时的 main/extension/core manifest 身份绑定到本次操作；取得事务锁后、安装文件或 active 写入前拒绝这段准备期的变化，或在锁内重新读取并重建完整候选。不能只在更晚的 clone baseline 后检查，也不能由 generation manifest 回填身份。
- 验收：保留本反例，要求拒绝 stale preparation 并完整保留并发提交，或明确合并已可信身份后重建全部候选；补已有 active/仅切代路径与 manifest/扩展单独变化反例。
- 已复核 v2 实现：在读 trustedConfig 前捕获 main、extension、core manifest、active 的内容指纹；generation 准备后、clone baseline 冻结后、普通写入的锁后 `beforeWrite` 均重查。同内容分支在完整 core/应用校验后重查；active-only 分支在 `beginTransaction` 返回后再查。恢复不依赖这些准备输入。发生变化要求重试，并沿既有 journal 恢复或保留冲突现场；不从 generation manifest 补充身份。
- 独立原反例复测：冻结 v2 返回 `ok=false`，原因为 `managed preparation inputs changed; retry against the current installed configuration`；并发新增 tuple 保持，profiles 为 4→4。日志 `stale-config-probe-v2.log`。
- 独立锁后边界：同一小型生产 CLI fixture 在 active-only `beginTransaction` 返回后（journal records=0）向合法 core manifest 追加换行；操作拒绝，完整 Buffer 断言并发清单字节保留、active 仍不存在，既有 journal 恢复完成并清除 fence。日志 `stale-config-after-lock-v2.log`。该模式未注入新增 tuple，初始/最终均为 3 profiles；日志末尾通用打印的 `concurrentTuplePreserved=false` 不用于此模式断言。
- 复核结论：原丢更新反例及锁后 active-only 边界均已关闭，没有残余可复现 P1-3。输入覆盖与各调用分支的静态检查未发现漏检；未为本轮返修重跑已关闭的其他健康范围。

## 其余关键链路结论

- 官方来源/摘要门禁先于新 Google 签名准入；未知本地 Google EXE 不能只靠签名成为产品。固定清单、固定 Google Storage 产品路径/版本/平台、所有提供摘要均参与校验。
- 动态准入只经本实例私有 token/profile 状态进入内嵌配置；generation manifest 只能选择配置已有完整 tuple。前端映射以真实 source 指纹选择，清单的 `verified/rulesModule/frontendMode` 不能授权翻译。
- 运行时检查实际原件/运行件/缓存摘要、active/fence、IDE 身份、NTFS owner/DACL、链接/重解析点和 owner 的路径/PID/启动身份/祖先链；未知前端交付原文。冷/热运行态没有编译、资产下载或 PowerShell 回退。
- Windows 运行态权限拒绝与进程身份逻辑的实际证据限本 Windows 主机；macOS 保留既有分支，未独立运行 macOS 真签名/文件系统/UI。
- 没有把 core manifest 的哈希一致性当成独立签名；本审查采用任务约定的安装内 IDE 代码信任边界。

## 独立实际验证

工作目录为初始冻结副本，另有注明者除外；日志均在独审证据目录。

| 命令/验证 | 实际结果 | 层级 |
|---|---|---|
| SHA-256 inventory 重算 | 233 文件，0 mismatch | 冻结源码一致性 |
| `node --test --test-name-pattern='dynamic admission fixture\|Windows actual private DACL\|Windows actual reparse' tests/test_managed_agy.js` | tests 9 / pass 8 / fail 0 / skipped 1；`admission-acl.log` | 合成 OS/网络签名 fixture + 真实 NTFS ACL/重解析 |
| 显式传入真实 1.5.0 原件，单跑 `dynamic admission fixture reuses an authorized frontend map` | tests 1 / pass 1 / fail 0 / skipped 0；`frontend-map.log` | 补齐上一命令唯一样本缺失项，后端签名仍为合成 fixture |
| `node --test --test-name-pattern='Windows reader\|Windows cold runtime\|manifest mutation\|embedded admitted tuple\|Windows fixed official hint\|Windows managed owner\|managed owner validation' tests/test_managed_runtime.js tests/test_hub_loader.js` | tests 9 / pass 9 / fail 0 / skipped 0；`runtime-owner.log`；native runtime calls 11 / PowerShell 0 | 真实 Windows 权限探测 + 合成运行字节/owner/本地 HTTP |
| 工作区单跑 `CLI recovery keeps published first-install` | tests 1 / pass 1 / fail 0 / skipped 0；`fixed-cli-recovery.log` | 生产 CLI + 小型 IDE fixture + 真实 NTFS |
| `recover-probe.js` 与 `countercheck.js` | 两种中断形态均复现 P1-1；完整 producer 目标可精确恢复同一 journal | 独立反例与反证 |
| `process-race-probe.js` 与工作区 `fixed-process-probe.js` | 冻结版复现 P1-2；修复版拒绝并保持目标/journal/fence | 真实 NTFS，合成进程状态 |
| 工作区 `stale-config-probe.js` | 生产 CLI 返回成功，合成并发提交的 tuple 从 4 减为 3 | 独立 P1-3 反例 |
| v2 SHA-256 inventory 重算 | 234 文件，0 mismatch | 最终返修冻结源码一致性 |
| 冻结 v2 重跑原 `stale-config-probe.js` | 拒绝 stale preparation，并发 tuple 保留 4→4；`stale-config-probe-v2.log` | 生产 CLI + 真实 1.4.12 准入/NTFS + 合成并发提交 |
| 冻结 v2 `AG_REVIEW_STAGE=after-lock` | 锁后清单变化拒绝，完整并发清单字节保留、active 不变、journal 恢复清 fence；`stale-config-after-lock-v2.log` | active-only 生产 CLI / 真实 NTFS |
| 工作区 `git diff --check` | 退出 0 | 格式 |

## 作者证据与剩余边界

已读取主控提供的 `windows-cli.log`：临时真实样本 install 1.4.12、幂等、非法源拒绝、update 1.5.0、rollback、recover-noop、revert 成功，1576 次 native 调用、PowerShell 0；`core-journal-recheck.log` 为 12/12 通过，覆盖真实 NTFS core apply/revert、third-party 与 dangling link 拒绝。这些属于作者/集成证据，未重复约八分钟的整条样本生命周期。

生产 CLI 中断与 third-party 端到端样本必须覆盖：P1-1 已证明 backend/core 绿色不足以覆盖恢复入口；新增恢复回归已覆盖该缺口，P1-3 的原生产 CLI 反例与锁后 active-only 边界也已独立验证拒绝并保留并发状态。无需为这些已验证故障再重复整条八分钟生命周期。

主控报告初始 v1 完整 `npm test` 为退出 0：Node collected 266 / pass 240 / fail 0 / skipped 26，Python 34/34。v1 仍含本次发现的三个问题，故只记录为作者历史回归，不作为最终 v2 验证。最终 v2 完整 `npm test`、治理与冻结版本收口由主控提供；本次返修复核时仍在执行，不能以 v1 或定向绿色替代。

未执行日常 IDE 写入/回滚、真实进程中断、真实 UI、真实未来 release 下载准入、macOS 实机链或 Git 发布；这些不在本次授权内。
