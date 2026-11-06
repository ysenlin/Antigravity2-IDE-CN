# T29 macOS 官方身份动态准入独立安全审查

## 结论与范围

**通过独立代码审查，未发现可归因于 T29 的 P0/P1 阻塞项；未新增 P2/P3 具体问题。** 放行范围仅为冻结候选的源码、定向测试和隔离临时 app 链路，仍由主控 architect 完成 L3 最终验收。本报告不授权真实 IDE 安装、共享槽写入或 Git 发布。

- 审查对象：`managed_agy.js`、`managed_runtime.js`、`patch_cli.js`、`tests/test_managed_agy.js`、`tests/test_managed_runtime.js`。
- 差异基线：T29 证据目录的 `baseline-source/`；已读取五份 `coder-baseline-*.diff`。T28 既有未提交改动、835 条规则及诊断不在本轮重审范围。
- 冻结源：`source-6f7zafnb/`；259 文件的 `source-manifest.json` SHA-256 为 `09d0050b7f4343d59a450871cad68bf46c612fb80ad82fb97aa2834cada40b0f`。独立核对清单及五文件摘要均与 coder 最终记录一致；主控 `final-boundary-proof.json` 再次确认五文件与工作区一致。
- 按根规则、`docs/AGENTS.md`、reviewer 角色、code-review-checklist、implementation-verification、git-workflow 和 T29 任务契约审查。仓库没有 `.codegraph/`，使用直接调用链分析。
- reviewer 仅新增本报告，未改产品或测试，未复制 app、控制真实进程、修改真实安装/active/代/备份/用户配置或执行提交推送。

## 高风险契约复核

| 契约 | 代码与证据 | 判断 |
|---|---|---|
| 官方产品来源 | `officialManifestURL` 固定清单；`macProductAsset` 绑定 darwin/arm64、版本前缀和固定 Google Storage 桶及 `darwin-arm/cli_mac_arm64.tar.gz`；拒绝非 HTTPS、外站、用户信息、查询、fragment 和错误产品路径；下载使用 `redirect:'error'` | 满足 |
| archive/raw 分离 | `extractMacProduct` 在解压前验证所有给定 archive 摘要；归档限制 128 MiB、raw 限制 512 MiB、解压总量另容纳 10,240 bytes tar 元数据；raw 独立生成 SHA-256/SHA-512 身份 | 满足 |
| 唯一普通 tar 入口 | 内存解析只接受精确 `antigravity` 名称、普通类型、合法 octal/校验和、空链接/前缀字段、足够零尾部与零 padding；不把归档路径传入文件系统 | 满足 |
| 原生身份与本地未知 raw | 官方归档 raw 写入唯一私有临时目录并通过既有 Google Developer ID strict codesign 策略；本地未知 raw 必须逐字节等于该 raw，且准入和准备期间再次核对源字节；签名本身不能授权本地任意 Google 程序 | 满足 |
| 内嵌 tuple 与跨进程恢复 | WeakMap admission token、WeakSet admitted profile、计算型 profile ID 约束新 tuple；CLI 丢弃调用参数携带的 trust/profile，从一致的 main/ext 声明恢复，并验证版本绑定 core manifest、当前字节摘要、路径/owner/mode/硬链接约束和读取后字节一致；generation manifest 只能选择已有 profile | 满足 |
| 前端精确原文 | 未知前端仅允许 `rules=[]`、`rulesModule/rulesSha256=null`、`cacheSha256=sourceSha256`；缓存需完整解析，运行端再绑定原件、运行件和缓存摘要；已知哈希才复用既有规则 | 满足 |
| 默认与显式更新 | 默认 install 在 active 健康时继续选择 active；仅显式更新进行新官方准入，准备代与提交 active 分开；原件与旧 profile/tuple 不就地改写 | 满足 |
| 旧配置与提示 | 旧 Mac config 无 `officialManifestURL` 时保持 policy 2；新 config 使用固定官方 URL 和 policy 3，旧 catalog hint 失效；新发现用 `available_unverified`/`verification:not_performed`，不宣称已支持 | 满足 |
| GUI 冷热与 Windows 回归 | 运行 factory 无 child_process、codesign、编译或资产下载；更新提示只读清单。Windows ID 前缀结果保持原值，官方来源/签名分支及 policy 3 语义未弱化 | 静态与定向测试满足；Windows 原生链路未在本机运行 |

特别检查了最接近信任来源的三处边界：归档摘要不能替代 raw 摘要；归档选择的 raw 不能被本地同签名程序替代；已安装配置不能借用另一次读取的 core manifest 摘要授权不同的解析字节。上述边界均有拒绝路径和定向回归。

## 当前验证

### reviewer 独立执行

| 命令/动作 | 执行对象 | 实际结果 |
|---|---|---|
| `node --test tests/test_managed_agy.js tests/test_managed_runtime.js` | 冻结源；未传真实 app/样本环境变量 | exit 0；91 tests / 56 pass / 0 fail / 35 skip / 0 cancelled / 0 todo；5404 ms |
| `node --check managed_agy.js`、`node --check managed_runtime.js`、`node --check patch_cli.js` | 与冻结摘要相同的工作区文件 | 均 exit 0 |
| `git diff --check -- managed_agy.js managed_runtime.js patch_cli.js tests/test_managed_agy.js tests/test_managed_runtime.js` | T29 五文件 | exit 0 |
| 唯一临时文件中的合成 tar 与 URL 反证；只在内存加载冻结生产函数并临时追加测试导出 | `macProductAsset` / `extractMacProduct` 实际实现 | 24 断言通过：正常唯一入口，以及空名、symlink、`./` 路径、prefix、短尾部、非零隐藏尾部、非零 padding、错误校验和；嵌套错误平台/架构、无效摘要、外站/错版本路径/查询/用户信息等均拒绝。无原生签名结论 |
| `/usr/bin/codesign --verify --strict --verbose=2 -R '=anchor apple generic and certificate leaf[subject.O] = "Google LLC" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' <官方152 raw>` | 已保存的真实 1.5.2 官方 raw；只读 | exit 0；磁盘有效、designated requirement 与显式 requirement 均满足 |
| 流式重新计算真实归档 SHA-512、raw SHA-256；前端 SHA-256 和 `new vm.Script(...)`；查询静态 profile/前端目录 | 官方 1.5.2 样本与冻结源 | 摘要与保存清单/证据相等；前端解析通过；静态目录确实没有 1.5.2 profile 或该前端哈希 |

辅助反证脚本初跑的 checksum 变体误写了原值，导致断言期望错误；明确切换 checksum 的末位字节后 24 项通过，产品代码未改变。标准测试没有失败或重试。

### 主控执行、reviewer 核查的独立层级证据

- `native-152-admission-proof.json`：真实官方 1.5.2 archive/raw、Google codesign、生产 `prepareGeneration`、可选标题候选及可信 tuple roundtrip。
- `native-cli-probe.cjs`、`native-cli.log`、`native-cli-proof.json`：已读脚本及最终 exit 0 结果，八阶段为固定 1.5.1 离线安装、默认 install 面对 1.5.2 shared/source 不切换且零 fetch、显式官方 1.5.2 动态更新、fresh 实际临时 app Electron 恢复 tuple 并 HTTP 200 精确交付原文、离线回退 1.5.1、fresh CLI 离线回退已准入 1.5.2 且零 fetch、再次 1.5.1 幂等且两代/原始备份/shared 不变、完整 app inventory 回滚及严格签名恢复。未知前端为 `original`，未加静态 1.5.2 profile。
- 实际前端哈希 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`，11,784,948 bytes。fresh Electron 交付验证中的 owner 是 synthetic probe，属于生产 runtime/HTTP 链路证据，**不是 GUI 或真实 owner 探测验收**。
- `live-legacy-readonly-check.json`：冻结 CLI 只读接受当前 T28 旧 Mac 嵌入配置，其无 `officialManifestURL`、10 个 profile，active 仍为 1.5.1；不是 T29 真实部署。
- `adjacent-contracts.log`：主控冻结源命令为 38 tests / 26 pass / 0 fail / 12 skip，覆盖真实 main seam 与完整 ESM 候选；Windows 平台及未给定前端样本明确跳过。
- 主控 `final-boundary-proof.json`：起始记录的 40 个真实安装/active/代/备份/语言配置对象保持不变，active 仍为 1.5.1；治理检查与 diff 检查通过。reviewer 没有重复写入式验证。

## 剩余风险与未执行项

- macOS 真实安装写入和真实 GUI 观察不在授权范围，未执行；本报告不把临时 app Electron/HTTP 成功提升为真实 GUI 通过。
- 35 个标准定向测试 skip 包括未显式提供的真实 app/原件样本场景与 Windows 原生安全场景；本轮对 macOS 关键准入/回退链路用主控真实样本隔离证据补足，Windows 原生 DACL/Authenticode/零 PowerShell 路径仍只复用既有证据并静态检查未弱化。
- 未来官方版本通过产品身份准入，不保证其 IDE API、启动参数或资源结构兼容；此限制不构成将未验证版本标成已支持的理由。
- 未重跑 T28 词典全量审计、全量测试或 Git 发布门禁；输入未变的健康范围复用既有证据。

## 审查发现

P0：无。P1：无。P2/P3：本轮无新增具体发现。上述缺口按证据层级保留，由 architect 在当前授权范围内最终验收。
