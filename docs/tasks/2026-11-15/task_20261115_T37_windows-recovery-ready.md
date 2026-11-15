# T37 - Windows 恢复锁状态原子发布

> 角色：coder
> 负责人：Windows 受管恢复
> 需要技能：defect-investigation、implementation-verification、git-workflow
> 状态：review-pending
> 风险等级：L3
> 审查策略：独立 reviewer，真实安装及发布前 architect 验收

## 目标与背景
Windows 2.7.0 候选的恢复负向测试应返回 `recovery-conflict`，不能被锁状态文件的 `EBUSY` 遮蔽或遗留辅助进程。

## 允许修改
- `managed_windows.js` 的原生 recovery guard 状态发布。
- `tests/test_managed_windows_cli.js` 定向回归测试与断言信息。
- 本任务记录。

## 禁止修改
- 真实 IDE、共享 agy、用户配置、其他项目及无关补丁逻辑。
- 不修改恢复互斥、foreign 字节拒绝、备份允许集策略，不推送。

## 实现清单
1. [x] 新 dev a87d90b 复现；仅直接 guard 压测也复现 `unlink guard-*` EBUSY。
2. [x] 原生 helper 在关闭临时文件后原子移动为 ready 文件。
3. [x] 子进程回归覆盖重复申请、callback 异常、竞争拒绝、重新取得锁和自然退出。
4. [x] 最终定向测试 2 passed / 0 failed / 0 skipped，27.5 秒；独立审查待父任务安排。

## 根因证据
- 事实：原实现 `File.WriteAllText(args[2], ...)` 创建文件后才写入关闭，JS 仅以 existence 作为 ready 信号，随后读取/删除。
- 事实：新 dev 原始恢复测试失败为 EBUSY；独立无事务 guard 探测第 0 次即在 `withRecoveryLock` finally unlink 抛出 EBUSY，证明不是备份冲突或恢复事务本身导致。
- 事实：另一轮原始恢复测试通过，故失败具有时序依赖。
- 高置信度根因：ready 在 .NET 文件句柄关闭前可见，Windows 共享规则使 JS 读/删与发布冲突；finally 异常遮蔽原始错误，ready 留存使 guard 继续等待。
- 修复不重试/吞掉 EBUSY，不放宽安全门禁。OWNED/BUSY 共用闭合后发布路径。

## 验证命令与契约
工作目录为独立 Windows worktree，正常用户上下文：
```
node --test --test-reporter=tap --test-name-pattern="native recovery lock|CLI recovery keeps" tests/test_managed_windows_cli.js
```
- 新增测试在独立子进程内操作随机临时目录和命名互斥；子进程 timeout 60 秒。
- 原恢复测试使用合成 IDE/备份；不读写真实安装。
- 成功：正常/异常 callback 后可再次取得互斥，竞争 callback 不执行，进程自然退出；foreign 字节保持不变，恢复成功且幂等。
- 失败则 blocked，不升级为真实安装或 UI 通过。

## 收口与风险
最终受影响文件验证：`node --test --test-reporter=tap tests/test_managed_windows_cli.js`，退出码 0，9 tests / 7 passed / 0 failed / 2 skipped，47.1 秒。跳过项为需要官方 clean IDE + previous Windows generation 的刷新测试，以及需要两份历史官方 agy 原件的真实升级/回滚测试，未以 1.5.9 冒充历史样本。`git diff --check` 通过。

修复前复现日志保留在本机独立证据目录，未入仓库。仅精确清理本次挂起 Node 和临时 native guard。
本任务只提供原生辅助链路与合成恢复证据。官方样本、真实安装和 UI 仍由父任务验证。发布前需独立审查。
