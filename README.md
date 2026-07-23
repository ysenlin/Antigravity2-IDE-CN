# Antigravity IDE 简体中文语言包 (Antigravity Chinese Pack)

本扩展是为 **Antigravity IDE**（专属界面与 AI Agent 功能）量身定制的高级简体中文语言包。

项目地址：<https://github.com/antigravity-cn/antigravity-cn>

> [!NOTE]
> 本项目仅针对 Antigravity 专属功能（如 Settings 菜单、Agent 状态、Chat 面板与安全性审核等）提供深度汉化补丁。IDE 的底层 VS Code 基础界面仍建议搭配安装微软官方的 *Chinese (Simplified) Language Pack* 以获得最完整的汉化体验。

## 核心优势与技术特性

本汉化包经过重构，在覆盖深度与宿主稳定性上相较于早期版本进行了全面优化：
- **双平台实机适配**：完全兼容 Windows 和 macOS 平台，提供自动路径寻检与健壮的备份还原流程。
- **安全防冲突算法**：在汉化热补丁应用中引入词条长度降序排序匹配机制，有效防止短词替换冲突导致的 JS 语法损坏与 IDE 崩溃。
- **精细化文件校验 (Checksum)**：采用 JSON 差量更新方式更新 `product.json` 的校验哈希，消除宿主 IDE 报错“安装似乎损坏”的提示。
- **无损增量合并**：以增量插入方式向官方主中文语言包中写入框架级入口汉化，不暴力覆盖或破坏其他个性化配置。
- **支持一键回滚**：自动备份被修改的原文件，在应用失败或需要升级时，支持一键恢复为纯净的英文原始状态。
- **自动更新控制**：支持一键切换屏蔽 IDE 自动更新，防止新版本强制更新覆盖您的本地汉化补丁。

## 安装指南

### 方式 A：直接安装 VSIX (推荐)

1. 从项目 Release 页面下载最新的 `antigravity-cn-*.vsix`。
2. 打开 Antigravity IDE，按 `Cmd+Shift+P` (macOS) 或 `Ctrl+Shift+P` (Windows) 打开命令面板。
3. 执行 `Extensions: Install from VSIX...` 命令。
4. 选择刚刚下载的 `.vsix` 文件进行安装。
5. **完全退出并重新启动** Antigravity IDE 以应用补丁。

### 方式 B：从源码打包与安装

如果您想自行打包并安装：

```bash
git clone https://github.com/antigravity-cn/antigravity-cn.git
cd antigravity-cn
npx @vscode/vsce package --no-rewrite-relative-links
```

### 方式 C：通过 CLI 脚本手动应用/还原补丁

项目根目录下提供了一个独立的 Python 脚本 [patch_zh.py](file:///Users/ysl/projects/Antigravity2-IDE-CN/patch_zh.py)，可在终端独立运行。

* **应用中文汉化补丁**：
  ```bash
  python3 patch_zh.py
  ```
* **恢复英文原始文件**：
  ```bash
  python3 patch_zh.py --revert
  ```

## 快捷指令

在 IDE 中打开命令面板并搜索 `Antigravity 中文`：

| 命令 | 说明 |
|---|---|
| `应用中文汉化补丁` | 立即应用最新汉化并自动计算 checksum |
| `恢复英文原始文件` | 从备份 `.bak` 中干净还原 IDE 的核心 JS 文件 |
| `切换屏蔽 Antigravity 自动更新` | 切换在 `product.json` 中屏蔽或开启官方自动更新 |

## 开发与验证

本项目集成了严谨的测试与语法检查脚本，在提交代码修改前，请确保执行以下指令验证通过：

```bash
# 运行单元测试
python3 -m unittest discover -s tests -v

# 验证插件和补丁脚本语法
node --check extension.js
PYTHONPYCACHEPREFIX=/tmp/antigravity-pycache python3 -m py_compile patch_zh.py
jq empty package.json translations/main.i18n.json translations/patch_rules.json
```

## 许可证

本项目基于 [MIT 许可证](LICENSE) 开源。
