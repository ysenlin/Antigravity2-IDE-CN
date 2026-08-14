---
name: auditing-antigravity-localization
description: Use when an Antigravity IDE version upgrade, grouped screenshot gaps, or an explicit full-coverage request requires auditing user-visible Simplified Chinese localization across settings, chat, errors, workbench, NLS, and built-in extension manifests; do not use for one screenshot or a small missing-word patch.
---

# Antigravity 汉化覆盖审计

## 核心原则

以当前明确版本的干净 bundle、NLS 文件、内置扩展 manifest 和用户截图为唯一事实源。旧版本规则、对比项目和历史报告只能提供候选线索；不要按“对方覆盖了多少”直接复制。2.5.2 起 `translations/patch_rules.json` 是唯一规则源，不再要求 `extension.js` 与 `patch_zh.py` 双向同步。

## 先判定范围

- 只有一张截图或一两个补词：直接做精确小补丁，不启动本技能的全量审计。
- 版本升级、成组截图、用户说“覆盖审计/全量查漏”：先向用户说明会检查的面、当前版本和预计成本，再开始；用户已经明确授权时不重复阻塞。
- 审计只产出缺口和规则建议；不要擅自安装、修改真实 IDE、打包、提交或推送。

## 审计流程

1. 读取项目 `AGENTS.md`、当前任务和 `git status`。确认目标 IDE 版本、commit、安装根目录和 `patch_core.js` 的版本门禁；无法确认时 fail-closed。
2. 从未打补丁的当前 bundle/NLS/manifest 建立样本。逐模块记录文件、精确上下文、源字符串、命中数和目标中文；旧规则只做差异报告。
3. 按静态 bundle、NLS 消息、内置扩展 manifest、完整 UI 模板、动态渲染 seam、动态 payload 分类。设置、会话、错误、MCP、工作台和权限提示分别覆盖。
4. 只为稳定且可重复的 render seam 建白名单映射；第三方 MCP 名称、错误 detail、服务器描述、账户/配额实时值不要静态翻译。
5. 规则必须使用足够长的精确上下文；每个模块 source 唯一、期望命中数明确、无裸词/模糊正则。保留产品名、代码值、命令 ID、URL、路径、变量和占位符。详细边界见 [references/translation-boundaries.md](references/translation-boundaries.md)。
6. 在临时副本执行 `node --check`、JSON parse、规则全命中/无重复、占位符与 URL 保持、幂等重跑和动态边界检查；不得用真实安装目录做试验。

## 输出契约

按 P0-P3 输出：缺失文本（文件/上下文/截图证据）、建议规则、不可安全覆盖项、验证矩阵和未验证风险。P0/P1 才阻塞交付；P2/P3 记录即可。明确区分观察、推断和假设，并说明没有做的安装、打包、提交或推送。

## 常见错误

- 继续维护旧 `extension.js`/`patch_zh.py` 双同步：改为更新当前 `patch_rules.json`。
- 用裸词替换 `Model`、`Settings`、`On` 等：补齐父节点/长上下文并检查命中数。
- 把 `unsupported protocol version: "..."` 或 MCP 工具输出翻译成固定文本：只翻译稳定外壳（如“查看 MCP 设置”），原样保留 detail。
- 因用户明确授权仍再次询问范围：记录授权后直接执行，不扩大到发布或真实 E2E。
