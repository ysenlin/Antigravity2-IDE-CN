# 当前架构事实

> 更新日期：2026-12-30。本文仅记录当前现行版本、交付拓扑、安全边界与已验证证据层级；历史版本演进见 Git 历史与 `CHANGELOG.md`。

## 目标版本与交付形态

- **外壳版本**：Antigravity IDE `2.10.0`（commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`，补丁标记 `2.10.0.1`，内置 `agy` 扩展 `1.14.0`）。
- **默认受管内核**：`agy 1.6.5`（`1.6.5-6320729260687360`），macOS arm64（Google Developer ID `EQHXZ8M8AV` 严格验签通过）与 Windows x64 官方前端逐字节一致（`16,174,896` B，SHA-256 `603190c42f24c10728b804bb9d0482886357c9c902d1c4605f8e8d9aab5bde28`），内嵌 `i18n/en.json`（7,864 条）与 `i18n/zh-CN.json`（7,864 条）逐字节一致。
- **脚本直装交付**：2.5.2 起只交付源码与脚本入口（Windows `.bat` / macOS `.command`），直接调用 IDE 自带 Electron/Node 运行 `patch_cli.js` / `patch_core.js`；不依赖独立 Node/Python 安装，不构建自定义 ZIP 或 VSIX。

## 真相源与数据流

```text
translations/rules/index.json → 有序 JSON 分片 → rules_loader.js ─┐
translations/extensions/*.i18n.json ─┼─> patch_core.js ─> patch_cli.js ─> 临时候选 / 授权实装
patch_core.js 内置 NLS 与活动语言包补充映射 ─┘
managed_agy_profiles.js / managed_agy.js / dom_fallback.js / title_prompt_patch.js ─┘
```

- **唯一规则索引**：`translations/rules/index.json` 声明五个安装内 bundle 模块（`out_main`、`jetski_main`、`workbench`、`antigravity_extension`、`agy_vscode_extension`）以及当前唯一现役 HTTP 前端模块 `agy_hub_web_165`（6 分片 / 296 条精确唯一规则，零子串冲突，当前 `rulesSha256: 56ec4760...`，`cacheSha256: e44fd7ea...`）。
- **官方 i18n 基准双轨前端**：
  - **精确主轨（`translated`）**：`agy_hub_web_165` 绕过 IDE 扩展视图语言锁（`da=!h`）与 Mendel 动态关停（`ia=void 0`），直接复用官方 `/i18n/zh-CN.json`（7,864 条），叠加 367 条稀疏覆盖（333 条官方未译项 + 34 条 `Fork`/`Pull Request` 术语统一），并补齐智能体运行态工具卡片/步骤摘要/审批、24 小时制 Cron/Snooze、轻量定时器标题、相对短时间、模型动态描述、第三方工具免责声明、PDF 工具栏及引导/云工作区弹窗。无 `__agFrontendText` 巨型前导依赖（编译增量约 +95 KB）。
  - **轻量原生 i18n 解锁兜底轨（`fallback_dom`）**：未来未知官方内核或已归档历史内核在新准入时，由 `dom_fallback.js`（<3 KB）严格唯一匹配官方 i18n 引导签名解锁原生 `zh-CN` 并锁定确定性缓存摘要，不依赖重型 DOM 观察器词典。
- **Go 等长提示词原位替换**：`title_prompt_patch.js` 覆盖 `1.6.5` 全部 11 处用户可见提示词与工具描述（含 2,066 B 中文会话标题模板、子智能体角色、工具/命令摘要、`update_focus`、`update_steps`、浏览器意图提示），双端原件均通过等长逐字节往返。
- **历史只读回退保留**：`1.4.12`–`1.6.2` 历史静态词典与旧单版本测试已归档，其只读摘要元组继续保留于 `managed_agy_profiles.js`；`managed_agy.js` 通过 `activeFrontendFor` 区分现役规则与历史归档，保障已有受管代离线校验与 `--rollback-managed` 回退不受影响。

## 受管运行时与安全边界

- **安装前强门禁**：版本/commit、精确可执行路径进程（禁止按进程名全局强杀）、临时候选、JS/JSON 语法、marker 唯一性与版本绑定外部备份校验全绿才允许落盘；`product.json` 仅更新既有 `checksums` 键。
- **受管 `agy` 准入与隔离**：按真实安装路径、IDE 版本/commit、平台与架构隔离存储；Windows/macOS 均由可信 CLI 校验固定官方来源/摘要及原生 Google 签名（macOS 区分 `.tar.gz` 归档与 raw 原件），再将已准入 tuple 同时嵌入 `out/main.js` 与 `extensions/agy/vscode/extension.js`；`--managed-source` 命中 `PINNED_TARGET_AGY` 固定摘要时支持 0 联网离线准入。
- **macOS 签名与批量元数据事务**：先在临时克隆 `.app` 上完成替换、移除 `com.apple.quarantine` 与自内而外 ad-hoc 重签名并通过 `codesign --verify --strict --deep`，再通过持久日志原子发布；`managed_agy.js` 按 400 文件分批校验和发布 `com.apple.quarantine`（`quarantineValues` / `writeMetadataBatch`），消除全新下载 `.app` 万级隔离属性导致的性能瓶颈。
- **Windows 零 PowerShell 运行态**：启动、缓存交付与只读更新提示不调用 PowerShell、编译器或下载器；原生校验能力缺失时 fail-closed。

## 当前验证状态与边界（2026-12-30）

- **离线单测与治理门禁**：`npm test`（含原版 `2.10.0` 干净样本与官方 `1.6.5` 双语表）、`test_upgrade_regression_script.js`、`npm run governance:check` 全部通过。
- **1.6.5 前端升级门禁**：`npm run hub:upgrade:check -- agy_hub_web_165 <main.js>` 通过（296/296 规则单次消费、零自由标识符漂移、4/4 必需场景 + 插件市场专项 14/14 检查全绿）。
- **macOS 实机与 `.app` 临时克隆全链路**：基于真实原版 `/Applications/Antigravity IDE.app` 临时克隆完成 6 步全链路（自带 Electron 安装 50.4s、重签 Electron 运行 `createManagedRuntime().acquire()` 与 `agy --version === 1.6.5`、幂等 11.0s、真实回滚 22.0s、默认离线复装 36.6s 及全阶段严格 `codesign`）；用户已在本机完成实装并实测主界面、侧边栏、悬浮气泡、模型菜单与插件页反馈收口。
- **Git 发布与尚未验证项**：已完成 `dev` → `main` fast-forward 合并与 `2.10.0` 附注标签双远端（`origin` / `github`）同步；Windows 端 `1.6.5` 实机安装与真机 GUI 尚未执行。
