# T12 Hub 显示修复独立审查

## 范围与证据边界

- 角色：独立 reviewer；模型/档位：GPT-6.1 Sol medium。场景为 L2 Hub 组件显示与行为审查，采用真实官方组件、T10 基线差量和生产 HTTP 候选复核，不递归委派。
- 对照 T12 任务、主控提供的十三图目标、实际规则/契约文件。T10 基线通过只读解析已安装 `out/main.js` 内嵌的 739 条 Hub config 取得；未改动或启动真实安装。
- 范围为 Hub 04/05/08/09/10/11/12/13 分片、四个新增组件契约、slash 契约和 integration 接线。同树 T10 以前修改不列为 T12 新增。
- 官方干净样本：`%TEMP%/hub-1102-45c54fb1/agy_hub_web/main.js`。证据属于固定官方样本、临时 HTTP 候选和提取组件行为；真实窗口与像素级截图验收不在本次审查范围。

## 问题与复核

未发现产品 P0/P1。初审发现的同类遗漏为 q5 文档空状态、u3 工具卡插件徽标与插件菜单复制路径；已反馈主控并纳入返修，最终候选及新增分支契约均通过。新增反馈契约先因 legal 段落结束句点、后因提取组件缺少 `_agZhHubUsageLabel` 上下文失败；属于测试截取/依赖问题，已在最终冻结版本修正并重跑通过，首败保留如下。

## 已检查契约

| 目标 | 实际组件与反证 |
|---|---|
| 图1 概览空态 | Tec/q5、ifc、jfc 的空态与调用方；外部 emptyText、文件标题、URI、onOpened 保留；补查 overview/new_tab 文档、后台任务和底部终端空态。 |
| 图2 内置 btw | 仅生产 provider 注入对象的身份命中；同字段克隆的用户 workflow 保留英文描述，recipeId 和 systemPrompt 不变。 |
| 图3/4 模型分组 | vtb 有桶/无桶分支均处理固定前缀，模型名、bucketId 和描述后缀不变；未知/空前缀透传。 |
| 图5–7 个性化/MCP | Cvb/Bvb、L3/ES、Fvb/Gvb、Kvc、mxb；复制路径、删除、切换与认证/退出回调保持原参数。MCP 删除明确使用 `onDelete:f?()=>f(x):void 0` 和“删除服务器”，认证仍是另一独立按钮。 |
| 图8 反馈 | 提交/提交中状态与禁用条件；法律链接 href、target、rel 保留。另独立还原 T10 与 T12 后比对完整 async 提交回调，1713 字节相等，提交参数和异常链未变。 |
| 图9 返回 | gQ/Mxb/Jwb 返回显示及原 onBack 引用。 |
| 图10 侧栏时间 | N7b 改用 QGa；vw 的其他紧凑格式消费者保留；5 days、分钟/小时/周/月/年、刚刚及未知格式均检查。 |
| 图11 插件账号活动 | 实际 generic t_b：toolName 与 metadata 双身份、精确 plugin accounts、空 titleParts 和 Listing/Listed 才处理；第三方名、override 冲突、自定义标题和 titleParts 透传，不改 payload。 |
| 图12/13 工作区菜单 | bqc/cqc 的两类提示、切换/忽略/24小时暂缓及更多操作；仅调用测试回调，不切换真实工作区。 |

## 验证记录

- 初审在官方源码直接生成候选执行 `new vm.Script` 与所有 Hub source 两两包含检查：777 条时通过、0 overlap；model/overview/customization/slash 契约通过。
- 生产 HTTP 验证命令：`$env:ANTIGRAVITY_SAMPLE_DIR=Join-Path $env:TEMP 'hub-1102-45c54fb1'; node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js`。首两次各 1 测试失败，分别为上述 legal 截取和 helper 上下文，保留于本节。
- T12 范围 `git diff --check` 退出 0；有 Git LF/CRLF 提示，无空白错误。
- 产品冻结后，独立通过 `createHubLoader` 的实际 redirect/HTTP 路径取得候选，检查结果为 789 条规则、803 处源码命中、0 overlap、11,186,369 字节，SHA-256：`2c13faaf9895ae4a2251666212754ad6849bdb60c466de2e753c1a0479882000`。完整 `vm.Script`、model/overview/customization/slash 契约通过，包括本次补齐的同类空态、插件来源和路径操作。
- 导航测试冻结后再次执行上述正式 `node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js`：退出 0，tests 1、pass 1、fail 0、cancelled 0、skipped 0、todo 0，duration 4129.2814ms。该入口实际执行四个新增契约、slash 与历史 menu/activity/catalog 契约；完整候选语法和 CSRF 标识保留通过。67 条 catalog/8 条路径是已有诊断，不作为本轮 UI 覆盖率。

## 结论

通过本次 L2 独立审查，范围限上述固定官方样本与 SHA 绑定的生产 HTTP 候选、组件显示和行为契约。无未解决 P0/P1，已发现的同类遗漏和测试夹具问题均复核收口。

未运行真实安装、真实 UI、进程操作、业务删除/认证、Git 提交或发布。完整 npm/audit/governance 由主控执行，其结果不冒充本 reviewer 独立执行。
