# T39 - Mac HTTP 通知辅助区刷新与验收

> 角色：coder
> 负责人：Mac 实机主控
> 风险等级：L3（授权真实前端刷新）
> 状态：completed（Mac 定向验证完成）
> 技能：git-workflow、implementation-verification、releasing-antigravity-localization、code-review-checklist
> 审查策略：独立 reviewer；主控 architect 最终验收

## 目标与来源
接续精确提交 `3e29fb07e538e71920ece2cb31775f76abfc21cb`，在 Mac IDE 2.7.0 的受管 agy 1.5.9 上刷新 HTTP 通知 region 辅助名称，保护后端与旧代。源码交接见 [共享 T39](task_20261115_T39_http-notification-region.md)。Windows 证据不能替代 Mac。

## 允许修改
- 本任务、`docs/work/20261115-T39-mac.md`、`docs/work/20261115-T39-mac-ui.md`、对应独立审查报告。
- 共享 T39 任务的 Mac 状态与 `docs/architecture/CURRENT.md` 的 T39 当前事实；保留 Windows 记录。
- 主控按既有明确授权更新 `/Applications/Antigravity IDE.app` 及其版本绑定补丁/受管前端记录。
- 必要定向修复须先明确缺陷及文件；当前产品候选固定为交接提交。

## 禁止修改
- 其他应用、共享 agy、原始备份和旧 generation 字节、用户账号/权限/业务状态。
- 不登录、不注销、不发送业务消息；不绕过系统验证，不强杀，不改 main/标签或发布。

## 执行与验收
1. [x] 工作区干净，精确历史分歧 0/1，安全快进且保留既有 Mac 记录。
2. [x] 官方 Mac HTTP 原文定向测试 15/15；精确命中、完整消费、语法、ARIA 语义及历史 profile 不变。
3. [x] Mac 隔离旧→新前端 generation，拒绝旧规则/缓存冒充新身份，复用原件/运行件/title，旧代及真实 active 不变。
4. [x] 独立审查定向证据和实机写前门禁；GUI 协调并保护可见当前工作，正常退出精确 IDE。
5. [x] 生产显式 install 刷新、check/幂等、14 项 current/original、签名、product 与 203 项保护对象校验；active 新缓存，旧代 8 文件及模式保持，后端不变。
6. [x] 实际 backend/IDE 祖先/原文/cache/loader 日志通过；HTTP 通知 region 实际 AX 由 Notifications 变为“通知”，欢迎页稳定、账号零操作。
7. [x] 独立复核与主控验收；独立 Mac 记录及两处状态链接交接 dev，保留并发 Windows 记录，不宣称全量 UI。

## 验证契约
- 在冻结源码根运行 `ANTIGRAVITY_HUB_159_SAMPLE=<官方 Mac main.js> node --test tests/test_hub_159.js`。只写隔离证据，须无失败/跳过。
- Mac 隔离验证使用真实已准入 1.5.9 原件/运行件的私有副本，不写真实 active。当前 source `c3338e24…` 不变；新 rules `3e772758…` / cache `eb8349a8…`，旧 `28ea825f…` / `2fb6dddb…` 可校验。
- 真实写前核对 `2.7.0 / 71bedb45923debaf49871bdcb7c7d3a47918e247`、完整 marker、manifest/备份/签名、目标全部进程已停止；生产 CLI 先完成并验证签名临时 app，再原子发布，未知状态拒绝。
- 仅前端身份切换，原件/runtime/title/source 不变；旧 generation 文件摘要及模式保持。`product.json` 仅现有 checksum 值可变。
- 复用未变 T35/T38 原生、安装恢复及 quarantine 证据，不重跑全量；失败保留现场，依生产事务恢复，不篡改 journal。

## 收口
报告 `docs/work/20261115-T39-mac.md`，UI 分层记录 `docs/work/20261115-T39-mac-ui.md`，独立审查 `docs/reviews/2026-11-15/review_20261115_T39_mac-http_reviewer.md`。系统验证需用户本机完成；不把候选或缓存摘要称为真实 UI 已通过。
