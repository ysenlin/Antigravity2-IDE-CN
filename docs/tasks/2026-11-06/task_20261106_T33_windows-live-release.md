# T33 - Windows 旧版 agy 实装与源码发布

> 角色：coder
> 负责人：主会话执行安装与 Git；独立 reviewer 只读复核
> 需要技能：releasing-antigravity-localization、git-workflow、implementation-verification、task-writing、code-review-checklist、agents-route
> 状态：release_ready（源码与实装已验收；Git提交后执行引用发布，最终远端结果见本次交付回复）
> 风险等级：L3
> 审查策略：独立 reviewer；主控 architect 最终验收

## 目标与范围

按用户当前授权拉取最新 dev，在 Windows 本机实际 agy 版本上安装验证，通过后提交、快进 main、迁移既有 2.6.0 annotated tag 并推送。源候选 `21c60c80743d80499ec67a27842fe0f85ecedf6c`；拉取前工作区干净。实际 IDE 2.6.0 / `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，既有受管 agy 1.5.0；PATH 的独立 agy 1.4.12 不作为安装目标。不执行显式后端升级。

## 允许修改与禁止修改

- 允许：本任务、对应 reviews/work 证据、`docs/architecture/CURRENT.md` 当前证据边界；`tests/test_managed_agy.js` 的过期macOS负向断言修正；精确目标 IDE 和现有外部备份/受管事务；dev/main/2.6.0 refs。
- 禁止：其他应用、用户会话/业务数据、共享 agy 字节、历史 tag、无关源代码和个人 Skill。
- 安装目标为本机 LocalAppData/Programs/Antigravity IDE；独立 Antigravity.exe 不关闭。

## 实现清单

1. [x] 干净工作区 fetch / ff-only 拉取并记录原 tag object `7e383d452eeed9f22171787310fdb2f4c64851ee`，原 peeled `5cc50995172ec9a38938915e0dea1ced0f61091a`。
2. [x] 核验版本、精确进程、manifest 和受管代；冻结本机保护对象摘要。
3. [x] 临时副本候选、语法/JSON、安装/幂等/精确恢复；定向测试当前 Windows 合约及151/152回归。
4. [x] 使用生产入口实装，重复安装和 --check，启动真实窗口并核验后端归属/HTTP交付/UI。
5. [x] 独立复核及主控最终验收，形成可提交任务证据。
6. [ ] 提交本快照后执行 main 快进、annotated 2.6.0 标签迁移、expected-old lease 原子推送和远端复查；这是本任务源码快照之后的操作，结果以远端refs与最终交付回复为准。

## 验证契约与命令

- 目录为仓库根。`node patch_cli.js --check --install-dir <精确安装根>` 只读，必须版本/commit/当前哈希全通过。
- Node 定向测试：patch_core、live_sample_integration、managed_agy、managed_runtime、managed_windows_cli、hub_loader、hub_151、hub_152；干净样本只从已验证官方备份重建到唯一临时目录，独立配置/备份根。
- 临时生产 runInstallation 使用显式 installDir/root/backupRoot 和隔离语言包路径；不得使用真实 argv。覆盖 install/check/idempotence/revert，所有原件摘要相同。
- 正向：旧1.5.0继续可用、新配置进入安装；负向：原有门禁测试证明漂移拒绝；边界：旧代和共享槽保持；回归：151/152完整消费与消费者保护；真实链路：本机生产安装/启动。
- 实写前用生产精确进程门禁；状态不明停止。失败保留外部 journal/备份并只用生产恢复，不覆盖原备份。
- Git：`git diff --check`、任务文件暂存清单、annotated tag peeled 等于已验 main；推送前远端 refs 与初始值一致，tag 使用 expected-old lease。
- 关键验收失败则 blocked；两轮返修不收敛重新界定根因，不修改产品门禁制造通过。

## 调度

- scene_id=code_moderate；reviewer 为 sol_medium / gpt-6.1-sol medium，independent_context，new。理由：复核现有 Windows 安装/备份和旧代兼容链路，不重审已冻结 Mac 全部实现。主控负责全部实写与发布；reviewer 只读源码/证据并运行隔离测试。没有 .codegraph，跳过代码图。

## 结果

详细分层证据见[执行记录](../../work/2026-11-06/T33-windows-live-release.md)。初跑225项：184通过、3失败、38跳过；修正一项过期Mac负向测试和临时解包中文文件名转码后，3项定向复测全通过。临时生产Windows完整安装/切代/回退/恢复通过；真实Electron安装、重复changed=false、14目标和26保护对象、真实通用/模型页及两次served_200通过。没有升级本机agy。完整 macOS硬件、Windows 1.5.1/1.5.2 真实升级不在本次本机范围。

独立[二审](../../reviews/2026-11-06/review_20261106_T33_windows-live-release_reviewer.md)通过，无未关闭P0/P1。主控architect最终验收：通过本次Windows既有150安装及源码发布门禁；真实保护对象/事务、中文交付和独立UI观察支撑该范围，38项跳过及历史英文边界保持披露。仅发布上述源码/测试修正和证据，不宣称Windows151/152实装或完整汉化。
