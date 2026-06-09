# Antigravity IDE 简体中文语言包

面向 **Antigravity IDE** 专属界面与 Agent 功能的简体中文语言包。

项目地址：<http://172.16.254.253:3000/tykjcn/Antigravity-IDE-cn>

> 本项目翻译 Antigravity 专属功能。VS Code 基础界面仍建议安装微软官方 Chinese (Simplified) Language Pack。

## 当前版本

- 扩展版本：`1.41.7`
- 补丁版本：`2.0.4.7`
- 正式支持：macOS
- Windows：VSIX 可以安装，但硬编码补丁、路径和恢复流程尚未完成实机适配

## 功能

- 通过 NLS 翻译 Antigravity 内置扩展界面。
- 自动汉化 Settings、Agent、Chat 和 Workbench 中的硬编码英文。
- 汉化 Agent 安全模式、权限下拉框、终端命令列表和设置入口。
- 精准合并 `打开 Antigravity IDE 用户设置` 翻译，不覆盖微软基础中文语言包。
- 自动备份被修改文件，支持恢复英文原始文件。
- 通过 JSON 精准更新 `product.json` 校验值，避免 IDE 报告安装损坏。
- 可选屏蔽 Antigravity 自动更新。

## 补丁目标

| 模块 | 目标文件 |
|---|---|
| Settings | `out/main.js` |
| Agent 与快速设置 | `out/jetskiAgent/main.js` |
| Chat 与 Workbench | `out/vs/workbench/workbench.desktop.main.js` |
| Workbench NLS | `out/nls.messages.json` |
| 当前中文语言包 | `languagepacks.json` 指向的 `translations/main.i18n.json` |

硬编码翻译规则统一维护在 `translations/patch_rules.json`，由扩展和独立补丁脚本共同使用。

## 安装

### 安装 VSIX

1. 下载最新的 `antigravity-language-pack-zh-hans-*.vsix`。
2. 在 Antigravity IDE 中打开命令面板。
3. 执行 `Extensions: Install from VSIX...`。
4. 选择 VSIX 文件并安装。
5. 完全退出 Antigravity IDE 后重新打开。

### 从源码打包

```bash
git clone http://172.16.254.253:3000/tykjcn/Antigravity-IDE-cn.git
cd Antigravity-IDE-cn
npx -y @vscode/vsce package --no-dependencies --no-rewrite-relative-links
```

### macOS 手动应用补丁

```bash
python3 patch_zh.py
```

恢复原始文件：

```bash
python3 patch_zh.py --revert
```

## 可用命令

在命令面板中搜索 `Antigravity 中文`：

| 命令 | 说明 |
|---|---|
| `应用中文汉化补丁` | 立即应用当前汉化补丁 |
| `恢复英文原始文件` | 从备份恢复被修改文件 |
| `切换屏蔽 Antigravity 自动更新` | 开启或关闭自动更新检测 |

扩展安装后会在 IDE 启动时自动检查并应用当前补丁。补丁生效通常需要完全退出并重新启动 IDE。

## 开发与验证

```bash
python3 -m unittest discover -s tests -v
node --check extension.js
PYTHONPYCACHEPREFIX=/tmp/antigravity-pycache python3 -m py_compile patch_zh.py
jq empty package.json translations/main.i18n.json translations/patch_rules.json
```

项目要求对硬编码字符串使用精准匹配，并保持 `extension.js` 与 `patch_zh.py` 的补丁行为一致。

## 已知限制

- 当前补丁路径和真实运行验证以 macOS 为准。
- Antigravity IDE 更新后，压缩代码中的原始字符串可能变化，需要同步更新规则。
- 应用补丁和恢复补丁后均需完全重启 IDE。

## License

[MIT](LICENSE)
