# T16 安装前独立审查

## 阶段状态

源码、安装前门禁及真实落盘独立验收通过，无 P0/P1 阻塞或 P2 遗留。实际 14 项目标和官方备份、新 manifest、54 项冻结源码及 exe/agy 固定哈希均独立复核一致；重启记录显示精确目标 IDE 已运行。UI 逐项截图、用户操作和整窗启动收益尚未验证。此前 partial 与安装前记录保留追溯，以最后“真实落盘验收”段为当前结论。

返修增量：下列两个 P2 已完成独立复核，均已解决；临时调用器静态复核未发现 P0/P1，仍待最终准备产物与 T17。初审问题保留用于追溯，不表示当前源码仍有该缺陷。

复用独立 reviewer，scene_id=`code_moderate`，实际模型/effort 为固定角色 `sol_medium`（gpt-6.1-sol / medium）。选择理由：T15 已审核心之外的有界分片与候选门禁复核，无新复杂代码；复用上下文不代替逐项检查。独立选择的审查方法为 JSON 规则逐对差分、相关 helper 与全部 Hub 调用点静态核对、执行正向测试与最小负向反证。不递归派出。

已读 T16 任务、releasing-antigravity-localization Skill、translations/AGENTS.md；延用本实例已读 code-review-checklist、implementation-verification、git-workflow。真实安装/进程/备份均由主控独占。本实例只写本报告，不修改任务、词典、代码或测试。

## 四分片初审结论

无 P0/P1。三个原生分片可作为同批候选；Hub 05 的新增 helper 分支发现以下两项 P2，建议最小修正后纳入，或排除该段扩展。已有正向测试不能证明未知值边界。

### P2 - 任意时长捕获会改写未知动态值

状态：已解决（本报告返修复核）。

- 文件：`translations/rules/agy_hub_web/05-model-usage.json`，`_agZhHubUsageLabel` 的 mH/mH5 与 _d。
- 证据：两分支使用 `(.+?)` 捕获任意时长，_d 随后无条件替换数字加单位及全部逗号。输入 `You have hit your weekly limit, the 5-hour limit does not currently apply. Your weekly limit will fully refresh in /tmp/3days, a,b.` 被输出为 `您的每周额度将在 /tmp/3 天 a b后完全恢复。`（前置通知亦被翻译）。第一分支时长 `unknown` 也进入翻译。
- 违反边界：helper 的既有契约是未知动态值保持原样。该 helper 用于 tagTitle/tagDescription、额度 description、通用设置标签/描述、模型显示文字等显示点，并非单一静态字符串入口；新增分支扩大了可变描述的转换范围。
- 风险：异常/未来格式或带路径的动态内容会在显示时被改写。未发现模型 ID、回调、命令或实际请求数据被修改，因此为 P2，不作为 P0/P1 安装阻塞项。
- 最小修复与验收：仅接受已支持的完整数字/单位时长语法，解析不完整则整串原样返回；保留两种截图正向用例，补 `unknown`、路径/额外逗号、无效单位顺序等负向例。

### P2 - 月份查表接受继承属性

状态：已解决（本报告返修复核）。

- 文件：同上，mRem 分支。
- 证据：月份捕获 `[A-Za-z]+` 后用普通对象 `[mRem[2]]` 取值，只以 truthy 判断。输入 `Custom MCP will be removed from Antigravity on constructor 18, 2026.` 输出 `Custom MCP 将于 2026 年 function Object() { [native code] } 月 18 日从 Antigravity 移除。`。
- 风险：未知月份触发内建对象函数文本显示；没有代码执行或数据写入证据，定为 P2。
- 最小修复与验收：限制真实月份枚举或验证查表自有键；constructor/toString/未知月份原样，合法月份和动态模型名保持。

## 实际独立检查

1. 对 `out_main/03-lifecycle-settings-mixed.json`、`jetski_main/04-access-editing-mixed.json`、`workbench/03-clipboard-settings-mixed.json` 与 HEAD 的 JSON 数组逐项比较：规则数分别保持 172/161/184，所有 source 完全不变，各仅一个 target 改变。删除新增的 GPT-OSS 2026-11-18 精确键值后，整个 target 与 HEAD 完全相同。没有其他 helper、回调、命令或数据流改动。
2. 分别执行三个原生 `_agZhModelText`：新增完整通知正确翻译；undefined/null/对象、模型名、路径、未知文本等保持相同返回值。原有 `hasOwnProperty` 查表边界未变。
3. Hub 05 保持 42 规则、source 不变，仅 target 中 helper 扩展。核对 `_agZhHubUsageLabel` 全部规则调用点：均为 React 子节点/显示属性或额度 refreshText；未变更 callback、传输字段或命令。mRem 保留捕获的模型名称，但如上仍存在月份/时长校验缺口。
4. `node --test --test-name-pattern='screenshot display mappings' tests/test_hub_followup.js`：退出 0，1 collected / 1 passed / 0 failed / 0 skipped。随后独立执行上列三条反证，确认当前错误输出。未把正向绿色作为边界正确性证据。
5. 辅助原生 helper 提取脚本首轮因假定下一函数名称固定而截取失败；改为实际函数边界提取后上述三分片执行均通过。无产品修改。

## 待补证据

T17 实现及跨模型审查、上述 P2 的处理决定/复核、最终规则数量与候选哈希、隔离副本安装/幂等/恢复、实际版本/commit/备份清单/目标进程门禁。T16 任务当前“812 条且候选哈希不变”将受 T17 新增补词影响，最终候选应按经审查新范围记录，不能沿用旧哈希作为新候选验收值。

未执行完整 npm、签名耗时测试或任何真实安装/进程操作。尚未评价真实启动/UI 结果。

## 返修与安装调用器增量复核

本轮继续使用固定 sol_medium / gpt-6.1-sol / medium，scene_id=code_moderate、reuse；理由为两个已知 P2 与现有事务调用器的有界复核，不重审 T15。独立审查方法为原始复现重跑、相邻边界反证、调用器与核心实际时序交叉核对；没有执行 `--install`、进程查询/结束或真实写入。

- `_d` 现在只接受有序的完整数字日/时/分语法，不匹配返回 null；mH/mH5 仅在合法时转换。月份使用 `Object.hasOwn`，不存在的月份原样返回。`node --test --test-name-pattern='screenshot display mappings' tests/test_hub_followup.js` 再次退出 0：1 collected / 1 passed / 0 failed / 0 skipped。
- 独立追加 34 次检查全部通过：两个通知模板各自拒绝 unknown、路径/逗号、未知尾部、逆序/重复单位、路径尾部、换行、不支持单位、负数和指数形式；constructor/toString/valueOf/__proto__/hasOwnProperty/Unknown 月份保持原串；6 种日/时/分合法组合仍翻译。
- 只读检查临时 `prepare-final.cjs`、`install-guard.cjs`，两者 `node --check` 均退出 0。未执行准备脚本或 guard 的 verify/install/postcheck；final 尚未生成，故这里不是候选验收。
- prepare-final 以新建 final 目录冻结依赖源码、索引、全部规则和扩展资产，绑定 source manifest；候选来自 frozen core。逐项检查既有 manifest 的版本/commit/patch/file set、target/backup 路径、官方备份/current 哈希；核对全部 JS/JSON、marker、product 非 checksum 字段与原有 checksum 键，嵌入函数等于 frozen loader、运行时身份配置不变。新旧计数算法以同一新规则比较完整 HTTP 字节；独立 rehearsal 重建已有补丁和 manifest，验证升级、幂等及官方原件精确恢复。
- guard 在真实安装分支要求显式宿主环境许可及 preflight 文件 SHA-256；真实进程回调来自 frozen CLI 的 `isTargetProcessRunning`，目标路径精确比较，UNKNOWN/查询异常抛错拒绝，未替换为恒 false。只在离线 rehearsal 中使用恒 false，且 fixture 明确不存在真实 IDE 可执行文件。
- 核对实际 core 时序：先 process check、buildCandidates、候选语法/marker、既有 manifest 验证；beforeWrite 在首次备份/目标写入之前复核 frozen source、exe/agy、14 项 preimage/backup、manifest 及目标进程；verifyWrittenFiles 在 manifest 最终写入之前核对实际候选哈希与固定输入，失败走既有核心 rollback。安装后另核对 manifest 与幂等。未发现该调用路径放宽 IDE 安装校验。
- 本轮选择直接 core IDE 事务，保留当前白名单 agy 原字节，跳过 CLI 附带的 external_agy 提示词升级和 locale 配置；这与“不扩展当前安装范围”一致。该路径只能称 IDE 核心事务，不能称完整 CLI 外部事务已验收。guard 前后显式绑定 agy SHA-512，仍待执行后证据。

以上为门禁代码合理性的静态判断。最终 T17 增量、冻结源码与审查快照是否一致、preflight/rehearsal 实际结果、停机后 verify 结果及实际落盘/重启证据均未取得，当前保持 partial。

## T17 最终源码 cross-model 审查

结论：源码通过，无新增 P0–P3 问题；安装门禁与真实落盘结论仍待补齐。继续复用 sol_medium / gpt-6.1-sol / medium，scene_id=code_moderate；理由为固定版本精确显示叶子和既有事务，无新复杂代码，不重复 T15 计数审查。方法独立选择为完整实际规则差分、组件源/候选对比执行、定向测试与冻结哈希核对。

实际 T17 范围为 `agy_hub_web/08-screenshot-followup.json` 新增 7 条、`agy_hub_web/11-customizations.json` 新增 7 条、`agy_vscode_extension/00-notifications.json` 新增 1 条，以及 `tests/test_auth_screenshot.js` 与 package 测试注册。MCP/插件追加实际位于 11 分片，不是派出摘要所述的 08；按原始截图要求一并审查。13 分片的已有变化属于此前 T14，不重新混称 T17。

- 08 只转换未认证卡片、Google 登录标题/按钮、帮助链接和新会话按钮/tooltip 的固定文字；pQ 品牌、onClick、disabled、状态分支、outside-of-project 参数均保留。会话标题沿用已存在的较长规则，避免短规则遮蔽。原生 b.title 仅替换固定 Settings 后缀，保留动态 m 和命令注册。
- 11 的 MCP 标题/count、工具计数、Authenticate、Restart/Disable/Enable/Delete、两个错误前缀与插件 Create 均为精确上下文规则。动态 M/a.error 未改变，工具总数/启用数量表达式、服务与工具名、认证 URL、菜单/工具切换/插件 prompt 参数及 callback、disabled 原样保留。
- 显式官方样本下 `node --test tests/test_auth_screenshot.js`：退出 0，2 collected / 2 passed / 0 failed / 0 skipped。候选来自真实源码，但 owner/binary 为测试适配器，回调仅触发内存记录，不操作真实服务或认证。
- `node --test --test-name-pattern='real HTTP frontend' tests/test_hub_integration.js`：退出 0，1 collected / 1 passed / 0 failed / 0 skipped；826 条全消费，11,189,053 字节，SHA-256 `b648d5de281220c1c5f6ba6c4a807007c0c559a7b82cd198b174cb62349cc0fe`。完整经典脚本可解析，既有 CSRF/内容契约通过。
- 独立对官方原始 nhc/ohc 与冻结候选执行 6 组 enabled/disabled × 0/1/4 个工具对比：服务名故意设为 `Delete`、工具名 `Create-N`，错误尾串含 Error:/Delete/Restart/Disable/路径/URL/EOF；动态显示内容保持，按钮与菜单 disabled 数组完全相同。真正 tools=[] 时双方均不显示数量摘要，保持原始行为；新增测试的“0 个已启用”则为存在工具但全部禁用的独立场景。辅助脚本首轮错误假设零工具也必显摘要，按实际原组件契约修正后 6 组通过，无产品修改。
- 逐项核对 `final/source-manifest.json` 中 54 个生产文件：冻结字节匹配各自 manifest SHA-256，且与当前 root 对应文件逐字节一致。核心和 T15 计数快照未变。

尚待 final/preflight.json 及其 rehearsal 实际完成结果、最终完整 npm 日志核对、停机后只读 verify、真实写入/落盘/重启。此段是 T17 源码独立审查通过，未把安装或 UI 提前完成。

## 最终安装前门禁结论

通过。继续沿用固定 sol_medium / gpt-6.1-sol / medium、reuse/code_moderate：本轮只核对既有候选产物与两个已知准备脚本修改点，不变更源码范围。独立方法为直接读取当前 prepare 脚本、重算实际产物/当前安装/原件哈希与 checksum、核对冻结源码和隔离预演恢复结果；不重复运行 prepare，也不执行真实进程查询/结束、guard install 或 UI 操作。

### 预演修复边界

首次 fixture 升级因缺少 Git 扩展非目标 package 元数据，被既有 file-set 门禁拒绝。修复只在外部 prepare 脚本为已选 extension 目录补复制 `package.json` / `package.nls.json`（目标存在则不复制、COPYFILE_EXCL），以便 findExtensionManifest 能识别原有目标。未修改 core、manifest 规则或生产候选。

显式 resume 的 writeOnce 仅在既有文件字节与拟写字节完全相同时跳过，差异即断言；不覆写冻结源、候选或原件快照。只读核对当前脚本未发现 fs monkeypatch 或门禁绕过。该 resume 仅用于此次未完成的准备阶段，不应在 fixture 已精确恢复后再次重跑。

脚本 SHA-256：prepare-final.cjs=`a98ec509f37f2af351ae546b6402190c7ad8e4ca74e0fa66f039fc092f1f930b`；install-guard.cjs=`1875726883af0d850e22f83e655e4cc19fe3ac472e81a7ac454bba7b061073fc`（与上一轮相同）。

### 实际独立产物复核

外部只读 Node 检查退出 0，逐项断言全部通过：

- preflight 文件 SHA-256=`53d4cbe27c92338c4a9905d109f8f6b83f7cd6a01c42c8b55fba767015f37ade`；source manifest SHA-256=`86ed0ef076b7e639ba9d6a728a9fad313241c94e896fe45b7ce3aa6f93eb4c95`。54 个冻结生产文件逐项匹配 manifest，并与 root 对应文件逐字节相同。
- IDE 2.6.0、commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`、patch 2.6.0.1 与现有真实 manifest 一致；14 个 target 文件集完全相同。当前 exe/agy、真实 manifest、全部 live target、官方 backup，以及 before/original/candidate 快照逐项匹配 preflight 哈希。检查时真实安装仍是旧补丁 preimage。
- 改变范围恰为 out/main.js、out/jetskiAgent/main.js、workbench.desktop.main.js、agy/vscode/extension.js 与 product.json，共 5 项；其余 9 项 candidate/current 相同。
- product 非 checksum 字段和 checksum 键集合与 before 完全相同；2 个目标内既有 checksum 独立重算匹配，其他值保持。没有新增 checksum 键或覆盖其他 product 字段。
- out/main 的嵌入 factory 与 frozen loader 完全相同；配置为 826 条、固定 IDE/commit。HTTP 候选 11,189,053 字节、SHA-256=`b648d5de281220c1c5f6ba6c4a807007c0c559a7b82cd198b174cb62349cc0fe`，完整 vm.Script 可解析。旧/新计数等输出检查由 prepare 记录，本轮此前已独立核对 T15 与真实样本边界。
- rehearsal 报告 upgrade/idempotent/revertExact 均为 true；独立重读 fixture 的全部 14 个实际目标，均精确匹配对应官方 originalSha256，确认已恢复。未将这些布尔报告本身视为独立恢复证据。
- 直接读取最终 `npm-826-final.log`：Node 142 collected / 141 passed / 0 failed / 1 skipped（macOS owner），Python 33 passed。该完整测试为主控运行，本实例没有重复或冒充独立全测。

### 安装意见与剩余边界

候选与门禁代码已满足本次安装前审查，可交主控按已授权核心事务执行。真正写入前仍须重新确认精确目标全部退出，guard 固定输入、preimage、备份、manifest 和进程检查全部通过；运行中只读 verify 报 running:true 不等于可写入。

本实例没有执行真实安装/进程/UI，也未运行或声称完成 CLI external_agy/locale 整体事务。实际落盘候选哈希、安装后 manifest、幂等、agy 不变、正确 IDE 重启及用户实测结果仍待主控补证；此前离线翻译速度不能升级为整窗启动收益。

## 真实落盘验收

结论：本次已授权核心 IDE 安装的文件交付证据齐全，通过有界只读验收。复用固定 sol_medium / gpt-6.1-sol / medium、code_moderate；范围仅为已审 pins 与实际文件、主控事务/重启记录的核对，审查方法为直接读取真实文件重算哈希和 manifest，未重新审源码、测试或安装。

### 实际独立检查

只读 Node 断言检查退出 0：

- 新 manifest SHA-256=`ea6c810fdd863aee33b766144bfb612790ac2a14492888c111757b7a51356196`，与 install.json 一致；schema/version/commit/patchVersion、精确 14 项文件集、target 与 backup 路径均与预验清单一致。
- 真实 14 项 target 全部匹配对应 candidateSha256，官方 14 项 backup 全部仍匹配 originalSha256；manifest 的 patched/original SHA-256 分别与之完全一致。
- 54 项 frozen source 仍匹配 source manifest，且与当前 root 对应文件逐字节一致；实际 exe SHA-256 与 agy SHA-512 保持预验固定值。没有附带升级 agy。
- 实际 product.json 与已审候选完全相同；实际 out/main 嵌入工厂等于冻结 loader，826 条规则、IDE 2.6.0 与固定 commit 配置一致。无需依赖“安装成功”日志来代替实际字节证据。

### 主控执行与重启记录核对

已读取 install.json、install-result.json、install-stdout.log、restart.json、post-launch.json：核心事务 `ok=true`、`changed=true`，14 targets、幂等与 agyUnchanged 均为 true，前端候选 SHA-256 为 `b648d5de281220c1c5f6ba6c4a807007c0c559a7b82cd198b174cb62349cc0fe`。该 HTTP 哈希是已审候选/嵌入规则的证据，不冒称重新捕获了运行态浏览器响应。

主控报告真实 guard 退出 0，标准冻结 CLI --check 与 guard --postcheck 均通过；本实例未重复运行这些命令。核心事务的实际文件效果已由上面的独立哈希检查确认，幂等来自主控执行记录。

重启记录为精确目标路径，初始 PID 5608；后续记录 15 个 IDE 路径匹配进程，主窗口标题为“Antigravity-IDE-cn - Antigravity IDE - Antigravity 设置”。Tools 在操作前已运行，恢复后记录精确路径进程数 1。这些是主控保存的启动/进程元数据，不是本实例进行 UI 操作或逐项截图验收。

主控另说明正常关闭 root 窗口后，旧 child PID 遍历触发身份漂移保护而拒绝继续；随后使用 fresh 精确路径查询确认 IDE=0、Tools=0，才以显式授权环境及绑定 preflight SHA 执行安装。该事件按“关闭阶段安全拒绝后重新确认”记录，不属于安装事务失败；本实例未操作进程，也未独立重放关闭事件。

### 剩余验证边界

用户负责提供截图；本实例没有执行登录、认证、MCP、插件或其他真实业务动作，没有操作 UI。逐项中文显示、真实运行态 HTTP 响应、主观加载体验与整窗启动性能仍未独立验证，不能将离线计数/翻译降耗称为整窗加速。

本次未执行 Git 提交、推送、tag 或发布。真实回滚没有执行，恢复能力证据来自已完成的隔离副本升级/幂等/精确恢复及仍完整有效的官方备份。该结论只覆盖本次已授权核心 IDE 事务，不代表 CLI external_agy/locale 整体事务执行。
