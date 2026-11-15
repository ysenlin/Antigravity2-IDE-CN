# T36 - Windows IDE 2.7.0 接续验证

> 角色：coder
> 负责人：Windows 接续
> 需要技能：implementation-verification、releasing-antigravity-localization、git-workflow
> 状态：completed（本轮定向范围；不含账户登录后所有页面）
> 风险等级：L3
> 审查策略：缺陷独立 reviewer，真实写入前 architect 核对门禁

## 目标
接续 dev a87d90b，证明 Windows 原版 2.7.0、受管 agy 1.5.9 的隔离补丁与真实安装链路，并如实标明 UI 缺口。

## 背景
用户授权两台电脑开发、测试及官方下载安装。旧 main 的恢复 fixture 出现 EBUSY，另行定向根因修复，不放宽原生门禁。

## 允许修改
- Windows 定向缺陷及回归测试（独立修复任务控制）。
- 本任务与接续证据文档。

## 禁止修改
- main、历史 tag、其他工作树的并发改动。
- 桌面 Antigravity 与共享 agy。

## 实现清单
1. [x] 独立 worktree 接续精确 dev 提交。
2. [x] 官方 2.7.0 安装包 Google LLC 签名及 SHA256 核验。
3. [x] 完整保留旧 2.6.0 app，官方升级获取干净样本。
4. [x] 临时 app/backup/home/managed 隔离执行生产 CLI 安装、检查、幂等、恢复。
5. [x] 缺陷修复与独立审查，精确目标门禁后真实补丁安装。
6. [x] UI 或明确缺口，Git 交付独立报告。

## 验收标准
原版 product 为 2.7.0 / 71bedb45923debaf49871bdcb7c7d3a47918e247。官方 agy 原件原生签名通过；未知字节及冲突写入必须拒绝。旧 app、版本绑定备份、旧代及共享程序保持。checksums 以外 product 字段保持。隔离样本可安装、幂等、恢复；真实 UI 不以单元测试替代。

## 验证命令
- `node --test --test-timeout=120000 tests/test_managed_windows_cli.js`
- `node --test tests/test_live_sample_integration.js`（ANTIGRAVITY_SAMPLE_DIR 指向官方干净 Windows 样本）
- Electron 的 ELECTRON_RUN_AS_NODE 模式调用生产 patch_cli.runInstallation，参数显式指定独立 app、backupRoot、root、homeDir、localeDirs，记录各操作 JSON。
- `git diff --check`

## 验证契约
- 执行目录：独立 Windows worktree，正常 Windows 用户上下文。
- 前置条件：官方原包与精确版本/commit；补丁前目标 IDE 不运行。
- 写入范围：先仅证据目录；真实补丁须隔离链通过与审查通过。
- 失败状态：blocked，保留原始诊断，不吞异常、不修改 gate 求绿。
- 仅停止路径确定的本次测试/IDE 进程，不按名称全局停止。

## 收口与风险
记录 passed/failed/skipped、真实安装/UI/Git 分层结果。连续两轮返修不收敛时停止机械重跑重新定位。未完成 Mac 最终 UI 或 Windows UI 时不得宣称两端已交付。

## 验证结果
真实安装/check/幂等已通过，旧保护101项不变；首轮真实AX部分中文通过；T38新版AX、截图和交互被平台接口错误阻塞。详情见 ../../work/20261115-T36-windows.md。

T39最终续验：CUA恢复，三项残留均已真实观察为中文，截图无乱码；见 ../../work/20261115-T39-windows.md。未操作账户。
