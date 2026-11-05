# T25 模型提示与前端修订独立审查

## 当前结论

本轮增量代码审查通过，已确认的 P1 现已关闭，没有剩余已确认 P0/P1。返修结论依据独立静态核对与现有作者复测日志；遵照用户停止追加测试的要求，本次收口没有独立重跑或新增测试，也未扩审健康范围。

完整归档 `npm test` 未通过：修复前 tree 的正确 UTF-8 归档为 274 collected / 245 pass / 4 fail / 25 skipped；失败与剩余边界保留于下文，不再重跑全量。最终修复内容绑定与 Git 操作验收由主控负责。本报告不代表 T25 真实安装/UI 验收；用户接受的当前实装仍为 T24，本轮未写入真实 IDE。

## 审查对象与方法

- 场景：`T25-review / code_complex / reuse / gpt-6.1-sol / xhigh / independent_context`。难点为同一 source 的历史精确 rules/cache 授权、可信旧 static/dynamic backend 离线刷新、运行件/旧代保持及回退；与 T23 原信任根、准备期并发边界直接衔接，选档与当前任务匹配。
- 基线：`dev / b6c066a09da8fd475d125180264d8635f7a05985`。不可变暂存 tree：`912bb45b704cac7cdbbfb638c45b1db7585ed98a`。
- 独立核验 31 项暂存路径与 `staged-scope.json` 精确一致；backend 三个冻结文件的 SHA-256 与 `ownership-freeze.json` 一致。读取 T25 任务、根/翻译/测试/文档规则及 reviewer、code-review-checklist、implementation-verification、git-workflow、releasing 和 release-gates；无 CodeGraph，未递归委派。
- 上述 tree/31 项核验对应修复前候选。最终返修静态核对的 `managed_agy.js` SHA-256 为 `3e6e247e3f7278c15832d8e28ab8d0fa9eb971a5a9ae9f02b06555fe3ca2fca6`，与 `runtime-reuse/ownership-freeze.json` 相同；profiles 与 manager 测试文件同该冻结记录一致。CLI SHA-256 为 `7847397c64e23cbecaa169394fc1c6dbaa3a4a7d3805df51eb0690b3033ef075`。
- 主要审查 T23 v2 之后的 `managed_agy_profiles.js`、`managed_agy.js`、`patch_cli.js`、五个规则 after 值及相应测试；不重审已验健康范围。
- 独审诊断目录：`%TEMP%/ag-t25-review-20261105`。全部检查用 cmd、Node 与原生工具；未用 PowerShell，未操作 UI、真实 IDE/备份/managed/shared、真实进程、提交、标签、上传或下载。仓库只写本报告。

## P1：前端刷新重新选择标题状态，合法原版运行件被改变（已修复关闭）

- 文件/链路：`patch_cli.js::runManagedInstallation` 的 `refreshFrontend → active 旁 original.bin → findOfficialSource → prepareGeneration`；`managed_agy.js::prepareGeneration` 默认重新尝试 `createTitlePromptCandidate`。
- 违反契约：显式普通安装可以只刷新当前已准入 backend 的前端修订，原件、运行件和共享槽不变；`title.status=not_applied`、runtime 等于官方原件本身是受支持且可校验的合法状态。
- 最小独立复现：在正确 UTF-8 解包的暂存源码中运行现有 `explicit install refreshes only an admitted frontend revision and retains the old generation for rollback` 生产 CLI 回归，仅将旧 generation 输入变为同一旧 profile 已允许的官方原版运行字节，并将 title 设为合法 `not_applied`。旧原件、前端缓存及 profile 保持；测试自行按临时 IDE 绑定重算 generation ID，旧代验证与激活成功。样本从作者保留的临时真实 1.4.12 generation 复制，未触碰真实受管槽。
- 事实：普通 install 成功后，测试在“runtime unchanged”断言失败；旧 runtime SHA-512 为官方 `6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082`，新 runtime 为标题修改版 `77d0f76880ac46533722b2d806795877a9259e12d378abf5386cbed30acac4c9f919639f43706ee68c7e459cf83ea08eb801d6ce56e98e85985ba797e1510fe9`。
- 实际命令：`node <独审诊断目录>/run-tests.js unmodified-runtime`；tests 1 / pass 0 / fail 1 / skipped 0，退出 1，约 273 秒。证据：`unmodified-runtime.log`、`unmodified-runtime-exit.json`；断言位置为候选 `tests/test_managed_windows_cli.js:224`。
- 反证：作者原始已应用标题的 CLI 刷新测试 1/1 通过；独审历史 dynamic 与旧原文模式兼容 4/4 通过。问题并非新缓存或旧代普遍无法校验，而是刷新从原件重新决定 runtime/title，遗漏了“保持当前合法运行件”的契约。
- 同类影响面：Windows 静态与动态旧代的合法原版运行件；同一 CLI 刷新分支也用于 macOS。已应用标题的旧代若重做转换/签名退化为原件，同样不应被当作前端-only 切换。Windows 原版运行件变化已经实际复现，macOS 同类属于源码路径推断，未冒充实机证据。
- 最小修复边界：从明确指定的旧 generation 重新验证完整绑定与原件/运行件身份，并保留其已验证 runtime 字节与 title 状态；新 profile 必须匹配同 backend 的官方摘要、真实 source、版本/平台/架构和已授权 runtime hash。不能用 caller 自报文件或该内部参数授权另一 backend。新代写入后仍应按原门禁校验，旧代不就地改写；不只针对本例补 `title=false`。
- 验收：合法 applied/not_applied 两种旧代都能只刷新缓存，原件/runtime SHA 与旧四文件完全不变；跨 backend、未知代或绑定/内容变化拒绝，旧 active 保持；新代可激活，重复安装幂等，旧代可回退。包含可信动态原件和未知前端后来获得源码授权的分支。
- 返修独立静态核对：CLI 仅在 `refreshFrontend` 时传入旧 active 的 `reuseRuntimeGenerationID`，其他准备路径显式传 `undefined`。manager 先用原 `verifyGeneration` 校验同 root/绑定的旧代，再读受管原件/runtime，复核原件双摘要、版本、真实 source、旧 manifest runtime hash 与当前 profile 授权集；只有全部相符才复用。
- 新代复制旧 runtime 字节及完整 title 对象，跳过重新标题转换和 macOS 重签；随后仍走新代权限、内容及签名校验。已有目标 generation 的 title metadata 若与本次复用对象不同，最终比较拒绝，避免相同 generation ID 隐去 reason 等 metadata 冲突。旧代没有就地写入路径，内部参数不能凭自报文件扩大 backend 授权。
- 已有作者复测（非本次独立执行）：`runtime-reuse/final-reuse-tests.log` 为 2/2，覆盖 applied/not_applied 字节与 title 保持；`core-four-pass.log` 为 4/4，相关断言包含跨 backend、内容漂移、无效 ID、当前 runtime 授权集不足和目标 title metadata 冲突的拒绝。
- 已有主控生产 CLI 复测：`cli-runtime-reuse-final.log` / `cli-runtime-reuse-final-exit.json` 为 tests 3 / pass 3 / fail 0 / skipped 0、退出 0，约 364.6 秒（父 test 与 applied/not_applied 两子项）。静态核对测试断言确认两种状态均检查原件/runtime SHA 与完整 title 保持、前端新修订、重复无变化、旧代回退和 shared 不变。真实旧 generation 只复制到临时目标，not_applied 为合法原版状态 fixture。
- 关闭依据：代码已从“重新决定 runtime/title”改为“复用重新验证的当前 runtime/title”，覆盖本例完整契约；现有复测覆盖原反例及相邻授权边界。按用户要求，不再补充测试或重跑独立反例。

## 已核对的新契约

- 五个 JSON 分片只有现有 after 值增加 Opus/Sonnet 两个完整 November 18 句；独立比较全部模块的 before 数组和规则数均未变化，没有替换日期、型号、未知尾句或 raw metadata 的宽规则。前三个 legacy profiles 的顺序与字段结构与 T23 v2 精确相同。
- `FRONTEND_PROFILES` 当前修订优先、历史组合保留；静态 profile 由固定原件/签名/runtime pin 与源码授权前端组合派生新 ID。历史 dynamic translated tuple 仅接受完整 source/module/rules/cache 精确匹配；旧 original 模式仍要求 null rules 且 source==cache。
- 可信旧原件刷新由 `sourceProfile` 匹配已准入 raw 后按源码当前 map 派生，未经准备的 profile 不能直接注册；未知 raw 仍走固定官方产品清单/token/签名。新 revision 不回填 generation manifest 的自报授权。
- 普通 install 仅在 active cache 落后于当前 map 时读取该 active 旁的 `original.bin`；共享槽及传入的另一个 managedSource 不控制此刷新。T23 的准备期输入、锁后与 mutation guard 保持。

## 独立实际验证

| 验证 | 实际结果 | 证据层级 |
|---|---|---|
| 同一 `reviewed-source.tar` 独立严格 UTF-8 解包与 tree 比较 | 237/237 文件；4 个 raw blob 一致，233 个 CRLF 规范化后精确一致，0 mismatch；四个中文入口名正确 | 不可变源码归档 |
| `static-checks.js` | 全部 rule before/数量不变，五个 after 仅新增完整句；前三 legacy profiles 精确不变，backend 冻结 SHA 一致，暂存 31 项范围精确 | 静态/身份 |
| `run-tests.js badges` | tests 2 / pass 2 / fail 0 / skipped 0 | 规则实际 E0/L_ 形状消费，不是 UI |
| `actual-consumers.js` | 两个真实 HTTP 原文经生产编译完整消费并解析；实际原始 E0/L_ 显示英文，候选显示中文；未知型号/日期/尾句及 raw metadata 不变 | 真实源码样本 + 合成 render 上下文 |
| `run-tests.js compat` | tests 4 / pass 4 / fail 0 / skipped 0 | 历史 dynamic/offline/原文后来授权/合成 macOS catalog + 真实 NTFS |
| `run-tests.js unmodified-runtime` | tests 1 / pass 0 / fail 1 / skipped 0，复现上述 P1 | 生产 CLI + 临时真实官方原件/NTFS + 合法旧状态 fixture |
| `git diff --cached --check`、`git merge-base --is-ancestor main dev` | 均退出 0 | 本地 Git 只读检查 |

本表记录首次独审的实际执行，P1 失败为修复前证据。返修阶段只读取代码、冻结摘要与既有日志，没有执行以上命令、Git 或任何新测试；修复后的 2/2、4/4、3/3 均明确属于作者/主控复测。

真实 HTTP 候选摘要与源码映射一致：1.4.12 rules `8fb2e827e38179f8481ce2a15d101d082f779b9a7715c784edfd4e0b1af22d40`，cache `4466e569bf274a9444a30d1148265b275203e9ac7ed417d9a9464cc74b9c96f3`；1.5.0 rules `8138c99195b7576228637e9a8757969f81cf01016c4561184aa0bb62a9e1c3b4`，cache `df0d311df83c838ab1fc89f84dbe6333791c8e732810545f25b993446e5f6441`。规则数仍为 826/864，不能表述为全部 UI 覆盖率。

## 归档、审计与完整回归边界

初始 `发布 候选/source` 由原始 tar 解包后四个中文入口名乱码，正确中文路径不存在。独审确认原 tar UTF-8 header 名称正确，按同一 tar 自建正确解包目录并验证上述 237 文件；主控随后用标准 ZIP/Python UTF-8 解包重新运行完整 `utf8-archive-npm-test.log`。旧 tar 解包 runner 已退出 1，不作为验收，也不以正确 tar 文件名反推错误解包样本通过。

正确 UTF-8 归档全量最终记录为 tests 274 / pass 245 / fail 4 / skipped 25，约 1098 秒；它对应修复前 tree `912bb45...`，不能称为最终修复通过。四项失败为 journal、runtime、installed-config 的 cscript 探测调用失败/超时，以及旧外部标题签名/进程探针失败；主控归因为并发资源压力下的系统探测超时，日志中有明确 `cscript ETIMEDOUT` 和旧探针 30 秒边界。未出现针对本轮 runtime 复用修复的新行为断言反例，但不能仅凭超时归因将四项记为通过。

用户已要求停止追加全量。本次交付复用 T23 已通过的全量证据与 T25 受影响定向结果；最终修复未重新取得完整归档全量绿色，且该次 npm 的 Node 阶段失败，不能声称其随后 Python 全量已运行。先前原生真实样本 Python 34/34 另行保留。

`rules-audit-final-exit.json` 实际退出 1：out_main/jetski/workbench 既有子串重叠为 206/265/229；两个 Hub zero_matches=0、overlaps=0。独审核对所有 before 值不变，故此静态诊断不是新增规则造成，保持为可见基线；没有伪装审计绿色，也未扩修全部原生规则。

已读取作者证据：原生真实样本 Python 34/34；backend 定向 13/13，完整模块 tests 61 / pass 40 / fail 0 / skipped 21；真实 Windows 1.4.12/1.5.0 临时旧代→新修订→旧代，原件/runtime/旧四文件保持；已应用标题的生产 CLI 刷新 1/1 通过。这些不能替代本次独审发现的 not_applied 分支，亦不冒充未来 release 的真实准入或 macOS 实机签名。

## Git 与主控最终边界

只读核验：本地 dev 与 origin/dev 缓存引用均为 `b6c066a09da8fd475d125180264d8635f7a05985`，main 与 origin/main 缓存引用均为 `9699171a131590110fdac914f029e7c107b6f187`，main 是 dev 祖先。`2.6.0` 为 annotated tag，object `a5f075a1efdaefba2216c0935f202067b0594cb6`，peeled 为上述旧 main。缓存引用不是当前远端验证。

主控负责基于已关闭 P1、受影响定向证据与上述全量缺口作最终验收，并核对最终生产/测试 blob 与本次静态复核修复内容一致；修复前 tree 不能代替最终内容绑定，后续收口差异应限任务/报告 metadata。按既有授权保存旧注释 tag 与可恢复 Git bundle，重新核验实际本地/远端引用，再提交、main ff-only 到 dev、迁移 annotated `2.6.0`，atomic 推送 dev/main/tag，只有 tag 使用精确旧 object lease。最后核对远端 commit/tree/peeled 一致，其他历史标签保持；不创建 Release 页面、不强推分支。本 reviewer 未执行任何 Git 写入，返修阶段也未再调用 Git。

未重新实装、启动/结束真实进程或做 T25 UI；P1 已关闭，最终修复完整 npm 未重跑，Git 发布由主控完成。
