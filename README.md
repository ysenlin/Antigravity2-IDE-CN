# Antigravity IDE 简体中文补丁

本项目为 Windows（x64）和 macOS（arm64）版 **Antigravity IDE 2.10.0** 提供简体中文脚本补丁。自 2.5.2 起，不再使用 VSIX，也不需要单独安装 Python 或 Node.js；脚本直接调用 IDE 自带运行时完成精确替换、受管内核准入、备份和校验。

> **姊妹项目**：如果你使用的是经典独立版 Antigravity 桌面端（非 IDE 版），请前往 [Antigravity2-cn](https://github.com/ysenlin/Antigravity2-cn)。本仓库的共用 Hub 词典、DOM 兜底渲染引擎与 Go 提示词模板通过 `npm run sync:upstream` 从上游单向同步。

### 当前状态与核心特性（2.10.0 / 2026-12-17）

- **外壳精确适配**：支持 Antigravity IDE `2.10.0`（commit `e712547946e22d9e25f4b8d2c262da5f6862ac8b`，补丁标记 `2.10.0.1`，内置 agy 扩展 `1.14.0`），深度汉化 Antigravity 专属设置、Agent、会话、错误提示、状态栏菜单、诊断日志下载、内置扩展与插件市场。
- **双轨 agy 前端汉化**：
  - **Native 精确主轨**按官方前端的 SHA-256 选择规则。`1.5.32` 使用官方简体中文资源，修订 7,133 条消息中的 317 条（含 1.5.32 新增 139 条未译项），补齐定时计划 Cron 24 小时制自然语言与按月序数、会话推迟提醒 Snooze 24 小时制与中文角标、后台任务定时器标题与剩余倒计时、运行摘要、定时器展开卡独立状态行、LLM `tokens` 术语统一，以及动态工具卡、权限提示、模型选择和插件市场。
  - **DOM 兜底轨（`fallback_dom`）**：未来官方更新的未知 agy 内核在通过官方产品来源、摘要与原生 Google 签名准入后，CLI 自动以同步自上游（`7191cf71` / `v2.41.2`）的词典与 DOM 引擎（叠加 39 条 IDE 独有与术语纠偏文案）生成并锁定确定性中文缓存，不再因新内核未进静态白名单而直接回退全英文。
- **7 处 Go 等长提示词与 macOS 中文 locale 修复**：支持上游全部 7 处 Go 等长提示词模板（`1.5.32` 双端 9 处匹配与逐字节往返通过，兼容历史 4 处二进制），修复 macOS `LANG=zh_CN.UTF-8` 下 `/bin/ps` 归属检查误拒问题。
- **验证范围**：`1.5.32` 已完成 macOS arm64（Google Developer ID 严格验签通过）与 Windows x64 官方样本逐字节前端与语言表同源核验、566/566 规则单次消费、0 跨版本英文回归、14/14 升级门禁及全量 Node/Python 回归测试（详见 [T63](docs/tasks/2026-12-17/task_20261217_T63_agy1532.md)）；`1.5.32` 真实安装与双端实机 GUI 验收待后续执行（前代 `1.5.31` 双端实机记录见 [T61](docs/tasks/2026-12-16/task_20261216_T61_agy1531-live.md)）。

> **升级注意：**先保存工作，再运行完整 `2.10.0` 源码目录中的安装入口。外壳适配只接受已声明的版本与 commit；默认安装和重装将受管 agy 切换到指定版本 `1.5.32`，保留已验证的旧代供回退。macOS 重新签名后可能请求 Safe Storage 钥匙串验证，请在本机系统弹窗完成。验证覆盖固定样本、受管安装与实际可达界面，不代表全部账号业务、第三方插件或所有通知状态均已覆盖。

<details>
<summary>历史版本验证记录（2.6.0 – 2.8.0）</summary>

- **2.9.0 初始适配**：[T47 双平台适配](docs/tasks/2026-11-25/task_20261125_T47_upgrade-290.md)、[T54 1.5.18 升级](docs/tasks/2026-11-26/task_20261126_T54_upgrade-agy1518.md)、[T57 1.5.22 与 macOS locale 修复](docs/tasks/2026-12-02/task_20261202_T57_agy1522-and-macos-locale.md)。
- **2.8.0 隔离验证与登录后实测**：[T41](docs/tasks/2026-11-22/task_20261122_T41_upgrade-280.md)、[T43](docs/tasks/2026-11-22/task_20261122_T43_logged-in-ui.md)、[T46](docs/tasks/2026-11-23/task_20261123_T46_plugins-agy1515.md)。
- **2.6.0 / 2.7.0 历史受管架构与双端验证**：[T21 macOS 1.5.0](docs/tasks/2026-11-04/task_20261104_T21_macos-agy150-live.md)、[T22 macOS 受管运行时](docs/tasks/2026-11-05/task_20261105_T22_managed-agy.md)、[T23/T24 Windows 受管运行时](docs/tasks/2026-11-05/task_20261105_T23_windows-managed-agy.md)、[T30/T31 1.5.2 实装](docs/tasks/2026-11-06/task_20261106_T31_mac152-live.md)、[T35 2.7.0 升级](docs/tasks/2026-11-15/task_20261115_T35_upgrade-270.md)。

</details>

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

- IDE 版本：`2.10.0`
- 内部提交：`e712547946e22d9e25f4b8d2c262da5f6862ac8b`
- 中文补丁标记：`2.10.0.1`

当前已知精确 Native HTTP 前端为 `1.4.12`、`1.5.0`、`1.5.1`、`1.5.2`、`1.5.9`、`1.5.14`、`1.5.15`、`1.5.16`、`1.5.17`、`1.5.18`、`1.5.22`、`1.5.27`、`1.5.30`、`1.5.31` 和 `1.5.32`；Windows/macOS 在各自版本内原文哈希相同，共用同一精确规则。首次安装只接受当前外壳绑定下的已准入原件或经官方产品校验的来源，不改写共享程序；升级首次初始化见下方说明。Windows x64 / macOS arm64 的后续 agy 按官方产品来源、摘要和原生签名动态准入：已知前端按哈希走精确 Native 词典，未知新前端在 CLI 路径下自动生成并锁定 DOM 兜底缓存（`fallback_dom`，不套用旧版 Native 混淆规则）。日常启动使用与 IDE 安装绑定的受管绝对路径，不通过 PATH 查找独立 agy CLI；路径校验与内容身份校验同时保留。IDE 官方更新设置保持原样；未来 IDE 壳升级仍需重新适配。Windows 显式安装/更新使用系统 .NET Framework 编译原生校验助手；运行时不编译，能力缺失会明确拒绝。

Windows 和 macOS 一键安装入口默认结束与目标安装路径完全匹配的 IDE 进程；不会按进程名全局强杀，也不会结束其他安装路径的实例。版本不符、路径不明确、文件不完整、备份不匹配或进程状态无法确认时，脚本会直接停止且不写入 IDE 文件。直接运行 `patch_cli.js` 时，只有显式传入 `--stop-running` 才会结束目标进程。

## Windows agy 更新与回退

日常启动只使用已验证的受管代，不随共享槽自动升级。后端就绪后限频查询官方版本清单，版本提示不代表签名已验证。默认安装会校验并复用或下载指定版本 `1.5.32`，已是该版本时按需刷新前端，保留旧代。若要显式更新至官方清单中的版本，请保存工作并关闭 IDE，在完整源码目录的命令提示符中执行以下命令。

```cmd
set "ELECTRON_RUN_AS_NODE=1"
"%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe" patch_cli.js --check
"%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe" patch_cli.js --update-managed
```

其他安装位置需替换可执行路径并传入 `--install-dir <resources\app>`。也可用 `--update-managed --managed-source <官方原件路径>` 导入；未知原件仍须匹配固定官方产品清单，不能仅凭 Google 签名接受。前端原文哈希命中已有规则时走 Native 精确中文缓存，未知新前端自动走 `fallback_dom` DOM 兜底并锁定规则与缓存摘要；格式、签名或事务校验失败时保持旧 active。

回退使用 `--rollback-managed <此前记录的64位generationID>`，中断恢复使用 `--recover-managed`。各代位于 `%LOCALAPPDATA%\Antigravity IDE Chinese Patch\managed-agy\`，按安装路径和 IDE 身份隔离；旧代保留用于离线回退。启动只校验安装时已准入的字节，不在每次启动重新联网验签。

## macOS agy 更新与回退

正常启动只做必要的本地内容校验，同一进程复用已验证结果。后端就绪后按六小时间隔限频查询平台发布清单；查询失败也不会触发下载或切换。中文脚本在安装时生成，启动不再获取原 `/main.js` 后翻译。

重复运行安装入口会恢复指定版本 `1.5.32`。已是该版本时按需刷新前端，保留旧代。若要显式更新至官方清单中的版本，请保存工作并关闭 IDE，在完整源码目录执行以下命令。

```bash
AGY_CN_NODE="/Applications/Antigravity IDE.app/Contents/MacOS/Electron"
ELECTRON_RUN_AS_NODE=1 "$AGY_CN_NODE" ./patch_cli.js --check
ELECTRON_RUN_AS_NODE=1 "$AGY_CN_NODE" ./patch_cli.js --update-managed
```

更新命令从固定官方产品清单准入新版本：先验证官方归档摘要及唯一普通文件入口，再验证解包原件的 Google Developer ID 签名；前端哈希已知则生成 Native 精确中文缓存，未知则自动生成并锁定 `fallback_dom` DOM 兜底缓存。也可用 `--update-managed --managed-source /绝对路径/agy` 导入官方原件：已知固定原件可离线验证，未知本地原件仍须匹配当前官方归档中的产品，签名有效本身不足。准入失败保留当前 active。回退使用 `--rollback-managed <此前记录的64位generationID>`，中断恢复使用 `--recover-managed`；二者都要求目标 IDE 已关闭并通过完整校验。日常启动和只读更新提示不下载或切换；清单发现新版本不代表已验证其与当前 IDE 的接口兼容。

各代及事务历史保存在 `~/Library/Application Support/Antigravity IDE Chinese Patch/managed-agy/` 下，按安装路径、IDE 版本/commit、平台与架构隔离。官方原件、中文缓存和内容清单独立绑定；旧代不自动清理。标题组件失败时可保留界面汉化，并明确报告标题未应用；身份或缓存异常会拒绝启动受管程序。

### 从 2.8.0 升级到 2.9.0

先保存并退出 IDE，保留旧应用与其备份，安装官方 2.9.0。旧 2.8.0 受管代不能直接作为新外壳的信任来源；如果首次安装报告共享 agy 与官方产品不符，请用上面的 `--update-managed` 命令为新外壳显式准入当前官方内核，再执行普通安装检查。不要把 2.8.0 补丁备份恢复到 2.9.0，也不要手工复制 active 指针。更新会下载并核验官方产品，未知新前端自动走 `fallback_dom` 兜底；之后重复安装复用已验证 active。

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
%LOCALAPPDATA%\Antigravity IDE Chinese Patch\backups\2.9.0-021820754b38bd33967f549fa46e3962c493e320\
```

macOS 备份位于 `~/Library/Application Support/Antigravity IDE Chinese Patch/backups/2.9.0-021820754b38bd33967f549fa46e3962c493e320/`。

受管迁移保留旧原始备份，更新前的活动清单完整归档到事务历史；旧外部标题补丁记录不改写。恢复官方英文会停用受管版本并保留各代，不把旧 agy 覆盖到官方共享槽；迁移前共享程序已有的旧标题补丁也会原样保留。会话、项目和业务数据不在这项迁移范围内。

本机复制时，macOS 会重新赋值 `com.apple.provenance`。补丁不直接写删此系统属性，也不承诺恢复其旧值；代码、权限、用户属性、quarantine 和签名仍按既定门禁核验。

官方升级过 IDE、当前文件被其他程序修改或备份清单不一致时，恢复会拒绝执行，避免把旧文件覆盖到新版本。

## 源码发布

对外提供仓库源码。发布 tag 后，用户下载平台自动提供的 `Source code (zip)`，解压后直接运行根目录的安装或恢复脚本；也可以从对应 tag 检出源码。仓库不再单独构建或上传运行时 ZIP。

## 翻译规则维护

受管 Hub 的规则只在显式安装/更新时编译为中文缓存；IDE 启动注入不再携带两套 HTTP 词典、即时翻译器或共享槽回退。修改词典后需要显式重装以刷新受管缓存，当前运行中的安装不会因源码变化自动更新。此项减少注入体积，不代表已经测得启动耗时改善。

`translations/rules/index.json` 为五个安装内 bundle 模块及各版 HTTP 前端列出有序 JSON 分片（包括 `agy_hub_web_1516`、`agy_hub_web_1517`、`agy_hub_web_1518` 与 `agy_hub_web_1522`）。译文只编辑对应分片。每片承接模块内一段连续规则，保留 source/target、模块归属和原始顺序。跨平台复用依据真实原文哈希。共用 Hub 词典与未知前端 DOM 兜底引擎位于 `vendor/upstream-core/`（通过 `npm run sync:upstream` 从上游 `Antigravity2-cn` 单向同步，禁止手工编辑），IDE 独有补充维护在 `translations/ide_overlay.json`。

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
