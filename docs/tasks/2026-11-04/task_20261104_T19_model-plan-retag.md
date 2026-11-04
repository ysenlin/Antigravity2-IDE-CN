# T19 - 升级说明补漏提交与 2.6.0 标签同步

> 角色：主控
> 负责人：源码交付与 Git 引用
> 需要技能：git-workflow、releasing-antigravity-localization、implementation-verification、task-writing；审查使用 code-review-checklist、agents-route
> 状态：review_passed（交付门禁完成，主控执行已授权的 Git 写入）
> 风险等级：L3（提交、标签迁移和远端同步）
> 审查策略：复用独立 reviewer 作增量复核，主控最终验收和 Git 写入

## 目标与授权

将 Models & Usage 页升级说明补漏与现有删除插件回归提交到 dev，将注释标签 2.6.0 迁到新提交，并原子推送 dev 和 2.6.0。用户本轮明确要求提交、迁移标签，并补充「记得推送上去」。不修改 main 或历史标签，不创建 Release 页面，不实装或操作 UI。

迁移前 HEAD/标签 peeled 为 `e09504fe99b673f7996c0f50056a7a8097fd3a23`，注释标签对象为 `97aa20a96cc25121db64af9e6b9229552d69ed9c`。写入前再次只读核对本地和远端旧值，保存原标签对象。并发变化时停止，不覆盖他人的更新。

## 背景与范围

官方 HTTP 源 SHA-256 为 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。真实入口为 xtb 从 userTier.upgradeSubscriptionText 读取 m，再传给 kQ.description；已有完整句映射未接到该显示消费者。仅在现有 JSON 规则 after 中包装该字段，保留「您的套餐：」及其他分支。删除插件在本仓已有规则，本轮只补 Gvb→ES 的按钮 aria-label、tooltip 与回调链验证。

允许文件：

- `translations/rules/agy_hub_web/02-account-models-notifications.json`
- `tests/hub_model_group_contract.js`、`tests/hub_customization_actions_contract.js`
- `README.md`、`CHANGELOG.md`
- 本任务及 `docs/reviews/2026-11-04/review_20261104_T19_model-plan-retag_reviewer.md`

禁止写入真实安装、用户配置和运行数据、其他项目、生成包及无关文件；不改规则源架构、DOM 或运行时身份校验。

## 实现与验收

1. [x] 完整 Models & Usage provider 渲染链先红后绿；已知完整句译为中文，未知尾句、原始用户对象、链接/按钮文案及插件动态字段保持不变。
2. [x] 定向 10/10 通过，完整 HTTP 候选 826 规则消费 840 处、无缺失/重叠，可解析；字节数 11,189,073，SHA-256 `1a5171e3e70787c4dcfbaf89fb863c62893a3ab3c2342617f78483ffcb191016`。
3. [x] 精确暂存、从 Git tree 导出中文及空格路径的干净归档，完整 npm test 与治理通过；保留 fixture LF 属性，核对归档生产文件与工作区内容相同。
4. [ ] 独立复核与主控最终验收，提交及迁移注释标签；peeled commit/tree 必须等于已验版本。
5. [ ] 远端 dev 正常快进、标签以旧对象值作 lease，使用 atomic 推送并重新读取引用核对。

## 验证契约与边界

命令在仓库根或独立源码归档执行：`git diff --check`、`git diff --cached --check`、`git write-tree`、`git archive`、`npm test`、`npm run governance:check`。显式传入官方 HTTP/安装样本及签名原件路径，测试只操作临时副本，不写真实 IDE。样本和证据保存在唯一系统临时目录，不入仓。

前次 `rules:audit` 退出 1，仅 out_main / jetski_main / workbench 既有重叠 206/265/229；Hub 826 条规则无缺失/重叠。该源码未变的审计结果复用，不据静态计数宣称 UI 覆盖。本批未实装，Windows 实装仍对应 T16/e09504f；macOS 真机与整窗性能未重新核验。

复用 reviewer 的调度：scene_id=code_moderate，previous/current_model=gpt-6.1-sol，previous/current_effort=medium；同批发布增量，保留独立执行上下文，检查新增显示消费者、归档和 Git 范围，不重复已验安装或核心计数实现。主控承担 Git 写入；子代理只写独立报告。

验证失败时停止相应写入并标记 review_blocked；只在问题已解决且关键门禁通过后继续。引用或暂存树出现未知改动立即拒绝迁移，不绕过钩子、不强推分支、不进行真实应用回滚。

## 交付验收记录

- 验证 tree 为 `15b73c4d523d9513e3f49244dc2abdce066dd47a`，6 项精确暂存改动；完整源码归档 199 个文件，54 个生产文件与工作区逐字节一致，相对 T16 仅预期 02 分片改变，官方 fixture LF 保持。
- 归档 `npm test` 与 `governance:check` 均退出 0：Node 142 collected / 141 passed / 0 failed / 1 macOS owner skipped；Python 33 passed，治理 20 个关键路径通过。完整 HTTP 候选哈希与上文一致。
- [独立审查](../../reviews/2026-11-04/review_20261104_T19_model-plan-retag_reviewer.md) 通过，无 P0–P3；独立 HTTP 集成 1/1 和额外 25 组 provider 边界检查通过。未操作真实安装或 UI。
- 主控最终验收批准既定提交、注释标签迁移和 dev/tag 原子推送；最终 tree 只增加本任务与独立报告的收口文本，其余 blob/归档内容必须等于已验版本。实际 commit/tag/远端引用以执行结果核对，不把计划写成已完成。
- 外部证据目录为 `ag260-T19-lMq6IL`，保留原标签对象、迁移前远端引用、完整归档日志、生产文件对比及后续 Git 结果；生成归档不入仓、不上传。
