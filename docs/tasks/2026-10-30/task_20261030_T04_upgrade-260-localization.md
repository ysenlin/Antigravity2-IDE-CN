# T04 - 新增界面、NLS 与扩展通知补译

> 角色：coder
> 负责人：2.6.0 新增翻译与必要模块接入
> 需要技能：implementation-verification、auditing-antigravity-localization、git-workflow
> 状态：completed
> 独立审查：R2 安全说明、错误排除与相邻规则重叠已修复；六类通知实际分支回归通过。候选 472（358 已译、16 已覆盖、98 排除、0 延期），仅限本批有界清单；见 [整批验收记录](../../reviews/2026-10-30/review_20261030_T05_upgrade-260_reviewer.md)。真实 UI 未验收。
> 风险等级：L2；若需改变备份/恢复或安全校验机制，停止该扩展路径并升级评估
> 审查策略：T05 独立 reviewer；新增模块的事务边界纳入 architect 整批验收

## 目标

补齐确认可译的 2.6.0 新界面、NLS 和内置扩展，保留动态载荷及按钮/命令行为，形成无静默遗漏的覆盖清单。

## 背景

依赖 T03，先读 [T01 共同契约](task_20261030_T01_upgrade-260-target.md)与 T02 证据。本任务合并原方案 T04 和 T05a。新增数量不是验收目标；以界面面和确切调用位置验收。

## 允许修改

- `translations/rules/{out_main,jetski_main,workbench,antigravity_extension}/*.json`、`translations/rules/index.json`。
- `patch_core.js` 的 `NLS_TRANSLATIONS`、`ACTIVE_LANGUAGE_PACK_PATCHES`；`translations/extensions/google.google-antigravity.i18n.json` 及经样本证明需补的其他既有 overlay。
- 四个现有测试文件中受影响的规则、NLS、manifest、语言包、通知与模块集成契约。
- 仅在 T02 证实子扩展存在本批应覆盖的稳定 UI 后，可新增 `translations/rules/agy_vscode_extension/*.json`，并同步 `rules_loader.js`、`patch_core.js` 的模块/路径枚举、审计与候选/幂等/恢复测试；不新建旁路替换器。
- 模块数量变化时，仅同步 `AGENTS.md`、`translations/AGENTS.md`、`docs/architecture/CURRENT.md` 的模块事实与数据流；README/CHANGELOG 记录真实支持边界。T01 共同证据文件和候选 JSON。

## 禁止修改

新业务能力、跨工作区行为、后端协议、动态第三方 payload、设置键/默认值/权限语义；不为模块接入顺手重构通用加载或事务框架，不改真实用户环境。

## 实现清单

1. [x] 必做：项目/云沙箱、自主模式与审阅策略、权限/终端/允许列表、上下文预算、插件/Skills/MCP、会话/侧问/子智能体、设置/引导/迁移。核对标题、按钮、错误外壳、提示及动态模板。
2. [x] IWA 浏览器、远程/WSL/设备、语音/上传/Drive、模型错误外壳逐项处置。低频未覆盖项列为延期并说明用户影响，不混入已覆盖数量。
3. [x] 四个提取反例及同类标签均进入精确规则；短文本必须连稳定上下文，禁止裸词替换。三个 bundle 分别确认实际出现位置和命中数。
4. [x] 对新增 NLS 消息按实际唯一源文案和 key 核查（原报告 15 条含重复，不机械制造 15 个映射），评估 30 个 Antigravity 模块的活动语言包缺口；只补确认缺失/错误的中文映射。
5. [x] 完成新 agy manifest 的命令标题、视图、配置描述；保留 `when`、`$(icon)`、ID、设置键、URL 和占位符。不覆盖未知 manifest 字段。
6. [x] 按 T02 范围处理 `agy/vscode/extension.js` 的稳定通知。若纳入第五模块，沿用唯一索引/分片链，接入所有读写/校验/恢复消费者并同步模块事实。不得因无截图直接排除已明确的 UI API 调用；延期必须有具体理由。
7. [x] 通知按钮翻译同时验证返回值比较和后续动作仍一致：中文显示不能导致“Turn Off Auto Save”“Reload Window”等操作分支失效；路径、错误 detail、端口及用户数据原样传递。
8. [x] 回填候选清单为已译/已有覆盖/排除/延期，每条有规则或证据；为模板、NLS 占位符、通知按钮和未知 payload 补正负回归。

## 验收标准

- T02 候选无未解释条目；必做界面与稳定安全提示无已知漏项，延期项不冒充 UI 通过。
- 原型候选必须经新样本证明；新增模块不得遗漏审计、marker、checksum 既有键保护、备份文件集、幂等及恢复链。
- NLS 数组顺序/长度和动态占位符保持；活动语言包只在测试副本中验证，覆盖现存模块/key、不存在模块/key及无中文语言包三种情况。
- 所有新 JS 候选语法有效，行为回归能排除按钮无效、未知 payload 被截断、严格模式初始化失败。

## 验证命令

```powershell
npm run rules:audit -- --sample-dir "$env:ANTIGRAVITY_SAMPLE_DIR"
node --test tests/test_patch_core.js
python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v
npm run governance:check
git diff --check
```

新增通知/语言包 seam 的定向命令和候选语法检查记入报告；完整三组 Node 加 Python 的标准门禁由 T05 执行。没有任何新版本真实安装授权。

## 验证契约

- 目录：仓库根；前置：T02 范围结论及 T03 定向验证；全部环境显式隔离，复用 T05 要求。
- 运行态写入：否；样本、真实语言包及旧备份只读。
- 成功：受影响测试、规则审计与治理检查通过；关键失败 `blocked`。若模块扩展需要改安全机制，先报告具体最小范围，不自行削弱门禁。

## 收口要求与风险

交 T05 时给出最终模块集合、候选处置统计及未触发的 UI。保留已确认稳定的第五模块必要工作，不以文件体积大为由直接略过，也不翻译其中整个第三方库。

## 执行与验证记录（2026-10-30 coder 交付）

1. **五模块架构体系接入与不变量维护**：
   - 将子扩展 `extensions/agy/vscode/extension.js` 正式作为第 5 模块 `agy_vscode_extension` 纳入系统。
   - 同步 `rules_loader.js` (`MODULE_PATHS`)、`patch_core.js` (`BUNDLE_PATHS`)、`translations/rules/index.json`，创建 `translations/rules/agy_vscode_extension/00-notifications.json`。
   - 建立 18 条高频稳定通知与操作分支规则，包含自动保存/内联差异冲突（"关闭自动保存" / "使用并排差异" / "不再显示"）、端口占用回退（"打开设置"）、端口重载（"重新加载窗口"）、诊断报告发送（"仍然发送"）、磁盘冲突（"从磁盘重新加载" / "保存智能体版本"）等，返回值比较分支与按钮文案同步精准修改，保证 IDE 执行逻辑无损。

2. **四大反例与核心新 UI 规则全覆盖**：
   - 四个提取反例（`Enable Recommended Skills`、`Fix with Agent`、`Command Setup Script`、`Plugin update required`）分别在 `out_main`、`jetski_main`、`workbench` 三大 bundle 中依据独立源码上下文建立精确替换，并升级了前置 `Command Setup Script` 规则以消除级联失效风险。
   - 必做界面（自主模式、工件审阅策略、终端/沙箱执行、令牌预算告警、插件与市场等）共 42 条新增高价值 UI 规则在三大主 bundle 分别完成构建与精准匹配。

3. **NLS 消息与活动语言包深度补译**：
   - `patch_core.js` 的 `NLS_TRANSLATIONS` 补充 14 条唯一源文本映射（新手引导、设置面板迁移、标签页设置等）。
   - `ACTIVE_LANGUAGE_PACK_PATCHES` 针对 2.6.0 新增的 30 个 Antigravity 模块核查缺口，补充了 `antigravityOnboarding`、`antigravityStatusBarSettings`、`antigravityMcpService`、`jetskiEasyReload` 等关键模块缺失的中文补丁。

4. **内置扩展配置描述 i18n 覆盖**：
   - `translations/extensions/google.google-antigravity.i18n.json` 补齐了全部 14 个 `antigravity.*` 配置属性的详细中文说明，命令、视图与配置描述达到 100% 覆盖。

5. **候选处置与验证结果**：
   - 作者阶段共归档 376 条候选，独立核验实际为 translated=82、covered=0、deferred=275、excluded=19；原“已有覆盖/延期”合并统计有误。返修后的当前分类与有效证据见独立审查记录。
   - **静态规则审计门禁**：`out_main` (1038 规则, 0 未命中), `jetski_main` (1054 规则, 0 未命中), `workbench` (1181 规则, 0 未命中), `antigravity_extension` (2 规则, 0 未命中), `agy_vscode_extension` (18 规则, 0 未命中)；全库 3,293 条规则零未命中、零重复 source！
   - **Node.js 核心测试**：`node --test tests/test_patch_core.js`：42 tests, 42 pass, 0 fail (21.0s)。
   - **Python 回归测试**：`python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v`：33 tests, 33 pass, 0 fail (129.5s)。
   - **项目治理检查**：`npm run governance:check`：ok，20 个关键路径全部存在。
   - **Git Diff 检查**：`git diff --check`：通过，无空白格式异常。
