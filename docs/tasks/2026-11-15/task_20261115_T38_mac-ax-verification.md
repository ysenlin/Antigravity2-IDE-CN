# T38 - Mac 共享壳补词定向复验

> 角色：coder
> 负责人：Mac 实装主控
> 需要技能：git-workflow、implementation-verification、releasing-antigravity-localization、code-review-checklist
> 状态：completed（有界实装与可达 UI 验收完成，未触发状态按契约保留未验）
> 风险等级：L3（授权真实安装）
> 审查策略：独立 reviewer；主控 architect 最终验收

## 目标与背景
接续 Windows 精确提交 `5958a90807ee827f26833700720589ec5de8c914`，在 Mac IDE 2.7.0 验证 signedOut、通知 ARIA region 和最近文件夹 NLS/语言包文案。来源见 [T38 Windows 交接](../../work/20261115-T38-ax-copy.md)。Windows 证据不替代 Mac 候选、安装和 UI。

## 允许修改
- 本任务、`docs/work/20261115-T38-mac.md`、`docs/work/20261115-T38-mac-ui.md`、对应独立审查报告。
- 仅确认缺陷后另列必要定向修复文件；当前产品源码候选固定为上述提交。
- 已授权目标 `/Applications/Antigravity IDE.app` 的生产补丁安装与版本绑定备份；主控执行。

## 禁止修改
- main、标签、发布、独立桌面 Antigravity.app、共享 agy、用户业务数据和账号/权限配置。
- 历史证据、旧备份与受管代原始字节；禁止强杀或绕过系统验证。

## 实现清单
1. [x] 检查干净工作区、0/3 分歧并快进至精确提交，保留此前 Mac 提交。
2. [x] Mac 官方干净样本执行受影响 runtime-flow 与临时候选安装/幂等/恢复：11/11，无失败/跳过。
3. [x] 独立核对新增规则唯一命中与无重叠、图标/命令/ID/ARIA 语义/{0}；确认 HTTP profile 未改。
4. [x] 核对真实安装身份/备份、保护对象；协调 GUI，确认可见用户工作安全后正常退出。
5. [x] 生产安装 changed=true、check/幂等 changed=false；14 项 current/original、签名、203 项保护对象及 8 项 generation 文件保持。
6. [x] 用户完成系统验证后接续 UI/AX：欢迎页 Help、最近列表及所见设置中文通过；恢复空欢迎页。原生通知空态不暴露目标 live region，第二欢迎页未呈现 showAll，signedOut 不注销制造，三项保留实机未验，不宣称完整 UI。
7. [x] 本批仅以四份独立 Mac 验收文档交接到 dev，保留 Windows 的 `fb09be1` 进展；无产品修复、main、标签或发布。精确交接提交由本批 Git 历史与远端回读记录。

## 验收与验证契约
- 仓库根执行 `ANTIGRAVITY_SAMPLE_DIR=<Mac 官方干净 app/Contents/Resources/app> node --test tests/test_live_sample_integration.js tests/test_runtime_flow_contracts.js`，只写隔离临时目录。成功需无失败/跳过，三处新增文案及动态字段保持。
- 独立 diff/真实样本匹配核对；不重复未变化的 T35 全量与完整 quarantine 验证。
- 实机 IDE 为 `2.7.0 / 71bedb45923debaf49871bdcb7c7d3a47918e247`；冻结源码来自精确 Git archive。真实写前版本/进程/marker/manifest/候选/签名均须通过。
- 已有 agy 1.5.9 原件、运行件、前端 source/rules/cache 与 active generation 保持；`product.json` 非 checksums 和已有键集保持。
- GUI 只读验证，不注销账号来强制 signedOut、不触发业务消息；不可触达的状态明确留作未验。
- 失败保持证据、停止对应写入，依生产事务恢复且不篡改 journal；不重复盲试或扩大范围。

## 收口与风险
独立审查记录于 `docs/reviews/2026-11-15/review_20261115_T38_mac-ax_reviewer.md`，详细分层证据写入 `docs/work/20261115-T38-mac.md`。系统钥匙串若阻挡，只由用户本机验证。远端可能并发前进，提交前重新检查并安全衔接，禁止强推。
