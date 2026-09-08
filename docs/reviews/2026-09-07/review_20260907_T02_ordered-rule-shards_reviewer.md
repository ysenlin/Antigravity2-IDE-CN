# T02 有序规则分片：独立审查

> 审查人：Terra 独立 reviewer
> 阶段：冻结候选复核完成
> 结论：通过（离线规则、候选与运行时包链路）

## 范围

- 审查从聚合规则迁移为 19 个模块内有序分片和唯一 `translations/rules/index.json` 的实现：`rules_loader.js`、`patch_core.js`、默认规则审计、PowerShell 运行时打包，以及 Node/Python/临时样本回归。
- 核对 4 个模块、3,638 条规则的组合顺序、旧聚合移除、审计定位、运行时包自包含及不完整输入的写入前失败边界。
- 对照独立快照 `C:/Users/sl-ya/AppData/Local/Temp/ag-rule-shards-baseline-kgf4D8/review-snapshot-hashes.json`。审查时 89 个快照文件中只有任务与工作记录两份收口文档变更；运行时、规则、测试和打包实现与冻结快照一致。
- 未修改产品、测试、样本、备份或运行时包；未执行真实 IDE 安装、启动/UI 验收、进程操作、提交、推送、签名或发布。

## 审查结果

未发现 P0、P1、P2 或 P3 问题。

### 唯一规则源、顺序与替换语义

- `rules_loader.js` 固定四模块集合，按 `index.json` 的数组顺序逐片拼接，并对聚合后的每个模块执行既有二元字符串、空 source 与同模块重复 source 校验。`locations` 与拼接结果一一对齐，保留分片路径和一基片内序号。
- 运行时 `patch_core.js` 仅经 `loadRuleSet(packageDir).rules` 取得规则；原 `rules[name] || []` 静默空模块路径已移除。默认审计同样调用 loader，并把 location 回报到实际分片。`--rules <自定义聚合 JSON>` 仍只是显式审计输入，不构成生产回退。
- 读取冻结解压包的 loader 得到规则数 `1126 / 1192 / 1318 / 2`、20 个索引及分片文件引用，以及同数的 locations；包内不存在 `translations/patch_rules.json`。在 `C:\Windows` 独立工作目录，以包内 `patch_core.js` 和只读 2.5.5 干净样本运行 `buildCandidates`，四模块均为 `matched == total`、`missing == 0`。
- 定向回归确认最长 source 优先且单次替换不级联，未改动 `replaceExact` 的实现语义。主控保存的迁移证明还显示基线聚合对象与索引重组对象逐项逐序相等，11 个候选文件 SHA-256 保持相同；这仅是本次迁移等价证据，不是对后续规则内容的永久冻结。

### Fail-closed 与写入前边界

- loader 拒绝缺模块、缺失或空分片、JSON/二元 pair 异常、空 source、同模块重复 source、重复或越界分片路径、未声明 JSON 文件、大小写路径别名和旧聚合/新分片混放。跨模块变体保持允许，符合任务边界。
- `buildCandidates` 完成只读安装状态检查后、在生成候选、创建备份或进入写入事务前加载规则；因此规则加载异常由候选生成阶段返回失败。定向测试对缺模块、空片、非法 pair、空 source、路径越界和大小写重复断言没有备份或安装文件变更。
- PowerShell 打包从同一索引列出文件，拒绝旧聚合、未声明规则文件、路径越界和不合法索引；分片与其从 `SourceRoot` 到目标的每级祖先均禁止 reparse point。无管理员 junction 负例已随打包测试通过，因此此前“模块 junction 指向规则根外”反证缺口已关闭。

### 运行时包与测试夹具

- 打包测试验证 ZIP 仅有明确运行时白名单：核心、loader、索引、全部声明分片、平台包装脚本和扩展 i18n，不含旧聚合；解压后 loader 生成的规则对象与源码相同。冻结最终 ZIP SHA-256 为 `f11341530dae7ada1aef921fde097bdf7ad038e2e0799d68dab4cc47b46ff723`，本次复核重新计算一致。
- 临时样本集成测试每次重新打包并解压，使用解压包自身的 `patch_core.js`，在独立 CWD 调用候选构建；随后只在唯一临时安装副本验证语法、首次安装、幂等和精确回滚。夹具复制版本绑定干净样本所需 bundle、`product.json` 与受翻译扩展 manifest，不以旧聚合或源码工作目录作为运行时规则来源。

## 独立证据

| 命令或检查 | 结果 | 证据层级 |
| --- | --- | --- |
| 快照 89 文件 SHA-256 与当前实现逐项比较 | 仅 `docs/tasks/...T02...md`、`docs/work/ordered-rule-shards-20260907.md` 为快照后的文档收口；实现/测试/规则未漂移 | 冻结一致性 |
| 读取冻结 `runtime-T02-extracted/rules_loader.js` | `1126 / 1192 / 1318 / 2`；20 个规则文件引用；locations 数量逐模块相同；无 legacy aggregate | 运行时包静态 |
| `node --test --test-name-pattern="indexed rule loader|applyPatch rejects malformed|longest source|release package" tests/test_patch_core.js` | 5 passed，0 failed，0 skipped | Node 定向正负/打包 |
| `ANTIGRAVITY_SAMPLE_DIR=<2.5.5 干净备份> node --test tests/test_live_sample_integration.js` | 1 passed，0 failed，0 skipped；临时副本完成解压运行时、候选、语法、幂等与精确回滚 | 干净样本临时链路 |
| 冻结解压包核心在 `C:\Windows` CWD 对干净样本执行只读 `buildCandidates` | 四模块 `1126/1192/1318/2` 均全匹配，零 missing | 包内运行时与真实样本 |
| 冻结最终 ZIP SHA-256 | 与 `f11341530dae7ada1aef921fde097bdf7ad038e2e0799d68dab4cc47b46ff723` 一致 | 产物完整性 |
| 已检查的冻结最终记录：`npm-test-final.log`、`node-after-package-fix.log`、`final-audit.json` | 标准 `npm test` 为 Node 39/39、Python 24/24，零 skip；返修后 Node 39/39；默认审计 3,638 条 zero=0，且主控逐条确认 location 指向对应 pair | 完整离线回归与审计记录 |
| `git diff --check` 与治理记录 | 主控最终记录为 20 条路径治理检查通过、diff 检查通过；LF/CRLF 提示不构成 diff 错误 | 静态治理 |

完整 Python 回归耗时约 9 分钟，且打包返修后 Python 与规则数据未改动，故本审查未重复执行；其最终 `24/24` 结果以上述冻结记录为依据。Node 定向与临时样本验证由本审查独立执行。

## 未覆盖边界

- 本结论证明规则存储迁移、离线候选、运行时包和临时副本安装/回滚链路；不代替对真实 IDE 安装目录的写入、启动、交互 UI、签名或发布验收。
- 未扩大至规则文本覆盖率新增审计；本任务验证的是基线 3,638 条规则、顺序和候选输出在迁移后的等价性。

## 结论

有序索引和 19 个连续分片构成唯一规则真相源，运行时、默认审计、打包和测试均从该索引派生，旧聚合不存在生产回退。关键不完整输入在写入前 fail-closed，ZIP 可脱离源码目录运行自身核心，基线候选等价和完整离线回归均有冻结证据。独立审查结论为**通过（离线规则、候选与运行时包链路）**。
