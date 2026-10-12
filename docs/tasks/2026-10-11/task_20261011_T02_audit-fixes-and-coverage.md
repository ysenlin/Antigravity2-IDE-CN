# T02 - 深度审计缺陷修复与漏译补齐

> 角色：coder
> 负责人：补丁核心与规则资产
> 需要技能：implementation-verification、code-review-checklist、git-workflow、releasing-antigravity-localization
> 状态：completed
> 风险等级：L3（包含已授权的本机安装测试）
> 审查策略：独立 reviewer；architect 安装前及收口验收

## 目标

修复 T01 的四个 P2，补齐已核实的 38 条候选与两条通知设置说明，完成本地测试、独立审查及安全安装观察。

## 背景与授权

依据 [审计报告](../../work/localization-deep-audit-20261011.md) 与 [候选清单](../../work/localization-direct-candidates-20261011.json)。用户明确授权本地修复和安装测试观察；不提交、推送、打标签或发布。目标保持 IDE 2.5.5 及既定 commit，使用现有脚本补丁机制。

## 允许修改与所有权

- core coder：`patch_core.js`、`tests/test_patch_core.js`，负责原始 source 覆盖门禁与两条通知 NLS。
- rules coder：`translations/rules/out_main/`、`translations/rules/jetski_main/`、`translations/rules/workbench/`、`tests/test_patch_regressions.py`，先修复模型描述、计时标题、MCP 详情，再补齐 38 条候选。
- 主控：本任务及本轮工作报告；核对测试、候选和真实安装，执行必要的目标 IDE 关闭、安装、签名及重启。
- 独立 reviewer/architect：对应 `docs/reviews/2026-10-11/` 报告，只读审查实现。

## 禁止修改

- 相邻项目、语言服务二进制、历史 VSIX、版本/commit/marker、规则索引和安装事务架构。
- 无关用户文件、其他 Antigravity 安装、原始备份内容；禁止全局按进程名终止。
- 不新增依赖或第二套规则源，不写 `.git/`、`node_modules/`、`dist/`、`build/`。

## 实现清单

1. [x] 修复原始 source 缺失被共享 target 掩盖的候选门禁，保持最长匹配和非级联替换。
2. [x] 模型描述仅翻译已知完整文本；计时标题只翻译完整已知格式；未知文本逐字保留。
3. [x] MCP 外部详情逐字保留，继续翻译本地 UI 包装。
4. [x] 按 38 条清单补齐所有已核实 UI 出现位置，保留条件、动态参数与载荷。
5. [x] 补齐通知 NLS 原文映射与活动语言包的模块/key 映射。
6. [x] 完成定向回归、完整离线测试、干净样本候选与临时安装/幂等/精确回滚。
7. [x] 冻结实现，独立审查无未解决阻塞问题，architect 安装前验收后执行真实安装。
8. [x] 真实目标、备份、候选与安装后 13 项哈希已经核对；用户解锁后完成可达 UI 观察，记录实际覆盖及未触发项。

## 验收标准

- 四个审计反例成为有效回归：未知模型后缀、未知计时后缀不丢失或局部翻译；MCP 路径/URL/错误码不变化；缺少 source 时即使其他规则生成相同 target 也拒绝候选。
- 对干净原始样本，所有声明 source 可验证，候选语法/JSON 有效；38 条候选所有已核实位置不再残留原文。
- 两条设置说明在原始 NLS 和活动中文语言包中均得到翻译；毫秒、-1/0 语义及默认配置值保持。
- 完整现有测试通过，平台条件跳过项明确披露；临时安装二次应用幂等，回滚逐文件恢复原始哈希。
- 实际安装只作用于已核对的目标 IDE，通过版本、进程、marker、候选和版本绑定备份门禁；重启后确认启动与可达新增中文 UI。

## 验证命令

执行目录为仓库根。`ANTIGRAVITY_SAMPLE_DIR` 指向经核验的版本绑定原始样本，只读。当前宿主无 `python` 命令，以 `python3` 执行同一 unittest 入口。

```bash
node --test tests/test_patch_core.js tests/test_live_sample_integration.js
PYTHONDONTWRITEBYTECODE=1 python3 -X utf8 -m unittest discover -s tests -v
node scripts/audit_patch_rules.js --sample-dir "$ANTIGRAVITY_SAMPLE_DIR" --json
npm run governance:check
git diff --check
```

## 验证契约

- 前置条件：原始样本版本/commit 与原始备份哈希正确；实现冻结后再运行完整回归。
- 离线验证仅写唯一临时副本及临时备份，不终止真实进程。
- 真实安装由主控执行：先核对唯一目标及运行状态，候选语法/JSON 与备份全部通过后，使用现有 macOS 安装包装脚本。失败停止并按现有事务恢复；不得绕过门禁。
- 成功判据：各证据层分别通过，不把规则计数当作真实 UI 覆盖率。
- 关键失败时标记 blocked；两轮不收敛重新检查根因和边界。

## 收口要求与风险

共享工作区中的 writer 仅修改自己负责文件，保留其他人的修改，不递归委派。实现冻结后记录逐文件哈希与独立审查报告。Windows 专属打包测试在 macOS 上的跳过不代表 Windows 验证通过。低频错误、通知和工具流未实际触发时，只报告静态/回归证据，不宣称真实 UI 已观察。

## 当前验证结果

- 新增 119 条精确规则，38 条候选的 131 个已核实完整英文 literal 余留清零；分页 aria 与会话复数提示的关联模板一并覆盖。生产候选 3952/3952 规则命中，四个 bundle 语法通过。
- 实现已复制到只读临时副本；最终 44 个产品、规则、测试与验证文件的 SHA-256 清单聚合 identity：`bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`。基于仓库 HEAD `0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e` 加本次未提交修改。
- Node：43 collected、41 passed、0 failed、2 Windows 专属 skipped；包含显式干净样本临时安装、幂等、语法和精确回滚。
- `npm test` 的 Node 阶段通过；宿主 `python` 入口被 macOS xcode-select 拒绝，整体退出 72。按上面已声明的 `python3` 等价入口，最终完整 Python 回归 28/28、329.941 秒、exit 0。首轮旧英文 aria 断言与本次翻译要求冲突，仅同步测试后定向及完整复测通过。
- 包含活动中文语言包的 13 项独立临时副本：旧补丁升级通过、第二次安装 `changed=false`、语言包缓存失效、13 项回滚后原始 SHA-256 全部恢复。
- 规则源审计零缺失；治理检查通过。真实安装前只读候选、13 项原始备份/当前安装哈希、marker、语法/JSON 和 product 其他字段保留均通过；独立审查及 architect 安装前放行后执行真实安装，脚本、签名校验与 CLI 检查 exit 0，安装后 13 项新哈希等于候选且原始备份未变。
- UI：用户手动解锁后，真实工作台正常渲染，任务完成通知说明完整中文且仍为 60000；会话工具栏、历史搜索及空结果提示正常。chat 回复通知设置仍不可达，低频界面与 OS 通知投递未实际触发；不把静态命中当作真实 UI 覆盖。代码、离线、安装及 UI 结果见 [修复记录](../../work/localization-fixes-20261011.md)，独立 [reviewer](../../reviews/2026-10-11/review_20261011_T02_audit-fixes-and-coverage_reviewer.md) 和 [architect](../../reviews/2026-10-11/review_20261011_T02_local-install_architect.md) 报告可追溯。
