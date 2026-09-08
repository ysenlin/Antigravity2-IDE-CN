# 当前架构事实

> 更新日期：2026-09-07。本文只描述当前仓库，不替代测试、安装结果或发布记录。

## 交付形态

- 当前包面向 Antigravity IDE `2.5.5`，内部 commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，补丁标记 `2.5.5.1`。
- 2.5.2 起只交付脚本补丁。Windows/macOS 入口调用 IDE 自带运行时执行 `patch_cli.js`，核心事务在 `patch_core.js`；历史 VSIX/Python 路径只存在于历史记录。
- `scripts/package_release.ps1` 从显式白名单构建 `dist/antigravity-ide-cn-2.5.5.zip`，不上传、不安装。

## 真相源与数据流

```text
translations/rules/index.json → 有序 JSON 分片 → rules_loader.js ─┐
translations/extensions/*.i18n.json ─┼─> patch_core.js ─> patch_cli.js ─> 临时候选/授权后的真实安装
patch_core.js 内置 NLS/活动语言包映射 ─┘
Windows/macOS 包装入口 ────────┘
```

- `rules/index.json` 分别声明 `out_main`、`jetski_main`、`workbench`、`antigravity_extension` 模块的有序分片，对应原来的四个 bundle 目标。分片只改变存储和导航，`patch_core.js` 保持最长精确字面量单次替换。
- `rules_loader.js` 是 Node 运行时和默认审计的共同加载入口，返回原四模块规则对象及分片定位。索引不含译文；旧聚合表不再作为生产输入或回退来源。
- 打包从同一索引派生规则白名单，包含 loader、索引及全部声明分片；解压包必须从自身目录加载，不能借用工作区文件。
- 内置扩展 manifest 翻译由 `translations/extensions/*.i18n.json` 提供。
- `out/nls.messages.json` 和当前活动语言包的少量补充映射仍由 `patch_core.js` 内的 `NLS_TRANSLATIONS` / `ACTIVE_LANGUAGE_PACK_PATCHES` 维护；修改时必须同步相应测试。
- `antigravity_extension` 的规则同时承载当前版本的跨工作区会话恢复补丁，因此该模块的行为改动不是普通补词。
- 备份位于 IDE 安装目录之外，并与安装路径、IDE 版本/commit、补丁版本、文件集和哈希绑定。

## 安全边界

- 修改真实安装前先在临时副本生成并验证全部候选；版本、commit、进程、文件、marker 或备份状态不明时拒绝写入。
- 只允许结束可执行路径与目标安装精确匹配的进程。`product.json` 只更新已有 checksum 项。
- 当前离线测试和打包结果不证明真实安装、真实 UI 或 Git 发布完成。

## 开发与治理入口

- `npm test`：Node 单元/集成测试与 Python 回归测试。
- `npm run governance:check`：检查治理入口、路由和项目污染。
- 规则审计命令报告声明、实际出现和多命中情况，并定位分片与片内序号；其结论仍属于源码/样本层。显式 `--rules <JSON>` 仅用于自定义聚合审计输入，不改变默认生产规则源。
- 根 `AGENTS.md` 负责风险与授权路由，子目录 `AGENTS.md` 负责局部约束，`.agents/skills/` 负责可复用工作流。
