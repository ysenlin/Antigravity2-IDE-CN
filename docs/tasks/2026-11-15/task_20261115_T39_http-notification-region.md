# T39 - HTTP 通知区域辅助名称

> 角色：coder；风险：L2；状态：Windows与Mac定向实装/UI完成
> 技能：implementation-verification、git-workflow；真实刷新由父任务执行。

## 目标和边界
只翻译 1.5.9 HTTP 官方原文中唯一完整 role/aria-live/aria-atomic/aria-relevant/aria-label 通知区域上下文。T38 的 workbench 壳规则未覆盖此独立 HTTP 原文。
允许修改既有 1.5.9 规则分片、FRONTEND_PROFILES 和定向测试；源码子任务禁止真实安装或GUI；父任务按既有授权统一刷新。任何阶段禁止账户操作、旧代覆盖或词典复制。

## 实现及验收
- [x] 原文 c3338e24… 中精确规则唯一命中；只替换辅助名称，保留角色与播报属性。
- [x] 现有单一词源新增一条，共 1,019 条；新增当前 rules/cache tuple，旧三个 1.5.9 tuple 原样保留。
- [x] `ANTIGRAVITY_HUB_159_SAMPLE` 指向官方原文，`node --test tests/test_hub_159.js`：15 passed / 0 failed / 0 skipped，3.4 秒；全规则消费、完整语法、错误原文拒绝、旧 tuple 准入和 ARIA 语义通过。
- [x] `git diff --check` 通过。
- [x] 独立代码审查通过；真实刷新脚本边界审查通过。
- [x] Windows 隔离旧基线 fb09be1 → 新前端实际refresh通过：后端 original/runtime/title复用、旧generation所有文件摘要不变、第二次install changed=false，Electron退出0。
- [x] Windows真实前端refresh/check/幂等、后端复用与旧代保护通过；独立CUA确认区域“通知”且截图无乱码。
- [x] Mac 真实前端 refresh/check/幂等、后端复用、旧代保护通过；独立 AX 确认 HTTP 区域由 `Notifications` 变为“通知”，以独立 Mac 验收记录为准。

新 rules：`3e772758bfb82f6f9e262c120fe94664b69cd8a2159c50519b0fc9800c03d6fb`。
新 cache：`eb8349a8b6f329b870c4280b263d4bffe47f78e35c7f126ffabc89b4828c9387`。
共享 Mac/Windows 原文，需两端刷新；源码阶段的官方样本与隔离refresh证据不替代真实安装/UI；其后Windows真实续验已完成，详情见下方最终记录。用户明确登录状态为账号问题，本次只翻译固定ARIA名称，不登录、注销或修改账户。

Windows最终分层证据：../../work/20261115-T39-windows.md。

Mac 最终分层证据：[T39 Mac](../../work/20261115-T39-mac.md)；其他 HTTP 页面和账号业务未在本次逐项验证。
