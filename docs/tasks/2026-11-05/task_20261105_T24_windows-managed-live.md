# T24 - Windows 受管 agy 实装验证

> 状态：completed（真实安装、幂等、进程与后台 HTTP；UI/耗时待用户验收）
> 风险等级：L3
> 主控负责真实安装；独立 reviewer 只读核验，主控最终架构验收
> 使用：releasing-antigravity-localization、implementation-verification、git-workflow、agents-route

## 授权与范围

用户在 T23 源码收口后明确要求“实装验证下”，授权目标 IDE 安装、必要的精确路径停止/启动及异常补偿恢复。当前唯一目标为默认用户安装的 Antigravity IDE 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`。不改共享 agy，不结束其他安装或 CLI，不发布 Git，不控制界面；用户提供截图验收。

源码为 dev / `b6c066a09da8fd475d125180264d8635f7a05985` 加 T23 已审查未提交改动，绑定 T23 冻结 v2 JS/JSON 身份。沿用 T23 完整回归及独立源码审查，不重复未变化的健康范围。仓库允许新增本任务、对应独审报告及必要当前架构证据；不顺带改产品代码，若遇缺陷先停止写入并调查。

## 验证与停止边界

1. [x] 动态定位唯一安装、版本/commit、五 bundle、marker、14 项 manifest/current/original 哈希；只读确认共享 1.5.0 原件 Google Valid，尚无受管 root。
2. [x] 与 T23 冻结源码比对；对当前安装只读构建候选并在临时路径检查完整语法/JSON、marker 和已有 checksum 键。
3. [x] 使用实际 bundled Electron，在隔离安装/用户配置/备份/受管 root 演练安装、幂等、恢复；不将外部 Node 结果代替此入口。
4. [x] 向用户报告精确目标后，仅停止目标 exe；进程状态不明或自动重开立即拒绝写入。CLI 生成完整候选和 journal 后原子发布、active 最后提交，失败由既有 journal 恢复并保留异常现场。
5. [x] 实装后逐项核验 core current/original、managed generation/active、原件/缓存、原共享槽与旧备份；用实际入口重复安装验证幂等。
6. [x] 成功后启动目标 IDE，只读核验新进程、受管 agy 路径/祖先/监听与实际脚本响应。已验证后台原文 HTTP 与安装缓存一致；GUI loader 的实际缓存响应未单独捕获，UI/启动耗时待用户截图，不据此宣称验收。
7. [x] 独立只读核验、主控收口、治理/diff 与证据分层。

所有临时副本和带实际路径的证据留在唯一系统临时目录，不进入仓库。真实安装前各项门禁必须绿色；未知原件、部分 marker、旧备份漂移、未知进程或第三方写入均拒绝。正常成功不额外做一次真实恢复英文；恢复与故障证据复用 T23 及本轮隔离演练。Git 提交/推送/tag 未授权。

## 实装前事实

- 外壳与 patch marker 仍为 2.6.0 / 2.6.0.1；旧 core manifest 14 项 current 与 original 全匹配。
- 实际共享 agy.exe 1.5.0，217286808 bytes；SHA-256 `48e846b330280ce5fe9550915d8d5dc98fb2c6a307bdc6038562a84192517554`，Google Authenticode Valid。
- 真实 IDE 与其子进程当前运行中；共享 agy 属于该 IDE 子进程。未关闭其他程序，尚未写实际安装或新受管 root。

## 记录

证据仅存唯一系统临时目录 `ag260-T24-W6VL8R`，不入仓。实际时间以下均为北京时间 2026-11-05。

| 项目 | 实际命令/对象与结果 | 证据层级 |
|---|---|---|
| 源码绑定 | T23 v2 全部 JS/JSON 与当前工作区 0 漂移；独审独立核验 107 项 | 已审查未提交源码，未做 Git 发布 |
| 当前安装候选 | 只读 `buildCandidates`、临时 `cloneWindowsCandidate`，13 安装内文件及 1 外部语言包；5 JS/8 JSON、marker、完整规则及已有 checksum 键通过 | 当前安装导出的临时候选 |
| 原始样本 | 干净 IDE 的 13 原件与真实备份原件逐项一致；外部语言包也使用真实旧原备份的隔离副本 | 干净样本与当前基线关联 |
| 实际运行时演练 | 目标 exe 的 `ELECTRON_RUN_AS_NODE=1`，Electron 39.2.3 / Node 22.21.1；隔离 install changed=true → repeat changed=false → revert changed=true，14 原件精确恢复、active 停用、隔离共享槽保持 | 真 bundled Electron + 全隔离用户/安装/备份/受管路径 |
| 真实安装 | `ELECTRON_RUN_AS_NODE=1 <目标 exe> --require <临时审计器> patch_cli.js --stop-running --install-dir <唯一目标 resources/app> --managed-source <冻结官方1.5.0原件>`，退出 0 | 当前用户明确授权的真实写入与精确路径停止 |
| 真实幂等 | 相同 bundled Electron 执行 `patch_cli.js --install-dir <同目标>`，退出 0，报告已是当前版本；14 项现件哈希不变 | 真实安装路径重复校验 |
| CLI 子进程审计 | 真实安装加幂等共 306 次调用：whoami 4、icacls 31、cscript 204、系统 csc 3、原生助手 54、bundled Electron 10；PowerShell/pwsh 0 | 产品 CLI 安装/校验链；不等同整台机器或全部扩展进程 |
| 安装后完整性 | 14 项 current/original/targets/backups 匹配、旧原件未变；product 非 checksums 字段与已有键保持；main/extension 内嵌配置一致；generation/active/cache/NTFS 通过，无 fence/journal/lock 残留 | 真实安装 + 生产验证入口 |
| 签名 | 独立保留的 original.bin 与共享原件原生 Google Valid；标题运行副本为预期 HashMismatch、完整字节身份受已准入 tuple 校验 | 不把本地修改副本称作官方有效签名；不安装信任根 |
| 实际启动 | 12:54:27 启动 GUI main PID 31180；受管 agy PID 26468 → IDE helper PID 1648 → main，路径精确指向 active generation | 实际进程/祖先链，非 Node-mode 诊断进程 |
| 后台监听/HTTP | PID 26468 的回环监听；`127.0.0.1:50300/main.js` HTTP 200，11463990 bytes，SHA-256 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`；请求前后 PID/path/created 保持 | 实际 agy 原文 HTTP，另一个 RPC 端口返回 400 不作为脚本入口 |
| 中文缓存比对 | 从上述真实 HTTP 原文经同一生产编译器消费 864 条规则，11505276 bytes，SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`，与安装缓存逐字节一致；原文与候选完整语法通过 | 实际生产者到缓存一致性，不冒充 GUI 实际缓存响应或 UI 渲染 |

活动 generation 为 `d37eee370b75878d78b0f78be8a8c155a48d569e2e22d55ff97d7fbed50d2b76`，前端模式 translated。共享 agy SHA-256 保持实装前身份；未覆盖共享槽或旧原始备份。主要证据：`preflight.json`、`candidate.json`、`rehearsal-result.json`、`live-install.log`/exit、`post-install.json`、`live-idempotency.log`/exit、`cli-audit-result.json`、`launch.json`、`runtime-probe.json`、`actual-http-result.json`。

首次运行态采证脚本未给 APPDATA/SystemRoot 环境缺省值而失败，仅为诊断脚本错误，无生产写入；改用同产品一致的标准目录缺省值后通过。未修改已审查产品实现。

## 独立审查与最终验收

[独审报告](../../reviews/2026-11-05/review_20261105_T24_windows-managed-live_reviewer.md)独立重算候选、当前与原件、真实受管配置/NTFS/原生签名，以及 GUI → managed agy 的实际祖先链；安装/进程启动层通过，无新增 P0/P1。早期独审签名诊断使用过 PowerShell，报告已明确排除其作为“产品安装链零 PowerShell”证据，实装后已用原生签名同次核验覆盖。

主控最终验收：放行本次真实安装、幂等、受管进程与后台原文 HTTP/缓存一致性范围。T23 已有的失败/中断/第三方变化保护与本轮实际 Electron 隔离恢复共同作为回退证据，未为演示额外恢复日常安装。源码与 v2 身份仍一致，仅文档收口；治理与 diff 定向检查通过。

UI 截图、GUI loader 实际缓存响应、从关闭到页面可用/进度条的控制计时尚未验收；不能根据创建时间差或后台 HTTP 200 声称约 5 秒问题已消除。未发送业务消息、未做未来版本真实下载准入、未改其他安装、未提交/推送/tag。IDE 保持本轮成功启动状态，供用户截图验收。

## 独立核验调度

T24-live-review / scene_id=code_moderate / new / sol_medium（gpt-6.1-sol / medium）/ independent_context。本轮不改实现，复用 T23 复杂源码审查；独立任务有界核对安装前后真实 manifest/原件/缓存、NTFS/进程身份及证据层级，既有契约与明确成功判据足够，无需 xhigh。reviewer 只读真实对象，只能写自己的审查报告和临时证据，不停止/启动进程、不安装/回滚、不改用户配置、不同步 Git；主控保留真实写入与最终判断。
