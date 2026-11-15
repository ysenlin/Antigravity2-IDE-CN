# T38 Mac 定向复验独立审查

候选源码 `5958a90807ee827f26833700720589ec5de8c914`。官方 Mac 干净样本为 IDE `2.7.0`，内部 commit `71bedb45923debaf49871bdcb7c7d3a47918e247`。

## 结论

独立离线候选、真实安装前门禁和真实安装后校验通过。P0、P1 无发现。用户完成系统验证后，可触达的定向 UI 验收已完成。三个未触发的目标状态保留为实机未验，符合原任务的只读验收边界。L3 最终验收由主控完成。

## 问题

- P2 已复核关闭。初版实机辅助脚本对活动语言包的 manifest `target` 使用了自比较，无法单独验证目标绑定。修订后要求候选恰好有一个外部目标，并在写入前和安装后使用该实际路径验证。生产 core 同时核对实际目标、备份路径和文件摘要。
- P3 无本任务新增问题。比较 Mac 原 HEAD 到冻结提交的整段范围时，`git diff --check` 报告既有 T36 两个 Windows 文档的文件末尾空行。产品、规则及测试范围通过定向 `git diff --check`。

## 独立验证

- 在冻结源码中以 `ANTIGRAVITY_SAMPLE_DIR=<Mac 官方干净样本>` 执行 `node --test tests/test_live_sample_integration.js tests/test_runtime_flow_contracts.js`。退出码 `0`，实测 11 项通过，0 失败，0 跳过。第一个测试在隔离目录执行补丁安装、5 份 JS 完整语法检查、第二遍字节幂等和逐文件原样恢复。运行时契约使用真实样本生成候选，外部语言包使用隔离 fixture。
- 两条新增规则在 Mac 官方原件各有 1 个精确匹配区间，逐条检查同模块全部原始区间无交叠。生产匹配器各消费 1 次，候选各有 1 个译文区间，原文区间均为 0。五个原生模块实际匹配数为 `2067/2141/2237/2/27`，均无缺失。
- `signedOut` 保留 `$(sign-in)` 与 `antigravity.signIn`，`signedIn` 整个对象字面量保持。通知区保留 `role=region`、`live=polite`、`atomic=false`、`relevant=additions text`，内部 `screen:"Notifications"` 在原件和候选都出现 1 次。切换的是通知区标签。
- `out/nls.messages.json` 原件中索引 `3874` 和 `14622` 的完整文本变更后均保留 `{0}`。Workbench 两个 `showMoreRecents` 入口原样保留各自的快捷键查找表达式。语言包两个既有 `show more recents` 模块键在 fixture 中得到同一译文，同模块已有其他键保持。
- HTTP 1.5.9 有 19 个规则分片、1,018 条规则和 3 个受支持的源码／规则／缓存组合。分片、索引和 profile 相对 Mac 原 HEAD 逐字节相同。当前规则摘要对应缓存 `2fb6dddb…`。T37 仅修改 Windows C# 互斥就绪信号发布，Mac CLI 及注入运行时不会选择 Windows 工厂，无需重复 Windows 验证。
- 独立命令原始输出保存在本机 T38 私有证据目录的 `reviewer-clean-candidate.txt` 和 `reviewer-targeted-rules-final.txt`。辅助脚本最初两次失败分别源于分片路径格式及状态对象相邻顺序假设，修正取证方式后通过，冻结源码未变。

## 真实安装前门禁

- 主控 preflight 记录完整 patched marker、目标版本及 commit、严格签名通过、14 项 current/original 校验和 203 个受保护对象校验。受管 1.5.9 活跃代 `4b0e65e7…`、8 项 generation 文件、缓存摘要已记录。候选资源差异限于 agy/vscode、Workbench、NLS、`product.json` 与活动语言包。
- 实机辅助脚本在进入 install 阶段时绑定目标内置 Electron，并拒绝目标 bundle 下所有其他进程。生产 CLI 再检查主 IDE 与相关受管 agy 进程，未知状态拒绝继续。使用已准入活跃代，已有前端缓存满足当前 profile，走原代复用分支。
- 生产 CLI 生成并严格验签完整临时 app。core 在第一次 app 或版本绑定备份写入前验证 5 份候选的唯一 marker、JS 语法和实际 manifest 目标以及原件和当前摘要。版本绑定备份由事务保护。受管 journal 负责应用、签名和备份失败时的恢复，活跃指针最后提交。现有全局规则审计历史重叠与五个 HTTP 虚拟样本缺口另有交接，本次只验证新增区间及 HTTP profile 完整性。

## 真实安装后复核

- 主控通过目标 IDE 正常退出后，用目标内置 Electron 执行生产安装。独立核对 `live-install.log`、`install-result.json`、`idempotent-result.json`、`install-before.json`、`install-after.json` 和 `install-proof.json`。首次 `ok=true, changed=true`，第二次 `ok=true, changed=false`。安装后 `check` 确认精确 IDE commit 及完整 marker，5 个原生模块匹配数与干净样本相同。
- 真实安装后通过严格签名验证，14 项 current/original 可验证，203 个受保护对象及 8 项 generation 文件保持。前后 `check` 中的完整活动代记录和安装／幂等操作返回的 manifest 均与 preflight 相同。既有 `product.json` 校验键集和其他字段保持，实机候选与当前文件逐字节一致。
- 独立对比 `runtime-proof-t38.json` 和实装记录，实际启动的 1 个受管 1.5.9 后端由目标 IDE 派生，运行件与缓存摘要相符。后端持有的 1 个 loopback 监听返回与授权摘要相同的 `/main.js` 官方原文。本次 IDE 日志各有 1 次 `decision_redirect` 和 `served_200`，没有拒绝、原文回退、超时或 503 事件。交付依据为活动代缓存摘要与加载器日志。本次取证没有截获 GUI 的响应体。
- 最终只读完整性复核 `final-proof.json` 除阶段名外与安装后证明完全相同，`final-before.json` 的完整 `check` 结果与 `install-after.json` 相同。
- 用户完成系统验证后，`resume-identity-proof.json` 记录完整 `check` 与解锁前相同，14 个当前文件摘要继续通过。对照 `runtime-proof-resume.json`，受管后端可执行路径、目标 IDE 祖先、该后端监听所返回的 loopback 原文摘要及活动代的运行件与缓存摘要均与实装证据一致。当前 IDE 日志累计 `decision_redirect` 和 `served_200` 各 2 次，仍无拒绝、回退原文、超时或 503 事件。

## 真实 UI 与未验项

- UI 执行者记录 editorGroupAntigravityWelcome 的 AX Help 由 `Show All Recent Folders ⌃R` 变为 `显示所有最近使用的文件夹 ⌃R`。点击后打开包含 24 个结果的最近列表，无结果被打开。详见 [Mac 真实 UI 与 AX 验收](../../work/20261115-T38-mac-ui.md)。
- 用户在本机完成 Safe Storage 验证后，目标窗口和 AX 恢复。HTTP 设置中的通用、外观、通知、模型、浏览器以及所见布局和权限文案显示中文。完成只读导航后恢复空编辑器欢迎页，第一处中文 AX Help 与 `⌃R` 再次可见。
- workbench 原生通知中心能打开且显示“无新通知”。空态未暴露目标 live region，ARIA 名称仍为实机未验。gettingStarted 页显示五个最近文件夹，未出现“显示所有”入口，第二处 Help 未触发。当前账号保持登录，signedOut 未触发。三者均已有干净样本候选证据，实机覆盖以实际可触达状态为准。
