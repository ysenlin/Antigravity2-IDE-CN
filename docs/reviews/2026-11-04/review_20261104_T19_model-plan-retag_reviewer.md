# T19 升级说明追加与标签同步独立审查

## 结论

review_passed，无 P0–P3 实质问题。新增显示消费者、回归真实性、文档边界和干净源码归档均通过增量复核。可交主控执行已授权的 dev 本地提交、2.6.0 注释标签迁移及原子推送；本报告不声称这些 Git 写入已完成。

本批只验证离线候选，尚未实装。Windows 已安装版本仍对应 T16 / e09504f；macOS 真机、逐项真实 UI 和整窗性能未重新验证。

## 范围与方法

- 已读取 T19 原始任务、实际 staged diff、相关官方源码、生产规则和完整新增测试链。遵循已读 code-review-checklist、releasing-antigravity-localization、implementation-verification 与 git-workflow，不重复已通过的 T15/T16 审查或真实安装。
- 复用固定 sol_medium（gpt-6.1-sol / medium），scene_id=code_moderate：同批交付的一个显示消费者与两项测试扩展，范围有界，不涉及新复杂算法。独立方法分别选择为生产/调用链差分、官方原组件/候选执行、异常输入反证、归档内容与实际日志核对；没有递归派出。
- 待提交基准 tree=`15b73c4d523d9513e3f49244dc2abdce066dd47a`，6 项暂存文件；当时 `git diff --cached <tree> --name-only` 无输出，`git diff --cached --check` 通过。
- 本地 HEAD 和标签 peeled 均为 `e09504fe99b673f7996c0f50056a7a8097fd3a23`，旧注释标签对象为 `97aa20a96cc25121db64af9e6b9229552d69ed9c`，只读核对与任务一致。远端引用由主控写前复核，本实例未联网或执行 Git 写入。

## 生产与测试判断

唯一生产差异位于 `agy_hub_web/02-account-models-notifications.json` 的现有 after：`description:m` 变为 `description:_agZhHubUsageLabel(m)`。source、规则数量、原有“您的套餐：”、rightElement 和其余条件不变，helper 本身未改，没有第二映射源。

独立检查固定官方 source：xtb 读取 `c?.userTier?.upgradeSubscriptionText||""` 到 m，再传给 kQ；kQ 仅在 description truthy 时将其放入显示 span。因此新增调用确实触达 Models & Usage 的显示叶子，不修改 userTier 原对象或链接。既有完整句 Map 支持该提示，未知完整字符串原样返回。

新增 modelPage 测试执行实际官方 xtb 完整 provider，使用原始/候选脚本及冻结 userTier，而非只调用 helper。4 种描述 × 2 种 URI 的 8 组检查覆盖已知句、未知尾句、自定义、空串；检查旧描述与新显示值、套餐原值、右侧链接/按钮和 userTier 不变，另覆盖未知用户。useEffect 与网络依赖被隔离，测试不执行实际后台请求。

删除插件生产规则原已存在，本次只扩展 Gvb→ES 的完整消费者验证：既有 builtin/可用性分支均覆盖实际按钮的 aria-label、关联 tooltip、onClick 引用和隐藏条件，并比较原/候选的回调记录、name/path/description/disabled/toggleChecked；未把“规则声明存在”当成组件按钮已正确显示。

## 实际独立验证

| 检查 | 结果 |
| --- | --- |
| 在独立中文及空格路径源码归档运行 `node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js`，显式官方样本 | 退出 0：1 collected / 1 passed / 0 failed / 0 skipped。该入口实际调用新增 model-group 和 customization-actions contract，完整 826 条消费通过，候选完整解析，CSRF 与既有契约保持。 |
| HTTP 候选 | 11,189,073 字节，SHA-256 `1a5171e3e70787c4dcfbaf89fb863c62893a3ab3c2342617f78483ffcb191016`，与任务一致。owner/binary 使用测试适配器，属于完整源码样本交付，不是真实 UI/服务身份验收。 |
| 额外 25 组 provider 边界反证 | 已知句加换行/未知尾/前空白/路径前缀、对象/null/undefined，与 3 种有/无 URI 组合；另无用户/无 userTier 等 4 种状态。原/候选未知描述、rightElement 相同，冻结原字段保持，全部通过。 |
| 归档与树完整性 | 基准树全部 199 个跟踪文件存在；54 个生产文件与当前 root 逐字节相同，相对 T16 冻结源仅预期 02 分片改变。fixture 无 CR，T18 的 LF 保护保持。 |
| 范围/隐私 | 6 项 staged 内容与允许范围一致，未见用户运行资料/安装备份或生成包；个人路径/用户名、私钥头及常见长 API-key 模式扫描 0 命中，人工范围审阅未见凭据。模式扫描不是穷尽秘密检测保证。 |

README/CHANGELOG明确指出本次升级说明追加尚未实装，将此前 Windows 实装与本批离线候选区分；保留 macOS、原生静态重叠、整窗性能和 UI 限制，没有以 826 条数值宣称覆盖率。已有原生静态审计 206/265/229 诊断按历史证据保留，不解释为本批 Hub 缺失。

## 主控完整归档门禁

本实例直接读取 archive-npm-test.log 与 archive-governance.log：Node 142 collected / 141 passed / 0 failed / 1 skipped（macOS owner），Python 33 passed / OK；治理 20 个关键路径、层级路由及污染检查通过。主控工具确认完整 npm 与治理整体退出码均为 0。未重复或冒充本实例运行全套。

## Git 交付与剩余边界

本轮用户明确补充“记得推送上去”，授权目标为 dev 和 2.6.0；不包含 main、其他历史标签或 Release 页面。最终仅任务/本报告收口加入树后，主控应确认其余所有 blob 与已验基准树不变，记录最终 commit/tree；新注释标签 peeled 必须等于该提交。推送前重新读取旧分支/标签引用，dev 正常快进，tag 使用旧对象 lease，并以 atomic 同步，遇到并发变化即停止。

上述写入及最终本地/远端引用核对由主控后续执行。本实例只写本报告，不进行 Git 写入、外发、真实安装、IDE/Tools/进程或 UI 操作；没有重做 T16、运行态 HTTP 捕获或性能测量。
