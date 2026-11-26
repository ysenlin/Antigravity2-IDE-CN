# T48 · macOS 2.9.0 本机实装及可见文案检查

> 风险 L3。实装与窗口抽查完成，独立 reviewer 复核了日常安装、旧版归档和回退材料。

## 目标

在日常 macOS 安装路径实装已通过 T47 隔离验证的 IDE 2.9.0 中文候选，核对首启提示、工作台和实际可达设置的漏译。

## 范围与验收

- [x] 核对用户提供的 DMG、官方签名、版本与 commit，确认目标进程已退出。独立保存 2.8.0 完整应用以及补丁涉及的语言包和语言配置，确认旧 14 项现用文件和备份一致。
- [x] 用内置 Electron 执行生产受管安装。验证最终标记、Google 后端原件身份、受管缓存和 14 项文件当前及备份摘要，核对签名和补丁幂等。
- [x] 使用日常配置启动，通过实际可见窗口核对首启通知、菜单、状态、设置和登录后可达的页面。记录未触发分支及观察到的英文，并区分固定文案与产品名、用户或第三方数据。

## 验证契约

由仓库的冻结源码及生产 CLI 执行。目标为 `/Applications/Antigravity IDE.app`。如果身份、进程、备份或校验异常，拒绝继续写入。保留版本绑定的旧备份和旧受管代，应用替换失败时按原路径归还旧应用。界面检查使用无外部写入的导航和只读观察。

## 实装证据

- 从 2.8.0 升级至 2.9.0，commit `021820754b38bd33967f549fa46e3962c493e320`，补丁 `2.9.0.1`。归档旧完整应用、现用外置语言包和三份语言配置。独立校验旧应用签名及旧 14 项字节一致。
- 首次受管调用使用 `/tmp` 别名，路径门禁在事务写入前返回 `linked-path`。改用原件和归档的规范路径后完成安装。生产检查为 `patched=true`，重复安装为 `changed=false`。14 项现用文件及备份逐项校验通过，完整应用通过严格签名校验，`product.json` 的其他字段和 checksum 键集合一致。
- 官方签名的 1.5.17 已准入，日常 IDE 运行日志出现两次 `decision_redirect` 和两次 `served_200`。已准入缓存摘要与 T47 一致。检查使用日常登录状态下的新窗口。

## 实际可见文案

主菜单、工作台的常用操作、更新日志入口和通知中心空态已显示中文。“无新通知”“清除所有通知”“配置‘请勿打扰’”和“隐藏通知”均可核对。工具权限页标题、返回动作及终端命令说明已显示中文。

| 优先级 | 界面 | 现场发现 |
|---|---|---|
| P2 | 设置导航及通用 | `General`、`Appearance`、`Notifications`、`Models`、`Browser`、`Not in Project`、`Conversations`、`Give Feedback`，以及 `Permission preset`、`Input Box` 和 `Learn more`。 |
| P2 | 通知设置 | `Enable notifications for agent` 和 `Enable sounds for agent` 的开关标题仍英文，说明和音量标签已汉化。 |
| P2 | 模型额度与浏览器 | `Models & Usage`、`Model Credits`、`Refresh quota and credits data`、额度超用说明，以及 `Browser Subagent`、`Browser JavaScript execution policy` 和 `Disabled`。工具权限另有 `MCP tools` 标签。 |
| P2 | 输入区与模型菜单 | `Select project`、`Select model`、`Message input`、`Record voice memo`、`Pin conversation`。模型菜单展示的 `Orchestrator`、推理档位及 `New`、`Leaving Soon`、`Notice` 也有残留。 |
| P3 | 状态栏与无障碍 | 已登录状态的固定外壳 `signed in as`，以及候选列表无障碍名称 `Typeahead menu`。 |

抽查的多数固定英文仍存在于 1.5.17 当前 HTTP 候选。状态栏的 `signed in as` 则来自 1.13.0 内置扩展。后续可按真实渲染位置补译，保留模型与账号值、项目名称、用户会话标题和第三方内容。

现场通知中心为空。系统通知正文、授权弹窗、失败提示和业务动作没有触发。本轮仅记录漏译，日常 IDE 保持已安装的 2.9.0 候选。
