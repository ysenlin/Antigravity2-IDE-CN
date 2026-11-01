# 2.6.0 升级证据与基线核查报告

> 日期：2026-10-30；实机结果补充于 2026-10-31
> 证据层级：本文件第 1–7 节保留样本/源码/离线历史记录；实机安装、恢复和 UI 结果见下方 T06 记录；无 Git 提交
> 适用任务：[T02](../tasks/2026-10-30/task_20261030_T02_upgrade-260-evidence.md)、[T01](../tasks/2026-10-30/task_20261030_T01_upgrade-260-target.md)

> 当前结论：T01–T05 源码/离线范围已接受。T06 已获授权并完成 Windows 真实安装、恢复与最终重装，保留中文补丁；新版 Agent / 设置由未覆盖的独立 agy 前端提供，完整 UI 验收因 P1 阻塞，见 [T06 独立审查记录](../reviews/2026-10-31/review_20261031_T06_live-acceptance_reviewer.md)。第 5–7 节保留作者阶段记录；策略误标、覆盖与测试缺口、不可独立运行的作者快照均已修正。离线最终冻结身份、命令、日志和计数以 [T05 独立审查记录](../reviews/2026-10-30/review_20261030_T05_upgrade-260_reviewer.md) 为准，不以作者历史数字替代。

## 1. 样本身份与完整性核验

已于本机唯一证据位置 `clean-2.6.0` 完成 17 个文件完整性核验。

### 1.1 目标产品元数据
- `ideVersion`: `2.6.0`
- `commit`: `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`
- `targetRelease`: `2.6.0.1`
- `checksums`: 11 项，键集合与 2.5.5 完全相同，未引入新校验键。

### 1.2 样本 17 个文件 SHA-256 清单（全部匹配）
| 文件路径 | SHA-256 | 状态 |
|---|---|---|
| `product.json` | `6de08e3527f0a79c783a1c0a1636527281031c5d3f39a6786d3a0e41b1b28bd5` | 干净原件 |
| `out/main.js` | `2a0e8928e47f354324a1622ae114a77839bbc2c1e22c77ca2917df5a6c19e5c5` | 干净原件 |
| `out/jetskiAgent/main.js` | `905517ef9b25abc42d06533ddd0c8ec1d1edc0b02f604f8d3c9554746f880f06` | 干净原件 |
| `out/vs/workbench/workbench.desktop.main.js` | `0a7127d6df014109a4bd7921fdd0e2548601c0cdb9193ae14ed860c8439eb647` | 干净原件 |
| `out/nls.messages.json` | `d8841e7c53cee2a8f2185f2d70fd65cd4b1b81167a282bfce3c45eb18499f466` | 干净原件 |
| `out/nls.keys.json` | `e356c25682f1c0b4e2d77488f7e00e7e83e5b8dbc42e5da236ac5af54abfd1cb` | 干净原件 |
| `extensions/agy/package.json` | `abdae12fdff92c76be5eddcb0389c5a89b6bdaec6176dd511ef623ff8ce0e12a` | 干净原件 |
| `extensions/agy/dist/extension.js` | `efc3099f8f38a81daa36ae09df340d579359812bca7198a12ffb5b8cc9804fd2` | 干净原件 |
| `extensions/agy/vscode/extension.js` | `13e9914ec131db913caa8e90f2400911ae643a4cd86bc0de92eb9d47f6d0a25a` | 干净原件 |
| `extensions/agy/bridge.js` | `ec6126c95c4cc827e527929389eb4379c0e3943a534a556e58c6cbed44309a89` | 干净原件 |
| `extensions/agy/loading_bridge.js` | `33da6f246cb2daed7dded922aab2c4329e1b17848579f67504af2315819d40cf` | 干净原件 |
| `extensions/antigravity-code-executor/package.json` | `ac073ace6731f2306d867b8d09a193214c0a90da853ad79594c95afd5c3f5124` | 干净原件 |
| `extensions/antigravity-dev-containers/package.json` | `3ecbc90eb4c5f01ecb46aa88182eab1cdc7c98301317361b131b6811171e62b1` | 干净原件 |
| `extensions/antigravity-remote-openssh/package.json` | `aa426bf0b44132d746cba875d33cb2c15f68cfa6c9acce00edc7fd597330cb13` | 干净原件 |
| `extensions/antigravity-remote-wsl/package.json` | `43292e9902855ccb845d53d8d37623e66e695a81d986c11e08e14e4509f592a7` | 干净原件 |
| `extensions/git/package.json` | `1f1e77cd4d71afe026cff67ab10e3717b5a831dbe46f6e843ee7e615cb9fcb18` | 干净原件 |
| `extensions/git/package.nls.json` | `460a7aee4fd69322a0837628df6224c8da28eab7d52edf97472e81e51d8590b3` | 干净原件 |

## 2. 模块布局与目标路径迁移事实

| 模块名 | 2.5.5 路径 | 2.6.0 路径 | 规则总数 | 2.6.0 初始失配数 (zeroMatches) |
|---|---|---|---|---|
| `out_main` | `out/main.js` | `out/main.js` | 1232 | 340 |
| `jetski_main` | `out/jetskiAgent/main.js` | `out/jetskiAgent/main.js` | 1301 | 357 |
| `workbench` | `out/vs/workbench/workbench.desktop.main.js` | `out/vs/workbench/workbench.desktop.main.js` | 1439 | 379 |
| `antigravity_extension` | `extensions/antigravity/dist/extension.js` | **`extensions/agy/dist/extension.js`** | 2 | **2 (100%)** |
| **合计** | - | - | **3974** | **1078** |

### 2.1 内置 Antigravity 扩展变更事实
1. 旧扩展目录 `extensions/antigravity/` 已不复存在，被新目录 `extensions/agy/` 替代。
2. 扩展 ID 由 `google.antigravity` 变更为 `google.google-antigravity`。
3. `extensions/agy/` 不包含 `package.nls.json`，清单中的可译文本（命令、设置描述）通过 `translations/extensions/google.google-antigravity.i18n.json` 进行管理。
4. 旧 `google.antigravity-browser-launcher` 扩展在 2.6.0 中已被官方完全移除，对应 i18n 资产需删除。
5. 原 `antigravity_extension` 模块中的 2 条规则为跨工作区会话恢复行为代码补丁，其上下文函数与缝隙在 2.6.0 中已整体重构移除（被 `agy --hub` 后端机制替代）。本轮迁移将这 2 条旧行为规则从分片中移除，避免失配阻断。

### 2.2 NLS 与语言包状态核验
- `out/nls.messages.json` 从 16,555 条微增至 16,558 条（新增 15 条，并有部分旧词条移除）。
- `patch_core.js` 的 `NLS_TRANSLATIONS` 中以下 3 个旧源串在 2.6.0 中已不存在：
  - `&&Editor Settings`
  - `Open Browser (Preview)`
  - `Send Terminal to Chat`
  在 T01 中从 `NLS_TRANSLATIONS` 字典中移除，避免陈旧失效项。
- `ACTIVE_LANGUAGE_PACK_PATCHES` 中模块 `vs/workbench/contrib/antigravityBrowser/browser/browserToolbarAction` 已不存在，从活动语言包补丁字典中移除。

## 3. 反例文案与子扩展范围判定

### 3.1 四个提取反例出现位置证据
在干净样本中实际检索确认：
- `"Enable Recommended Skills"`：三大 bundle 各命中 1 次（总计 3 次）。
- `"Fix with Agent"`：三大 bundle 各命中 2 次（总计 6 次）。
- `"Command Setup Script"`：三大 bundle 各命中 2 次（总计 6 次）。
- `"Plugin update required"`：三大 bundle 各命中 1 次（总计 3 次）。
以上反例均存在于三个主 bundle 中，证明并非仅出现于单一模块，必须统一纳入 T03/T04 的候选与分片补译体系。

### 3.2 子扩展 `extensions/agy/` 界面调用判定
通过对 `extensions/agy/dist/extension.js` 与 `extensions/agy/vscode/extension.js` 的调用分析：
1. `dist/extension.js`（作为 `antigravity_extension` 模块）：
   - `showErrorMessage("It looks like you do not have a git repository opened.")`
   - `showErrorMessage(\`Error generating commit message: \${V}\`)`
   UI 路径稳定且极少，作为主模块保留。
2. `vscode/extension.js`（子扩展）：
   - 包含 Auto Save / Inline Diff 冲突提示、磁盘外部修改提示、端口变更重载、反馈提交与第三方通知等 20+ 处弹窗与状态栏调用。
   - 依据架构决策，子扩展相关翻译纳入 T04 进行统一补译与覆盖，T01 聚焦核心路径与门禁。

## 4. T01 目标与门禁契约

1. 目标锁定：`2.6.0`，commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，补丁 `2.6.0.1`。
2. 必需扩展：`google.google-antigravity`。
3. 路径映射：`MODULE_PATHS.antigravity_extension` 指向 `extensions/agy/dist/extension.js`。
4. 门禁要求：
   - 严格检验版本/commit；拒绝旧版本与错误 commit。
   - 拒绝同机非 IDE 产品目录。
   - 生产路径与审计路径保持一致。

## 5. T01 迁移执行与定向验证事实

### 5.1 消费方与路径同步
- `patch_core.js` 与 `rules_loader.js` 的扩展模块路径已完全统一为 `extensions/agy/dist/extension.js`。单元测试断言 `BUNDLE_PATHS` 与 `MODULE_PATHS` 严格深度相等。
- 必需扩展 ID 已迁移至 `google.google-antigravity`。
- 移除了旧 `translations/rules/antigravity_extension/00-workspace-behavior.json`（跨工作区会话恢复补丁），替换为 `00-dist-ui.json`（已核验的精确 UI 规则：Git 存储库打开检查、提交信息生成报错）。
- 删除了失效的 `google.antigravity-browser-launcher.i18n.json` 与旧 `google.antigravity.i18n.json`，创建 `google.google-antigravity.i18n.json` 并验证 26 条 overlay 键 100% 匹配新 manifest。
- `NLS_TRANSLATIONS` 移除了失效的 `&&Editor Settings`、`Open Browser (Preview)`、`Send Terminal to Chat`，保留有效的 `Editor Settings`。
- `ACTIVE_LANGUAGE_PACK_PATCHES` 移除了失效模块 `vs/workbench/contrib/antigravityBrowser/browser/browserToolbarAction`。

### 5.2 门禁反例与负向测试覆盖
已在 `tests/test_patch_core.js` 中固化并验证：
1. 旧版本拒绝：`2.5.5`、`2.5.2` 及错误 commit 被 `inspectInstallation` 严密拒绝。
2. 结构失效拒绝：旧 2.5.5 扩展布局（缺少 `extensions/agy`）被拒绝（`missing installation files`）。
3. 外部目录拒绝：同机非 IDE 产品目录被拒绝（`unsupported IDE version`），拒绝路径无任何安装或备份写入。
4. 幂等性与还原性：临时 fixture 下二次运行 byte-idempotent，回滚操作精准还原。

### 5.3 验证结果
- `node --test tests/test_patch_core.js`：42 tests passed, 0 failed, 0 skipped.
- `python -X utf8 -m unittest tests.test_patch_regressions.LocalizationRuleCoverageTests -v`：4 tests passed.
- `npm run governance:check`：退出 0，20 个关键路径全部存在。
- `git diff --check`：无任何警告与格式错误。

## 6. T04 新增界面、NLS、扩展通知与候选处置事实

### 6.1 五模块架构体系接入与统一
- 将子扩展 `extensions/agy/vscode/extension.js` 正式作为第 5 模块 `agy_vscode_extension` 纳入系统。
- 同步 `rules_loader.js` (`MODULE_PATHS`)、`patch_core.js` (`BUNDLE_PATHS`)、`translations/rules/index.json`，创建 `translations/rules/agy_vscode_extension/00-notifications.json`。
- 建立 18 条高频稳定通知与操作分支规则，包含自动保存/内联差异冲突（"关闭自动保存" / "使用并排差异" / "不再显示"）、端口占用回退（"打开设置"）、端口重载（"重新加载窗口"）、诊断报告发送（"仍然发送"）、磁盘冲突（"从磁盘重新加载" / "保存智能体版本"）等，返回值比较分支与按钮文案同步精准修改，保证 IDE 执行逻辑无损。

### 6.2 四大提取反例与核心新 UI 覆盖
- 四个提取反例（`Enable Recommended Skills`、`Fix with Agent`、`Command Setup Script`、`Plugin update required`）分别在 `out_main`、`jetski_main`、`workbench` 三大 bundle 中依据独立源码上下文建立精确替换，并升级了前置 `Command Setup Script` 规则以消除级联失效风险。
- 必做界面（自主模式、工件审阅策略、终端/沙箱执行、令牌预算告警、插件与市场等）共 42 条新增高价值 UI 规则在三大主 bundle 分别完成构建与精准匹配。

### 6.3 NLS 消息与活动语言包深度补译
- `patch_core.js` 的 `NLS_TRANSLATIONS` 补充 14 条唯一源文本映射（新手引导、设置面板迁移、标签页设置等）。
- `ACTIVE_LANGUAGE_PACK_PATCHES` 针对 2.6.0 新增的 30 个 Antigravity 模块核查缺口，补充了 `antigravityOnboarding`、`antigravityStatusBarSettings`、`antigravityMcpService`、`jetskiEasyReload` 等关键模块缺失的中文补丁。

### 6.4 内置扩展配置描述 i18n 覆盖
- `translations/extensions/google.google-antigravity.i18n.json` 补齐了全部 14 个 `antigravity.*` 配置属性的详细中文说明，命令、视图与配置描述达到 100% 覆盖。

### 6.5 候选归档与验证结果
- 作者阶段候选清单共 376 条；独立核验原文件实际为 translated=82、covered=0、deferred=275、excluded=19。“已有覆盖/延期 275 项”的原统计混淆状态，已纠正；当前返修清单统计见最终审查记录。
- **静态规则审计门禁**：`out_main` (1038 规则, 0 未命中), `jetski_main` (1054 规则, 0 未命中), `workbench` (1181 规则, 0 未命中), `antigravity_extension` (2 规则, 0 未命中), `agy_vscode_extension` (18 规则, 0 未命中)；全库 3,293 条规则零未命中、零重复 source！
- **Node.js 核心测试**：`node --test tests/test_patch_core.js`：42 tests, 42 pass, 0 fail (21.0s)。
- **Python 回归测试**：`python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -v`：33 tests, 33 pass, 0 fail (129.5s)。
- **项目治理检查**：`npm run governance:check`：ok，20 个关键路径全部存在。
- **Git Diff 检查**：`git diff --check`：通过，无空白格式异常。

## 7. T05 完整离线回归、隔离事务与证据冻结事实

### 7.1 测试隔离与 2.6.0 全面适配修复
1. `tests/test_live_sample_integration.js`：
   - 补齐第 5 模块 `extensions/agy/vscode/extension.js` 到 `REQUIRED_FILES`，确保临时独立根安装副本具备完整的 2.6.0 五模块。
   - 验证独立子进程探针、安装、二次安装字节幂等、生成 JS 语法检查与精准无损 revert。
2. `tests/test_runtime_flow_contracts.js`：
   - 适配 2.6.0 NLS 消息真实索引（`Chat: {0}` 由 5668 迁移至 5669，`Task "{0}" finished in {1}.` 由 12378 迁移至 12381 等）。
   - 适配 2.6.0 混淆符号契约（`Notification` 运行时契约绑定 `ae`, `H`, `Fe`, `bt`，提取 helper 适配 `XEs`/`cUi`/`HEs`）。
   - 补齐 `translations/rules/jetski_main/00-runtime-status-mixed.json` 中的 `RPa` tool summary 映射规则，保留 `${e.url}` 及全部动态参数。
3. 全部事务测试运行在 `fs.mkdtempSync` 隔离临时目录下，严格隔离 `backupRoot` 与 `languagePacksPath`，真实用户配置与 IDE 安装环境零触碰。

### 7.2 审查快照冻结
- **冻结目录**：`%USERPROFILE%\.gemini\antigravity\brain\a32c3fdd-e691-4809-aa6a-df83574bc473\scratch\review-snapshot-2.6.0`
- **文件总数**：117 个清单项，连同 `SHA256SUMS.txt` 实际为 118 个文件。独立核验发现缺少 `patch_cli.js`、四个安装/恢复入口和 `.gitattributes`，不能作为可独立执行的最终源码快照；保留原目录作历史证据。
- **样本原件状态**：干净样本 17 个文件 SHA-256 哈希 100% 保持未变。
- **快照独立验证**：在快照独立根下执行 `validate_governance.js` 与 `audit_patch_rules.js` 均退出 0。

### 7.3 全量验证汇总与终态数据
| 命令 | 退出码 | 执行结果 / 数据统计 |
|---|---|---|
| `git status --short` | 0 | 34 个受控修改文件 |
| `npm run governance:check` | 0 | 20 个关键路径全部存在，治理结构合规 |
| `npm run rules:audit` | 0 | 作者原报 3098；独立核验作者冻结源码实际为 3312（1038 / 1063 / 1191 / 2 / 18），零未命中；返修终态另见审查记录 |
| `npm test` (Node 单元+样本集成+流契约) | 0 | 49 passed, 0 failed, 0 skipped (56.4s) |
| `npm test` (Python 回归) | 0 | 33 passed, 0 failed, 0 errors (129.3s) |
| `git diff --check` | 0 | 0 errors, 无任何空白或格式问题 |
| `git diff --stat` | 0 | 34 files changed, 1481 insertions(+), 4388 deletions(-) |

## 8. T08 实际 agy 入口与 Windows 有界收口（2026-10-31）

首次 T06 发现实际 Agent / Settings 由独立 agy HTTP 资源提供，原 bundle 命中不代表新前端覆盖。T08 保持官方 agy 1.4.12 字节和签名，通过目标 IDE 子后端身份与资源哈希门禁替换其单一脚本；修复慢校验叠加 1800ms 自动重导航导致的加载错误，保留原错误、手动重试及显式恢复。独立安全与最终显示审查均通过。

最终 330 规则、331 处消费；真实 served 候选 SHA-256 `a2cd913f87bebc7b165899b460836c743e3ef94c848670d02bdfb565b89f1994`。完整组合 Node 80 / Python 33，最终显示增量 7/7；日常恢复 14 原始文件一致、重装后 14 patched 一致且 `--check` 成功，中央设置 / 右侧 Agent / 额度 / 项目 / 会话菜单及搜索已观察中文。三次正常设置重开、最终隔离双窗口通过，隔离最后恢复 13 原始文件一致，官方签名 Valid。详细指纹、首败、取舍及私有证据索引见 [T08 最终接受](../tasks/2026-10-31/task_20261031_T08_agy-batch-adaptation.md)。

T06 原前端缺口 P1 已在本批解除，整体 partial：实际 AI 执行、通知、权限变化、其余 UI 和 macOS 未全验。当前日常 IDE 保留中文；无提交、推送、标签或发布。
