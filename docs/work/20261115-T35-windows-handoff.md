# T35 · Windows 2.7.0 接续验收

本文件是执行交接，不是 Windows 通过报告。Mac 的签名、安装和 UI 证据不能替代 Windows。

## 接续基线

- 源码基线为已推送 `dev` 的 `a87d90b2c0d2bcff73fe7368bd41e32979b4baec`，后续文档提交补录最终 Mac UI 验收。先检查本地改动与远端差异，保护非等价本地提交，不直接 reset 或覆盖。
- 在 PowerShell 7 中读取根和目标目录规则。核对真实 Windows x64 IDE 的 `product.json` 为 `2.7.0` / `71bedb45923debaf49871bdcb7c7d3a47918e247`；不同 commit 必须调查，不改门禁求通过。
- Windows 官方 agy 1.5.9 EXE 的清单摘要已在 Mac 取证，但 Authenticode、NTFS、原生助手和运行链尚未验证。可信 CLI 仍须验证固定官方产品与原生 Google 签名。若清单已更新，先核实实际版本和前端原文，不把版本号当作内容身份。
- 1.5.9 HTTP 原文 SHA-256：`c3338e24f16fff5c72e3d46dc29389fd6b6bab2f839d5b254626e8bbd87627a1`；当前 1,018 条规则生成的缓存 SHA-256：`2fb6dddb9d83ff0ef3d789baa112155f80192f62aa6380b5a7bb7be7635931e5`。未知前端必须保持原文。Mac 最终候选已实装，用户完成系统验证后的本批补词、关键页面和设置重开复验通过；少量目录描述/分类/辅助名称 P3 残余见 UI 报告，不推导全部 UI 或 Windows 通过。

## 验证顺序

1. 盘点真实安装、精确目标进程、旧完整 app、2.6.0 备份/受管代、共享 agy 和用户语言配置；保存必要摘要。只停止精确目标进程。
2. 使用官方干净 2.7.0 副本和独立用户/备份/受管目录，运行生产 CLI 安装、检查、幂等和恢复。使用 IDE 自带 Electron；设置 `ELECTRON_RUN_AS_NODE=1` 后执行仓库 `patch_cli.js`，参数以当前 `--help` 为准。临时验证不得读写真实用户备份和 active。
3. 首次新外壳使用显式 `--update-managed` 官方准入；不跨壳复制旧 profile/active，不改共享槽。验证 title 原件、运行件、HTTP 原文和缓存各自身份；标题修改后的 Authenticode 状态要如实记录。
4. 运行受影响 Node/原生 Windows 测试，显式提供本机真实样本。历史 `ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE*` 变量仍是历史原件契约，不用 1.5.9 冒充。检查原生能力缺失、foreign 字节/权限、损坏缓存、进程不明和恢复 fence 等负向门禁。
5. 临时链路和独立审查通过后，保留旧 app 和版本绑定状态，实机安装。验证 manifest current/original、checksum 仅已有键、非 checksums 字段、幂等及旧代/共享程序未变化。
6. 启动真实 IDE，通过实际进程路径、IDE 祖先链、运行件摘要、监听端口、前端原文和交付日志确认受管 1.5.9。观察外壳、通用、账户、模型与用量、MCP、权限、插件卡描述及重开；不发送业务消息或改变账户/权限。

隔离测试、真实安装、真实 UI 和 Git 分层报告。Windows 上发现的缺陷应形成独立定向修复与审查，不能覆盖 Mac 的原始证据；两端通过前不据此发布 main 或标签。
