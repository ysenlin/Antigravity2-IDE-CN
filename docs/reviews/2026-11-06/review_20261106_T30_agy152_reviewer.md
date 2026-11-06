# T30 - agy 1.5.2 前端汉化独立审查

> 当前状态：review_passed；最终范围、身份与证据边界见文末“返修复核与最终结论”。
> 范围：T30 前端源码增量与隔离样本验证
> 以下 partial 部分保留关机前事实，后续续审及返修结果顺序追加，不追溯改写阶段证据。
> 初始保存原因：用户要求保存节点、关机后继续；按主控指令停止扩大检查
> 唯一写入：本报告；未修改产品、词典、测试或任务状态

## 关机前结论（历史）

截至本次保存，未发现可确认的 P0/P1。独立执行的 1.5.2 定向测试为 **20 passed / 0 failed / 0 skipped**，可支持本轮规则绑定、干净样本编译及已覆盖消费者的局部结论。**审查尚未完成，不构成最终放行，也不证明真实 UI 或 Windows 原生链路通过。**

待续审的主要工作为：完整非字面量 AST 差异、迁移 helper 的实际消费者及保护边界复核；两项英文遗留的独立定位与最终归类；主控原生临时 app/HTTP、前端刷新与回退证据的最终复核。

## 审查基线与输入

- 本轮隔离证据目录标识：`agy152-adapt-ohqge2zo`；冻结源码：`source-79k30yrz`。
- `source-manifest.json` 声明 279 个文件，SHA-256 为 `780a5a54179152673dcdf996e5a11056c084a8972db9263e631530c909958030`。
- 本轮基线为 `baseline-source/` 中 12 个起始文件。T28/T29 未提交变更不因本轮审查重新认定或回滚。
- 已读取根、translations、tests、docs 的 AGENTS，reviewer 角色，以及 code-review-checklist、auditing-antigravity-localization 与 translation-boundaries、implementation-verification、git-workflow。
- 工作区无 `.codegraph/`，使用源码与调用上下文检查；未主动索引。
- 已读取任务、自检报告 `frontend-152-self-review.md`、`frontend-152-final-report.json`、增量 `frontend-152-incremental.diff`、四方摘要报告 `frontend-152-snapshot-check.json`、独立差异扫描 `ui-delta-scan/review.md`。
- `git status --short` 显示 T28/T29 与 T30 并存；审查只针对新增 `agy_hub_web_152` 18 片、152 fixture/测试、声明与 frontend tuple，以及两个既有测试的模块同步。未将相对 Git HEAD 的全部差异误当本轮变更。

## 已完成的独立证据

### 1. 冻结源码上的定向测试

执行目录：本轮 `source-79k30yrz`。使用本轮显式官方 raw 与干净前端样本，等价命令如下（`EVIDENCE_ROOT` 指上述隔离证据目录）：

```bash
ANTIGRAVITY_AGY152_DARWIN_RAW="$EVIDENCE_ROOT/darwin-152-official.bin" \
ANTIGRAVITY_AGY152_WINDOWS_RAW="$EVIDENCE_ROOT/windows-152-official.exe" \
ANTIGRAVITY_HUB_152_SAMPLE="$EVIDENCE_ROOT/darwin-152-main.js" \
node --test tests/test_hub_152.js
```

实际退出码 `0`；tests `20`、pass `20`、fail `0`、cancelled `0`、skipped `0`、todo `0`，duration `1544.6245 ms`。未执行 Windows EXE。

关键输出：

```json
{"bytes":11784948,"sourceSha256":"feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878","identicalPlatforms":true}
{"rules":868,"consumed":868,"sourceBytes":11784948,"rulesSha256":"64ae2f22fd6666aeb2d353273608b2c87be81a4aab1ff9671bf467096ffe7e7b","cacheBytes":11826777,"cacheSha256":"ac60559f852f951f88eef4ac348a2e615d1bb068f663a338eb7e61b145d0e51a"}
```

此运行实际覆盖：

- 官方两平台 raw 经生产 `extractMainJS` 提取，前端逐字节一致；完整候选经生产 `compileHubSource` 消费 868 条并通过 `vm.Script`。
- 错误原文 hash、缺 source 规则拒绝，输入原文保持不变。
- 仅新增精确 frontend tuple，未新增 `version === '1.5.2'` 的受管 backend pin；旧规则数量及当前 151 规则摘要保持。
- 账户与套餐、导航、浏览器设置、模型提示、工具标题等已列消费者；未知 provider/模型/用户输入保持。
- `Skipped` 两个协议输入渠道、下载英文解析器的完整候选字节保留、六个权限遥测 tab/field 调用对照。
- 完整下载审批组件的 ONCE / CONVERSATION / GLOBAL 与 once-only 分支；原文/候选 `sendInteraction` 和 telemetry 相等，动态 URL/文件名/路径保留。
- MCP 和 onboarding 授权码输入、切换、提交、动态错误；persona 回调、语音英文相等守卫与 `settingsLink.open`、元素检查状态与动作。

以上组件在 VM 中使用受控适配器，属于干净样本与消费者证据，不是实际窗口观察。

### 2. 已读取的结构边界

- 相对本轮 baseline 的 `managed_agy_profiles.js` 只增加一项 152 source/rules/cache tuple；`rules_loader.js` 与索引增加虚拟 HTTP 模块及 18 个有序分片。没有本轮 raw 152 静态白名单变更。
- `tests/test_patch_core.js` 保留原生路径精确相等断言，只显式排除并断言新增虚拟 HTTP 路径；Python 同步采用既有可选 HTTP 样本模式，没有观察到本轮放宽原生规则断言。
- 下载显示层以 `Map` 映射 `dt` 标签；`gUc/hUc` 英文白名单与解析器由完整候选测试证明原样保留，`dd` 值仍取动态 `sa`。
- 语音规则保留完整英文 `b === ...` 哨兵，仅已知分支的展示 message/settingsLink 段中文化，`open:c` 保留；对应正反例测试通过。
- 规则最短 source 上下文为 44 字符；未据此推断 UI 覆盖率。

### 3. 辅助检查的未收口情况

一条 reviewer 内联摘要脚本在完成 manifest hash、26 个所有权文件的 current/snapshot/report/manifest 断言及 279 个冻结文件摘要断言后，尝试读取不存在的 `baseline-source/hub_loader.js`，以 ENOENT 退出；起始基线实际只保留任务声明的 12 个文件。**该命令整体不是成功验证，不将其记作最终基线一致性通过。** 后续应使用正确的 12 文件范围及既有 T29 证据完成收口。

另一条 helper 枚举命令已输出动态包装位置，随后因仓库没有本地 `acorn` 模块而退出。差异扫描脚本指向已安装的 Acorn 8.16.0，但 reviewer 尚未重新执行 AST 对照。没有新增依赖，也没有修改实现来适配检查工具。

## 问题与遗留

### P0 / P1

当前已完成检查中无可确认项。因审查中止，不能把此结果表述为完整审查无缺陷。

### P3 - 下载权限的请求播报仍为英文（当前观察，待最终归类）

- `tests/fixtures/hub-152.json` 中实际 `iUc` 的 effect 使用 `aUc` 构造 `Requesting permission to ...`；该共享 action 字典保持英文。完整样本测试证明 fixture 来自本轮干净源码。
- 可见下载问题、审批选项和明细标签已中文化；执行作用域、权限 action 与发送载荷对照通过。
- 测试的 `useEffect` 为受控空实现，本轮尚未执行该播报分支，也未独立复核 coder 提供的原文字符位置 `8755742` / `8761338`。因此只记录当前可见的英文遗留，不将其扩大为安全缺陷或已验证真实无障碍体验。

### P3 - 插件安装失败 fallback 英文（coder 记录，尚未独立结论）

- coder 报告原文 `Failed to add plugin.` 在字符位置 `5901546`、`5901742`、`5902687`，共享 fallback 同时流向日志/telemetry/error 与显示。
- reviewer 尚未逐一确认三个消费者、是否存在可以独立翻译的显示 seam；该项需续审后决定是否合理保留。不得直接翻译共享错误字段或动态 error detail。

## 尚未完成与可放行边界

1. 继续以冻结源码为准核对所有新增/迁移非字面量 AST 改动，特别是动态 helper 的完整消费者、白名单及未知输入反例；不能只凭 868/868 放行。
2. 完成两个 P3 的独立 offset/消费者复核，保留动态 payload、协议与日志边界。
3. 复核主控最终 `native-localization-proof.json` 和 `native-localization.log`，包括首次动态 152 中文安装、真实 runtime 与生产 HTTP 精确 cache、幂等/回退，以及 T29 original 152 代离线仅前端刷新、旧 tuple 保留、精确恢复。当前仅看到阶段列表，不作最终原生链路判断。
4. 对最终未变的 26 个所有权文件完成清晰的摘要收口；复用健康 T29 安全证据，不重跑未变全仓范围。

当前证据可支持“1.5.2 干净样本编译与所列消费者定向验证通过”。不能支持“最终 reviewer 放行”“全仓 audit 通过”“100% UI 覆盖”“真实 IDE 安装/UI 通过”或“Windows native 验收通过”。

## 未执行事项

- 未写真实安装、active、代、备份、用户配置或共享槽；未控制真实进程。
- 未执行 Windows EXE，未验证 Windows 原生签名/运行链路。
- 未进行真实 GUI 观察；未自行运行另一套原生临时 app 重负载验证。
- 未修改产品/词典/测试，未提交、推送、打标签或发布；未作最终审查通过状态迁移。

## 2026-11-06 续审：有界返修待复核

> 当前状态：待返修复核，尚未最终通过。上文 partial 保留为关机前的阶段事实。
> 主控选择修复下述新发现的 P3；这不是将 P3 自动升级为阻塞。reviewer 仍只写本报告。

### 本轮新增发现

#### P3 - 1.5.2 项目选择器空态沿用旧压缩变量，项目模式误标为工作区

- 文件：`translations/rules/agy_hub_web_152/08-screenshot-followup.json:316`、`:332`（分片内零基规则 78、82）。
- 根因：1.5.1 的 `uDc` 中 `C=A?.renameProjectsToWorkspaces??!1,D=C?"workspaces":"projects"`，旧目标使用布尔 `C`。1.5.2 的 `YFc`（原文字符位置 `8131389` 起）改为 `E=A?.renameProjectsToWorkspaces??!1,C=E?"workspaces":"projects"`（`C=` 位于 `8131936`）；迁移目标仍用 `C?`，但新版 `C` 两支都是非空字符串。这是 T30 的变量绑定迁移错误，不是 1.5.1 已有的相同行为缺陷。
- 影响：规则 78 的本地搜索无匹配；规则 82 的远程搜索无匹配、无远程条目及外层未找到。两条规则合计 **4 处条件**，不是仅一处文案。项目模式也显示“工作区”；选择、导航和后端数据不因此改变。
- 独立复现：用原文实际定义分别取 `E=false/C="projects"` 和 `E=true/C="workspaces"` 执行目标表达式，两者均得到“没有匹配的工作区”“没有远程工作区”。对照 151 原文确认旧 `C` 为布尔，排除了仅凭字符串相似判断迁移正确的假设。
- 修复边界：只将 152 这 4 处显示条件绑定真实布尔 `E`，或精确比较 `C==="workspaces"`；不改 151 规则、选择数据、回调、路径与动态名称。增加从真实 `YFc` 提取的消费者回归，覆盖项目/工作区及本地/远程/未找到分支，并同步新规则/缓存 tuple。
- 复核方式：检查两条规则、真实消费者回归及新 tuple/完整候选语法/消费；复用本节已完成的其他范围，不重跑整个审查或原生 app 流程。

### 已收口的 AST、helper 与保护边界

- 使用检查点保存的 Acorn `8.16.0` 绝对路径，完整解析官方 152 原文与生产候选；两者均成功。按完整 AST 的 token 位置比较每条替换，屏蔽字符串/模板静态文本后定位非纯字面量差异；未再用无法独立解析的截断规则片段推断语法。该定位共涉及 88 条规则，数字本身不作为语义正确性或 UI 覆盖率结论。
- 实际非字面量改动集中在显示 helper 调用、已知对象的展示字段、中文计数去复数、日期/耗时展示、下载 `dt` 标签、首页问候及语音已知错误显示。上述项目选择器问题正是进一步核对压缩变量真实定义时发现的，不能因 helper 本体未变而跳过消费者绑定。
- 10 个 `_agZhHub*` helper 函数，以及 catalog/market 白名单与本地 `btw` 对象声明，与 151 完整候选逐字节一致。新增 `_agZhHubProjectId=fS(a)` 的 `fS` 已核对为会话到项目 ID 的 selector，`NIb` 原有展示名称也通过同一 selector 取得；没有误用后方独立打包作用域中的同名函数。
- 独立枚举实际调用点：usage helper 进入设置/配额/模型的标题、描述与 tooltip；context helper 只改变 `rO` 的显示描述，`scopeItem` 内 `info`、recipe 描述/系统提示/路径仍取原值；catalog helper 进入冲突、详情、卡片与列表描述；工具 helper 进入工具标题及历史摘要。模型 ID、第三方内容、认证码与回调参数没有迁移到翻译后的显示值。
- 只读内联 VM 检查实际输出 `ok:true / focusedAssertions:501`：67 个 catalog 白名单条目的正例、不同 ID/marketplace/displayName/description/skill 反例及对象不变；context 的已知内置项和第三方/自定义路径反例；usage/market/activity 的未知字符串、非字符串原样；工具未知身份/状态及动态 title part；权限 effect 三种 action 对照。该脚本未保存到仓库，未新增测试文件，也不是全仓测试或 GUI 证据。
- `hub_loader.js` 与持久 T29 `source-6f7zafnb/hub_loader.js` 的 SHA-256 均为 `7759b8a03aadddf0426cd196517936fc4443f2c175a25eb7fdeba0693caa655b`，补齐上轮错误读取不存在 baseline 文件留下的局部核对缺口。完整 279 文件、26 所有权文件与真实安装 40 项基线由恢复主控当前核验，reviewer 不重复全量扫描。

### 两项原有 P3 的独立归类

#### P3 - 插件失败 fallback 保留英文，可在显示分支后续有界修补

- 独立确认原文字符位置 `5901546`、`5901742`、`5902687`。其中第二处是较长的 `Failed to add plugin. Please try again.` 的前缀，不能把三处都计为相同完整 literal。
- 前台 `installPlugin` 失败使用 `p=n.message||"Failed to add plugin."`，同时传入 `recordError(PLUGIN_INSTALL_FAILED,Error(p))` 和 `hX(this,p)`；`hX` 写显示用的 `error/mutationError`，`uOc` 等 alert 消费错误。catch 的实时 `kn(ln(n))` 保留，空 detail 时使用较长 fallback。后台 `installPluginInBackground` 的第三处只进入 `recordError`。
- 结论：保留共享日志/错误默认值是合理的当前边界，英文属于非阻塞显示遗留。有界后续方案是在前台 UI 投影处只翻译本地 fallback 分支，并保留 `n.message`、实时 detail 和传给 `recordError` 的原值；不全局翻译共享 fallback，也不翻译后台日志。

#### P3 - 权限请求的无障碍播报仍为英文，可独立限定到播报 seam

- `aUc.download_url` 位于原文 `8755742`；播报模板反引号位于 `8761338`，`Requesting permission to` 首字符位于 `8761339`。`aUc` 的定义及唯一读取点已独立确认，读取发生在 `iUc` 的 effect。
- `vl` 的真实消费者链为 `Fra` 创建 `a11y-live-announcer` 的 `aria-live` 节点，`Hra` 写 `textContent`；因此此处是无障碍播报，不是权限协议或审批 action 的输入。
- 从完整原文/候选 AST 提取 effect，对 `download_url`、`escalate_admin`、未知 `third_party` 执行；两侧 effect 字节相同，播报、`L/O/T/q` 状态操作相同，动态 target 原样。下载与未知 action 的播报仍为英文，已从静态观察升级为受控 effect 执行证据，仍不等于真实辅助技术窗口验收。
- 结论：非阻塞无障碍汉化遗留。后续可在 effect 的已知 action 显示白名单及静态句式做精确中文化；保留未知 action、target、状态更新、scope/action 和发送载荷。不能直接把 `download_url`、解析器或审批数据改成中文。

### 主控九阶段原生证据复核

已只读核对 `native-localization-probe.cjs` 全部 58 行、`native-localization.log` 及最终 `native-localization-proof.json`；日志末尾与 proof 的摘要、九阶段及三个跨进程结果一致。没有重放或复制临时 app。

| 阶段 | 具体脚本断言及证据边界 |
| --- | --- |
| 新机式动态 152 中文安装 | 生产 CLI 使用官方 raw；确认无 152 静态 backend pin、活动版本 152、translated 模式、精确 cache hash。 |
| 实际 Electron 与 HTTP | 启动该临时 app 的 bundled Electron，读取安装内可信配置并 `acquire`；生产 `createHubLoader` 的 HTTP 200 body 与完整候选逐字节相同并通过语法。owner 为明确的合成适配器。 |
| 幂等及首次恢复 | 再次 install `changed=false`；revert 后完整 app inventory 相等，并调用 `codesign --verify --deep --strict`。 |
| T29 original 152 代 | 使用 T29 冻结 CLI 安装官方 raw，确认 original 模式，保存原代文件与 active 字节。 |
| 离线只刷新前端 | 显式 install 时给出不同的旧 raw/shared 槽，仍从活动原件刷新；已知下载入口计数 0，版本/原件/运行件/title 不变、原代文件不变、共享槽 hash 不变，生成新中文前端代。 |
| 刷新后跨进程及幂等 | 新 Electron 进程取得 translated tuple 和精确 HTTP cache；再次 install `changed=false`。 |
| 回退旧原文 tuple | active 字节恢复到旧指针；新 Electron 返回精确官方原文，旧/新代文件均不变。 |
| 回退中文 tuple | 切回中文代，原文代与中文代文件及共享槽仍不变。 |
| 最终完整恢复 | revert 后完整 app inventory 等于起点，并再次严格验签；成功才清理本轮唯一临时目录。 |

上述九阶段仅绑定关机前的 `rules=64ae2f…e7e7b / cache=ac6055…e51a` 候选。修复 P3 后须以新 tuple 和受影响检查补齐最终身份；安装事务、后端不变、旧代回退及严格恢复的未变实现证据可复用，不能把旧 HTTP body hash 写作新候选的实际交付 hash。

### 本阶段结论与下一步

- P0/P1：未发现。P2：未新增。P3：2 项英文遗留可记录；1 项本轮变量迁移错标由主控选择有界修复。
- reviewer 已完成原剩余的 AST/helper、两项 offset/consumer 和九阶段证据审查；等待指定 P3 的规则、消费者回归与 tuple 返修后，仅复核该增量。
- 不扩大 151/T28/T29 审查，不重跑已有 20/20、37/37、868 定向审计或原生重负载流程。最终放行仍需返修证据及主控验收；不代表全仓 audit、真实安装/UI、Windows native 或 Git 发布通过。

### 返修审查边界补充（待新快照）

- 主控决定保留修前 152 的完整 `64ae2f…e7e7b / ac6055…e51a` tuple，新增修正版 tuple 并排在其前面；同源当前选择必须优先新项。修前 tuple 继续作为已授权历史组合，不就地改写其摘要。
- `agy_hub_web_152` 规则模块只维护修正后的目标，不复制一份旧词典。验证须证明当前编译使用新 rules/cache、旧缓存代仍能按内嵌历史 tuple 校验/选择，且没有新增 raw 152 backend pin。
- 本段只记录返修契约，尚未看到或验收新快照。待检查两条规则的 4 处条件、真实消费者回归、新旧 tuple 顺序及完整身份，以及主控最小原生旧 tuple 选择/新 cache HTTP 证明；复用已完成的其他审查和九阶段未变链路证据。

## 返修复核与最终结论

**通过独立 reviewer 审查（review_passed）。** 本轮发现的项目选择器 P3 已修复并完成定向复核；未发现 P0/P1/P2。插件失败 fallback、权限请求播报的两项英文 P3 保持为已说明边界的非阻塞遗留。L3 的主控/architect 最终验收、真实安装和 Git 发布不由本报告代替。

### 最终冻结范围与身份

- 返修证据目录标识：`2026-11-06-T30-resume-c6u3g8vw`；冻结源码：`source-repaired-_i3j06_w`；`source-manifest.json` SHA-256：`6e0aab84dac5e7cb668955d36512cba98011d380506fa94886110a62b7e7c1bc`。
- reviewer 独立校验新 manifest 自身摘要，以及 T30 的 26 个所有权文件在当前工作区/新快照/manifest 三方一致。相对原已审快照，仅 4 个所有权文件发生返修：152 的 `08-screenshot-followup.json`、`tests/test_hub_152.js`、`tests/fixtures/hub-152.json`、`managed_agy_profiles.js`；其余 22 个复用前述审查。
- 原文 source 不变：`feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`（11,784,948 bytes）。当前 rules：`c72a33f3e6e7f98a06e15ee8e6c7e18a6f0ecdd68fff19172d485a5accf7eeeb`；当前 cache：`63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`（11,826,837 bytes）。仍为 18 分片 / 868 规则。
- 新 tuple 在同 source 的历史 tuple 之前；原 `64ae2f…e7e7b / ac6055…e51a` 完整保留，没有改写授权历史或复制旧词典。`frontendFor`/`sourceProfile` 的当前选择与 `validateAdmittedProfile` 的完整 tuple 校验、runtime 已嵌 profile 选择均经对应源码和下述原生证明核对；未新增 1.5.2 raw backend pin。

### 返修正确性与独立验证

- 独立逐条对比 152 第 08 分片：仅零基规则 78、82 的目标改变，source、顺序和数量不变；变化精确等于把 4 处 `C?` 改为 `C==="workspaces"?`。实际 `YFc` 仍以 `C=E?"workspaces":"projects"` 定义分类，故项目与工作区两态均正确，且不改业务状态。
- fixture 新增的 mode、本地搜索、远程/未找到三段上下文，reviewer 独立在官方 152 原文中逐字查到。消费者测试从原文提取真实 `createElement` 展示分支，使用实际 mode 声明，覆盖两态、本地查询空态、空查询、已有匹配及 selection 回调，以及远程查询/空查询/外层未找到；没有仅对手写中文表达式作自证。
- coder 的 `project-selector-pre-fix-failure.log` 显示回归测试先失败于项目模式误显示“工作区”；`project-selector-after-target-fix.log` 为 1 passed / 0 failed / 0 skipped。修后组合 `152-151-native-focused-tests.log` 为 38 passed / 0 failed / 0 skipped；`production-152-hash.log` 与最终 source/rules/cache 身份一致。这些是复核过的 coder 证据，不冒充 reviewer 自己运行。
- reviewer 另只读核对主控最终 `rules-audit.log` 为 868 声明/出现、0 缺失/重复/重叠（五原生模块显式空，仅 152 定向）；`live-baseline-final.json` 为真实安装 40 项、0 变化；`governance-check.log` 的 20 关键路径通过。未为复核这些记录重复运行对应流程。
- reviewer 在新冻结源码独立运行下列定向命令，前两项实际通过；首次未带 sample，完整候选项明确 skip。随后仅为该 skip 补显式原文路径并单独运行候选项，不重复前两项或其他健康范围。

```bash
node --test --test-name-pattern='project selector empty states|puts its current frontend tuple|clean 1.5.2 source' tests/test_hub_152.js
# tests 3 / passed 2 / failed 0 / skipped 1

ANTIGRAVITY_HUB_152_SAMPLE="$T30_EVIDENCE/darwin-152-main.js" \
node --test --test-name-pattern='clean 1.5.2 source' tests/test_hub_152.js
# tests 1 / passed 1 / failed 0 / skipped 0
```

第二条实际退出 `0`，输出 `rules=868 / consumed=868`、新 rules/cache hash、`cacheBytes=11826837`，完整候选 `vm.Script`、每条 source 唯一出现、三段新 fixture 的官方原文来源、错误 hash/缺规则拒绝及输入不变全部通过。因此最初 sample 缺失没有遗留为最终候选验证缺口。

### 新缓存与历史 tuple 的最小原生证明

reviewer 只读复核主控 `native-cache-check.cjs`、`native-cache.log` 和 `native-cache-proof.json`，没有再次执行。主控报告该脚本退出 `0`；日志最终 JSON 与 proof 一致。

- 所有代与 pointer 写入位于本轮唯一隔离目录。真实 app 路径只用于绑定实际 Electron host 及读取 product/package 身份；脚本没有 CLI install/revert、真实 active、备份、配置或共享槽写入。`createManagedRuntime` 的实际 `process.execPath` 门禁没有 mock，独立 root/home/backups 与临时 pointer setup 均明确记录。
- 官方 manifest 使用此前捕获的不可变 fixture（读取 1 次）；官方 archive/raw 与 Google 原生签名验证、运行件验签走生产实现，没有伪装为本轮在线下载。先用原冻结词典构造旧 `ac6055…e51a` 测试代，再由新源码复用该 backend 生成 `63a0d4…c2ac` 新代；旧词典只作为测试历史输入存在，不进入当前规则模块。
- 新 trusted config 同时校验旧/新代；runtime reader 先选择旧 cache，再选择新 cache，两个精确 hash 均成立。后端 `runtimeSha512/originalSha512` 不变，旧代 `agy/original.bin/main.js/manifest.json` 四文件摘要不变。
- 生产 `createHubLoader` HTTP 工厂返回 `200`；body 与新 reader 的完整候选逐字节相同，SHA-256 为 `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`，11,826,837 bytes，完整 `vm.Script` 通过。owner 明确使用合成适配器。
- 这份证明补齐的是新缓存身份、历史 tuple 可校验/可选、后端复用与精确 HTTP。此前九阶段的完整 CLI 安装/幂等/回退/精确 app 恢复证据继续按原候选身份保留并复用未变链路；不把此最小构造配置验证表述成再次全程安装事务或真实 GUI。

### 最终放行与未验项

- 放行范围：本报告绑定的新冻结源码中，T30 共享 1.5.2 前端模块、真实 source/rules/cache 绑定、已列消费者与协议/动态输入保护，以及四文件返修和历史缓存兼容。此前 88 条非纯字面量定位、helper/501 断言与九阶段健康范围未因局部返修重复执行。
- 剩余 P3：插件失败 fallback 和权限请求无障碍播报英文；按前述显示 seam 建议留作后续有界工作，不影响本次通过。
- 未验证/未做：真实安装和真实 GUI/辅助技术体验、Windows 原生签名/执行/安装/GUI、全仓规则 audit、全量测试及 Git 提交/推送/tag/发布。Windows EXE 未执行；实际 HTTP owner 合成、官方 manifest 本轮用捕获 fixture 的限制均保留。
- reviewer 全程仅修改本报告。T28/T29 其他未提交工作未重新审查、未回滚；真实 IDE/active/代/备份/共享槽/用户配置及真实进程未操作。最终工程收口与真实安装只读基线由主控负责。
