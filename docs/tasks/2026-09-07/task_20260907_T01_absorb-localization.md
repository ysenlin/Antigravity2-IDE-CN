# T01 - 吸收 Antigravity 新增汉化中的 IDE 适用文案

> 角色：coder
> 负责人：翻译规则与回归测试
> 需要技能：native-delegation、auditing-antigravity-localization、defect-investigation、implementation-verification、git-workflow
> 状态：completed
> 风险等级：L2
> 审查策略：独立 reviewer；主控整合证据与治理结论

## 目标

核对相邻项目近期新增汉化，将当前 IDE 2.5.5 中有干净源码证据的遗漏迁入精确规则，并评估必要的规则资产治理范围。

## 背景

对照项目 `antigravity2-cn` 的 `7f19d48..d240d28`，包括静态词条增改及动态规则主题。分片移动不当作新增。两个产品实现不同，词典仅作候选来源。当前 IDE 目标为 2.5.5 / `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，本仓起点 `48904d8`。

用户在实施中补充 `docs/image/image.png`：可见 `Compacting..` 漏译。将该状态及相同渲染路径纳入本轮精确核对与回归；图片保持不变，省略号形态以源码为准。

## 允许修改

- `translations/patch_rules.json`：三个界面 bundle 的精确翻译规则。
- `tests/test_patch_core.js`、`tests/test_patch_regressions.py`、`tests/test_live_sample_integration.js`：必要的语义与样本回归。
- 本任务文件。
- `docs/work/localization-delta-20260907.md`：分类核对、证据、治理结论。
- `docs/work/localization-candidates-20260907.json`：主控保存的实施前候选清单，最终处置在工作报告中记录。
- `docs/reviews/2026-09-07/review_20260907_T01_absorb-localization_reviewer.md`：仅 reviewer 编写。

## 禁止修改

- `patch_core.js`、`patch_cli.js`、安装/打包入口和版本门禁。
- `antigravity_extension` 的会话恢复行为规则。
- 相邻仓库、真实 IDE、原始备份、用户数据、Git 引用。
- 预存未跟踪的 `.agents/skills/antigravity-cleaner/`、`docs/image/`。
- 未经主控明确追加边界，不实施规则文件拆分或引入新规则加载架构。

## 实现清单

1. [x] 对照近期静态增改与动态主题，分类为已覆盖、适用漏译、不适用或待证据。
2. [x] 从干净样本建立精确上下文和期望命中数；排除内部标识及动态 payload。
3. [x] 补齐适用文案与同一渲染路径的相邻状态，并增加最小回归保护。
4. [x] 完成全量离线测试、规则审计和干净样本临时副本生命周期验证。
5. [x] 给出有证据的规则拆分必要性结论，接受独立审查。

## 验收标准

- 每项候选有明确分类，动态未命中不得直接认定不适用；不将词条数量称为 UI 覆盖率。
- 每条新增 source 在对应干净 bundle 命中明确次数，且应用后中文目标存在；未匹配输入不改变。
- 路径、URL、命令 ID、变量、占位符与第三方 detail 保持；新增规则不改变业务行为。
- JSON、完整离线测试、全规则源审计通过；干净样本临时副本语法、幂等和精确回滚通过。
- 独立审查无剩余 P0/P1；真实安装和 UI 未执行必须明确披露。

## 验证命令

```powershell
npm test
node scripts/audit_patch_rules.js --sample-dir $env:ANTIGRAVITY_SAMPLE_DIR
npm run governance:check
git diff --check
```

## 验证契约

- 命令执行目录：仓库根。
- 前置条件：显式设置 `ANTIGRAVITY_SAMPLE_DIR` 为主控已校验的版本绑定原始备份 files 目录；13 个备份文件 SHA-256 与 manifest 一致，product 版本/commit 一致，JS 无补丁 marker。该证据是校验过的本地原始备份，并非本轮重新下载的官方包。
- 是否会修改运行态数据：否。
- 安全隔离方式：样本只读；现有集成测试创建唯一临时副本、隔离备份与语言包路径，不结束真实进程。
- 成功判据：全部必需命令实际通过，样本集成不跳过；记录实际 passed/failed/skipped。
- 失败时任务状态：blocked；定位失败原因，不以辅助检查掩盖。

## 收口要求

- coder 只更新至 `review_pending`，记录真实命令与结果；reviewer 独立写审查报告。
- P0/P1 返修后复核；连续两轮不收敛重新评估根因及范围。
- 报告使用相对源码路径与版本证据，不记录个人安装/备份路径或敏感数据。
- 本轮不安装、不打包、不提交、不推送、不发布。

## 风险

- 同源文案可能在三个 bundle 使用不同压缩变量，必须分别匹配。
- 现有规则覆盖部分上下文，不代表同词所有 UI 出现均已翻译。
- 规则拆分改变加载、审计、测试和打包契约，应与本轮翻译增量分开决策。

## 独立审查返修

第一轮独立审查要求关闭以下同类可见状态缺口，当前由原 coder 合并返修：

- `Copy Command` 同一路径的 `Copied!` 成功分支仍为英文。
- 三个 bundle 的 `status-blocked` 可见标签存在精确 seam，不应按内部标识延期。
- 三个 bundle 的 `Skipped` 可见徽标/相邻按钮应使用 UI 上下文翻译，内部值保持。
- Workbench 的两处 `Task timed out.` 应在同一超时包装内同时翻译并覆盖即时/定时分支。

原 coder 已完成四项返修，独立 reviewer 已在最终锁定代码和验证结果上确认通过。主控复核范围、哈希、任务清单与证据后完成本轮离线交付；真实安装和 UI 不在本轮完成范围内。

## 最终验证记录

- 显式干净样本 `npm test`：退出码 0；Node 35 passed、0 failed、0 skipped；Python 23 tests、OK（653.933 秒），无跳过。
- `node scripts/audit_patch_rules.js --sample-dir $env:ANTIGRAVITY_SAMPLE_DIR --json`：3,638 条全部命中，四模块零缺失；多命中 208 / 249 / 290 / 0。
- `npm run governance:check`：20 个关键路径和路由检查通过。
- `git diff --check`：退出码 0；仅现有 LF→CRLF 提示。
- 样本集成在临时副本完成安装、JS 语法、幂等及精确回滚；不写真实 IDE 或原始备份。
- 返修中的一处测试变量误写已对照干净源码由主控改正；旧测试运行停止并废弃，以上结果来自修正后的完整重跑。
- [工作报告](../../work/localization-delta-20260907.md)、[实施前清单](../../work/localization-candidates-20260907.json)、[独立审查报告](../../reviews/2026-09-07/review_20260907_T01_absorb-localization_reviewer.md)。

## 后续授权

用户在完成汉化验收后追加授权：先清理项目内非必要临时文件，再进行一次本地提交。按此授权清除缓存和旧生成 ZIP，保留有效源码与证据；本次提交纳入用户提供的 `docs/image/image.png` 作为漏译证据，不含预存的 `antigravity-cleaner` Skill 源码。规则拆分留待下一阶段评估，不在本次实施；不推送、不安装、不发布。
