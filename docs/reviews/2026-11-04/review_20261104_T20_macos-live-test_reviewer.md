# T20 macOS 本地实测独立审查

- 审查对象：`9699171a131590110fdac914f029e7c107b6f187`，T20 任务及当前实测证据；未修改产品实现。
- 状态：`review_blocked`，真实安装与 UI 不予放行。
- 范围：生产 CLI 外部程序事务门禁、macOS 官方签名校验、Hub 身份兼容约束；审查者仅写本报告，未写真实安装、配置或外部程序。
- 主控证据目录：`/tmp/ag260-T20-mac-zZxGX3`。目录可能被系统清理，以下保留足够复现摘要；原始应用副本、备份及用户路径清单不入仓库。

## P1 - codesign 官方身份校验将 requirement 当作文件名

- 文件：`external_agy_transaction.js:61`。
- 事实：`signature(target, true)` 执行 `codesign --verify --strict --verbose=2 -R MAC_REQUIREMENT target`，requirement 未加 inline 标记 `=`。独立只读运行同组参数，退出 1，输出 `No such file or directory` / `invalid requirement specification`。同一原件、同一约束改传 `"=" + MAC_REQUIREMENT`，退出 0，输出 `explicit requirement satisfied`；对受支持旧原件及用户选定新版均成立。
- 最小复现：在 Node 中用 `spawnSync('/usr/bin/codesign', ['--verify','--strict','--verbose=2','-R',requirement,target])`，再仅将 requirement 参数改为 `'=' + requirement` 做反证；不要通过 shell 拆分表达式。
- 违反契约：合法、固定身份匹配的 macOS 官方 agy 应能通过严格发布者校验，再进行候选与恢复验证。
- 同类影响面：首次准备事务的原件校验、已是原件的恢复分支，以及 `validManifest` 中的官方备份校验，均共用该函数。`patch_cli.js:337` 在 IDE 核心事务之前调用 prepare，因此单一受支持原件也会使整个生产安装/恢复拒绝运行。
- 风险：是生产集成中断，当前保持失败关闭；未观察到因该问题越过门禁或损坏真实安装。
- 测试缺口：`tests/test_title_prompt_patch.js:50` 的 macOS child-process mock 对 verify 默认成功；`:379` 只断言含 `--strict` 与 `-R`，不验证参数语义，不能保护该错误。
- 修复边界：保留严格签名、Google 发布者和固定字节身份约束；正确表达 inline requirement，不能删除 `-R` 或仅接受 codesign 基础签名通过。
- 验收方式：增加能够拒绝错误 requirement 形式的最小回归；在 macOS 真实 `/usr/bin/codesign` 对受支持官方原件验证成功，对不满足约束的签名验证拒绝；再完整验证生产 CLI 临时副本安装、幂等与恢复。本任务未修改实现，尚未达成。

## 当前目标与门禁结论

- 双默认 agy 的拒绝有效：`external_agy_transaction.js:148` 在创建阶段目录和持久写入之前返回 `target-ambiguous`。用户选定路径不能自动改变生产 API 的发现行为；不得移动或删除另一份程序来绕过。
- 选定新版 SHA-512 为 `7b5736881569eab5cf51fb68a55b7f3319e31e0e916eea0c0f7fa4f956e74cd627ac9ae8ffd6c28bcfef91c4b0f4bbdc8daa5413553696d283cc3b4f7cad3e34`。独立读取二进制核对，未在 `patch_core.js` 的 darwin 固定身份集中；prompt 结构可识别及官方签名通过均不能替代固定身份。当前拒绝属于支持边界，未将其作为安全门禁缺陷。
- `hub_loader.js:15-18` 优先选择 `.gemini/bin/agy`；`:411-412` 强制 binary SHA-512，`:427-428` 强制 HTTP source SHA-256。`ide-runtime-path.json` 中生产扩展 `Ub()` 同样直接构造 `.gemini/bin/agy`，最近两个窗口日志后次启动版本为 1.5.0；核查时无目标进程，属于历史启动与当前文件联合证据，不是当前 PID 观测。
- `selected-frontend.json` 显示从选定 1.5.0 的 Mach-O 嵌入 ZIP 提取 main.js：11,463,990 bytes，SHA-256 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`，区别于固定 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。这确认嵌入前端已经变化，尚非实际 HTTP 响应证据；即使修好 codesign，仍不得自动接受新版身份或声称当前 Hub 兼容。旧 1.4.12 嵌入源匹配固定 hash，仅可用于其对应离线样本。
- 主控 `cli-results.json` 与三个 CLI 日志显示：双目标、单选新版、单受支持旧版分别失败于歧义、固定身份、签名门禁，均退出 1 且前后 hash 不变。证据来自隔离应用/profile 的生产 CLI，不能称为真实安装通过；生产入口在这些失败路径没有写目标。

## P2 - macOS 默认临时路径使事务 fixture 提前失败

- 独立运行 `node --test tests/test_title_prompt_patch.js`：23 tests，6 pass，16 fail，1 skip。当前 `os.tmpdir()` 位于 `/var/folders/...`；`noLinks` 拒绝其 `/var` 符号链接祖先，fixture 尚未到目标断言即失败。
- 仅设置 `TMPDIR=/private/tmp` 复跑同一文件：23 tests，22 pass，0 fail，1 skip。保留生产 noLinks 契约即可；未来 fixture 应使用物理临时根。这项测试便携性问题不意味着可放宽真实事务链接限制，也不能用修正环境后的 mock 通过替代真实签名验证。

## 验证证据与边界

最终完整测试仍失败，不能标作全量通过。`npm-test-complete-sample.log` 中 Node 为 142 tests / 127 pass / 0 fail / 15 skip；随后 Python 33 tests 有 1 failure：`test_all_rules_are_unique_exact_252_sources`。独立静态复核发现 `self.raw` 使用 `read_bytes().decode()`，没有 Python 通用换行转换；失败来自 LF 的 macOS 原始样本与含 CRLF 的规则直接 `assertIn` 比较，未复用生产 `patch_core.js:404-412` 的换行规范化。审查者只读比较该模块：原始字面匹配缺 5 条，按生产 LF 规范化后缺 0 条，且实际生产候选全命中。因此分类为 P2 测试契约的跨平台差异，尚无该失败导致生产漏译的证据；未修复测试，也不把这一分类转换成标准命令通过。

| 项目 | 当前证据 | 结论 |
| --- | --- | --- |
| 官方 requirement 语义 | 审查者直接调用系统 codesign，原形式 exit 1、inline 形式 exit 0 | 独立确认 P1 |
| 外部程序固定身份 | 审查者只读 SHA-512 与源码白名单比较 | 新版不受支持 |
| 事务定向测试 | 审查者默认环境失败；物理 TMPDIR 22 pass / 0 fail / 1 skip | mock/静态层，不代表实机事务 |
| 临时五模块候选 | 主控 candidates.json：2067/2067、2141/2141、2236/2236、2/2、20/20 | 安装内规则命中，不包含 Hub HTTP 覆盖 |
| 完整离线测试 | 首轮 142 / 108 pass / 18 fail / 16 skip；物理 TMPDIR 第二轮 142 / 124 pass / 2 fail / 16 skip；补齐旧版匹配嵌入源后 Node 142 / 127 pass / 0 fail / 15 skip，Python 33 tests / 1 failure | 最终 npm test exit 1，P2 换行断言差异如上；不隐去前两轮失败 |
| 显式 JSONC / HTTP 分支 | 主控 explicit-http-jsonc.log：65 tests / 65 pass / 0 fail / 0 skip | 生产分支样本测试通过，不是当前新版实时 HTTP/UI |
| 治理 | 主控 governance.log：20 个关键路径检查通过 | 文档治理层 |
| 真实 CLI 失败门禁 | 主控隔离 profile/app，三项 exit 1 且 unchanged | 负向链路有效 |
| 核心安装/签名/幂等/恢复 | 主控 core-results.json、core-rehearsal.log：安装 changed=true，幂等 changed=false，恢复 changed=true；13 项应用文件 exact restore，三个阶段系统 strict deep 验签通过，826 条 Hub 规则嵌入一致 | 隔离核心事务通过；不包含外部 agy、活动语言包、完整 CLI、HTTP/UI |
| 真实目标保持 | 主控 real-final-unchanged.json：14 项原安装/活动语言包全部 unchanged，选定 agy unchanged；主控末次真实应用 strict deep 签名通过 | 原目标保持；未进行真实部署 |
| 真实安装、真实 UI、Git 发布 | 未执行 | 无相应通过结论 |

## 结论

存在 1 项独立确认的 P1，真实安装与 UI 阶段阻塞。当前失败门禁有效；隔离核心事务与系统签名、幂等、恢复证据成立，但完整标准测试仍因 P2 换行断言失败，且当前 1.5.0 的二进制与嵌入前端均区别于固定身份。不得将这些结果表述为 macOS 完整生产 CLI 安装成功。修复、扩大版本支持与真实写入均由主控在相应授权内另行处理。本次未执行真实安装、真实 UI 或 Git 提交/推送/发布；本报告不承担 L3 最终验收。
