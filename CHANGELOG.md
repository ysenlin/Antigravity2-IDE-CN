# Changelog

## 1.41.7 (2026-06-09)

### 汉化完善

- 完善 Agent 设置、导航栏、安全模式、权限下拉框和终端命令列表汉化。
- 修复权限下拉框默认值仍显示 `Allow` 的问题。
- 修复 `Open Antigravity IDE User Settings` 设置入口汉化。
- 恢复安全模式三个选项各自正确的中文说明。

### 补丁与稳定性

- 将硬编码替换规则统一迁移到 `translations/patch_rules.json`。
- 通过 JSON 精准修改 `product.json` 校验值，修复安装损坏提示。
- 精准合并当前生效中文语言包中的设置入口翻译，保留已有基础中文翻译。
- 增加补丁版本检测、备份恢复和回归测试。

### 平台支持

- 当前版本完成 macOS 实机验证。
- Windows VSIX 可安装，完整补丁路径与恢复流程将在后续版本适配。

## 1.0.0 (2026-02-08)

### 🎉 初始版本

- 支持 Antigravity 核心扩展（AI 功能、登录、导入设置等）的简体中文翻译
- 支持 Browser Launcher 浏览器启动器的简体中文翻译
- 支持 Code Executor 代码执行器的简体中文翻译
- 支持 Dev Containers 开发容器的简体中文翻译
- 支持 Remote - SSH 远程连接的简体中文翻译
- 支持 Remote - WSL 子系统连接的简体中文翻译
