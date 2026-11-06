# T28 macOS 1.5.1 与诊断组合候选独立审查

## 结论

**通过组合候选审查，可交主控执行已获用户授权的 macOS 1.5.1 实装；无 P0/P1 阻塞项，无需记录的 P2/P3 发现。** 写入前仍须由主控正常退出精确目标 IDE，并通过生产进程及事务门禁；此结论不代表真实切换或真实 UI 已完成。L3 最终验收由主控负责。

本 reviewer 仅新增本报告，未修改产品、测试、真实 IDE、active、共享槽、用户配置或备份，未关闭/启动进程，未联网更新、提交、推送、打标签或发布。

## 范围与字节绑定

- 依据 T28 当前任务、根目录与 docs 规则，以及 code-review-checklist、implementation-verification、releasing-antigravity-localization、git-workflow；审查基线 `HEAD=5cc50995172ec9a38938915e0dea1ced0f61091a`。
- 组合源码为证据根内 `combined-151-source-5ataf5be/`；清单 `combined-151-source-manifest.json` 的文件 SHA-256 为 `f8031ecba8baeb7728449ca8879e912f2bdef371cf7d2141985c302ec493b615`。
- reviewer 独立核对清单全部 259 个文件：哈希全部一致，无缺失、无额外文件。与 `source-snapshot-final.json` 中 1.5.1 的 26 文件，以及 `source-snapshot-diagnostics.json` 中诊断的 4 文件逐一比较，全部相同。
- 既有 [1.5.1 二审](review_20261106_T28_agy151_reviewer.md)和 [诊断二审](review_20261106_T28_hub-diagnostics_reviewer.md)因此可按原证据层级复用；未重复逐条词典审查或重跑完整测试。
- `managed_agy.js`、`managed_runtime.js`、`managed_windows.js`、`patch_cli.js`、`title_prompt_patch.js` 与 HEAD 逐字节相同。仓库没有 `.codegraph/`，使用定向源码和调用链检查，未建立索引。

组合交集关键文件 SHA-256：

| 文件 | SHA-256 |
|---|---|
| `hub_loader.js` | `7759b8a03aadddf0426cd196517936fc4443f2c175a25eb7fdeba0693caa655b` |
| `patch_core.js` | `7d1f3f350e350cfa1e8b85c1d20752ebea3a1f67b5617d01307b769ae9d1cdb4` |
| `managed_agy_profiles.js` | `4d530500d0e1c180e433e6b110b5f7e885be3b568f960f2298c76b45cb3b6dc0` |
| `rules_loader.js` | `10cd78a9a323b7c4d03461554fd2408f3c4e96e2998759dbb44c5cef45e97d57` |
| `patch_cli.js` | `7eabcb267d782df43180689bbcc6599a375f515d42232a42999e304b578e6afe` |

## 问题

无 P0-P3 发现。

## 交集契约复核

| 契约 | 复核结论 |
|---|---|
| 新版本、前端与诊断组合 | 新 macOS raw profile 只对应 `agy_hub_web_151`；原文、规则、缓存三摘要与前次二审一致。诊断仍由主入口原生最终允许分支传入可选 reporter，未依赖后端版本或另设词典源。 |
| 旧代保留 | reviewer 用独立 Node/VM 对比 HEAD 导出：旧 9 个受管 profile 按 ID 完整保持，旧 6 个 frontend tuple 完整保持；仅新增一个 macOS 1.5.1 profile 和一个前端 tuple。未改写旧规则。 |
| tuple 身份 | reviewer 从组合源码加载索引规则，核对 17 分片、835 条规则及规则 JSON SHA-256，并与新 raw/frontend profile 的 source/module/rules/cache 四字段严格比较，全部一致。未据规则计数推导 UI 覆盖率。 |
| 显式更新 | `patch_cli.js:568` 起的选择分支将显式 `managedSource` 交给固定官方原件准入，不使用 PATH；有显式原件时不下载、不从共享槽选择版本。`prepareGeneration` 保持双摘要、固定签名、精确规则、缓存及完整语法门禁。 |
| 显式回退 | `rollback-managed` 先 `verifyGeneration`，校验旧 profile、binding、原件/运行件/缓存及签名；候选相同路径先校验 current/core manifest，才以事务切换 active。没有就地重写旧代。 |
| 版本绑定备份 | 候选从原备份重建，`validateExistingManifest` 核验版本/commit、目标与文件集、原始备份和当前字节。`coreBackupPlan` 复用并核验原始备份；事务保留旧 manifest before-image，app/core manifest/签名文件集通过后才提交 active。 |
| 失败与恢复 | 未知原件在切换前拒绝；发布与 active 提交前持续核对停止状态和准备期身份。恢复先检查全写集，第三方变化仍拒绝覆盖。 |

## 实际验证与证据层级

reviewer 独立执行的验证均为只读静态检查，退出码 0：

- Python 清单/文件集与两份快照核对：259/259、26/26、4/4 相同；关键未改文件与 `git show HEAD:<file>` 相同。
- Node/VM profile/tuple 不变量检查：`legacyProfilesRetained=9`、`legacyFrontendsRetained=6`、`newMacProfiles=1`、`rules=835`、`shards=17`、`tupleIdentityBound=true`。这是静态身份检查，不是新增产品测试。

以下为 reviewer 只读核对主控实际脚本及输出，未由 reviewer 重跑：

| 证据 | 实际结果与边界 |
|---|---|
| `combined-151-cli-validation.log` | 2 tests / 2 passed / 0 failed / 0 skipped，69,735.777959 ms；实际 bundled Electron 的临时 app 安装、幂等、精确恢复与物理 ASAR/JSONC。对应完整冻结组合源码，不是真实安装。 |
| `mac151-upgrade-probe.cjs`、`mac151-upgrade-validation.log`、`mac151-upgrade-proof.json` | 主控报告进程退出码 0；proof 与日志一致，Electron 39.2.3，六阶段全部完成：旧诊断源码/9-profile 安装 1.5.0 → 显式更新 1.5.1 → 未知原件拒绝且 active/main 不变 → 回退 1.5.0 且旧 active 字节相同 → 再更新同一 1.5.1 generation 并幂等 → revert 后全 app inventory 与严格签名恢复。旧代四文件及所有 core 原始备份保持。 |

升级补验使用唯一临时目录中的 app/home/backups，进程适配器只服务于未启动的隔离 app，清理范围限于该临时目录。没有并发另一套完整 app 复制测试。proof SHA-256 为 `ccab689a14c41aa83a047c0366094035b084530808abdb78eb044cab988f722f`，脚本 SHA-256 为 `78366d4ce4af05585821e2876c997ca2e3e6b5fa9bf91033e23efa788947e945`。

## 真实实装计划复核

只读复核了 `mac151-live.cjs`，最终脚本 SHA-256 为 `35474d6151a03e394e6d3f9a5cfeef89bc5b4f0d404ae084c4be77c098f1398f`：

- 安装目标固定为本机精确 app；写入前检查全部冻结源码、14 条 current/original 记录、严格 app 签名、原 active 与旧代四文件，使用生产真实进程查询，无假停止状态覆盖。
- 更新使用已核验的显式 1.5.1 官方原件，后续生产门禁保持；旧代、原始备份、用户两处 argv 存在性/字节和 active-language-pack 字节均有前后断言。
- `localeDirs=[]` 禁用语言配置写入。既有安装链会处理派生语言包缓存，不能将此选项描述成“完全没有缓存处理”；脚本已分别记录用户配置和语言包字节保持。
- reviewer 已核对先前只读 preflight 为 IDE 2.6.0、active 1.5.0、14 条记录与严格签名通过；主控将于退出后重查停止状态。若停止状态、版本/commit、备份、候选或字节绑定不明，应由生产门禁拒绝写入。

## 未验项与剩余风险

- 报告形成时，真实 1.5.1 更新、重开后的运行路径/监听归属、阶段日志、设置/账户/模型菜单 UI 尚未执行；由主控继续并分别记录，不能用本报告替代这些结果。
- 之前英文回退没有在诊断重开后重现，阶段根因仍未知；1.5.1 组合适配通过不等于该故障根因已修复。
- Windows 原生 Authenticode、NTFS、安装/回退、运行态和 GUI 仍未在 Windows 环境验证，留待用户切换环境；macOS 证据不替代 Windows 结论。
- 未运行全量测试、真实应用 revert 或 Git 发布。既有受影响合约组的两项 macOS CLI fixture 基线失败仍按前次二审边界保留，本次没有把该组改称全绿。
