# Antigravity IDE 简体中文补丁

本项目为 Windows 和 macOS 版 **Antigravity IDE 2.6.0** 提供一键简体中文脚本补丁。自 2.5.2 起，不再使用 VSIX，也不需要单独安装 Python 或 Node.js；脚本直接调用 IDE 自带运行时完成精确替换、备份和校验。

> **2026-11-04 源码更新。** 补齐工具卡片、登录与设置标题、会话提示、MCP 和插件创建按钮，并优化首次 Hub 源码计数。当前 826 条 Hub 规则已通过完整 HTTP 候选消费与语法检查；此前 Windows 本机 14 个目标文件升级、幂等和重启已核验。本次[升级说明追加](docs/tasks/2026-11-04/task_20261104_T19_model-plan-retag.md)尚未实装。实装证据见[本机安装记录](docs/tasks/2026-11-04/task_20261104_T16_live-install-counting.md)，早期窗口与十三图证据分别见 [T11](docs/tasks/2026-11-02/task_20261102_T11_live-ui.md)、[T12](docs/tasks/2026-11-03/task_20261103_T12_hub-display-followup.md)。

> **验证边界：**macOS 真机注入、重签与恢复仍未验证；原生规则静态审计仍有既有包含/遮蔽诊断，不表示全部 UI 已覆盖。整窗启动收益尚未量化。脚本在用户本机执行：Windows 界面汉化修改 IDE 资源，会话标题另行修改受支持的 `agy.exe`；标题改写期间原 Google 签名报告为 `HashMismatch`，恢复原件后为 `Valid`。macOS 使用系统工具本机 ad-hoc 重签。历史门禁见 [T13](docs/tasks/2026-11-03/task_20261103_T13_prepare-source-tag.md)，本次源码与标签操作见 [T18](docs/tasks/2026-11-04/task_20261104_T18_commit-retag.md)。

> 本项目重点汉化 Antigravity 专属设置、Agent、会话、错误提示和内置扩展文案。VS Code 基础界面仍建议启用微软官方 Chinese (Simplified) Language Pack。

## Windows 安装

1. 在项目发布页下载对应 tag 的 `Source code (zip)` 并解压，保留完整源码目录。
2. 保存当前工作进度。
3. 双击 `安装中文汉化.bat`；脚本会结束与目标安装路径完全匹配的 Antigravity IDE 进程。
4. 脚本只有在全部文件写入和校验成功后才会自动启动 IDE；若出现错误，请保留窗口中的完整提示。

## macOS 安装

1. 在项目发布页下载对应 tag 的 `Source code (zip)` 并解压，保留完整源码目录。
2. 保存当前工作进度。
3. 打开“终端”，进入解压目录后运行：

   ```bash
   bash "./安装中文汉化.command"
   ```

4. 脚本会在 `/Applications` 和 `~/Applications` 中定位唯一的 IDE，成功后自动启动。若安装在其他目录，请直接用 IDE 自带运行时执行 `patch_cli.js --install-dir <app/Contents/Resources/app>`。

脚本修改应用包后会移除下载隔离属性，并使用 macOS 自带 `codesign` 做本地 ad-hoc 重签名；签名失败时不会启动 IDE，安装入口会先尝试恢复本次补丁。macOS 统一使用上面的 `bash` 命令运行安装脚本。

安装脚本仅接受以下官方版本：

- IDE 版本：`2.6.0`
- 内部提交：`9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`
- 中文补丁标记：`2.6.0.1`

Windows 和 macOS 一键安装入口默认结束与目标安装路径完全匹配的 IDE 进程；不会按进程名全局强杀，也不会结束其他安装路径的实例。版本不符、路径不明确、文件不完整、备份不匹配或进程状态无法确认时，脚本会直接停止且不写入 IDE 文件。直接运行 `patch_cli.js` 时，只有显式传入 `--stop-running` 才会结束目标进程。

## 恢复官方英文

1. 完全退出 Antigravity IDE。
2. 双击 `恢复官方英文.bat`。
3. 脚本会核对当前补丁标记、版本、文件清单及补丁前后哈希；只有全部匹配才会恢复并重新启动 IDE。

macOS 在终端运行：

```bash
bash "./恢复官方英文.command"
```

原文件备份保存在 IDE 安装目录之外：

```text
%LOCALAPPDATA%\Antigravity IDE Chinese Patch\backups\2.6.0-9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd\
```

macOS 备份位于 `~/Library/Application Support/Antigravity IDE Chinese Patch/backups/2.6.0-9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd/`。

官方升级过 IDE、当前文件被其他程序修改或备份清单不一致时，恢复会拒绝执行，避免把旧文件覆盖到新版本。

## 源码发布

对外提供仓库源码。发布 tag 后，用户下载平台自动提供的 `Source code (zip)`，解压后直接运行根目录的安装或恢复脚本；也可以从对应 tag 检出源码。仓库不再单独构建或上传运行时 ZIP。

## 翻译规则维护

`translations/rules/index.json` 按五个安装内 bundle 模块及 `agy_hub_web` HTTP 前端模块列出有序 JSON 分片；译文只编辑对应分片，不维护旧聚合表。每片承接模块内一段连续规则，允许主题交叉，保留 source/target、模块归属和原始顺序。HTTP 模块目前绑定 Windows agy 1.4.12 的已核验二进制与前端哈希。

版本更新时先运行 `npm run rules:audit -- --sample-dir <干净样本目录>`，按报告的分片路径和片内序号定位失配规则。新增分片同步更新索引；缺片、多余片或旧新格式混放会被拒绝。规则审计通过不代表所有真实界面已经覆盖。

## 开发验证

```powershell
node --test tests/test_patch_core.js
python -m unittest discover -s tests -v
node --check patch_core.js
node --check patch_cli.js
node --check rules_loader.js
```

自动化测试只能证明离线补丁行为，不能代替真实安装和界面汉化验收。

## 历史版本

2.1.1 及更早版本曾通过 VSIX/Python 双路径发布，仅保留在历史 Changelog 和 Git 标签中；当前源码不再保留或执行这些旧路径。

## 许可证

本项目基于 [MIT 许可证](LICENSE) 开源。
