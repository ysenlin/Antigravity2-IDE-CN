# T01 吸收本地化增量：独立审查

> 审查人：Terra 独立 reviewer
> 阶段：返修复核完成
> 结论：通过（离线样本与候选链路）

## 范围

- 初审覆盖 19 条新增 bundle 精确规则；返修后最终为 26 条：`out_main` 8 条、`jetski_main` 8 条、`workbench` 10 条。范围包括媒体错误、语义搜索、复制命令、代码块提及、打开差异、压缩状态、关闭窗口，以及状态组、跳过徽标和超时消息。
- 审查 `tests/test_patch_core.js` 的首批 6 条 Node 回归，以及 `tests/test_patch_regressions.py` 的新增样本回归。
- 对照 `docs/work/localization-candidates-20260907.json` 的 208 项与原始候选清单。两份清单逐 ID 一致：4 项已覆盖、182 项无干净样本字面量、15 项待精确 seam、6 项可能缺失、1 项不适用。
- 未审查或修改真实安装、备份、打包、Git 引用；未将 182 项版本差异或动态候选扩展为本轮产品范围。

## 独立证据

| 命令或检查 | 结果 | 证据层级 |
| --- | --- | --- |
| `git diff --check -- translations/patch_rules.json tests/test_patch_core.js tests/test_patch_regressions.py` | 退出码 0；仅有 Git 的 LF/CRLF 提示 | 静态 |
| 只读样本规则核验 | 初版 19 条及返修后 26 条新增 source 在各自 bundle 均精确命中 1 次，中文 target 在原始样本均为 0 次；除译文外上下文、条件、变量和回调保持相同 | 干净样本源码 |
| `node --check` 三个原始 bundle | 退出码 0 | 干净样本语法 |
| `node --test --test-name-pattern="media and semantic" tests/test_patch_core.js` | 1 passed，0 failed | Node 定向单元 |
| 以 `patch_core.js` 的最长精确字面量单次替换算法在只读样本内存生成候选 | 初审发现 `Copied!` 遮蔽问题；返修后四项 P1 的 source 均已消失、目标均出现，三个 ESM 候选可解析 | 候选逻辑复现 |

初审中主控报告的 Node 35 passed 和规则审计 3,631 条全命中均为返修前结果，未用于本次放行。最终验证及锁定哈希见“返修关闭验证”。

## 问题

### P1 - Copy Command 的成功状态仍显示英文（已关闭）

- 文件：`translations/patch_rules.json`，`tests/test_patch_regressions.py`
- 证据：三个新增规则把 `children:r/i?"Copied!":"Copy Command"` 替换成 `children:r/i?"Copied!":"复制命令"`。`patch_core.js` 按最长 source 一次性替换，替换后不会再次处理新 target 内的文本。只读样本候选中，该渲染路径仍为 `Copied!`；三个 bundle 的 `Copied!` 总数分别保持为 4、4、5。现有规则没有独立的 `Copied!` source，新增 Python 测试也把该英文保留在期望 target 中。
- 违反契约：同一可见渲染路径的静态文案应完整汉化，且规则不得依赖后续替换来处理自身 target。
- 同类影响面：`out_main`、`jetski_main`、`workbench` 三个规则均受影响。
- 风险：用户点击复制后会看到英文成功状态。
- 修复边界：三个完整精确 source 的 target 都必须在保持条件变量和 JSX 结构不变的前提下翻译成功状态；测试必须断言候选不含该路径的英文成功文案。
- 验收方式：在版本绑定样本上用实际 `patch_core` 候选逻辑核对三条 target，并运行受影响 Node/Python 回归和最终全量离线测试。

### P1 - Blocked 有明确状态组标签 seam 但未吸收（已关闭）

- 文件：`translations/patch_rules.json`
- 证据：三个 bundle 各有一个唯一的可见状态组对象：`id:"status-blocked",label:"Blocked",items:<变量>,icon:...`。该 label 不属于枚举或内部 ID，且候选清单将其列为“状态组标签与代码标识混合”。当前新增规则未覆盖它。
- 违反契约：有干净样本、唯一且可见的完整上下文时，不能因同词另有内部用途而延后适用文案。
- 同类影响面：三个主 bundle 的相同状态分组。
- 风险：任务状态栏仍直接显示英文 `Blocked`。
- 修复边界：为每个 bundle 加入包含 `id`、`label`、`items` 和图标上下文的精确规则，只改变 label 显示值。
- 验收方式：每条 source 在干净样本命中 1 次；候选仅改变 label，不改变 status ID、items 或图标；补充生产规则回归。

### P1 - Skipped 的可见徽标 seam 但未吸收（已关闭）

- 文件：`translations/patch_rules.json`
- 证据：三个 bundle 都有静态不可用徽标的 `children:"Skipped"` 渲染；相邻位置还存在将 `"Skipped"` 作为回调参数或枚举的内部用途。当前没有规则覆盖该可见 children，候选清单仅以混合用途标为“需动态 seam”。
- 违反契约：只要精确规则保留回调参数和状态键，混合用途不构成遗漏可见徽标的理由。
- 同类影响面：三个主 bundle 的同类徽标渲染。
- 风险：界面状态徽标保持英文；若采用裸词替换，又会破坏回调参数和枚举。
- 修复边界：使用包含样式与 `children` 的每 bundle 精确上下文，只翻译可见徽标；不得翻译 `onClick` 参数、`e.skipped`、结果字段或枚举值。
- 验收方式：源命中、中文 target 和相邻运行时值均需断言；构造或检查同一 bundle 的回调/枚举近似上下文不变。

### P1 - Task timed out. 有稳定的可见状态消息包装却被延后（已关闭）

- 文件：`translations/patch_rules.json`
- 证据：仅 `workbench` 的任务超时包装包含两处 `statusMessage:"Task timed out."`：即时超时与定时回调分支均写入 `_lastTaskState`。候选清单已经将带句点形式标为“实际可见候选”，但没有规则。两处文字位于一个稳定包装内，可用一条长 source 同时匹配并保留任务状态、时间计算和回调。
- 违反契约：已确认的可见状态信息需要精确 seam，不应仅因状态由运行时传播而保留英文。
- 同类影响面：同一工作台任务状态的即时和延时超时分支。
- 风险：超时任务向用户暴露英文状态；分别使用裸字符串规则会造成多命中和状态逻辑风险。
- 修复边界：以覆盖两个分支的完整包装精确替换，只翻译两处状态消息，保留 `status:"cancelled"`、时间、任务对象和回调。
- 验收方式：完整 source 在干净样本命中 1 次，候选中两处状态消息均为中文，且字符串周边的状态与回调片段不变。

## 返修关闭验证

- 四项 P1 均已复核关闭。三条 Copy Command 规则同时改为“已复制！”和“复制命令”；其条件变量保持不变，候选中不存在该渲染路径的英文成功状态。
- `Blocked` 的三个完整状态组规则只改 `label`；`Skipped` 的三个完整徽标规则只改 `children`，相邻回调参数、`skipped` 字段和枚举值仍为英文内部值。
- `workbench` 的一条长超时规则覆盖即时和定时回调两个分支；候选含两处 `statusMessage:"任务已超时。"`，不含原英文，仍保留 `status:"cancelled"` 和计时回调。
- 26 条新增规则的实际干净样本命中为 8 / 8 / 10；以 `patch_core` 同一最长精确匹配语义生成的内存候选通过 ESM 解析。
- 最终锁定文件 SHA-256：`translations/patch_rules.json` 为 `011c123ba5fc302272fbd705915e48ba58f1a019a24cb5324187db27da2d6e5d`，`tests/test_patch_core.js` 为 `0df1967ea872a4084ffe5079e328b0e7a2e6225ce88d02042035796ce0dbde27`，`tests/test_patch_regressions.py` 为 `65d31da426706cad519d0dd386dd02595c2619a9a145a64d2eb0df43f2a58fd8`。
- 主控在上述最终代码运行 `npm test`：Node 35 passed、0 failed、0 skipped；Python 23 tests，`OK`，耗时 653.933 秒。干净样本的临时副本候选、幂等与回滚生命周期包含在 Node 测试中并通过。
- 最终规则审计为 3,638 条 source 全命中、零未命中；多命中计数为 208 / 249 / 290 / 0。`npm run governance:check` 检查 20 个路径通过，任务范围 `git diff --check` 退出码 0，仅有 Git 的 LF/CRLF 提示。

## 测试缺口

- Node 定向测试仍专注首批 6 条；Python 已从生产 JSON 读取全部新增规则，并覆盖 Copy 成功状态、Blocked、Skipped 和超时两个分支。首个返修后定向运行曾因测试断言误将 workbench 的内部读取变量写为 `o` 而退出 1；该旧输出已废弃，修正为样本实际的 `n` 后纳入最终 23 项 Python 回归并通过。
- Python 的 `apply_rules()` 仍是测试辅助实现；本审查另以与 `patch_core` 相同的最长精确匹配语义生成内存候选，最终 Node 临时副本生命周期测试也已通过。
- 未执行真实 IDE 安装、启动或 UI 验收；未执行签名、打包发布、提交或推送。

## 结论

初审发现的四项 P1 已在锁定候选上关闭，最终规则、回归、规则审计、治理检查和临时副本生命周期均通过，结论为**通过（离线样本与候选链路）**。本报告不构成真实安装、真实 UI、签名或发布验收。
