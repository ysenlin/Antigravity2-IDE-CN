# T03 - 既有规则与回归测试共同重基线

> 角色：coder
> 负责人：三个主 bundle 规则与对应 seam 回归
> 需要技能：implementation-verification、auditing-antigravity-localization、git-workflow
> 状态：completed
> 独立审查：R1 策略误标、R5 动态载荷保护及 R6 权限映射已修复并复审接受；最终标准测试通过，见 [整批验收记录](../../reviews/2026-10-30/review_20261030_T05_upgrade-260_reviewer.md)。
> 风险等级：L2
> 审查策略：独立 reviewer 在 T05 冻结版本复核；大规模规则迁移纳入 architect 整批验收

## 目标

让既有翻译在 2.6.0 精确命中并保留原有代码行为、动态数据和启动语义，规则与测试同批迁移。

## 背景

先读 [T01 共同契约](task_20261030_T01_upgrade-260-target.md)，依赖 T01/T02 的作者验证。原规则中约 1076 条失配、约 160 条代码形规则只是调查估计；按完整规则集分类，不只处理原报告摘录。

## 允许修改

- `translations/rules/out_main/*.json`、`translations/rules/jetski_main/*.json`、`translations/rules/workbench/*.json`；确有新分片时更新 `translations/rules/index.json`，不重新组织全部分片。
- `tests/test_patch_core.js`、`tests/test_patch_regressions.py`、`tests/test_runtime_flow_contracts.js`、`tests/test_live_sample_integration.js` 中受规则变化影响的精确断言、seam 回归及样本调用。
- T01 共同允许的任务/报告，以及 T02 的候选 JSON 中本任务处置记录。

## 禁止修改

核心替换/备份算法、版本门禁、真实安装、原始样本和用户数据；不通过放宽 loader、取消缺失 source 校验或伪造规则来达成零未命中。

## 实现清单

1. [x] A 类只做候选生成；核对唯一上下文、实际命中数、标识符映射、模板静态段及表达式。不能把文本正则映射当作变量绑定等价；未能证明安全的转人工重建。
2. [x] B/C 类根据新样本补长精确上下文；D 类检索后继文案与新调用位置，证明确已移除才删除。保留删除/替代证据，不为少报失配直接删规则。
3. [x] 代码形规则逐条核对新 render seam，记录白名单及行为差异；补每类 seam 的正向、未知输入和边界回归，保留定时阈值、单位、事件、状态、动态参数和原始返回值。
4. [x] 同步基于旧压缩符号/源码的测试，尽量验证行为而非旧变量名；失效功能测试删除必须对应 T02 的移除证据，不能整体降低断言强度。
5. [x] 对完整规则 source/target 做代码骨架差异筛选；差异逐条解释或进入代码形白名单。该检查是辅助，仍须语法和行为回归。
6. [x] 复核未失配规则及多命中位置；保留最长精确、非级联替换和 source 覆盖门禁，校验每个模块的占位符、URL、路径、命令/模型 ID。

## 验收标准

- 新样本规则审计零未命中、零重复 source；多命中数与旧版一致或逐项解释新出现位置。所有删除规则可追溯到移除/后继结论。
- 同一 UI 在三个 bundle 的实际出现位置分别覆盖，不以共享文本推断已覆盖全部模块。
- 动态第三方/MCP 内容、未知文案和模型/日期变体逐字保留；新 helper 的局部初始化、作用域与严格 ESM 上下文执行有回归，`node --check` 不能替代运行语义。
- 规则与相关测试一同完成。T03 作者定向验证可继续 T04，完整样本集成及事务验证统一在 T05；不能以阶段未跑全套宣称整批通过。

## 验证命令

```powershell
npm run rules:audit -- --sample-dir "$env:ANTIGRAVITY_SAMPLE_DIR"
node --test tests/test_patch_core.js
python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v
git diff --check
```

对 runtime-flow 中变化的 seam，另运行精确选中的 Node 子测试并记录命令；完整 `tests/test_runtime_flow_contracts.js` 留 T05。本阶段 Python 会生成隔离候选，先确认其备份、语言包、缓存路径遵循 T05 隔离契约。

## 验证契约

- 目录：仓库根；前置：新样本环境、T01 路径/最小扩展资产已迁移。
- 运行态写入：无；候选及执行 fixture 只能在唯一临时根中，原样本只读。
- 成功：审计及实际受影响回归通过，报告实际 failed/skipped；被执行测试中有关键失败则 `blocked`。若发现验收依赖 T04 内容，记录具体依赖并调整同批顺序，不跳过关键断言或把失败报为通过。

## 收口要求与风险

候选清单记录重写、保留、移除及其理由，报告记录 seam 测试矩阵及静态/隔离执行的区别。无需 Git 分批提交；按 bundle 分批自检即可。没有真实 UI 证据，不宣称界面和启动已通过。

## 执行与验证记录（2026-10-30 coder 交付）

1. **规则静态审计门禁**：
   - 命令：`node scripts/audit_patch_rules.js --sample-dir "$env:ANTIGRAVITY_SAMPLE_DIR"`（样本按 T01 定位）
   - 结果：`out_main`: 996 (zero: 0); `jetski_main`: 1010 (zero: 0); `workbench`: 1137 (zero: 0); `antigravity_extension`: 2 (zero: 0)；共 3,145 条规则全部有效精确命中，零未命中。
2. **Node.js 核心补丁测试**：
   - 命令：`node --test tests/test_patch_core.js`
   - 结果：42 tests, 42 pass, 0 fail (18.7s)。
3. **Python 回归测试套件**：
   - 命令：`python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py`
   - 结果：33 tests, 33 pass, 0 fail, 0 error (187.6s)。所有 2.5.5 旧符号与已下线特性断言均已重基线。
4. **项目治理与 Git Diff**：
   - `npm run governance:check`：ok，20 个关键路径存在，层级路由与污染检查通过。
   - `git diff --check`：通过，零空白或语法警告。
