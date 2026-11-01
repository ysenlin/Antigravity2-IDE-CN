# T08 截图词条返修独立审查

## 结论

**本次冻结的显示规则与离线生成链审查通过，未发现 P0/P1 阻塞问题。** 不包含 Settings 加载故障修复、真实安装、真实 UI 或发布验收；这些边界见同日 Settings 加载调查。

场景 `code_moderate`，执行模型/档位 GPT-6.1 Sol / medium；选择理由为绑定已知实际源码的有界显示适配审查。独立审查方法：对照原始任务、旧 245 条快照、实际 11MB 原文、冻结规则与正式 factory 生成结果，运行定向测试及额外反例。未递归委派，未操作桌面或真实安装；仅编辑本报告。

## 审查对象与冻结指纹

- `translations/rules/agy_hub_web/*.json`，与临时 T08 `reviewed-source` 同路径旧快照比较；实际变动集中于 03、05、08。
- `translations/rules/index.json` 的 08 分片注册、`package.json` 的定向测试注册，以及 `tests/test_hub_followup.js`。
- 最终实际为 **323 条规则、324 次原文命中**，不是交接早期的 324/330；原文 11147908 字节，生成结果 11148658 字节。

| 文件 | SHA-256 |
|---|---|
| 08-screenshot-followup.json | `9b87728309d5d4dbc769bf64cd389449532c4c163da1f10179a26f27a96176bf` |
| 05-model-usage.json | `b78fa55cc2477c2db4474f009b99acc5b8730e468c2ddd0314397b9e5f2b7a93` |
| 07-worktree-labels.json | `b60eed176f809ec538dbbd833c2906ab13af755619ebf0da4630bde658534375` |
| test_hub_followup.js | `fa476f4549e4a1541d04d103fda1356aab492662487df9847d24a4caf388654f` |

## 实际检查

- `_agZhHubUsageLabel` 在原版无同名定义，候选只注入一次函数声明，处于实际 classic script 的外层作用域，可供此前及此后的渲染函数调用。非字符串直接返回同一对象；未知字符串原样返回。新增调用位于标签、描述、提示和配额显示，不替换业务字段本体。
- `hQ` 复用既有映射函数。新调用仅位于标题显示；屏幕枚举和 section 查找的原比较值保留。
- 档位只修改 `M4` 显示映射，保留 `low/medium/high/xhigh/max`、模型值及原解析正则；Local Checkout 术语变更保留 `sot/copy/environment` 类型分支。数字、时间插值、项目路径、路由、test ID、动作回调与模型 ID 未见改写。
- 固定文案替换保留业务条件和回调；动态每周恢复说明采用首尾锚定模板，仅转换已知句型并保留数字文本。额外后缀及未知内容不匹配。未发现 source 重叠；正式 factory 成功消费全部规则并产出可解析脚本，覆盖最短规则限制及实际集成入口。
- 索引有序声明 08 分片；npm 测试命令包含新测试。未引入平行规则源或依赖。

## 当前验证证据

设置 `ANTIGRAVITY_SAMPLE_DIR` 为 T08 干净样本，`ANTIGRAVITY_HUB_SAMPLE` 为原始 HTTP `main.js`，运行：

```text
node --test tests/test_hub_followup.js tests/test_hub_integration.js
```

最终冻结指纹下 **5 collected、5 passed、0 failed、0 skipped**。包括完整原文命中与无重叠重建、classic script 解析、实际主进程 handler 抽取及正式 `createHubLoader` HTTP 交付。二进制、owner adapter 为测试 fixture，不能称为真实进程所有权验证。

额外独立 VM 反例：13 个未知/非字符串输入（含模型名、路径、URL、ID、未知配额后缀、对象/数组/Symbol）保持原值及对象身份；带前导零的动态时间数字保持；五档原模型解析与中文显示映射前结果一致，自定义模型仍不进入原档位解析，共 6 个档位边界用例通过。此检查运行抽取的实际模型解析代码与候选 helper，不是整页 DOM 执行。

## 未执行项与剩余风险

完整 npm 回归由主控运行，本报告不引用尚未转交的结果。未运行真实安装或 GUI；截图可见性、渲染布局和中央 Settings 持续加载失败仍须主控在桌面可用后收口。显示规则离线通过不能解释或宣告加载故障已修复。

## 最终显示增量复核：删除项目/工作区

场景仍为 `code_moderate`，GPT-6.1 Sol / medium；复用理由是三个已知真实渲染 leaf 的有界显示适配，不涉及安全核心。独立审查方法为对照临时 `reviewed-source-v2` 的两份实际文件差异、核对原文命中及 VM 行为；无源码修改、GUI、进程或安装操作。

**本增量通过，未发现 P0/P1。** 对比 V2 实际新增两对规则：删除行 label 和按钮 children。`Project/Workspace` 使用显式全等三元映射；其他名词保留原值，不以普通对象查表，`__proto__`、`constructor` 不会落入原型属性。按钮 `disabled`、test ID、className、onClick 及其 `x(true)` 状态动作均保持。Type `/` 与 `plan` 的拆分显示规则已在 V2，本增量没有再次修改。

以显式原文 fixture 运行 `node --test tests/test_hub_followup.js`：**2 collected、2 passed、0 failed、0 skipped**；最终 **326 条规则、327 次命中**，候选 11148803 字节、classic script 解析成功。测试对 Project、Workspace、Unknown entity、`__proto__`、constructor 与两种 disabled 状态验证显示及回调；调用的是 VM 内状态 stub，没有实际删除项目。

本增量绑定指纹：08 分片 SHA-256 `e3c3472d1a8cbf5081d5c3be924b6fdbc366eb526e0f75ce5df4d63e8fcb1857`；测试 SHA-256 `1f91a9f0f7619bf52e6bd57c9bb85974982e9c82f7eed05b8d5287230dec00ec`。未重复完整 npm；安全核心与真实 UI/最终安装由主控分别收口，本增量结论不替代这些验收。

## V4 最终显示增量复核：设置按钮与会话入口

继续采用 `code_moderate` / GPT-6.1 Sol medium，理由为已知显示 leaf 的有限适配；独立方法为核对 V3 快照实际 diff、原始 HTTP 源码上下文、定向测试及额外完整渲染表达式 VM 反例。范围仅 08 分片与 followup 测试；无实现、进程、安装或 UI 操作。

**本增量通过，未发现 P0/P1。** 实际移除旧 tooltip 单独替换，追加完整设置按钮 text/tooltip、静态默认会话组标题、搜索占位符及两个 fastpick 显示节点，共净增 4 条。原版 `fX.Conversations` 为稳定对象；新显示仅在 `c/v === fX.Conversations` 时译为“会话”，不修改其 title、prefix、选项 value/key、test ID 或 onValueChange 查表行为。同名不同对象与其他用户标题保持原显示。设置按钮事件与回调不变。

显式原文 fixture 下 `node --test tests/test_hub_followup.js`：**2 collected、2 passed、0 failed、0 skipped**；最终 **330 条规则、331 次命中**，候选 11148842 字节，可作为 classic script 解析。额外独立运行完整 dropdown 渲染表达式，验证内置对象、同名不同对象、用户标题和全部 key/value/test ID；运行实际设置按钮表达式，验证 text/tooltip 外其他 props 及 onClick 事件/打开动作一致，均通过。

绑定 SHA-256：08 分片 `2a8d5adcf4514eb6ee1ff5e6fcc9b428440bb3301b574732a11181bd8158aa18`；测试 `f9da69846e51045f688dcd571b1c3c4bbde290f33aaf57b2e882c7d18077224b`。未重复完整 npm 或真实 UI；最终快照、安装与可见性仍由主控收口。
