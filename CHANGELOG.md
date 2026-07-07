# Changelog

## 2.1.1.5 (2026-07-07)

### Agent 运行状态汉化补全
- **进行态补全**：补齐 `Thinking` / `Thinking for Ns`、搜索、读取、文件创建/删除、取消态、录音状态和 token breakdown 等 Agent 运行中残留英文。
- **额度提示补全**：补齐模型额度页中的 5 小时额度刷新倒计时和 AI Credit overage 提示残留。
- **补丁标记提升**：内部补丁标记提升到 `2.1.1.5`，使已安装 `2.1.1.4` 的 IDE 能重新应用最新规则。

## 2.1.1 (2026-06-24)

### Antigravity IDE 2.1.1 汉化适配
- **宿主版本对齐**：将插件版本升级到 `2.1.1`，使已安装 IDE 中的旧 `2.0.4.2` 补丁标记失效，触发重新应用最新规则。
- **设置页补全**：补齐 2.1.1 中变动后的权限、账户、个性化定制、MCP 和编辑器设置页面硬编码词条。
- **标题后缀补全**：将设置窗口标题中的 `Permissions`、`Customizations`、`Editor` 等页签后缀映射为中文，并把内部补丁标记提升到 `2.1.1.4` 以触发重打。
- **模型页补全**：对模型配额页的服务器返回字段增加客户端白名单翻译，覆盖 `Gemini Models`、`Weekly Limit`、刷新倒计时说明和 `Upgrade` 等残留英文。
- **欢迎页与工具提示补全**：补齐聊天输入占位符、变更概览/终端/交付件工具提示、顶部智能体菜单和欢迎页 NLS 文本。
- **规则兼容**：保留 2.0.4 旧规则，同时追加 2.1.1 变量名和组件名变体，避免影响旧备份回滚后的补丁流程。

## 2.0.4.7 (2026-06-11)

### 架构与命名重构 (脱钩 Editorss)
- **项目独立化**：将插件包名简化为 `antigravity-cn`，显示名称变更为 `Antigravity Chinese Pack`，发布者更改为 `antigravity-cn`，彻底从原版 editorss 项目脱钩。
- **宿主版本对齐**：版本号升级为 `2.0.4.7`，其中前三位 `2.0.4` 完全绑定宿主 Antigravity IDE 版本，末位 `.7` 代表补丁构建号。
- **全新图标设计**：重新生成融合 Antigravity 主题与中文“中”字元素的太空星轨主题插件图标 [languagepack.png](file:///Users/ysl/projects/Antigravity2-IDE-CN/languagepack.png)。
- **动态版本解析**：重构 [extension.js](file:///Users/ysl/projects/Antigravity2-IDE-CN/extension.js) 与 [patch_zh.py](file:///Users/ysl/projects/Antigravity2-IDE-CN/patch_zh.py)，彻底移除硬编码版本号，改为动态加载 [package.json](file:///Users/ysl/projects/Antigravity2-IDE-CN/package.json) 中的版本，降低后期同步出错率。

### 汉化覆盖与实机适配
- **覆盖深度提升**：当前包含 1210 条硬编码替换规则与 6 个核心扩展的 NLS 翻译，完美适配 Agent 安全模式、终端审查与差异预览面板。
- **反馈表单深度补全**：全面汉化了反馈面板中的所有反馈类型标签（"Bug Report"、"Feature Request"）、详情描述（"Description"）字段标签、表单长段列表说明、输入框英文占位符，以及底部的 "Submit" 提交按钮与 "Submitting..." 状态提示。
- **反馈成功/失败提示汉化**：汉化了反馈提交成功（"Thank you!..."）和提交失败（"An error occurred..."）的系统通知提示语。
- **状态栏以中文身份发送**：实现 `Send feedback as` 邮箱前缀的中文自然拼接汉化。
- **设置页面残留补全**：补全了设置页面 "Editor Settings" 标题的各组件汉化，并成功汉化了 "Open Editor Settings"（打开编辑器设置）按钮。
- **平台兼容**：适配 macOS / Windows 安装目录寻检与稳健的旧补丁回滚覆盖和备份机制。
