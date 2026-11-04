# T15 - 优化 Hub 规则命中计数

> 角色：coder
> 负责人：Hub loader
> 需要技能：task-writing、implementation-verification、git-workflow、ponytail；独立审查使用 code-review-checklist、agents-route、native-delegation
> 状态：review_passed
> 风险等级：L2（补丁核心计数实现，校验契约不变）
> 审查策略：关键验证后由新上下文 reviewer 独立审查；不涉及真实安装或发布

## 目标

消除首次翻译时按规则逐条扫描完整源码的开销，保持原有计数、替换、缓存和身份校验结果。

## 背景

关联调查：`docs/bugs/bug_20261104_01_hub-initial-load-delay.md`。实装 809 条规则的逐条 split 计数可独立复现 CPU 开销；仓库已有 T14 工作区变更，当前规则为 812 条，均须保留。用户授权本地优化并明确要求保留现有校验，不含日常安装、进程操作、提交或发布。

## 允许修改

- `hub_loader.js`：仅 translate 的命中计数实现。
- `tests/test_hub_loader.js`：计数语义及扫描开销回归。
- 本任务、对应独立审查报告、原调查报告的后续结果链接。

## 禁止修改

- 翻译规则及其他已有改动；不增加依赖、计数资产或第二规则源。
- owner/binary/source/IDE 身份校验、缓存条件、HTTP 路由、安全门禁及安装事务。
- 真实安装、用户配置、Tools、运行中 IDE、发布与 Git refs。

## 实现清单

1. [x] 固化逐条全源码扫描的失败回归，覆盖重复、遮蔽、交叉重叠、自重叠和正则特殊字符。
2. [x] 以共享字面量匹配完成计数，保留按规则非重叠计数与全部消费检查。
3. [x] 定向测试、完整离线测试、原始 HTTP 样本及临时候选验证；对 809/812 条规则做等输出前后计时。
4. [x] 自检后独立审查，记录范围、结果与真实启动证据缺口。

## 验收标准

- 不再为每条规则扫描一次完整 source；计数扫描次数不随规则数增长。
- 自动计数与原先 String.split 的逐规则非重叠语义一致，包括同起点短前缀、内部包含、跨规则交叉与同一规则自重叠。
- 缺失、重复、非法规则或非法/不匹配 expectedCounts 仍拒绝；最长优先替换不级联，所有规则消费数仍必须一致。
- IDE/owner/binary/source 与缓存再校验既有测试通过；函数仍可独立序列化嵌入 out/main.js。
- 同一官方源码、相同 809/812 规则的新旧输出 SHA-256 相同，完整 JavaScript 可解析；实测计数/翻译 CPU 开销下降，不将其称为整窗启动收益。

## 验证命令

```powershell
node --test tests/test_hub_loader.js
$env:ANTIGRAVITY_SAMPLE_DIR = '<显式干净样本目录>'
$env:ANTIGRAVITY_HUB_SAMPLE = Join-Path $env:ANTIGRAVITY_SAMPLE_DIR 'agy_hub_web/main.js'
$env:ANTIGRAVITY_JSONC_INSTALL_DIR = '<含 node_modules/jsonc-parser 的完整 IDE 隔离副本 resources/app>'
$env:AGY_TITLE_SAMPLE = '<固定版本官方原始 agy 二进制，只读输入>'
npm test
git diff --check
```

## 验证契约

- 执行目录：仓库根；样本必须匹配当前 IDE/source 身份，不复制认证或会话资料。
- 不修改运行态数据。标准测试仅创建独立临时 fixture/候选并校验恢复；性能辅助脚本只读样本，在临时目录保存结果。
- 成功判据：关键测试通过、真实样本候选等输出、CPU/时间测量可追溯；未验的真实启动不得升级为已改善。
- 关键验证失败时保留未完成状态，先查根因；连续两轮返修不收敛则重查契约，不放宽门禁。

## 收口要求

- 实现与关键验证完成后申请独立 reviewer；P0/P1 阻塞，P2/P3 快速修复或记录。
- 独立报告：`docs/reviews/2026-11-04/review_20261104_T15_hub-counting-performance_reviewer.md`。
- 不安装、不退出 Tools、不提交；证据限于离线/样本/临时候选。

## 风险

独立审查通过，无 P0–P3 实质问题。独立验证：loader 32 collected / 31 passed / 1 macOS skipped、完整 HTTP 样本 1/1、5,000 配置共 10,000 次计数/结果差分、17 组负向及显式计数配置、新旧 809/812 候选逐字节等输出及完整解析。报告：[T15 reviewer](../../reviews/2026-11-04/review_20261104_T15_hub-counting-performance_reviewer.md)。未独立重跑完整 npm 或性能三轮采样，未验证真实 IDE 启动改善。

仅用替换回调的消费数替代原始命中数会漏报遮蔽或交叉重叠；零长度匹配还需保持每条规则自身的非重叠计数。必须分别测试。

## 调度与证据

主控负责实现和性能采样。独立审查派出：task_id=T15-counting-review，scene_id=code_moderate，agent_type=sol_medium（gpt-6.1-sol / medium），new，fork_turns=none，independent_context；理由为有界的字面量计数算法与可直接执行的回归，重点核对重叠语义及校验等价，不需要提升到复杂系统审查档。审查者独占对应 reviewer 报告；如有核心问题交回主控，不并行修改实现。

宿主返回代理 `/root/hub_counting_review`，模型/effort 依据宿主固定角色映射，未额外回传独立运行时型号元数据。

## 实现与自检证据

- 修改仅在 translate 内：使用相同最长优先字面量模式的零宽前瞻扫描原始起点，计入该起点所有短前缀；按每条规则的 nextEnd 保持 split 的非重叠计数。最后仍执行原有最长优先单次替换和 expected/consumed 比较。未增加预计算资产或修改身份校验。
- 失败复现：128 条规则的扫描预算用例在旧实现观察到 129 次完整源码扫描，3 个定向用例中 1 失败、2 通过。修改后计数与替换合计不超过两次完整扫描。
- `node --test tests/test_hub_loader.js`：32 collected、31 passed、0 failed、1 skipped（macOS 专属 owner 探针）；嵌入、缓存再校验、源/owner/binary 漂移和重叠回归均通过。
- 性能辅助脚本与 JSON 位于系统临时目录 `ag260-T15-d06b6e72ef6d4a5e8b07f446c95b883e`。对修改前保存的工厂和当前工厂，各组交替运行 3 次，计时只包含 translate；样本 SHA-256 为 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`，11,147,908 字节。

| 规则集 | 墙钟中位数：修改前 → 后 | CPU 中位数：修改前 → 后 | 候选 SHA-256（前后相同） |
| --- | --- | --- | --- |
| 实装 809 条快照 | 1136.016 → 543.734 ms | 1110 → 547 ms | `69bd6d7e5a31cb3ae9ffa7a86d781d107eed2ea6835ff051e11b9a89485f96f1` |
| 工作区 812 条 | 1182.356 → 546.264 ms | 1171 → 563 ms | `59b8064add23039e479b9f9f6abf67f6fffea5fd419184e900a9e22493165070` |

两组所有候选均校验哈希并经 vm.Script 解析。上述约一半的降幅仅是源码翻译的本机离线证据，不包含 I/O、owner、后端更新、完整 IDE 启动或真实 UI。

首轮 npm test 因 JSONC 输入误用了不含 node_modules/jsonc-parser 的精简样本而失败：Node 140 collected、137 passed、1 failed、2 skipped，Python 因前段退出未执行。未改产品或放宽断言；仅修正运行库路径后，JSONC 定向用例 1/1 通过，完整测试重跑通过。最后一轮另提供官方签名二进制，只在测试私有副本验证外部事务，不写原件。

- 最后 `npm test` 退出码 0：Node 140 collected、139 passed、0 failed、1 skipped（macOS 专属 owner）；Python 33 passed。包含干净样本安装/幂等/语法/精确恢复、Windows 原件签名副本恢复、原请求安全 seam 和完整 HTTP 候选验证。
- 生产 HTTP 候选：812 条、11,188,885 字节，SHA-256 `59b8064add23039e479b9f9f6abf67f6fffea5fd419184e900a9e22493165070`；与优化前一致。
- `git diff --check` 通过。申请审查时实现文件 SHA-256：hub_loader.js=`1cc5cb15735325bf2aa7614431690427cbcc119e1ae3b28ab3446660e7fab516`，tests/test_hub_loader.js=`39a41760a5798179a24ee7fba3861abbc169950f1a8eb041c049db0b091b82e0`。
- 当前任务清单：hub_loader.js、tests/test_hub_loader.js、本 T15 任务、原调查报告的后续链接与 T15 独立报告。工作区其余 T14/既有变更未纳入本次修改。
- 完整测试后再次核对日常安装：13 个目标文件与 IDE 主程序哈希均与调查基线一致；未安装候选，未暂存、提交或修改 Tools。
