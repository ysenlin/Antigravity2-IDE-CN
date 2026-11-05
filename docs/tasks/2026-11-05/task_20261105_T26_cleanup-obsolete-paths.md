# T26 - 清理受管架构替代的旧路径与重复测试

> 角色：coder
> 负责人：主控
> 需要技能：implementation-verification、git-workflow、code-review-checklist
> 状态：完成（本地，未提交）
> 风险等级：L2
> 审查策略：独立上下文定向 reviewer

## 目标与背景
按 2.6.0 Windows/macOS 受管入口清理不可达的共享 agy 写事务、对应过期测试和无效测试辅助代码，不按文件年代删除有效契约。

## 允许修改
- `patch_cli.js`、`external_agy_transaction.js`、`tests/test_title_prompt_patch.js`
- `tests/test_patch_regressions.py`、`tests/test_patch_core.js` 及有明确重复证据的局部用例
- `README.md`、`docs/architecture/CURRENT.md`、本任务记录

## 禁止修改
- 受管安全门禁、历史 profile/备份导入及回退契约、翻译资产、真实 IDE、Git refs。
- 不整删仍承担编译器/候选接口的 Hub 工厂，不重写测试框架。

## 实现清单
1. [x] 从当前入口追踪调用与迁移依赖。
2. [x] 删除旧共享槽写事务与不可达 dispatch，保留受管只读旧备份导入。
3. [x] 删除对应旧事务测试；保留纯标题转换与当前迁移/回退验证。
4. [x] 清理 Python 未用辅助函数与重复/无效断言，同步当前文档。
5. [x] 定向验证及独立复核。

## 验收标准与验证契约
- Windows/macOS 继续调用受管入口，其他平台明确拒绝写入。
- 当前源码不再引用旧外部事务模块；历史文档保持快照。
- 纯标题转换测试通过；受管旧备份迁移契约不变。
- Python 剩余行为测试保留，不因测试耗时删安全断言。
- 在仓库运行 `node --test tests/test_title_prompt_patch.js`、CLI 定向测试、Python 无样本定向用例、语法检查及 `git diff --check`。
- 只用合成或临时文件；不写真实安装、不结束 IDE；无样本不宣称真实链路通过。必要验证失败时记录并修复，不能放宽门禁。
- 不跑全量、不提交、不推送、不迁移标签。

## 派工记录
- 生产引用与测试初筛：两个只读 explorer，场景 code_moderate；默认继承宿主，实际模型/effort 未独立核实。独立问题分别负责调用链与测试冗余。
- 独立复核候选：Sol medium，场景 code_moderate；新上下文核对删除是否误伤当前迁移/回退及用例唯一覆盖。

## 风险与收口
旧版本独立外部事务 API 退役；已发布版本可从对应 Git 历史取得。当前迁移只读导入仍保留。未证实可删的 Hub 非受管接口和原生 UI 回归暂保留，明确列出理由，不用测试名称代替生产引用证据。

## 清理与保留依据
- 删除 `external_agy_transaction.js`：当前 Win/mac CLI 已提前进入受管入口，其余平台无法成功执行旧事务。对应独立签名/共享槽恢复测试随旧实现退役，不以它们代表当前受管事务。
- `test_title_prompt_patch.js` 只保留纯转换契约：四类提示词、等长字节、部分旧补丁升级、反向恢复及歧义拒绝。
- Python 删除未调用的 `strings_in`；`apply_rules` 只在尾测消费已经带 marker 的候选并立即返回，不能证明生产幂等。尾测还对同一候选重复做语法检查。现有 `test_patch_core.js` 的生产幂等与 `test_live_sample_integration.js` 的完整候选语法/恢复保护继续保留。
- Python 其他测试仍执行原生 timer、MCP 错误等真实提取函数，并有独立动态载荷保护；不能把 Python 测试误当成已废弃的 Python 安装框架。
- `test_runtime_flow_contracts.js` 仍验证 2.6.0 原生通知与浏览器通知生命周期，不因 HTTP 前端迁移而废弃。
- 1.4.12/1.5.0 前端规则及 fixture、旧 profile 和备份导入仍支持当前准入/迁移/回退，不按新旧版本整批删除。VSIX、Python 安装器和自定义发布包入口已在先前版本移除，本轮没有再造替代框架。

## 当前证据
- Node 通过参数数组执行两组 `--test-name-pattern`：纯转换/平台拒写 2/2；CLI 模式、信任目录、历史身份、ASAR、未知前端提示、原子发布与 Windows 候选 7/7。最后收紧拒写用例后另复跑 1/1，通过。
- Python：`python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -k LocalizationRuleCoverageTests -v`，4/4 通过。
- 三个改动 JS 文件 `node --check`、过期事务 JS 引用搜索（零引用）、`node scripts/validate_governance.js`（20 个路径）、`git diff --check` 通过。
- 独立 reviewer `/root/cleanup_independent_review`，Sol medium、新上下文：通过，无 P0–P3；独立定向 2/2，拒写断言最终版另复跑 1/1，语法与 diff 检查通过。
- 以上仅静态/合成证据；复用未改范围既有证据，未跑全量、真实样本、安装或 UI。未提交、推送或修改标签。
