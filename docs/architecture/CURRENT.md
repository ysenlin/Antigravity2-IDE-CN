# 当前架构事实

> 更新日期：2026-11-03。本文记录当前仓库与已观察的运行架构。

## 交付形态

- 当前脚本面向 Antigravity IDE `2.6.0`，内部 commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，补丁标记 `2.6.0.1`。
- 2.5.2 起只交付脚本补丁。Windows/macOS 入口调用 IDE 自带运行时执行 `patch_cli.js`，核心事务在 `patch_core.js`；历史 VSIX/Python 路径只存在于历史记录。
- 对外交付仓库源码，tag 发布使用平台自动提供的源码归档；不再维护自定义运行时 ZIP 构建入口。

## 真相源与数据流

```text
translations/rules/index.json → 有序 JSON 分片 → rules_loader.js ─┐
translations/extensions/*.i18n.json ─┼─> patch_core.js ─> patch_cli.js ─> 临时候选/授权后的真实安装
patch_core.js 内置 NLS/活动语言包映射 ─┘
Windows/macOS 包装入口 ────────┘
```

- `rules/index.json` 声明 `out_main`、`jetski_main`、`workbench`、`antigravity_extension` 与 `agy_vscode_extension` 五个安装内 bundle 模块，以及 `agy_hub_web` HTTP 前端模块的有序分片。`patch_core.js` 保持最长精确字面量单次替换。
- `rules_loader.js` 是 Node 运行时和默认审计的共同加载入口，返回已声明模块规则及分片定位。索引不含译文；旧聚合表不再作为生产输入或回退来源。自定义五模块原生包保持兼容，项目索引明确启用 HTTP 模块。
- 安装和恢复入口从自身所在的源码目录加载 CLI、loader、规则索引、声明分片和扩展翻译；不依赖调用者的工作目录。
- 内置扩展 manifest 翻译由 `translations/extensions/*.i18n.json` 提供。
- `out/nls.messages.json` 和当前活动语言包的少量补充映射仍由 `patch_core.js` 内的 `NLS_TRANSLATIONS` / `ACTIVE_LANGUAGE_PACK_PATCHES` 维护；修改时必须同步相应测试。
- `antigravity_extension` 对应 `extensions/agy/dist/extension.js` 的精确 UI 规则；`agy_vscode_extension` 对应 `extensions/agy/vscode/extension.js` 的稳定通知与操作分支规则；原旧版本跨工作区会话恢复补丁因官方后端重构已移除。
- 备份位于 IDE 安装目录之外，并与安装路径、IDE 版本/commit、补丁版本、文件集和哈希绑定。

## 2.6.0 实机发现与覆盖边界

- Windows 实机的新版 Agent 和 Antigravity 设置页由 `%USERPROFILE%/.gemini/bin/agy.exe` 启动回环 HTTP 服务提供；该进程的父进程是目标 IDE，实际加载的 `/main.js` 不属于上述五个 bundle。
- 2026-10-31 首次观察的 agy 为 1.4.10，最终启动时 IDE 自身自动更新为 1.4.12；两次实测前端仍有英文 Agent，首次设置页的权限与审阅策略也为英文。仅锁 IDE 版本/commit 不能锁定该动态后端及其前端资源。
- Windows 真实安装、14 文件恢复、最终重装与启动已验证；T08 已补齐实际 HTTP 资源入口，并观察设置 / Agent 本批中文 UI、重复打开和双窗口。最初“资源未覆盖”P1 已在此固定版本和本批范围解除，其余未触发业务动作与 macOS 实机仍未验，见 [T06 当前结果](../tasks/2026-10-30/task_20261030_T06_upgrade-260-live-acceptance.md)。
- T08 和 T11 的核心补丁事务只修改 IDE。CLI 另行处理用户语言设置和外部 agy 的会话标题。IDE manifest 不能证明外部程序已备份或可恢复。Windows 已确认同一发布者证书在原件显示 Valid、等长修改后显示 HashMismatch；两种状态有不同的 SHA-512。

## T08 候选加载方式

- `hub_loader.js` 的自包含工厂和索引规则由 `patch_core.js` 嵌入既有 `out/main.js` 候选，沿用该文件的安装/恢复事务。官方 agy 二进制保持原字节；Windows 1.4.12 的签名保留已在隔离原型观察。
- 加载器位于 IDE 原有请求安全检查的最终允许分支，仅处理当前 IDE 子后端的经典 `GET /main.js`。校验 IDE 版本/commit、后端文件 SHA-512、监听进程与创建时序、原文 SHA-256 后，将单脚本请求重定向至独立回环 IP 的随机静态路径。页面 origin、其余 API 与 WebSocket 维持官方路径。前端审计样本路径为 `agy_hub_web/main.js`。
- 重定向前校验失败保留原生资源。重定向后后端消失或身份漂移，静态交付拒绝，当前加载可能失败；正常重载后重新门禁。诊断仅包含固定状态或已知资源哈希和规则数量。
- Windows owner 查询使用固定系统 netstat 与精确 WMI 进程查询；首次 owner 成功后并行验证新鲜 binary 与 source，最后重验 owner 才交付。仅缓存纯文本翻译结果，每次仍重验原文、二进制和归属；不以 PID/TTL 缓存免除身份检查。
- T08 实证慢交付与外层 1800ms 自动重导航共同触发加载错误。当前 Windows Hub 候选移除该次重导航，将 watcher 的尝试次数从 6 调至 10，保留手动重试、晚到连接及显式后端恢复。原生五模块包及非 Windows watcher 沿用各自原有逻辑。
- 组合修复经独立源码/离线复核、Windows 真实安装 / 14 文件恢复 / 重装、三次正常重开和隔离双窗口验证。本批最终 330 规则、331 处消费，实际 served 候选 SHA-256 为 `a2cd913f87bebc7b165899b460836c743e3ef94c848670d02bdfb565b89f1994`；完整 UI 覆盖和业务动作不据此推导。macOS 后端加载方式未验，详见 [T08 最终接受](../tasks/2026-10-31/task_20261031_T08_agy-batch-adaptation.md)。

## T09–T13 显示与发布验证

- [T11 真机验收](../tasks/2026-11-02/task_20261102_T11_live-ui.md)对应 739 条 Hub 规则。Windows 窗口逐项核对 17 个官方和 50 个合作方插件说明、9 个斜杠命令、2 项内置技能和历史卡片；详情页抽查了两项。
- [T12 十三图](../tasks/2026-11-03/task_20261103_T12_hub-display-followup.md)采用生产加载器交付的 HTTP 候选和受控组件回调。789 条规则消费 803 处，SHA-256 为 `2c13faaf9895ae4a2251666212754ad6849bdb60c466de2e753c1a0479882000`。包括 MCP 删除/认证的动作分离、动态模型名、插件标识和复制路径。
- [T13 源码与签名门禁](../tasks/2026-11-03/task_20261103_T13_prepare-source-tag.md)区分 Hub 身份哈希、交付哈希、原生匹配器的遮蔽诊断与外部程序签名。正式标签以这份记录的放行条件为准。

## 安全边界

- 修改真实安装前先在临时副本生成并验证全部候选；版本、commit、进程、文件、marker 或备份状态不明时拒绝写入。
- 只允许结束可执行路径与目标安装精确匹配的进程。`product.json` 只更新已有 checksum 项。
- 当前离线测试和源码归档不证明真实安装、真实 UI 或 Git 发布完成。

## 开发与治理入口

- `npm test`：Node 单元/集成测试与 Python 回归测试。
- `npm run governance:check`：检查治理入口、路由和项目污染。
- 规则审计命令报告声明、实际出现和多命中情况，并定位分片与片内序号；其结论仍属于源码/样本层。显式 `--rules <JSON>` 仅用于自定义聚合审计输入，不改变默认生产规则源。
- 根 `AGENTS.md` 负责风险与授权路由，子目录 `AGENTS.md` 负责局部约束，`.agents/skills/` 负责可复用工作流。

## 跨项目（`Antigravity-IDE-cn` 与 `antigravity2-cn`）趋同观察与合并路线图

- **已确认的同源事实（2026-11-03）**：
  - `Antigravity IDE 2.6.0`（通过 `extensions/agy` 拉起 `~/.gemini/bin/agy.exe --hub`）与 `Antigravity 2.x`（`resources/bin/language_server.exe`）底层共用 `~/.gemini/antigravity/conversations/*.db`、`brain/` 目录、4 条等长 Go 提示词模板（会话标题 ①、子智能体 `Role` ②、通用 `toolSummary` ③、`run_command` 摘要 ④）以及回环 HTTP `/main.js` React 前端组件。
  - `title_prompt_patch.js` 已与 `antigravity2-cn/lib/title-prompt.js` 完成 4 条提示词字节级同步。
- **版本升级观察清单**：
  1. 对比新版 `agy.exe` 与 `language_server.exe` 的 Go 提示词模板是否保持 100% 同源；
  2. 对比 `agy_hub_web/main.js` 与 `antigravity2-cn` 语言服务内嵌 ZIP `main.js` 的 React 组件树及工具卡片/系统通知词源重合率；
  3. 观察宿主差异是否收敛于外层壳（VS Code `resources/app` NLS + `product.json` + `hub_loader.js` vs 纯 Electron `app.asar` + `ElectronAsar` PE 资源 + 内嵌 ZIP 重打包）。
- **后期合并演进方案（Git 双分支 + `git worktree` 双工作树 → `core/ + hosts/` 合流）**：
  1. **过渡期（双分支 + 双工作树并行）**：启动合并时先建立双开发分支（如 `dev-ide-vscode` 与 `dev-desktop-2x`），使用 `git worktree` 挂载双工作树并行对齐目录结构，先把公共词典、工具卡片单一真相源与 Go 二进制等长补丁抽离为同构 `core/` 层；
  2. **合流期（单一核心 + 双宿主驱动）**：合流为 `core/`（共享静态词典、动态标签、前端重写器、`go-binary-patcher`）+ `hosts/ide-vscode/` 与 `hosts/desktop-2x/` 薄适配层，一套词源与门禁同时驱动两个客户端的汉化构建。
