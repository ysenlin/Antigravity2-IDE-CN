# T59 独立二审与架构师终验报告（IDE 2.10.0 / agy 1.5.27）

- **审查对象**：提交 `f88b486`（对比 `b463dab..f88b486`）及本轮 P1/P3 修复补丁
- **关联任务**：[task_20261209_T59_upgrade-2100.md](file:///Users/ysl/projects/Antigravity2-IDE-CN/docs/tasks/2026-12-09/task_20261209_T59_upgrade-2100.md)
- **审查时间**：2026-12-09（macOS arm64 环境）
- **二审结论**：初审 **阻塞**（发现 1 项 P1 测试隔离缺陷）→ 修复复核后 **通过**
- **架构师终验结论**：**通过（代码审查、离线测试门禁、40/40 防回归升级门禁、macOS 真实 2.10.0 安装与 `codesign --verify --deep --strict` 严格校验及 4 轮实机 GUI 验收全部通过）**

---

## 一、隔壁词典（`antigravity2-cn`）吸收核对结论

针对“是否已吸收隔壁汉化词典、避免重复造轮子”执行了跨仓库逐文件/逐条核对：

1. **上游核心层（`vendor/upstream-core/`）**：
   - 已完整同步至隔壁 `antigravity2-cn @ 1ea02224c2ea96e84658570f856804240a22e223`（即隔壁当前 `origin/dev` 最新提交）。
   - `npm run sync:upstream:check` 通过：全部 **47 个文件**（含 24 个 `dicts/*.json` 共 **4,672 条**词典、16 个 `lib/renderer/*.js`、7 个核心 `lib/*.js`、`title-prompts.json`）逐字节 SHA-256 一致。
   - 下游专属覆盖层 `translations/ide_overlay.json` 仅保留 **35 条** IDE 专属条目，与隔壁 **0 条重复**（仅 1 条有意措辞差异：`VS Code Default` → `VS Code 默认`，隔壁为 `VS Code 默认方案`）。
2. **Native 精确规则层（`translations/rules/agy_hub_web_1527/`）**：
   - 共 32 个有序分片、**1,479 条**规则，其中 `31-upstream-2390-backfill.json` 已专门从隔壁 2.39.0 交叉回填 **549 条**带上下文锚点的精确替换规则。
   - 全部分片中 904 条核心英文原文命中隔壁 `dicts/*.json`（741 条译文完全一致，163 条为历史分片沿袭的措辞微差）。
   - **架构说明**：未知前端通过 `dom_fallback` 直接复用 `vendor/upstream-core` 全量 4,672 条词典与渲染器；已知 `1.5.27` 前端使用无运行时注入的静态精确替换（1,479 条，含 549 条上游回填），未重复维护第二套词典体系。

---

## 二、问题清单与闭环状态

### P1（已修复并复核通过）- `tests/test_dom_fallback.js` 硬编码真实 macOS IDE 路径导致跨宿主 `npm test` 失败
- **文件**：`tests/test_dom_fallback.js`（原第 137、184 行）
- **证据**：原用例将 `binding.installDir` 硬编码为 `/Applications/Antigravity IDE.app/Contents/Resources/app`、`execPath` 硬编码为 `/Applications/Antigravity IDE.app/Contents/MacOS/Electron`。`managed_runtime.js:124-126` 实际读取 `product.json`，在未升级至 2.10.0 的 macOS 宿主上直接抛出 `Error: managed agy: IDE identity`（Windows 因 `process.platform !== 'darwin'` 跳过而未暴露）。
- **违反契约**：单元测试必须隔离于临时目录，不得依赖宿主机真实 IDE 安装状态；标准 `npm test` 必须退出码 0。
- **同类影响面**：全仓扫描 `tests/*.js` 确认仅 `tests/test_dom_fallback.js` 存在宿主真实路径直传 `managed_runtime` 问题。
- **修复与复核**：已参照 `tests/test_managed_runtime.js` 在临时目录 `dir` 下构造隔离 `Antigravity IDE.app/Contents/Resources/app/product.json` 与 `Antigravity IDE.app/Contents/MacOS/Electron`，复跑 `npm test` 全部通过（250 pass, 0 fail）。

### P2（非阻塞遗留）- `maybePromptStaleServerUpgrade` 受管短路逻辑缺少真实样本单测覆盖
- **文件**：`patch_core.js`（第 76-77 行）、`tests/test_hub_integration.js`（第 150-158、186 行）
- **证据**：`patch_core.js` 新增了 `maybePromptStaleServerUpgrade` 受管短路注入（`!zhManagedRuntime&&`），但 `tests/test_hub_integration.js:186` 仍为空 stub `maybePromptStaleServerUpgrade() {}`，尚未像 `schedulePeriodicUpdateCheck` 一样从真实 2.10.0 样本提取并验证正反分支。
- **建议**：在具备干净 2.10.0 `ANTIGRAVITY_SAMPLE_DIR` 样本时补充提取与正反断言。

### P3（已顺手修复 / 已同步）
1. `tests/test_patch_core.js:473-485` 前代版本拒绝用例已补充紧邻前代 `2.9.0` / `021820754b38bd33967f549fa46e3962c493e320`。
2. `docs/tasks/2026-12-09/task_20261209_T59_upgrade-2100.md` 已同步更新状态、清单勾选及 `vendor/upstream-core/` 单向同步范围说明。

---

## 三、高风险面逐项验收结果

| 审查面 | 结论 | 关键证据 |
|---|---|---|
| `patch_core.js` 目标版本/commit 门禁与受管接入点 | 通过 | 仅接受 `2.10.0` / `e712547946e22d9e25f4b8d2c262da5f6862ac8b`（marker `2.10.0.1`）；7 处 `injectManagedExtension` 锚点均受唯一性门禁保护；`product.json` 仅更新已有 `checksums` 键。 |
| `managed_agy_profiles.js` 与 `rules_loader.js` | 通过 | 全部历史 `MANAGED_IDE_RELEASES`、`FRONTEND_PROFILES`、`LEGACY_PROFILES` 原样保留；`agy_hub_web_1527` 唯一注册并精确绑定 `sourceSha256`/`rulesSha256`/`cacheSha256`。 |
| `agy_vscode_extension` 与内置扩展 i18n | 通过 | 39 条规则 0 重叠，全部通知弹窗按钮字面量与回调比较分支严格一致。 |
| `agy_hub_web_1527`（32 分片 / 1,479 条） | 通过 | `translations/rules/index.json` 唯一声明，0 重叠；`31-upstream-2390-backfill.json` 549 条均带上下文锚点，0 未转义引号、0 换行/枚举破坏。 |
| `scripts/sync_upstream_core.js` 与 `.gitattributes` | 通过 | LF 归一化仅针对纯文本 `.js`/`.json`，`sync:upstream:check` 47 文件全绿。 |

---

## 四、本轮独立验证证据（分层）

- **静态/单元测试（本机 macOS arm64，已执行并全部通过）**：
  - `npm test`：Node 384 tests（**250 pass, 0 fail**, 134 skipped）；Python unittest（**2 pass**, 1 skipped）
  - `npm run governance:check`：通过（20 个关键路径、层级路由与污染检查通过）
  - `npm run sync:upstream:check`：通过（一致，47 个文件，上游 `1ea02224`）
  - `git diff --check`：通过
- **实机安装与 GUI 补词终验（macOS arm64，已执行并通过）**：
  - 本机 `/Applications/Antigravity IDE.app` 升级至官方 `2.10.0`（commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`）后，完成真实安装（`--update-managed` 准入官方 `agy 1.5.27`）、`patch_cli.js --check` 校验通过及 `codesign --verify --deep --strict "/Applications/Antigravity IDE.app"` 通过。
  - 基于 4 轮共 39 张实机截图补齐 `32-screenshot-1527-followup.json` 及既有分片原地升级，最终 `agy_hub_web_1527` 达到 **33 分片 / 1,626 条精确唯一规则**（`rules=f862d67f...`，`cache=b708005d...`，保留全部历史修订供回退）。
  - `npm run hub:upgrade:check -- agy_hub_web_1527 <官方 1.5.27 main.js>`：**规则消费 1626/1626，必需场景 11/11，回归检查 40/40 通过**；带 1.5.27 样本的 `test_hub_1527.js` + `test_hub_upgrade_gate.js` **62 pass, 0 fail**。
  - 用户已完成实机 GUI 复核并授权提交、打 `2.10.0` tag 及推送双远端。
