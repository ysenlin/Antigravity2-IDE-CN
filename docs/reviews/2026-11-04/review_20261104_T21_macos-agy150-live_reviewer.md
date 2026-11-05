# T21 macOS agy 1.5.0 独立审查

- 状态：`review_passed`，代码、样本、临时事务及主控真实安装/有界 UI/最终 HTTP 证据复核完成；结论限于本次固定版本及观察范围，不代表完整 UI 覆盖或代替 L3 最终架构验收。
- 结论：当前无 P0/P1 阻塞项；T21 的 macOS 固定版本实测证据闭环完成，范围和剩余风险见末节。
- 范围：T20 签名返修、macOS 实际目标选择、1.5.0 固定身份、平台绑定前端分片、隔离完整 CLI 事务及回滚证据。审查者只读生产实现和临时证据，仅写本报告；未写真实安装、进程、配置或外部程序。
- 源码：基线 `9699171a131590110fdac914f029e7c107b6f187` 加 T21 改动；最新审查不可变 `candidate-source-v3`，218/218 文件逐项 SHA-256 一致，生产文件与当前工作区一致。生产清单标识 `50248c2511e6a42cc00193dbe7d880bc45a11296f0c86f9f1c909bcc6d1cf112`，运行时清单标识 `e86c8116345e899e4bd227a35e307a9ef8c5d375dfcba39d4ba5fdbadb7a59c2`。v2 首轮门禁和 v3 六类补词增量证据分列如下。
- 证据根：系统临时目录 `ag260-T21-mac-jnf6rO`。临时目录可能被系统清理，以下保留实际结果及证据层级。

## 核心与平台边界

- `external_agy_transaction.js` 将原件签名 requirement 改为 inline `=`，保留严格验证及 Google Developer ID 约束。macOS 只解析 IDE 实际使用的 `.gemini/bin/agy`；Windows 双路径歧义拒绝及单 `.local` 路径语义保持。
- darwin 固定身份为 1.5.0 官方原件及确定性本地候选；未知候选仍拒绝。官方原件与本地 ad-hoc 候选维持不同签名契约，备份绑定、文件/进程重查、锁和失败回滚未放宽。
- `injectHubLoader` 同时绑定 darwin 的 1.5.0 原文 SHA-256 与对应规则（首轮 861 条，v3 为 864 条）。运行时在翻译及静态交付前继续验证 IDE、二进制、owner 与完整原文；错平台原文拒绝翻译。Windows 固定身份和原 826 条分片均未改变。
- `rules_loader.js` 仍要求五个原生模块，附加 HTTP 模块保持可选；已声明模块仍受缺片、未知模块、路径边界和重复 source 校验。
- Python 与原生审计调用生产 `normalizeExactRules` 适配 LF/CRLF；HTTP 审计保持严格字面匹配。fixture 使用物理临时根，未放宽生产链接门禁。

## 发现与返修

### P2 已修复：HTTP 审计错误复用原生换行规范化

- 初次审计修复对全部模块调用 `normalizeExactRules`，但生产 Hub 匹配器保持原字面匹配。审查者独立反例中 LF 的 HTTP 样本与 CRLF 规则精确出现 0 次，审计却返回 `ok=true`、零缺失；当前生产规则实际直接命中，因此不是本候选运行阻塞。
- 主控将规范化限制为原生模块，并增加 HTTP 换行不同仍拒绝的负向断言。审查者复核最终 diff 并独立运行 5 项审计测试全部通过；不再保留此项未修复问题。

### 迁移风险复核

- 迁移阶段发现并修正的 enum、项目标志、时间函数引用及 hover 局部 `q` 复用均纳入复核。hover 现用专用 `_agZhHubProjectId`，真实组件回归同时覆盖项目标签与 `CANCELING` 状态。
- 独立 Acorn 词法检查未见新增未解析自由标识符；对 111,705 个可映射原作用域比较绑定声明，未见新增重复声明覆盖已有绑定。此分析是补充反证，组件执行与完整候选验证仍为主要依据。
- 首次进行中的 disclaimer 测试失败来自原组件自带尾空格。独立执行原/候选证明未知文案、隐私链接及 callback 相同，最终测试改为原/候选等价断言后通过。
- 早期 `c000c908…` 候选已退役，首轮接受候选为 `0d3e9e5d…`；后续 v3 六类补词候选另见末节。

## 首轮审查者独立验证（861 条候选）

| 证据层级 | 命令或检查 | 实际结果 |
| --- | --- | --- |
| 单元/合成事务 | `node --test tests/test_hub_loader.js tests/test_title_prompt_patch.js tests/test_native_rule_audit.js tests/test_patch_core.js` | 首轮快照 108 tests / 98 pass / 0 fail / 10 skip，exit 0；其后新增项目另行验证，不将不同批次数量相加。 |
| 真实外部样本副本 | `AGY_TITLE_SAMPLE=<T21/agy-original> node --test tests/test_title_prompt_patch.js` | 25 tests / 24 pass / 0 fail / 1 skip（仅 Windows 真实样本），exit 0。实际生产 macOS 事务与系统签名覆盖四提示词、二次幂等、Developer ID 精确恢复、原样本保持和双路径隔离。 |
| 系统签名反证 | 系统 strict 验证及 inline Google Developer ID requirement | 原件两项均 exit 0；两个独立目录候选 strict 均 exit 0、Developer ID 约束均 exit 3。原件 SHA-512 `7b573688…cad3e34`，两个候选均 `e39b8c7d…b52e778b`，与生产 pin 相等。 |
| 前端真实样本 | `ANTIGRAVITY_HUB_MACOS150_SAMPLE=<T21/live-original-main.js> node --test tests/test_hub_macos150.js` | 最终 9 tests / 9 pass / 0 fail / 0 skip。861 规则/861 处消费，无重叠；完整经典 JS 解析通过；工具 payload、原始消息接收者、权限值、用户标签、hover 状态、隐私链接与回调得到验证。fixture 原文片段均独立核对属于当前 b883 原文。 |
| 生产加载器样本响应 | 当前生产配置/真实 pinned binary 和 HTTP 原文，仅 owner/product 使用离线 adapter；经生产 loader 的本地 HTTP 响应取字节 | HTTP 200，11,505,178 bytes，全部 861 target 可见，完整脚本解析通过，SHA-256 `0d3e9e5dcc356923d02c6880d091cae18547091d5d2a8cf663fbff4ea8b645bd`。这是加载器样本响应，未冒充真实 IDE owner/UI。 |
| 路径反证 | 在 VM 加载生产外部事务，只记录路径并在首次文件检查停止 | darwin 双路径只触达 `.gemini`；仅 `.local` 返回 absent；Windows 双路径在触达目标前拒绝，单 `.local` 仍解析该目标。 |
| 最终审计回归 | `node --test tests/test_native_rule_audit.js` | 5 tests / 5 pass / 0 fail / 0 skip，exit 0，含原生 LF/CRLF、HTTP 精确行尾、缺失文本和非法 pair。 |
| CLI 恢复后只读反查 | 读取隔离 CLI 当前文件，对照已核验 baseline 原件 SHA-256；系统 strict deep/app 与 Developer ID/external 验证 | 13 app 文件和 1 活动语言包 14/14 exact restore；外部 agy 与官方原件 SHA-512 相等；两项系统验证均 exit 0。 |
| 治理与差异 | `npm run governance:check`；`git diff --check` | 20 个关键路径通过；差异格式检查 exit 0。 |

实际 HTTP 原文为 11,463,990 bytes / SHA-256 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`，审查者独立核对字节并解析。真实监听链来自主控 `live-before-runtime.json`，审查者未操作真实进程。

## 首轮主控完整证据复核

- `npm-test-stable.log`：标准 `npm test` exit 0；Node 156 tests / 147 pass / 0 fail / 9 skip，九项均为 Windows 专属；Python 34/34 pass。v2 快照仅在此后刷新审计脚本及其测试两个文件，安装核心、loader、规则逐字节未变；审查者已独立补验受影响 5 项测试。
- `stable-cli-rehearsal-results.json`、四阶段日志和驱动：隔离 app/profile，使用 app 自带 Electron 调生产 CLI 和系统 codesign，install/idempotency/check/revert 均 exit 0 且 strict app 签名通过；13 app + 1 活动语言包 + 外部 agy 精确恢复，旁侧 `.local` 保持。
- `stable-cli-forced-failure.log`：在外部事务已执行后强制 app codesign 失败，CLI exit 1 并报告完整回滚；驱动严格断言文件保持、恢复后签名和官方外部身份，审查者另行复核恢复后字节与系统签名。
- `rules-audit-final.json`：标准审计 exit 1，不能描述成全绿。全部七模块零缺失，两 HTTP 模块零重叠；仅保留既有三个原生模块 206/265/229 处子串重叠。对应原生规则未改，重叠诊断门禁未移除；这些历史遮蔽风险不由本次适配宣称解决。

## 剩余边界

- 本次真实安装及固定版本链路证据见下。后续其他真实写入仍须重验精确安装、版本/commit、进程、marker/manifest/备份和文件哈希；状态变化应停止，不以本报告替代现场门禁。
- 864 条增量版的真实重装、六类标签及最终 HTTP 正文均已追加；861 条旧候选响应单列保存，没有替代新候选交付证明。
- macOS 1.5.0 的次级设备权限、远程端口和 CEL 等界面仍有披露的 P2 文案覆盖缺口；未触发的业务动作及完整 UI 覆盖未验。未在 macOS 上重跑九项 Windows 专属链路，Windows 身份/旧分片保持是源码与其余离线回归层证据。
- 未执行 Git 提交、推送、标签或发布。本报告不承担 L3 最终架构验收。

## 主控实机证据追补：861 条版安装与真实 HTTP

审查者只读核对新增 `real-install.log` 与 `real-installed-verification.json`；未重跑冻结源码审查，未操作真实安装、进程或界面。

- 主控记录实际 macOS wrapper 首次安装 exit 0；日志显示目标 IDE 2.6.0/指定 commit、五原生模块精确匹配、嵌入 861 条 macOS 前端规则、版本绑定备份、写入及系统重签完成。
- 验证 JSON 的 14 项 app/活动语言包记录全部 `currentMatches=true`、`backupMatches=true`；app strict/deep、外部候选 strict、外部官方备份的 Google Developer ID 验证均成功。外部 manifest 为 `installed`，版本/commit/patchVersion 绑定正确，候选 SHA-512 等于已审查的 `e39b8c7d…b52e778b`。
- `product.json` 的非 checksum 字段及 checksum 键集合保持；安装内 macOS source pin 和规则匹配。此项是主控实机字节/签名证据，不能替代生产 HTTP 交付或 UI。
- `.local` 保持核对使用 T21 本轮初始副本。审查者独立读取该临时副本 SHA-512 为 `7b573688…cad3e34`，与实机验证 JSON 的当前值相等；不将 T20 上一轮 1.4.x 快照误作本轮基线。
- 解锁后主控已观察主要页面中文，并通过原生 DevTools Network 的实际随机重定向 URI 取证生产加载器响应。审查者只读核对 `real-http-delivery.json`，独立读取 `real-served-main.js`：HTTP 200 记录、11,505,178 bytes、SHA-256 `0d3e9e5dcc356923d02c6880d091cae18547091d5d2a8cf663fbff4ea8b645bd`，完整经典脚本解析成功；此为 861 条版本，不能归为后续 864 条版本。
- `real-idempotency.log` 记录真实 wrapper 二次安装为“当前最新版本”；主控记录 exit 0 并已重开。主要页面观察和进程操作来自主控，审查者没有独立操作界面，不将该批观察描述为完整 UI 覆盖。

## v3 六类 UI 补词增量复核

- 范围仅为 Browser 内容标题、四种带用户名问候及空名 Hello 分支、项目改名/资源移除 aria 标签、共享 MCP 权限行编辑/移除标签。相对 v2 仅六文件变化：macOS `03`、`10`、`15` 分片，macOS fixture/测试，以及生产加载器响应 golden 测试；核心、外部事务、Windows 分片和索引未变。
- 审查者逐项比较 v2 与 v3 规则，仅新增 3 条精确长上下文规则并修改已有展示 target。五段新增 fixture 均在当前 `b883…` 干净原文精确出现一次；未进行无关的再次全量作用域扫描。
- 独立执行 `tests/test_hub_macos150.js tests/test_hub_followup.js tests/test_hub_market_labels.js`，显式提供新旧前端样本：24 tests / 24 pass / 0 fail / 0 skip，其中新 macOS 13 项。Browser 用户子节点保持；问候四槽次序、用户名、空名、负数/非法计数、存储写入与未登录分支保持；项目/资源/MCP 行回调、原始实体字段、权限值和对象保持。
- 864 条规则实际消费 864 处，各一次，无重叠；完整 JS 解析通过，候选 11,505,276 bytes / SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`。生产 loader 的新增样本响应测试同步使用该 golden，未将规则声明数冒充消费数。
- 主控 `npm-test-ui-final.log`：Node 160 tests / 151 pass / 0 fail / 9 Windows 专属 skip，Python 34/34 pass；`ui-cli-rehearsal-results.json` 和日志记录隔离生产 CLI 四阶段均 exit 0、strict app 验签成功，13 app + 1 语言包及外部程序恢复、旁侧 `.local` 保持，并再次完成强制签名失败完整回滚。审查者已核对最后输出，未重复执行完整 CLI。
- 当前无新增 P0/P1，v3 增量代码和临时事务门禁通过。后续真实安装及六类标签观察见下；仍不宣称 100% 前端覆盖。

## v3 实机追补：安装、六类标签与最终 HTTP 已核对

审查者只读核对 `real-ui-final-install.log`、`real-ui-final-files.json` 及现有二次日志；UI 观察来自主控真实 CUA/AX，审查者未重新操作真实界面。

- 主控记录最终真实 wrapper 重装 exit 0；安装日志显示完成。14 项 app/活动语言包 `currentMatches`、`backupMatches` 全部 true，app strict 验签成功，嵌入配置精确等于当前 864 条规则；外部候选 SHA-512 保持 `e39b8c7d…b52e778b`，本轮 `.local` 基线保持。
- 主控真实导航 General、Appearance、Notifications、Models（含升级说明）、Browser、项目 Plugins 和 MCP，均观察到中文。本批六类标签逐项观察为“浏览器”、带动态姓名的“你好，…”、“编辑项目名称”、“移除资源”以及 MCP 行“编辑”/“移除”。只导航和读取，没有点击业务编辑、移除或其他服务端动作。
- `real-ui-final-idempotency.log` 记录二次安装为“中文补丁已是当前最新版本”；最终重开后的真实窗口状态由下述 2026-11-05 续验补足。
- 首次 864 条版随机地址正文取样超过路由 TTL 返回 HTTP 404，未计作交付证明。2026-11-05 解锁后，主控从实际 IDE DevTools Network 取得新生成地址并在过期前 GET 成功，见 `real-ui-final-http.json`。
- 审查者独立读取 `real-ui-final-served-main.js`：11,505,276 bytes，SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`，完整 `vm.Script` 解析通过。JSON 记录 HTTP 200、`application/javascript; charset=utf-8`、`cache-control: no-store`；正文与已审查 864 条候选字节一致，最终真实 HTTP 证据缺口解除。
- 主控在关闭 DevTools 后再次观察通用、全局权限、智能体行为、执行及带动态姓名的中文问候，窗口布局正常；今日只读复查记录运行时 v3 未漂移、IDE 2.6.0/指定 commit 正确、外部 agy 固定候选保持、系统 deep/strict 签名通过。审查者本次只核对最终 artifact 和报告，没有重跑代码测试或操作真实界面。
- 固定版本的真实安装、生产响应和有界 UI 观察闭环完成。未发送业务消息、未触发业务编辑/删除；次级页面文案、未观察分支和完整覆盖率仍保留前述边界。未提交、推送、打标签或发布。
- 自动升级兼容和 5–10 秒启动延迟疑虑属于后续讨论分析，不在本次固定版本验收中推导结论，也未由本报告授权新架构实现。
