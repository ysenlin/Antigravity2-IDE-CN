# T39 - HTTP 通知区域辅助名称

> 角色：coder；风险：L2；状态：候选验证完成，待两端实装/UI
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
- [ ] 两端真实显式前端刷新及真实 UI。

新 rules：`3e772758bfb82f6f9e262c120fe94664b69cd8a2159c50519b0fc9800c03d6fb`。
新 cache：`eb8349a8b6f329b870c4280b263d4bffe47f78e35c7f126ffabc89b4828c9387`。
共享 Mac/Windows 原文，需两端刷新；官方样本与Windows实际隔离refresh已通过，不代表真实安装或UI已通过。用户明确登录状态为账号问题，本次只翻译固定ARIA名称，不登录、注销或修改账户。
