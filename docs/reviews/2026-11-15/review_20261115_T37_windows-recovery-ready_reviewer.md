# T37 Windows 恢复锁独立审查

## 结论
通过定向代码审查及原生合成恢复验证；不表示官方样本、真实安装或 UI 通过。无 P0/P1 发现。

## 快照
- managed_windows.js SHA256 03FE847DBECEF5D27988E6325C6A361BACF269831BC18013A6F47E246724BF32
- tests/test_managed_windows_cli.js SHA256 DA695E9A3912492903AF876E2B262025B07A5612A47014AACCE11155CCB54339

## 判断
原发布直接暴露尚未关闭的状态文件，与 JS 读/删存在 Windows 文件共享竞态。修改为同目录 pending 写入关闭后 File.Move，确保出现 ready 时句柄已关闭。OWNED/BUSY 共用发布协议，未改变互斥身份、竞争拒绝及恢复允许集。回归覆盖重复获取、异常释放、嵌套竞争拒绝、重新获取和子进程自然结束；原 foreign backup 测试仍保证拒绝且不覆盖外来字节。

## 独立验证
`node --test --test-timeout=90000 --test-reporter=tap --test-name-pattern="native recovery lock|CLI recovery keeps" tests/test_managed_windows_cli.js`

正常 Windows 用户上下文，exit 0，2 collected / 2 pass / 0 fail / 0 skip，45.18 秒。只用临时目录与测试进程。`git diff --check` 通过。未修改实现或测试。

## 真实阶段门禁意见
完整旧 app 逐字节备份后可做官方升级获取 clean 样本；独立 app/root/backup/home/locale 的生产 CLI 安装、check、幂等、恢复通过后才进行真实汉化。真实写入前重新核对版本/commit、精确目标进程、备份与候选门禁；记录 product 非 checksums 字段、旧受管代及共享 agy 保持。缺少样本的历史回滚测试不能用 1.5.9 冒充。GUI 审批超时须保留未验收，不绕过授权。

## 测试缺口
本审查未执行官方样本、实际安装、界面和历史代迁移；由 T36 分层收口。定向竞态回归不能穷尽外部杀毒软件临时占用，但没有放宽失败关闭策略。
