# 脚本目录规则

- `package_release.ps1` 只构建临时运行时 ZIP，不安装、不上传、不修改 Git。包清单使用显式白名单，排除测试、文档、`.agents`、缓存、备份、旧 VSIX/Python/扩展入口和构建目录。
- 治理/审计脚本默认只读、离线、使用仓库已有 Node/PowerShell 能力，不新增依赖。失败信息应指出具体文件或契约。
- Windows 包装器和 PowerShell 输出使用 UTF-8；macOS `.command` 保持 LF，并用 IDE 自带 Electron/Node 运行时。机械生成后复核编码、换行和包内路径。
- 打包产物、SHA-256、临时候选、真实安装、真实 UI 和 Git 发布分别报告；生成 ZIP 不能证明已安装或可发布。
- 修改打包/安装/回滚脚本按 L3 处理并使用发布 Skill；只读治理脚本通常按影响面为 L1/L2。
