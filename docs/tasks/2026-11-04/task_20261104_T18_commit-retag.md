# T18 - 提交本批源码并迁移 2.6.0 标签

> 角色：主控
> 状态：review_passed（归档交付门禁完成；主控执行已授权的本地提交和标签迁移）
> 风险等级：L3（Git 标签迁移）
> 需要技能：git-workflow、releasing-antigravity-localization、implementation-verification；独立审查使用 code-review-checklist、agents-route

## 目标与授权

用户要求「提交下，迁移下 tag 标签」。将已完成 T14–T17 的源码、回归和记录提交到当前 dev 分支，把现有本地注释标签 2.6.0 迁到该提交。远端同步另行确认后执行；不创建 Release 页面、不上传额外附件、不变更历史 2.1.1 等标签。

当前 HEAD 为 5ded3c86d8f0a8667abcb7785074eac5d8f070dc，本地/远端 dev 与 main 相同。2.6.0 原注释对象为 5a72aabe33b6596e40720f6c19d2ad612ef19e65，剥离提交为 7ae6784031a462f6b9b159666d0140319d78f447；远端已只读核对一致。保留原标签对象文本及迁移前引用，恢复必须经过新授权。

## 范围

- 本批 18 个已修改的源码/词典/测试文件及明确的新测试、fixture、T14–T18 任务/独立记录、缺陷调查和 T14 工作记录。
- README/Changelog 更新当前 Windows 证据与已知边界；去掉新增文档中的固定个人样本路径。
- `.gitattributes` 对精确官方 fixture 固定 LF，保证干净归档和检出不因文本换行转换丢失跨行规则。
- 不包含真实安装备份、运行日志、用户资料、临时完整应用或源码候选产物，不修改实现或重做已完成的真实安装。

## 执行与验收

1. [x] 精确暂存清单、diff/隐私检查与治理检查。
2. [x] 从待提交 Git tree 导出独立源码归档，核对 54 个生产文件与 T16 快照，运行完整归档回归与候选证据。
3. [ ] 独立复核后提交；创建新注释标签并核对 peeled commit 与已验 tree。
4. [ ] 远端写入在用户确认后执行，仅同步明确分支/标签；标签强制更新使用迁移前旧对象值保护，拒绝覆盖并发变化。

关键命令在仓库根执行：git diff --check、git diff --cached --check、git write-tree、git archive、归档 npm test、npm run governance:check。归档和证据保存在唯一系统临时目录。未变的 T16 实装证据复用，不操作运行中的 IDE/Tools。

本次是既有源码标签更新，保留 macOS 实机未验、原生静态重叠诊断和真实整窗性能未量化的边界，不宣称全平台验收完成。T13 是历史快照，不改写其当时结论。

## 审查与止损

复用原 T16 独立 reviewer：scene_id=code_moderate，previous/current_model/effort=gpt-6.1-sol/medium，reuse / independent_context 的同批交付延续；只复核新增文档、精确暂存树、归档完整性与迁移引用，不重复既有实现审查。主控执行 Git 写入及最终验收。

工作区出现未识别改动、归档缺文件、敏感数据、关键回归失败或引用并发变化时停止相应写入；不绕过钩子、强推分支或重写提交历史。原生既有静态审计非零状态在记录中保留，不据其计数推导 UI 覆盖。

## 归档首轮反证

35 文件基准 tree `91788b35e211756d74da3ad2ef01be276ecb403f` 的 54 个生产文件与 T16 实装快照逐字节相同，但完整归档测试为 Node 140 passed / 1 failed / 1 macOS skipped，Python 未执行。独立 reviewer 复现并定位：Git 的 core.autocrlf 将新官方 fixture 转成 CRLF，导致一个 LF 跨行精确规则被测试预筛掉；仅恢复 fixture LF 即恢复 8 条命中并通过。现仅为该 fixture 增加 Git LF 属性，不修改生产匹配或断言，保留首轮日志并重新归档验证。

## 复验与主控验收

- 复验 tree `a8bcf26c967f75d90d67456996a509b337cc7a40` 包含 37 项任务改动；中文及空格目录下的完整源码归档共 198 个文件。归档 fixture 为 LF，8 条目标规则命中，定向测试 1/1 通过；反向注入 CRLF 仍触发原失败，未放宽精确匹配或断言。
- 完整归档 `npm test` 与 `governance:check` 退出 0：Node 142 collected / 141 passed / 0 failed / 1 macOS skipped；Python 33 passed，20 个治理关键路径通过。54 个生产文件与 T16 实装冻结源逐字节一致。
- [独立审查](../../reviews/2026-11-04/review_20261104_T18_commit-retag_reviewer.md) 通过，原 P1 已关闭。主控批准既定本地提交及标签迁移，提交前核对最终 tree 相对复验 tree 只增加本任务和审查报告的收口文本；实际 Git 引用以执行结果为准。远端写入仍等待单独确认。
- 证据位于系统临时目录 `ag260-T18-0ea8c21b6aab42c1ae5b33375a8b8976`，保留首轮失败、最终测试和治理日志、54 文件对比、原标签对象及归档。不上传生成包，不重做实装/UI。
