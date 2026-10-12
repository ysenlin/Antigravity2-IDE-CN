# 脚本目录规则

- 治理/审计脚本默认只读、离线、使用仓库已有 Node/PowerShell 能力，不新增依赖。失败信息应指出具体文件或契约。
- Windows 包装器和 PowerShell 输出使用 UTF-8；macOS `.command` 保持 LF，并用 IDE 自带 Electron/Node 运行时。机械生成后复核编码、换行和源码目录相对路径。
- 源码、临时候选、真实安装、真实 UI 和 Git 发布分别报告。
- 修改安装/回滚脚本按 L3 处理并使用发布 Skill；只读治理脚本通常按影响面为 L1/L2。
