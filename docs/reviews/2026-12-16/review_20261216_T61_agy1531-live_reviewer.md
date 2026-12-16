# T61 agy 1.5.31 实机与指定版本独立审查

独立复审通过，当前无 P0/P1 阻塞。macOS arm64 与 Windows x64 的实机准入、前端交付、默认冷装和幂等重装均已复核。仓库默认版本可切换至 1.5.31，并保持已准入 1.5.30 的回退支持。最终验收由 architect 完成。

## 官方原件与实机证据

- macOS arm64 归档为 102,184,103 字节，SHA-256 `34752db78cee0e846f225385ed9d8d5db021a06c106758638b778fdccdd65d51`。归档 SHA-512 与官方 1.5.31 清单吻合。通过 `tar -xOf` 独立重算归档成员，该成员与 285,299,280 字节的已解包原件具有相同 SHA-256 `e130e3cffb6889ae5ecde7e156f88d1cad228d453c9ee1992970f64865998dd8`，原件 SHA-512 为 `f9d592f88d0fec43e667fbfaa4f1397cd1d73df65dc805afe132ee0000d46a947d3aecc08579e00d90a6872f169f8d399cc708f7d65d379042cf9b39cfd8ab48`。以仓库实际签名要求运行 `/usr/bin/codesign --verify --strict`，Google 原件通过。原件签名显示 Google LLC Developer ID，团队 `EQHXZ8M8AV`。
- Windows x64 原件为 308,200,680 字节，SHA-256 `398ebccb80f95b5f181b8217efaa871d32ef98b4675b1d1188327102325e9c8b`，SHA-512 与同平台官方 1.5.31 清单吻合。Windows 原生安装记录显示 agy 原件为 Google LLC Authenticode `Valid`，应用标题的运行件为预期 `HashMismatch`，原件、运行件与缓存分别通过身份复核。主控给出的已验签官方 x64 安装包，在 Windows 11 ARM64 中用解包得到的官方 x64 程序做验收。外层安装包 `Valid`，内层 IDE.exe 为 `NotSigned`。项目运行门禁按实际版本、commit 和 marker 识别 IDE，按原生签名及摘要校验受管 agy。
- 两端均用仓库 `extractMainJS` 从 raw 原件重新提取 15,042,590 字节的 `main.js`，与 macOS 实际后端 HTTP 原文逐字节相同，SHA-256 `a389c23caf6e85c90bd2ecc427cd01c463abdfa788fc6a728538777e60a2619f`。macOS 真实 loader 记录获取运行件、前后两次进程归属核验、重新验证、重定向和 `served_200`。本机受管缓存与从当前 558 条规则重新编译的最终文件逐字节相同，SHA-256 `3d50d42ab3f4c0e41638104f68c9dac57baac910ced0b8e65c3e749c22b12edb`。
- 检视已有 macOS 实机截图，确认 IDE 欢迎页、Hub 输入区、常规设置和插件权限使用中文。插件权限截图只支持该设置页的显示结论。市场货架与联网功能需分别取证。
- Windows 隔离记录包括显式准入、13 份备份与现件校验、重复安装幂等、错误原件拒绝与 13 份原始文件恢复。实机记录包括生产 CLI 的显式准入、相同 13 项校验和真实加载器的前后归属检查、重定向、`served_200`。查看已有前景应用截图，确认欢迎标题中文和中文 Google 登录入口可达。`Get Started` 和部分外壳菜单仍为英文。登录后的会话、权限和市场无 Windows 实机证据。

## 回退与准入

- macOS 本机 1.5.31 active 与升级前的 1.5.30 均匹配内嵌可信配置。两个 IDE 入口各有唯一、内容相同的绑定和 profile 配置。两代原件均满足仓库的 Google 签名要求，两代受管加标题运行件均通过严格的 ad hoc 签名校验。
- 本机四个 1.5.30 历史代和 active 1.5.31 的原件、运行件、缓存及 generation ID 均与其既定摘要匹配。显式回退继续以 `verifyGeneration` 在可信配置中解析旧 profile，校验签名、绑定和实际文件，独立于默认版本策略。此处为实机状态的只读复核。
- 当前 2.10.0 的备份清单与升级前快照共享相同的 14 个目标和原件摘要。14 份原始备份与当前 14 个安装目标分别通过原件及已补丁摘要复算。
- 切换前，1.5.30 指定配置和显式模式隔离策略两项基线通过。

## 最终指定配置与返修

- `PINNED_TARGET_AGY` 仅包含 IDE 2.10.0 对应的 macOS arm64、Windows x64 两项 1.5.31 绑定。从原件独立复算并逐项比对 URL、版本、传输 SHA-256/SHA-512、原件 SHA-256/SHA-512、两个大小上限和前端 SHA-256。两项的九项比对均通过，Windows 原生 ARM64 没有额外绑定，1.5.30 四个历史前端 tuple 保留。以实际默认 macOS 解析器独立核对归档，错误的传输摘要以 `transport-identity` 拒绝。
- P1 已关闭。初次 macOS 临时默认冷装在 `finally` 抛出 `TypeError: download?.cleanup is not a function`。`admitPinnedTarget` 的 `pinned-local-reuse` 返回借用的现有原件，没有清理回调。`patch_cli.js` 现在按回调是否存在决定调用，真实下载返回的清理行为保留。独立通过新增回归，生成失败的原始错误可以保留，下载形态的清理回调执行一次。复核修复后的 macOS 临时日志，干净检查后首次 `install` 写入 1.5.31，第二次 `install` 为零变更，随后 `check` 为已补丁状态。`revert` 返回成功，独立复算隔离目标与原件摘要匹配 13/13，临时 active 指针已经撤销。
- macOS 运行 `node --test --test-name-pattern='pinned|Pinned|orphaned' tests/test_managed_agy.js`，6 通过、0 失败、2 跳过。跳过项需历史传输样本和 Windows 原生环境。Windows x64 环境的对应目标日志为 3 通过、0 失败、0 跳过，覆盖实际 NTFS/Native Authenticode 的合法输入、签名或摘要漂移。修改的 JS 文件通过 `node --check`，`npm run governance:check` 和 `git diff --check` 通过。
- 复核 Windows 冷装驱动脚本与现场日志。脚本由 x64 Electron 执行，确认进程已退出及临时目标为未补丁的 IDE 2.10.0 正确 commit，隔离安装、用户、备份与受管目录。默认 `install` 无显式原件参数，借用验证目录的已验签原件并记录 `pinned-local-reuse`，首次产生变更，检查与恢复预检复核 13 项和最终缓存。第二次默认 `install` 无变更。真实目标的默认重装另外通过同样的 13 项验证并保持零变更。对无本地原件的下载分支，证据来自平台定向测试。

## 证据边界

本轮只读核对实机资料和安装状态，并执行定向测试。Windows 常规安装器因宿主是 ARM64 而拒绝，窗口证据来自同一环境中运行的官方 x64 解包程序。
