---
name: auditing-antigravity-localization
description: Handle Antigravity screenshot localization fixes or version coverage audits. Bounded screenshots use the lightweight follow-up path; full audits require a version upgrade, explicit coverage request, or systemic gaps across independent surfaces.
---

# Antigravity 汉化覆盖审计

## 核心原则

以当前明确版本的干净 bundle、NLS 文件、内置扩展 manifest 和用户截图为唯一事实源。旧版本规则、对比项目和历史报告只能提供候选线索；不要按“对方覆盖了多少”直接复制。当前 bundle 唯一规则源是 `translations/rules/index.json` 声明的有序分片，不再要求 `extension.js` 与 `patch_zh.py` 双向同步。

## 先判定范围

- 一张截图、几个已知补词，或一次覆盖审计后的有界截图复核：按[截图补词](references/screenshot-followup.md)处理，只读该分支，不启动下方覆盖审计流程。
- 版本升级、用户明确说“覆盖审计/全量查漏”，或多个独立 UI 面共同显示系统性缺口：先说明审计面、当前版本和预计成本；用户已明确授权时直接执行。
- 审计只产出缺口和规则建议；不要擅自安装、修改真实 IDE、提交或推送。

## 审计流程

1. 读取项目 `AGENTS.md`、当前任务和 `git status`。确认目标 IDE 版本、commit、安装根目录和 `patch_core.js` 的版本门禁；无法确认时 fail-closed。
2. 从未打补丁的当前 bundle/NLS/manifest 建立样本。逐模块记录文件、精确上下文、源字符串、命中数和目标中文；旧规则只做差异报告。
   - 可直接运行 `npm run audit:ui`（调用 `scripts/audit_untranslated_ui.js`），利用内置的 `isBlockedPseudoPositive` 伪阳性过滤引擎自动筛查四大核心 bundle 的真实界面候选与未覆盖残余。
3. 按静态 bundle、NLS 消息、内置扩展 manifest、完整 UI 模板、动态渲染 seam、动态 payload 分类。设置、会话、错误、MCP、工作台和权限提示分别覆盖。
4. 只为稳定且可重复的 render seam 建白名单映射；第三方 MCP 名称、错误 detail、服务器描述、账户/配额实时值不要静态翻译。
5. 规则必须使用足够长的精确上下文；每个模块 source 唯一、期望命中数明确、无裸词/模糊正则。保留产品名、代码值、命令 ID、URL、路径、变量和占位符。详细边界见 [references/translation-boundaries.md](references/translation-boundaries.md)。
6. 在临时副本核对 source 出现区间、匹配器实际消费和显示分支；对完整候选运行与其模块格式相符的语法检查，验证 JSON、占位符、URL、重复安装及动态边界。HTTP 前端须从生产加载器的响应体取证。
7. 仅在用户要求跨项目对齐，或具体缺口需要同源证据时查对照项目；普通补词和版本审计不自动转成共享核心、分支/worktree 或架构合并任务。

版本升级须从上一版验收记录和回归用例继承已支持的显示场景。从 macOS 和 Windows 各自提取官方干净原文并记录摘要。在升级适配**开始与收尾**分别运行一次跨版本防漏门禁脚本（不放入日常常驻全量测试）：

```powershell
node .agents/skills/auditing-antigravity-localization/scripts/check_upgrade_regression.js --phase start --old-module <旧规则模块> --new-module <新规则模块> --old <旧版干净源码.js> --new <新版干净源码.js>
node .agents/skills/auditing-antigravity-localization/scripts/check_upgrade_regression.js --phase end --old-module <旧规则模块> --new-module <新规则模块> --old <旧版干净源码.js> --new <新版干净源码.js>
```

若新版官方 `agy` 前端已启用内置 `chrome.i18n.getMessage(...)` 与内嵌 `i18n/zh-CN.json`（如 1.5.30+），优先采用**官方 i18n 双层适配**，而非大批量复制已官方汉化的文本：

1. 在干净 `main.js` 核对 i18n 引导开关（如 `enable-i18n`）与 locale 解析入口，精确强制激活 `zh-CN`，复用官方回环 `/i18n/zh-CN.json` 服务。
2. 提取内嵌 `i18n/en.json` 与 `i18n/zh-CN.json` 比对 `sameAsEn` 条目，仅对确属未译英文 UI 文案生成稀疏覆盖表（如 `_agZhI18nOverrides`），合并时保留原条目的 `placeholders` 并程序校验全部 `$VAR$` 与 ICU `{COUNT, plural, ...}` 花括号配平。
3. 仍硬编码在 `main.js` 中的界面与动态分支继续使用精确字面量规则与轻量自包含辅助函数，并通过 `--phase end` 确认相较上一版残余英文 0 回归。

再用两端各自的样本运行 `npm run hub:upgrade:check -- <规则模块> <干净 main.js>`（若前端已迁移至官方 i18n，则同步在对应版本测试中验证 i18n 引导、稀疏覆盖占位符与硬编码分支）。原文摘要相同的两端共用规则模块。

原生 i18n 时代（`agy 1.5.30+` / 当前 `1.6.5`）的升级门禁由 `scripts/check_hub_upgrade.js` 与 `tests/hub_upgrade_contract.js` 共同执行，强制核对 4 个必需场景（`i18n-bootstrap`、`hardcoded-ui`、`tool-cards`、`dynamic-prelude`）、`plugin-marketplace` 专项及 14 项具名检查；场景或检查缺失、跳过、失败或重复登记均阻塞候选。适配新版时在对应单文件版本测试（如 `tests/test_hub_<版本号>.js`）中更新渲染入口和精确源码锚点，并分别记录规则命中、场景与具名检查结果。

## 输出契约

按 P0-P3 输出：缺失文本（文件/上下文/截图证据）、建议规则、不可安全覆盖项、验证矩阵和未验证风险。P0/P1 才阻塞交付；P2/P3 记录即可。明确区分观察、推断和假设，并说明没有做的安装、提交或推送。

## 常见错误

- 继续维护旧 `extension.js`/`patch_zh.py` 双同步：改为更新当前索引声明的规则分片。
- 新增更完整长规则时未清理老分片中的残缺短规则：长短规则互相包含会导致运行时 `rules count` 校验失败并静默回退全英文。
- 在规则替换中破坏 JS 表达式闭合：三元表达式或模板字符串反引号转义错误会导致运行时 `SyntaxError`，前端报错 `Couldn't load this view`。
- 用裸词替换 `Model`、`Settings`、`On` 等：补齐父节点/长上下文并检查命中数。
- 把 `unsupported protocol version: "..."` 或 MCP 工具输出翻译成固定文本：只翻译稳定外壳（如“查看 MCP 设置”），原样保留 detail。
- 因用户明确授权仍再次询问范围：记录授权后直接执行，不扩大到发布或真实 E2E。
