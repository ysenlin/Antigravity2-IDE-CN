# Antigravity IDE 简体中文补丁

本项目为 Windows 和 macOS 版 **Antigravity IDE 2.8.0** 提供简体中文脚本补丁。自 2.5.2 起，不再使用 VSIX，也不需要单独安装 Python 或 Node.js；脚本直接调用 IDE 自带运行时完成精确替换、备份和校验。

> **2.8.0 本地验证**已在 macOS arm64 和 Windows 11 x64 运行时完成。两端均验证了 agy 1.5.14 的中文前端、重复安装及恢复，并实际打开中文工作台和登录页。详见 [T41 验证记录与截图](docs/tasks/2026-11-22/task_20261122_T41_upgrade-280.md)。

> Mac 日常账号还验证了模型选择、编排器、新建会话、输入框和项目设置，以及搜索范围、工具卡、提问数量、会话菜单和分支提问入口的中文显示。[登录后实测与截图](docs/tasks/2026-11-22/task_20261122_T43_logged-in-ui.md) · [会话菜单与新标签页实测](docs/tasks/2026-11-23/task_20261123_T44_screenshot-followup.md)

> 本标签同时适配 agy 1.5.15。正在使用受管 1.5.14 的安装可以继续使用该版本；需要切换内核时，按下方平台说明显式运行 `--update-managed`。两个版本都补齐了插件市场推荐卡和已安装插件菜单。[插件市场与双版本验收](docs/tasks/2026-11-23/task_20261123_T46_plugins-agy1515.md)

> **升级注意：**先保存工作，再运行完整 `2.8.0` 源码目录中的安装入口。外壳适配只接受已声明的版本与 commit；agy 未知前端保留原文，显式前端刷新不会升级后端。macOS 重新签名后可能请求 Safe Storage 钥匙串验证，请在本机系统弹窗完成。验证覆盖固定样本、受管安装与实际可达界面，不代表全部账号业务、第三方插件或所有通知状态均已覆盖。

## 2.6.0 历史验证

> **agy 1.5.2 已在本机 Mac 启用：**Windows/macOS 已确认共用相同前端原文，新增 868 条精确规则，源码与隔离验证见 [T30](docs/tasks/2026-11-06/task_20261106_T30_agy152-localization.md)。本机已完成 1.5.2 实装、中文设置/账户/模型菜单核对、真实回退 1.5.1 并再启用同一 1.5.2；旧代和原始备份保留。官方身份动态准入、前端哈希匹配及显式切换保持。实装记录见 [T31](docs/tasks/2026-11-06/task_20261106_T31_mac152-live.md)；Windows 原生验证待切换环境。

> **2026-11-04 源码更新。** 补齐工具卡片、登录与设置标题、会话提示、MCP 和插件创建按钮，并优化首次 Hub 源码计数。Windows 1.4.12 的 826 条 Hub 规则已通过完整 HTTP 候选消费与语法检查；此前 Windows 本机 14 个目标文件升级、幂等和重启已核验。[升级说明追加](docs/tasks/2026-11-04/task_20261104_T19_model-plan-retag.md)尚未在 Windows 实装。实装证据见[本机安装记录](docs/tasks/2026-11-04/task_20261104_T16_live-install-counting.md)，早期窗口与十三图证据分别见 [T11](docs/tasks/2026-11-02/task_20261102_T11_live-ui.md)、[T12](docs/tasks/2026-11-03/task_20261103_T12_hub-display-followup.md)。

> **macOS 1.5.0 适配：**已增加独立的 864 条 HTTP 规则，修复系统签名参数和 IDE 实际程序路径选择。真实安装、重签、重复安装、主要中文页面及最终生产脚本响应已验证，完整 CLI 的隔离恢复与故障回滚通过。2026-11-05 完成解锁后的取证收口，见 [T21 实测记录](docs/tasks/2026-11-04/task_20261104_T21_macos-agy150-live.md)。这只证明固定版本本机实测，不保证未来 agy 自动升级后兼容；Windows 独立实装证据见下方 T24。

> **macOS 受管运行时：**启动使用独立保存的 agy 与安装时准备的脚本，不等待下载或实时翻译。新内核经官方产品身份动态准入，前端按哈希复用词典，未知前端保留英文；切换需显式执行更新命令。动态准入源码与隔离验证见 [T29](docs/tasks/2026-11-06/task_20261106_T29_macos-dynamic-admission.md)，本机实装见 [T31](docs/tasks/2026-11-06/task_20261106_T31_mac152-live.md)，最初受管实现见 [T22](docs/tasks/2026-11-05/task_20261105_T22_managed-agy.md)。

> **Windows 受管适配（2026-11-05 源码更新）：**启动和显式更新已分离，共享 agy 自动升级不切换受管版本。新版本按固定官方产品来源、摘要和 Google 签名准入；已知前端复用汉化，未知前端明确保留原文。受管启动、缓存交付和更新提示不调用 PowerShell。源码验证见 [T23](docs/tasks/2026-11-05/task_20261105_T23_windows-managed-agy.md)；[T24](docs/tasks/2026-11-05/task_20261105_T24_windows-managed-live.md)已验证实际 Electron 隔离恢复、日常安装/幂等、受管后端启动及原文 HTTP 与缓存一致性，完整 UI 和启动耗时未验收。

> **模型提示补漏：**补齐 Opus/Sonnet 5.5 套餐提示的 2026 年 11 月 18 日完整句变体。显式重装会从当前受管后端的已验证原件刷新中文缓存，保留旧代用于回退；不会因此升级共享后端。验证与 main/tag 交付见 [T25](docs/tasks/2026-11-05/task_20261105_T25_model-notice-main-release.md)。

> **验证边界：**原生规则静态审计仍有既有包含/遮蔽诊断，不表示全部 UI 已覆盖。本次以执行路径验证启动等待移除，不做耗时测量。Windows 会话标题补丁期间原 Google 签名报告为 `HashMismatch`，恢复原件后为 `Valid`；macOS 受管副本使用本机 ad-hoc 签名，官方原件独立保存并验证 Developer ID。历史门禁见 [T13](docs/tasks/2026-11-03/task_20261103_T13_prepare-source-tag.md)，此前源码与标签操作见 [T18](docs/tasks/2026-11-04/task_20261104_T18_commit-retag.md)。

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

- IDE 版本：`2.8.0`
- 内部提交：`8dc5315afe097a21a6cb38dda76edc0835dfabfa`
- 中文补丁标记：`2.8.0.1`

当前已知 HTTP 前端为 1.4.12、1.5.0、1.5.1、1.5.2、1.5.9、1.5.14 和 1.5.15；Windows/macOS 在各自的 1.5.0、1.5.1、1.5.2、1.5.9、1.5.14、1.5.15 版本内原文哈希相同，各复用同一规则。首次安装只接受当前外壳绑定下的已准入原件或经官方产品校验的来源，不改写共享程序；升级首次初始化见下方说明。Windows x64 / macOS arm64 的后续 agy 按官方产品来源、摘要和原生签名动态准入；已知前端按哈希复用词典，未知前端保留英文，不套用旧词典。日常启动使用与 IDE 安装绑定的受管绝对路径，不通过 PATH 查找独立 agy CLI；路径校验与内容身份校验同时保留。IDE 官方更新设置保持原样；未来 IDE 壳升级仍需重新适配。Windows 显式安装/更新使用系统 .NET Framework 编译原生校验助手；运行时不编译，能力缺失会明确拒绝。

Windows 和 macOS 一键安装入口默认结束与目标安装路径完全匹配的 IDE 进程；不会按进程名全局强杀，也不会结束其他安装路径的实例。版本不符、路径不明确、文件不完整、备份不匹配或进程状态无法确认时，脚本会直接停止且不写入 IDE 文件。直接运行 `patch_cli.js` 时，只有显式传入 `--stop-running` 才会结束目标进程。

## Windows agy 更新与回退

日常启动只使用已验证的受管代，不随共享槽自动升级。后端就绪后限频查询官方版本清单，提示不代表签名已验证；只有显式更新命令才下载、校验和切换后端。显式重装遇到该前端的规则修订时，只从受管原件生成新前端代，保留后端字节和旧代。保存工作并关闭 IDE，在完整源码目录的命令提示符中执行：

```cmd
set "ELECTRON_RUN_AS_NODE=1"
"%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe" patch_cli.js --check
"%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe" patch_cli.js --update-managed
```

其他安装位置需替换可执行路径并传入 `--install-dir <resources\app>`。也可用 `--update-managed --managed-source <官方原件路径>` 导入；未知原件仍须匹配固定官方产品清单，不能仅凭 Google 签名接受。前端原文哈希命中已有规则才生成中文缓存，未知前端明确提示保留原文；格式、签名或事务校验失败时保持旧 active。

回退使用 `--rollback-managed <此前记录的64位generationID>`，中断恢复使用 `--recover-managed`。各代位于 `%LOCALAPPDATA%\Antigravity IDE Chinese Patch\managed-agy\`，按安装路径和 IDE 身份隔离；旧代保留用于离线回退。启动只校验安装时已准入的字节，不在每次启动重新联网验签。

## macOS agy 更新与回退

正常启动只做必要的本地内容校验，同一进程复用已验证结果。后端就绪后按六小时间隔限频查询平台发布清单；查询失败也不会触发下载或切换。中文脚本在安装时生成，启动不再获取原 `/main.js` 后翻译。

重复运行安装入口会保留已验证的受管后端，即使共享 agy 已被官方更新；若该前端的规则有修订，只重建前端代并保留旧代。需要切换后端时，保存工作并关闭 IDE，在完整源码目录执行：

```bash
AGY_CN_NODE="/Applications/Antigravity IDE.app/Contents/MacOS/Electron"
ELECTRON_RUN_AS_NODE=1 "$AGY_CN_NODE" ./patch_cli.js --check
ELECTRON_RUN_AS_NODE=1 "$AGY_CN_NODE" ./patch_cli.js --update-managed
```

更新命令从固定官方产品清单准入新版本：先验证官方归档摘要及唯一普通文件入口，再验证解包原件的 Google Developer ID 签名；前端哈希已知则生成中文缓存，未知则保存原脚本并明确提示。也可用 `--update-managed --managed-source /绝对路径/agy` 导入官方原件：已知固定原件可离线验证，未知本地原件仍须匹配当前官方归档中的产品，签名有效本身不足。准入失败保留当前 active。回退使用 `--rollback-managed <此前记录的64位generationID>`，中断恢复使用 `--recover-managed`；二者都要求目标 IDE 已关闭并通过完整校验。日常启动和只读更新提示不下载或切换；清单发现新版本不代表已验证其与当前 IDE 的接口兼容。

各代及事务历史保存在 `~/Library/Application Support/Antigravity IDE Chinese Patch/managed-agy/` 下，按安装路径、IDE 版本/commit、平台与架构隔离。官方原件、中文缓存和内容清单独立绑定；旧代不自动清理。标题组件失败时可保留界面汉化，并明确报告标题未应用；身份或缓存异常会拒绝启动受管程序。

### 从 2.7.0 升级到 2.8.0

先保存并退出 IDE，保留旧应用与其备份，安装官方 2.8.0。旧 2.7.0 受管代不能直接作为新外壳的信任来源；如果首次安装报告共享 agy 与官方产品不符，请用上面的 `--update-managed` 命令为新外壳显式准入当前官方内核，再执行普通安装检查。不要把 2.7.0 补丁备份恢复到 2.8.0，也不要手工复制 active 指针。更新会下载并核验官方产品，未知前端仍保持原文；之后重复安装复用已验证 active。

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
%LOCALAPPDATA%\Antigravity IDE Chinese Patch\backups\2.8.0-8dc5315afe097a21a6cb38dda76edc0835dfabfa\
```

macOS 备份位于 `~/Library/Application Support/Antigravity IDE Chinese Patch/backups/2.8.0-8dc5315afe097a21a6cb38dda76edc0835dfabfa/`。

受管迁移保留旧原始备份，更新前的活动清单完整归档到事务历史；旧外部标题补丁记录不改写。恢复官方英文会停用受管版本并保留各代，不把旧 agy 覆盖到官方共享槽；迁移前共享程序已有的旧标题补丁也会原样保留。会话、项目和业务数据不在这项迁移范围内。

本机复制时，macOS 会重新赋值 `com.apple.provenance`。补丁不直接写删此系统属性，也不承诺恢复其旧值；代码、权限、用户属性、quarantine 和签名仍按既定门禁核验。

官方升级过 IDE、当前文件被其他程序修改或备份清单不一致时，恢复会拒绝执行，避免把旧文件覆盖到新版本。

## 源码发布

对外提供仓库源码。发布 tag 后，用户下载平台自动提供的 `Source code (zip)`，解压后直接运行根目录的安装或恢复脚本；也可以从对应 tag 检出源码。仓库不再单独构建或上传运行时 ZIP。

## 翻译规则维护

受管 Hub 的规则只在显式安装/更新时编译为中文缓存；IDE 启动注入不再携带两套 HTTP 词典、即时翻译器或共享槽回退。修改词典后需要显式重装以刷新受管缓存，当前运行中的安装不会因源码变化自动更新。此项减少注入体积，不代表已经测得启动耗时改善。

`translations/rules/index.json` 为五个安装内 bundle 模块及各版 HTTP 前端列出有序 JSON 分片。IDE 2.8.0 的 agy 1.5.14 与 1.5.15 分别使用 `agy_hub_web_1514` 和 `agy_hub_web_1515`。译文只编辑对应分片。每片承接模块内一段连续规则，保留 source/target、模块归属和原始顺序。跨平台复用依据真实原文哈希。

版本更新时先运行 `npm run rules:audit -- --sample-dir <干净样本目录>`，按报告的分片路径和片内序号定位失配规则。新增分片同步更新索引；缺片、多余片或旧新格式混放会被拒绝。规则审计通过不代表所有真实界面已经覆盖。

## 开发验证

小改动按受影响文件选择用例；确定性补词只核对命中与差异。`npm test` 是完整离线套件，留给大版本更新或明确的全量验证请求。

```cmd
node --test --test-name-pattern="用例名称" tests/test_patch_core.js
node --test tests/test_title_prompt_patch.js
python -X utf8 -m unittest discover -s tests -p test_patch_regressions.py -k 用例名称
```

当前测试按契约保留：`test_patch_core.js` 保护安装/恢复、原始备份和精确替换；`test_managed_*` 保护受管准入、权限、更新和回退；`test_hub_*` 保护实际 HTTP 前端及动态载荷；`test_runtime_flow_contracts.js` 与 Python 回归保护仍在使用的原生通知、计时和错误渲染。1.4.12 前端仍是受支持输入，不能因 1.5.0 已出现就删除其覆盖。纯标题转换单独保留，旧共享 agy 写事务及其测试已退役；受管迁移仍可只读导入已验证旧备份。

自动化测试只能证明离线补丁行为，不能代替真实安装和界面汉化验收。

真实样本测试使用显式路径：`ANTIGRAVITY_SAMPLE_DIR` 指向干净 IDE 资源；`ANTIGRAVITY_MANAGED_AGY_SOURCE` 指向官方 macOS arm64 agy 原件；`ANTIGRAVITY_MANAGED_APP_SAMPLE` 指向完整隔离 app。后两项启用受管签名与完整 CLI 故障演练；`ANTIGRAVITY_BUNDLED_ELECTRON` 指向 IDE 自带可执行文件，另验实际 Electron 入口。测试只写临时副本，未提供样本时会明确跳过。

Windows 原件用 `ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE` / `ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE_150`；完整 CLI 演练另用 `ANTIGRAVITY_WINDOWS_AGY_1412` / `ANTIGRAVITY_WINDOWS_AGY_150`。这些样本验证临时副本、真实签名和 NTFS 权限，不代表日常安装或 UI 验收。

## 历史版本

2.1.1 及更早版本曾通过 VSIX/Python 双路径发布，仅保留在历史 Changelog 和 Git 标签中；当前源码不再保留或执行这些旧路径。

## 许可证

本项目基于 [MIT 许可证](LICENSE) 开源。
