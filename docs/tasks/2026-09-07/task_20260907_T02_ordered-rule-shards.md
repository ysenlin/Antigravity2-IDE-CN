# T02 - 模块内有序语义分片与交付链路迁移

> 角色：coder
> 负责人：规则资产、运行时加载与离线交付
> 需要技能：native-delegation、implementation-verification、git-workflow、releasing-antigravity-localization
> 状态：completed
> 风险等级：L3
> 审查策略：独立 reviewer；主控 architect 最终验收

## 目标

将 3,638 条规则迁为模块内有序连续语义分片，使维护和审计可定位到分片，同时保证本次迁移的规则顺序、译文和真实候选字节不变。

## 背景与授权

基线提交 `5147096`，IDE 2.5.5 / `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`。用户已明确授权实施“模块 + 有序语义分片”，包括移除旧聚合源和同步运行时、审计、测试、打包及当前治理契约。此前文档中单文件真相源的路径在本任务中更新；这不是增加第二套规则。

借鉴相邻项目的连续语义分片，不引入其文本规范化、词典覆盖或 DOM 引擎。不重排、不去重、不抽 common、不更改 source/target 原子对；允许主题跨片和混合片。两个扩展行为规则完整保留在扩展模块。

## 允许修改与所有权

- 数据/运行时 coder：删除 `translations/patch_rules.json`；新增 `translations/rules/index.json` 与四模块子目录 JSON；新增 `rules_loader.js`；修改 `patch_core.js` 的规则导入/加载边界、`scripts/audit_patch_rules.js`。
- 测试/打包 coder：`tests/test_patch_core.js`、`tests/test_patch_regressions.py`、`tests/test_live_sample_integration.js`、`scripts/package_release.ps1`。优先在现有测试入口中增加必要保护，不另造框架。
- 主控：本任务、`docs/work/ordered-rule-shards-20260907.md`，根及相关目录 AGENTS、`docs/architecture/CURRENT.md`、README 与项目角色/Skill 中已失效的单文件引用；只做本次契约同步，不改历史报告或个人 Skill。
- reviewer：`docs/reviews/2026-09-07/review_20260907_T02_ordered-rule-shards_reviewer.md`。

## 禁止修改

- 真实 IDE、原始备份、用户配置和进程；不提交、不推送、不打标签、不发布。
- 版本/commit、补丁 marker、`replaceExact` 算法、安装/还原事务与平台包装脚本。
- 预存的 `.agents/skills/antigravity-cleaner/` 源码和已提交的 T01 历史证据。
- 不新增依赖，不维护生成聚合表，不依赖 Git 存在才能运行测试/安装。

## 共享接口

- `translations/rules/index.json` 是四模块到有序分片路径数组的映射，只有路径、不含译文。路径相对 `translations/rules/`，例如 `out_main/01-runtime-actions.json`。
- 索引顺序决定各模块的拼接顺序。每片为旧数组连续区段，保持二元字符串数组格式；初次分片优先可解释的粗语义边界，避免数十个极小文件或强行互斥分类。
- `rules_loader.js` 导出 `MODULE_PATHS`、`validateRuleDocument(rules)`、`loadRuleSet(packageDir, fsApi)`。`fsApi` 默认 Node fs，支持现有 core 注入。
- `loadRuleSet` 返回 `{ rules, locations, files }`：`rules` 与原四模块对象同形；`locations[module]` 与规则一一对齐，元素 `{ file, ruleIndex }`（包内相对路径、片内一基序号）；`files` 是含索引及分片的包内相对路径有序列表。
- 默认加载拒绝缺模块/片、空片、非法 JSON/二元数组、空 source、同模块重复 source、重复或越界路径、未声明 JSON 片、旧聚合与新源混放。跨模块不同译文仍合法；不新增禁止空 target 或同值 pair 的业务政策。
- Node 运行时和默认审计共用 loader。`audit --rules <自定义聚合 JSON>` 保留为显式输入并复用 document 校验，不作为生产 fallback。报告保留原模块序号并增加分片/片内序号定位。
- Python 按同一索引直接只读重组即可，不额外引入 Node 导出 CLI。
- PowerShell 从同一索引派生明确包文件清单，校验模块、路径及文件完整性；不通配复制整目录，不增加 Node 打包前置依赖。

## 实现清单

1. [x] 主控保存基线规则与真实候选哈希，确认原始样本。
2. [x] 迁移连续分片与共享 loader，保持规则对象含顺序完全相同。
3. [x] 迁移运行时、审计定位、Node/Python fixture 及包清单。
4. [x] 覆盖缺片/越界/混放/重复等负例和最长匹配、非级联替换契约。
5. [x] 证明本次规则及全候选等价，完成完整离线和 ZIP 独立临时副本链路。
6. [x] 同步当前规则/地图/入口文档，完成独立审查和主控验收。

## 验收标准

- 主控一次性比较基线聚合对象与新索引重组对象，模块、pair、顺序逐项一致；不永久冻结规则数量或保留第二份聚合表。
- 对相同干净样本、相同隔离 options，旧/新 `buildCandidates` 全候选文件集合与逐文件 SHA-256 完全一致，包含 product/NLS/扩展 manifest。
- 不完整或非法规则集在备份/安装写入前失败；测试实际生产格式，不能靠旧聚合 fixture 蒙混。
- 每条 source 命中与迁移前相同，审计能定位到真实分片和片内序号。
- ZIP 包含 loader、索引和全部声明分片，不含旧聚合或开发数据。解压后在独立 CWD/显式 extracted packageDir 运行自身 core，候选不借用源码目录；临时副本安装、语法、幂等和精确回滚通过。
- 最终代码完整测试及治理检查通过；reviewer 无剩余 P0/P1，主控按锁定文件验收。

## 验证命令与契约

执行目录为仓库根。显式 `ANTIGRAVITY_SAMPLE_DIR` 指向已校验的 2.5.5 原始备份 files，样本始终只读；测试创建唯一临时安装、备份和解压目录，禁止调用真实进程终止。

```powershell
npm test
node scripts/audit_patch_rules.js --sample-dir $env:ANTIGRAVITY_SAMPLE_DIR --json
npm run governance:check
git diff --check
```

实际 ZIP 验证使用 `scripts/package_release.ps1 -OutputPath <唯一临时路径>`，由包测试和样本集成覆盖。迁移对象/候选对照是一次性辅助证明，不能替代标准测试。最终记录实际 passed/failed/skipped、产物 hash 与锁定文件清单。关键失败时状态为 blocked；两轮不收敛重新检查根因与契约。

### 本次实际验证

- `npm test`：退出 0；Node 39 passed / 0 failed / 0 skipped，Python 24 passed / 0 failed / 0 skipped（546.048 秒）。运行期间发现打包祖先 junction 缺口，修复仅影响打包脚本和 Node 包测试；返修后另跑完整 Node + 样本集成，仍为 39/39、无跳过，退出 0。Python 与规则数据未在该轮修改。
- 规则对象逐项逐序相同；全 11 候选哈希相同；默认审计 3,638 条全部命中，zero=0，multi=208/249/290/0。
- 最终 ZIP 的 34 文件清单/字节、解压核心独立 CWD、临时安装/幂等/语法/精确回滚通过；ZIP SHA-256 及路径边界反证记录见 [工作记录](../../work/ordered-rule-shards-20260907.md)。
- `npm run governance:check`：20 关键路径通过；`git diff --check` 通过。
- 独立临时审查快照的逐文件哈希清单 SHA-256：`bdc6e586451d9fb02fe82a4a81fc50cd0e516b4f3b63d0ea5a586b2f984b20a4`。快照排除预存 cleaner 未跟踪文件；后续任务状态和证据收口只修改文档。
- Terra 独立审查通过，无 P0-P3；独立 Node 定向 5/5、干净样本临时链路 1/1，均零失败/跳过。报告：[独立审查](../../reviews/2026-09-07/review_20260907_T02_ordered-rule-shards_reviewer.md)。

### 主控 architect 最终验收

依据独立 reviewer 报告、标准测试及返修后的受影响完整 Node 回归、规则与全候选等价、34 文件 ZIP 和独立临时链路，接受本次本地迁移。已核对快照中除两份收口文档外的 87 文件仍逐项一致；全部 3,638 个审计 location 指向真实对应规则。最大分片 882 行，首次采用连续体量区段加粗主题导航，不宣称已经成为互斥领域分类。

未执行真实 IDE 写入、进程操作、真实 UI、macOS 实机、提交、推送、签名或发布。本轮生成的 Python 缓存已清理；验证包和快照仅存于临时目录，预存 cleaner 源码保持未动。

## 收口要求与风险

各 writer 只处理自己的文件，不回滚他人改动，不递归委派。定向通过后先回传冻结信号，再由主控执行整合验证；独立 reviewer 不由 coder 代署。候选审查使用唯一临时快照/文件哈希，快照不进入仓库。完整回归可能耗时，避免在未冻结代码上重复运行。

索引是组合真相，分片是译文真相；跨模块重复不等于冗余可删。行为规则与文本规则仍按原序同段保存。任何偏离共享接口或验收契约的必要变更先交主控协调。
