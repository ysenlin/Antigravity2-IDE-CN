# T30 - agy 1.5.2 前端汉化适配

> 角色：coder
> 负责人：前端规则与动态消费者；主控官方样本与隔离链路验证
> 需要技能：auditing-antigravity-localization、implementation-verification、git-workflow、ponytail
> 状态：completed（源码与隔离验证、独立审查、主控验收完成；未实装/发布）
> 风险等级：L2（词典与内容映射；不改变安装/准入安全机制）
> 审查策略：独立 reviewer；主控最终核对规则、动态准入和授权边界

## 目标与背景

用户要求将 1.5.2 前端适配为中文，延续 T29 官方身份动态准入、精确前端映射和旧代保留。T29 取证时，官方 macOS 1.5.2 的新前端 SHA-256 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`，11,784,948 bytes，按未知前端保留英文。本轮增加新内容映射与词典，不将后端重新锁为版本白名单。

## 授权与禁止事项

仅源码、本地文档和非破坏性隔离验证。真实 IDE 仍用本机已实装 1.5.1，不写真实安装/active/代/备份/共享槽/用户配置，不控制真实进程，不发送业务消息，不提交、推送或发布。T28/T29 全部未提交改动为起始基线，不能回滚、改写旧 profile/前端 tuple 或历史词典。

## 允许修改与所有权

- 前端 coder：新增 `translations/rules/agy_hub_web_152/`、修改 `translations/rules/index.json` 和 `rules_loader.js` 声明；新增 `tests/test_hub_152.js` 与必要 `tests/fixtures/hub-152.json`，更新 `package.json` 测试入口；在 `managed_agy_profiles.js` **仅新增 frontend tuple**，不增加 1.5.2 raw 静态 profile。
- coder 同步 `tests/test_patch_core.js` 的虚拟 HTTP 模块/原生路径断言，以及 `tests/test_patch_regressions.py` 的可选 HTTP 模块/显式样本声明；仅新增 152 模块，不放宽断言。其他断言若因新增模块失配，先说明范围；禁止放宽业务或安全门禁。
- 主控：本任务、根/翻译目录规则中的当前模块说明、README/CURRENT、官方样本与临时原生验证、最小治理同步。独立 reviewer 只写自己的报告。
- 不修改 T29 准入/运行时/CLI 行为、不新增依赖、不重复词典源、不为规则迁移实现通用框架。文件保持单一活跃写入者。

## 实现清单

1. [x] 核对两平台官方资产摘要，严格提取原文；内容相同才共用模块。
2. [x] 对照 1.5.2 原文迁移已确认 UI seam，审计变化/新增界面；旧规则仅作线索，不机械复制压缩符号。
3. [x] 新词典完整消费、无重叠、完整 classic JS 解析与实际消费者分支验证；保留协议/遥测/回调/动态字段。
4. [x] 新 source/rules/cache tuple 精确绑定；生产 audit、定向正负向/回归、隔离生产 HTTP 实际响应验证。
5. [x] 原生临时 app 中动态准入 1.5.2、中文缓存/可信 tuple、幂等/回退/精确恢复，以及 T29 原文代仅刷新前端验证；不切换真实后端。
6. [x] 独立审查、最小治理和文档同步、真实安装只读基线保持，主控验收。

## 验收标准

- 新模块名 `agy_hub_web_152`；两平台若原文不同必须分开绑定并向主控报告，不假定版本号相同就内容相同。只新增前端内容映射，沿用 T29 官方动态准入。
- 每条 source 在官方原文中确立稳定 UI 上下文和预期计数；生产编译器完整消费所有出现。缺失、重叠、错误原文/缓存/规则摘要继续拒绝，不吞错误或模糊替换。
- 设置、账户、模型、权限、浏览器、会话/工具、MCP、插件与任务状态按可证实的显示分支覆盖；原文新增/变化及无法安全静态覆盖项明确记录，不以规则数声称 UI 百分比。
- 保留协议键和解析器（特别是 T28 `Skipped` 消费者回归）、纯遥测 setting/tab/field、命令/模型 ID、URL/路径/变量/占位符、第三方 payload、复制/认证/删除/导航动作及未知内容。
- 静态替换不能改变逻辑，动态映射须展示字段白名单，已授权未知输入原样返回。新增或调整 helper 要复核完整 JS 语法和原文/候选两侧分支。
- 旧 1.4.12/1.5.0/1.5.1 词典、历史 tuple/受管代保持；T29 original 1.5.2 已准入代可离线保留。显式安装可从同一受管 original.bin 仅刷新中文前端，不从共享槽或 PATH 选后端，原件/运行件和旧代不变。

## 验证命令与证据

仓库或冻结临时源码执行；测试样本/候选置系统唯一临时目录，不进入仓库，不执行 Windows EXE。

```bash
node --test tests/test_hub_152.js tests/test_hub_151.js tests/test_native_rule_audit.js
npm run rules:audit -- --sample-dir <隔离样本> --rules <显式152定向规则>
npm run governance:check
git diff --check
```

按实际接口显式设置双平台 raw / 1.5.2 和旧前端样本环境变量，缺样本跳过如实记录。主控使用已核验 Google 签名原件、干净完整 app 和实际 bundled Electron，在独立 app/home/backups/locale 运行生产 CLI 及 HTTP 工厂；owner 如用合成适配器须明确，不称真实 GUI 通过。不能以五原生模块规则为空的定向 audit 宣称全仓审计通过。输入未变的 T29 安全/运行时证据复用，不全量重跑。

## 样本与恢复边界

证据根为系统唯一临时 `agy152-adapt-ohqge2zo/`。已复用 T29 经验证的官方 Mac archive/raw/main.js，并重新查询平台清单、单独获取 Windows 官方 raw 核对摘要。保存本轮 12 个起始文件副本/工作区状态，以及真实安装 40 个关键路径只读基线，结束后确认不变。

失败仅处理本轮临时文件/候选，不覆盖旧产物。临时事务须精确恢复或保留失败证据；真实 app、后台服务与会话保持。两轮返修仍不收敛时重查原文/规则唯一源与验证契约，不继续机械补丁。

## 新版边界审计重点

- 独立只读差异扫描确认下载审批为 1.5.2 新界面：一次/本次运行/永久允许的显示文案可译，但 action、scope、域名/URL、`download_url`、`resolve-download`、`downloadId` 等协议值不变。下载明细解析器的 `File/From/Redirected from/Type/Save to` 标签识别不翻译；显示层可映射标签，冒号后 value 原样。
- MCP provider 认证新增“改为粘贴授权码”的显示分支；provider 名、auth code/URL、切换与提交 API/回调不变。`Resource not found`、`is read-only`、`PAGE_CHANGED:` 等协议/浏览器错误不按 UI 固定词翻译。
- 浏览器 URL 栏新增 inspect/comment 模式按钮；可译 aria/title 两态，保留 mode/退出动作。首页问候、引导页、任务 focus/timeline、套餐升级及 Drive 设置分支按新版真实结构核对。
- 上述为待实现/复核的观察与契约，不代表实际 UI 已验证；规则/消费者测试、实际消费和独立 reviewer 收口后再记录通过。

## 关机检查点（用户明确暂停）

用户要求“设立一定保存节点，我要关电脑了……换个地方再继续”。本轮停止新任务，不提交或推送；待后续指令恢复。恢复入口见 [T30 检查点交接](../../work/2026-11-06/T30-checkpoint.md)。

- 生产实现已冻结：18 分片 / 868 条，26 个 coder 文件与 279 文件完整源码快照相符；快照 SHA-256 `780a5a54179152673dcdf996e5a11056c084a8972db9263e631530c909958030`。
- source `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878`；rules `64ae2f22fd6666aeb2d353273608b2c87be81a4aab1ff9671bf467096ffe7e7b`；cache `ac60559f852f951f88eef4ac348a2e615d1bb068f663a338eb7e61b145d0e51a`（11,826,777 bytes）。两平台官方 1.5.2 原文逐字节相同。
- coder 定向测试 37/37、模块路径 1/1、Python coverage 2/2；定向生产 audit 868 声明/出现、0 缺失/重复/重叠，完整候选语法通过。非全仓审计，不是真实 UI。
- 主控原生隔离双流程已退出 0，九阶段完成：新机器式动态 1.5.2 中文安装/新 temp app Electron 精确中文 HTTP 交付/幂等及完整恢复；再从 T29 原文 1.5.2 代离线只刷新前端（后端和旧代不变）/跨进程及幂等/回退原文旧 tuple/回退中文 tuple/完整 app inventory 与严格签名恢复。HTTP owner 为合成适配器；`native-localization-proof.json`。
- 独立 reviewer 已单独执行新 152 测试 20/20，尚未完成非 literal AST 差异及两项 P3 offset 独立消费者复核、主控原生证据收口；不能称最终审查通过。已要求 reviewer 保存 partial 报告并停止新测试。
- 两项 coder P3：共享日志/显示的 `Failed to add plugin.` fallback、权限请求 aria 英文提示；不要为清除英文直接改协议/日志或权限 action 值。由后续独立审查确认边界。
- 本机仍为既有 1.5.1；本轮没有真实安装、后端切换、进程控制、业务消息或 Git 发布。

## 检查点恢复

用户以“开始吧，继续”恢复本任务。已只读核对持久检查点的 279 个冻结源文件、当前 26 个实现/测试文件均与保存摘要一致，原生九阶段最终 proof 已保留；恢复临时路径指针至持久证据，不从归档覆盖工作区。真实安装 40 项基线全部不变。继续剩余独立审查、必要返修和文档验收，授权仍不包括真实实装或发布。

## 实现与验证证据

本节记录关机前修前候选的完整验证；返修后的当前身份和受影响验证见文末，未变的安装事务证据继续复用。

- 新模块 18 片 / 868 条。相对 1.5.1 的 835 条：809 个结构锚点经新版真实原文迁移、24 个变化锚点重建、2 个上游删除的 aria wrapper 退役，另补 35 个新增/扩展上下文。保留既有旧词典/tuple，未增加 1.5.2 raw profile；T29 准入、runtime、CLI、Hub 与 core 五文件与其冻结实现逐字节一致。
- 新界面包括问候/引导页、任务 focus/timeline、套餐/Drive 设置、下载审批与明细、MCP/授权码流程、GitHub 配置入口和浏览器元素批注。协议、权限作用域/动作、认证值、纯遥测及第三方实时内容保持；规则数不是 UI 覆盖率。

| 验证 | 实际结果与证据边界 |
|---|---|
| 双平台官方 1.5.2 原件 | 各自官方清单摘要验证、生产严格提取，前端逐字节一致；Windows EXE 未执行，未用 macOS 代替 Windows 原生签名结论；`official-platform-artifacts.json` / `shared-frontend-proof.json` |
| `node --test tests/test_hub_152.js tests/test_hub_151.js tests/test_native_rule_audit.js` | 37 passed / 0 failed / 0 skipped；显式双平台 raw 和 151/152 前端样本，含实际组件/回调、868 完整消费及完整 classic JS 解析；`frontend-tests.log` |
| 生产定向 `rules:audit` | 868 声明/出现，0 缺失、重复、重叠；五原生模块为空列表，只审计 152，非全仓通过；`rules-audit.log` |
| 原生路径模块定向测试 / Python `LocalizationRuleCoverageTests` | 分别 1/1、2/2；`module-path-test.log` / `python-localization-coverage.log` |
| 实际 bundled Electron 原生双流程 | 九阶段全部完成、退出码 0：动态新机 152 中文安装→新 temp app Electron 的 reader/HTTP 精确中文缓存→幂等/精确恢复→T29 原文 152 代→离线只刷新前端→跨进程/幂等→原文旧 tuple 回退→中文 tuple 回退→全 app inventory/严格签名恢复；`native-localization-proof.json` / `native-localization.log` |
| 原文代升级中文 | 后端版本、原件/运行件 SHA-512、title 和旧代文件不变；共享槽/显式 managedSource 为 151 仍只刷新原受管 152，零 fetch；两代均保留可校验回退。HTTP owner 为合成适配器，非真实 GUI |
| 恢复一致性 | 279 个冻结源码、26 个所有权文件摘要一致，真实安装 40 项基线保持；已通过且输入未变的验证复用，不扩大重跑全量 |

修前证据已持久保存在关机检查点的 `t30/`，完整来源见检查点交接及自检报告 `frontend-152-self-review.md`。恢复后的返修和最终收口证据另存下述私有目录；没有真实实装、Windows 原生链路或 Git 发布结论。

## 续审有界返修

续审定位一项本轮迁移引入的 P3 展示错误：1.5.1 的 `uDc` 中 `C` 为 `renameProjectsToWorkspaces` 布尔，而 1.5.2 `YFc` 中布尔改为 `E`，`C` 为非空字符串 `workspaces/projects`。152 第 08 片零基规则 78/82 的四处新增中文条件仍使用 `C?`，导致 projects 模式空态误标为工作区。根因是迁移目标中新增条件引用了旧压缩变量，不是 1.5.1 旧词典原有错误。

主控决定有界修复：仅修改上述两个 152 target 的四处显示判断，新增真实 consumer 的两个模式及四类空态回归，并增加独立 152 rules/cache 身份与测试。新 tuple 优先、原 `64ae…/ac605…` tuple 完整保留；不复制历史词典。1.5.1 旧规则/tuple、原文 source 和 T29 安全代码保持。原关机检查点与九阶段结果保留为修前健康安装链证据，不能再将其缓存摘要当作返修后的最终候选；新代码补实际消费/语法/HTTP 字节及必要原生缓存验证，不重复全部未变安装/回退范围。

返修证据另存私有持久目录 `2026-11-06-T30-resume-c6u3g8vw/`，旧检查点不覆盖。其余独立审查已完成原文/候选完整 AST、88 条非纯字面量规则、10 个 helper 和 3 个白名单/本地对象声明、501 条反例，以及九阶段原生证据复核；未发现 P0/P1。两项原有 P3 英文遗留可独立记录非阻塞，具体以最终 reviewer 报告为准。

## 返修后最终候选证据

- 官方原文 source 不变；当前 rules SHA-256 `c72a33f3e6e7f98a06e15ee8e6c7e18a6f0ecdd68fff19172d485a5accf7eeeb`，cache SHA-256 `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`，11,826,837 bytes；仍为 18 片 / 868 条。
- 修前回归实际失败，projects 模式错误显示“没有匹配的工作区”；四处判断修为 `C === "workspaces"` 后，真实分支测试覆盖 projects/workspaces、本地查询有无结果、remote 查询有无文本、无项目空态，以及选择 ID/回调。日志为 `project-selector-pre-fix-failure.log` 与 `project-selector-after-target-fix.log`。
- 最终定向套件 **38 passed / 0 failed / 0 skipped**，显式官方 151/152 raw 和前端样本；152 完整消费 868 条、完整 `vm.Script`，151 仍消费 835 条且旧摘要不变。见 `152-151-native-focused-tests.log`、`production-152-hash.log`。返修后生产定向 audit 为 868 声明/出现、0 缺失/重复/重叠；五原生模块为空列表，仍非全仓审计。
- 冻结返修源码 `source-repaired-_i3j06_w/`，279 文件 manifest SHA-256 `6e0aab84dac5e7cb668955d36512cba98011d380506fa94886110a62b7e7c1bc`；相对检查点只有四个返修实现/测试文件及 README/CURRENT 文档变化。`repair-incremental.diff` 保存四文件增量。
- `native-cache-check.cjs` 在实际 bundled Electron 中通过：捕获的官方 manifest fixture 配合真实 archive/raw 原生签名校验；后端原件/运行件字节复用，旧代四文件保持，新旧缓存 tuple 均可校验和由 reader 选择；生产 HTTP 200 正文精确等于新缓存，并通过完整语法解析。见 `native-cache-proof.json`、`native-cache.log`。仅构造隔离配置与 active；owner 为合成适配器，未重放完整 CLI，健康安装/回退事务复用修前九阶段证据。
- 结束前真实安装、active、两代、备份和语言配置 **40 项基线 / 0 变化**，`live-baseline-final.json`。本机保持既有 1.5.1；未做真实 T30 安装、Windows 原生验证、进程控制、Git 提交/推送或发布。

## 最终审查与主控验收

- 独立 reviewer [最终报告](../../reviews/2026-11-06/review_20261106_T30_agy152_reviewer.md) 为 `review_passed`；项目选择器 P3 已闭环，无新增 P0/P1/P2。另两项非阻塞遗留为插件失败共享 fallback、权限请求无障碍播报英文，保留日志/协议和动态 payload，不声称全 UI 已汉化。
- reviewer 独立验证真实 consumer 与 tuple 两项通过、显式官方样本完整编译一项通过，确认 868/868 消费、完整语法和当前摘要；四文件增量、旧 tuple/151 保持、新原生 cache proof 均完成复核。此前 88 条 AST 差异、helper/白名单、501 反例及修前九阶段证据不重复重跑。
- 主控最终接受源码交付：两平台原文相同才共用模块；不新增后端版本锁定、不通过 PATH 选择 agy CLI、不自动切换内核，旧代与历史 tuple 保留。当前新缓存具有独立身份并经实际 Electron/生产 HTTP 验证。
- `npm run governance:check` 通过（20 个关键路径），`git diff --check` 退出 0；26 个实现/测试文件中恰四个返修、22 个保持检查点字节。T28/T29 并发工作保留，未暂存或提交。
- 结论仅覆盖源码、干净样本和所述原生隔离链路；Windows 原生签名/安装、真实 T30 安装与 GUI、Git 发布均不在本次完成结论内。
