# T15 独立审查：Hub 规则命中计数优化

## 结论

通过。未发现 P0–P3 实质问题；无阻塞项。用户要求是消除 809 条规则逐条统计源码的开销并保留校验，本次实现满足该有界要求。结论限于静态、离线测试与官方源码样本链路，不代表真实 IDE 启动改善或真实安装验收。

## 范围与独立性

- 原始需求、T15 任务、实际 diff、相关完整代码和自检证据均已读取。审查范围仅为 `hub_loader.js` 的 translate（22 行新增、3 行删除）及 `tests/test_hub_loader.js` 的 3 个新增用例（64 行）。T14 的规则、package 与其他测试改动保留，不纳入本次变更评价。
- scene_id=`code_moderate`；实际独立执行实例为 `sol_medium`（gpt-6.1-sol / medium）。选择理由：有界字面量计数算法，主要风险可由重叠语义差分及现有身份/缓存回归直接检验。审查方法独立选择为调用链静态核对、关键测试、旧实现差分与完整 HTTP 样本交付；没有递归派出。
- 使用 code-review-checklist、implementation-verification、git-workflow。仓库无 `.codegraph/`，通过文本调用链核对 `patch_core.js` 的函数序列化注入及 validate 的调用与缓存键。
- 审查快照 SHA-256：`hub_loader.js` 为 `1cc5cb15735325bf2aa7614431690427cbcc119e1ae3b28ab3446660e7fab516`；测试文件为 `39a41760a5798179a24ee7fba3861abbc169950f1a8eb041c049db0b091b82e0`。

## 关键判断

1. 自动计数只做一次原始源码前瞻遍历。每个起点取最长匹配，再纳入它的全部规则前缀，故同起点短规则不会因长规则遮蔽而漏计；零宽前瞻也保留长匹配内部与交叉起点。
2. 各规则独立维护 nextEnd，只接受不早于自身上次结束位置的命中，与 String.split 的逐规则非重叠语义一致。非 Unicode 正则按 UTF-16 位置推进，与字符串字面量计数边界相容。
3. 替换仍使用最长优先的单次 replace，不重新扫描译文；每条规则的 expected/consumed 比较仍会拒绝原始命中未被实际消费的遮蔽、内部与交叉重叠。
4. 显式 expectedCounts 不进入自动计数；安全整数、正数、长度和消费数校验仍保留。owner/binary/source/IDE 校验、缓存键与静态交付再校验没有改动，也没有新规则源或模块闭包依赖。

## 实际独立验证

| 检查 | 实际结果 |
| --- | --- |
| `node --test tests/test_hub_loader.js` | 退出 0；32 collected、31 passed、0 failed、1 skipped（macOS owner 专属探针）。覆盖源/owner/binary/IDE 漂移、缓存再校验、显式计数、嵌入、自重叠、遮蔽、交叉、特殊字符及扫描预算。 |
| 显式样本路径下 `node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js` | 退出 0；1 collected、1 passed、0 failed、0 skipped。完整 812 条通过 loader 重定向与静态 HTTP 交付、消费检查、完整经典脚本解析及既有内容契约。owner/binary 使用测试适配器，不属于真实进程身份验收。 |
| 新旧算法随机差分（外部 stdin 脚本） | seed=20261104；5,000 个配置分别比较计数数组及最终输出/拒绝结果，共 10,000 次比较全等。输入包含重复字符、随机子串、Unicode、换行和正则特殊字符。计数分支以返回 expected 数组的测试提取函数检查，不替代公开入口测试。 |
| 配置负向及显式计数差分 | 17 组结果相同：空规则、重复、过短、空译文、相同源/目标、缺失源，以及 null、长度错误、零、负数、非整数、NaN、Infinity、字符串、不匹配与合法 expectedCounts。 |
| 官方原始源码的 809/812 规则新旧对比 | 两组 Buffer 逐字节相同，完整候选均经 vm.Script 解析。809 条：11,187,923 字节，SHA-256 `69bd6d7e5a31cb3ae9ffa7a86d781d107eed2ea6835ff051e11b9a89485f96f1`；812 条：11,188,885 字节，SHA-256 `59b8064add23039e479b9f9f6abf67f6fffea5fd419184e900a9e22493165070`。 |
| `git diff --check -- hub_loader.js tests/test_hub_loader.js` | 退出 0，无输出。前后工作区状态已核对，未改实现或其他任务文件。 |

差分基线来自主控保存的 baseline-hub-loader.js，独立确认与 HEAD 对应文件在 CRLF/LF 归一化后完全相同。辅助审查脚本曾分别因跨 vm realm 数组的严格原型比较、基线 CRLF/LF 比较失败；改用序列化比较及换行归一化后重跑通过，均为审查脚本问题，无产品代码修改。

另外读取主控 `ag260-T15-d06b6e72ef6d4a5e8b07f446c95b883e` 中 benchmark.cjs/json 与最终 npm 日志：计时仅包围 translate，新旧各 3 次、交替运行、固定源码与规则、候选哈希断言一致，方法支持“本机离线翻译开销下降”的限定结论。主控完整离线记录为 Node 140 collected / 139 passed / 0 failed / 1 macOS skipped、Python 33 passed；这是主控证据，未冒充本次独立重跑。

## 测试缺口与授权边界

未独立重复整个 npm test 或三轮性能采样；定向安全回归、完整样本交付和新旧差分已覆盖本次改动。随机差分不能穷尽所有字符串，但上述起点/前缀/逐规则非重叠逻辑核对补充了其边界。

未安装、回滚、操作用户 Tools/真实 IDE、退出进程、提交、推送或发布；未测真实 IDE 首次启动/UI 耗时。macOS 真机 owner 探针仍缺证据。
