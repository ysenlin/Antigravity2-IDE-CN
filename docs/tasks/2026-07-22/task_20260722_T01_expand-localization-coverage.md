# T01 - 基于 antigravity2-cn 对照扩展本项目汉化覆盖

> 角色：coder
> 负责人：汉化补丁与词条规则
> 需要技能：implementation-verification、code-review-checklist、git-workflow、codegraph-navigation（若 Codegraph MCP 在执行时可用）
> 状态：review_passed
> 风险等级：L2
> 审查策略：coder 完成自测后，必须由独立执行实例的 reviewer 二审；无需 architect 三审。

## 目标

以 `D:\project\antigravity2-cn` 的简体中文词典覆盖域为调研参考，逐条盘点其可迁移的用户可见文本范围，并在不改变本项目补丁架构的前提下，补充 Antigravity IDE 当前版本 bundle 中可精确匹配的汉化规则和必要的 NLS/扩展翻译。

## 背景与范围判定

本项目基线为 `dev@af319df`。本项目的唯一硬编码替换真相源是 `translations/patch_rules.json`：`extension.js` 与 `patch_zh.py` 都必须从它加载规则，分别对 `out/main.js`、`out/jetskiAgent/main.js`、`out/vs/workbench/workbench.desktop.main.js` 应用精确替换；`out/nls.messages.json` 必须继续通过 JSON 解析修改。

对照仓库 `D:\project\antigravity2-cn` 面向 Antigravity v2.3.1 的 Electron/ASAR 注入架构，词典按 `common`、`page_settings`、`page_agents`、`page_mcp_knowledge`、`page_workspaces`、`menu_nav` 分域。它是**覆盖范围的候选来源**，不是可复制的实现、规则格式或第二真相源。两个软件本体和 bundle 结构不同；不得照搬其 `localization_engine.js`、ASAR 重包、DOM 观察器、系统菜单/托盘/加载页注入或安装程序逻辑。

本任务的完成定义是：每个对照域都给出有证据的「适配」「不适配」或「待目标版本原文出现」结论；已适配的候选均以目标 IDE 原始 bundle/NLS/扩展原文为准生成精确规则，并由两种补丁入口和隔离的真实样本副本验证。

## 允许修改

- `extension.js`
- `patch_zh.py`
- `translations/**`
- `tests/**`
- `README.md`、`CHANGELOG.md`（仅在用户可见覆盖说明或版本说明确有变化时）
- 本任务文件（更新实施清单、盘点结论、验证记录和 reviewer 报告链接）

## 禁止修改

- `D:\project\antigravity2-cn/**`（只读对照，不得修改、暂存或提交）
- `product.json`，以及任何 Antigravity IDE 已安装目录、`app.asar`、可执行文件、系统语言包、用户配置或运行数据
- `.git/**`、`node_modules/**`、`dist/**`、`build/**`
- 不得新增第三方运行时依赖、ASAR 解包/重包流程、全局 DOM 文本替换、模糊正则替换或第二份硬编码规则表

## 实现清单

1. [x] 在本任务文件的“覆盖盘点”表中，逐一读取对照仓库 `dicts/*.json` 的每个词条，记录其所在域、英文原文/语义、目标 IDE 的候选原文位置和结论。结论只能是：`适配`、`不适配（架构/产品差异）`、`待目标版本原文出现`。每个 `适配` 项必须给出当前目标 IDE 原始样本或可重复搜索证据；不要按词典文件数量、截图或主观相似度宣称覆盖率。
2. [x] 优先盘点六个对照域：公共界面、设置、Agent、MCP/知识、工作区、菜单/导航；再分别检查本项目的 Settings（`out_main`）、快速设置/Agent（`jetski_main`）、Chat/Workbench（`workbench`）、NLS 与扩展贡献翻译。对照词条如果只在 v2 的菜单、托盘、登录/安装向导、加载页或 ASAR 私有 DOM 出现，明确标为不适配，不创建伪规则。
3. [x] 仅把在当前 Antigravity IDE 原始 bundle 中逐字存在的原文加入 `translations/patch_rules.json` 对应模块。规则的 `old` 必须是足以唯一定位的原始 JS 片段，`new` 必须保留变量名、插值、属性名、控制值、转义、JSON/JS 语法和占位符；按原文长度降序的现有应用语义不得被破坏。不得以裸词（例如 `Settings`、`Agent`）或会跨上下文命中的短子串替换。
4. [x] 对不属于三类 bundle 的稳定界面文本，优先补入现有 NLS/扩展翻译机制：NLS 修改必须使用 JSON 解析；扩展翻译必须保持现有 i18n 文件结构。不得以修改当前生效的 VS Code 基础语言包来扩大覆盖。
5. [x] 保持两个入口的行为一致：两者继续加载同一 `translations/patch_rules.json`，目标模块映射、补丁版本/标记、备份/恢复、校验和更新及 NLS 路径的既有安全边界不得回退。若确需调整入口逻辑，先证明两个入口对同一隔离样本的最终内容、标记和备份结果一致。
6. [x] 为本次新增规则补充定向自动化测试。测试必须覆盖精确源串、期望中文、所属模块，以及「对照仓库有词但目标原文不存在/产品语义不同」不会被添加或误替换的负向样例；不得只断言规则总数。
7. [x] 增加冲突边界测试：至少覆盖一个前缀/包含关系、一个含占位符或模板插值的文本、一个权限值/机器值必须保持英文的选择器，证明长规则优先、可见标签被翻译而协议值不变，且没有破坏 JS/NLS JSON 语法。
8. [x] 在用户安装目录以外创建临时副本，对实际、未打补丁的 Antigravity IDE bundle/NLS 样本执行补丁验证。样本必须来自当前支持版本的安装副本或其 `.bak` 原始备份，记录来源版本、SHA-256 与复制后的临时路径；严禁直接对安装目录运行 `patch_zh.py` 或扩展。若本机没有可验证的原始样本，记录为真实链路测试缺口并交 reviewer 判断，不能伪称已经实机验证。

## 覆盖盘点

| 对照域 | 对照来源 | 本项目目标面 | 结论与证据（实现时填写） |
| --- | --- | --- | --- |
| 公共界面 | `dicts/common.json`（508 条） | 三类 bundle、NLS、扩展 i18n | 已逐条枚举。基线按“完整源串位于旧规则且参考中文位于新规则”可严格证明 239 条；当前 1.107.0 原始 bundle 复核后，适配了安装/打开 IDE、项目选择、永久删除、会话标题、导出交付件、订阅计划、命令执行等精确上下文，并修复 Battle Mode、交付件、欢迎说明等截断译文。`Agent Manager`、系统托盘、2.x 通知注入等判定为不适配；日志/高频短词保持待目标上下文出现。 |
| 设置 | `dicts/page_settings.json`（496 条） | `out/main.js`、`jetskiAgent/main.js`、NLS | 已逐条枚举。基线严格规则覆盖 261 条，另有 1 条 NLS；对未证明项逐一检索原始 bundle。适配并修复终端/文件/MCP 权限说明、默认自定义项、模型配额、预算百分比、主题切换、工作区删除确认等；Browser Allowlist、Best-of-N、CitC、2.3.x 新套餐页等原文不存在，标记待目标版本或不适配。 |
| Agent | `dicts/page_agents.json`（35 条） | `jetskiAgent/main.js`、Workbench Chat | 已逐条枚举，基线严格覆盖 17 条。适配 `No Custom Agents or Plugins`、技能说明和完整动态权限按钮；2.x 独立 Agent Manager 的创建/运行/停止/详情页在当前 bundle 无同源文本，判定不适配。 |
| MCP/知识 | `dicts/page_mcp_knowledge.json`（12 条） | `jetskiAgent/main.js`、Workbench Chat | 已逐条枚举，基线严格覆盖 6 条。修正 `Installed/Add/No MCP Servers` 与三模块 `Knowledge Generation` 的泛化错译；完整 `Search for MCP servers to add...` 已由长规则覆盖；`Loading knowledge items...` 在 1.107.0 原始 bundle 不存在，标记待目标版本。 |
| 工作区 | `dicts/page_workspaces.json`（14 条） | Workbench、NLS | 已逐条枚举，基线严格覆盖 10 条。修复项目/工作区完整说明，新增文件夹空状态、项目选择与保留动态计数的永久删除确认；2.x 会话工作区私有页面无等价入口的条目判定不适配。 |
| 菜单/导航 | `dicts/menu_nav.json`（63 条） | Workbench、NLS、扩展翻译 | 已逐条枚举，基线严格覆盖 47 条。修正工作区选择器、命令面板并为 NLS 增加 `Open Command Palette`；2.x Electron 系统菜单、托盘、加载页与 Agent Manager 导航判定不适配，不引入 ASAR/DOM 注入。 |

### 盘点口径与根因

- 两组只读审计分别枚举 `settings/agents/workspaces` 的 545 条（543 个唯一英文源串）和 `common/menu/MCP` 的 583 条（581 个唯一英文源串），合计覆盖六个词典文件的全部 1128 条记录。严格规则文本口径的基线证明率约为 53.0% 和 50.1%；该数字只用于定位差异，不等同产品最终覆盖率。
- 可推翻检查使用本机 Antigravity IDE 1.107.0 的三份未打补丁 `.bak`；许多“未证明”词条在目标 bundle 中完全不存在，说明主要差异来自产品架构，而不是都可迁移。
- 实际根因还包括：同模块存在 29 个重复源规则；真实补丁按长度稳定排序后由前一条先命中，而旧测试将数组转为 `dict`，只观察最后一条，导致测试看到完整译文、运行时却应用前面的截断译文。

### 实施结果

- 相对 `origin/dev@af319df`：新增 34 个经过原始 bundle 精确命中的唯一源规则；修正 82 个目标映射集合；清除全部 29 个同模块重复项；将 1 个不安全的预算英文后缀规则替换为保留动态数值的完整 React `children` 规则。
- 当前唯一规则数：`out_main` 563、`jetski_main` 830、`workbench` 641，三个模块重复源均为 0。
- 修复权限确认模板的完整契约：保留命令 `${x}` / `${I}` / `${A}` 与项目范围条件 `${xe}` / `${Se}` / `${We}`；未改变 `allow/ask/deny` 等机器值。
- JS 与 Python NLS 入口同步增加 `Open Command Palette` 和 `Remove from context`，仍通过 JSON 解析修改 NLS。
- 修复 Python Windows checksum 相对路径：由混用 `/` 的字符串截断改为 `os.path.relpath(...).replace(os.sep, '/')`，与 JS `path.relative` 语义一致；隔离测试从更新 0 项恢复为更新 5 个预期键。

### 验证记录（coder）

| 命令/链路 | 最终结果 |
| --- | --- |
| `python -m unittest discover -s tests -v`（`PYTHONUTF8=1`） | 24 tests，24 passed，0 failed/skipped；包含唯一源、正向/负向、动态变量、机器值、NLS 与真实 `.bak` 临时副本测试。 |
| `node --check extension.js` | 退出码 0。 |
| `python -m py_compile patch_zh.py tests/test_patch_regressions.py` | 退出码 0。 |
| Node 解析 `package.json`、`translations/main.i18n.json`、`translations/patch_rules.json` | `JSON OK`。 |
| 全量真实样本临时补丁 | Antigravity IDE 1.107.0；`out_main` 513/563、`jetski_main` 746/830、`workbench` 584/641；三个补丁副本 `node --check` 均为 0。未命中项属于兼容的其他 bundle 变体，未伪报成功。 |
| 原始样本 SHA-256 | `out_main` `e0bb74db26d83935feba0e2eb2c952cab7fe97ec47726cafae109eb19487d303`；`jetski_main` `c4964613465269905b447be8b8d6280046560d3b218ecd61f2fb5a2dcf33fc09`；`workbench` `c4f6bb9899e90504a3fd1cf33c79f02b607fef4d508dd581d6577e27a22a8ef8`。验证前后均未变化。 |
| `git diff --check` | 退出码 0。 |

真实样本副本由 `%TEMP%\antigravity-final-*` 的唯一 `TemporaryDirectory` 创建，补丁时在该目录内创建 `.bak`，验证退出后自动清理；未运行安装目录上的 `apply_patch()`、未写 `product.json`、用户语言包或对照仓库。

### Coder 自检

- 改动仅位于任务允许范围；对照仓库和安装目录均保持只读。
- `patch_rules.json` 仍是三个 bundle 的唯一硬编码规则真相源，JS/Python 均按原文长度降序应用。
- 所有新增源规则都在 1.107.0 原始样本中按预期次数命中；短词、日志子串和 2.x 私有 DOM 词条未加入。
- 动态模板保留变量、条件、机器值与 JS 语法；NLS 仍以 JSON 解析方式修改。
- 已完成 coder 自检；独立二审结论见 [`docs/reviews/review_20260722_T01_expand-localization-coverage.md`](../../reviews/review_20260722_T01_expand-localization-coverage.md)。本节不代表 reviewer 结论。

## 验收标准

- 对照仓库全部六个词典域已逐条盘点，且每项都有可复核结论；没有把不同软件的 DOM/ASAR 注入能力计入本项目覆盖率。
- 每个新增汉化规则都能定位到目标 IDE 当前原始文本及唯一目标模块；`patch_rules.json` 可解析，源/译文均非空，没有重复源规则或会改变内部协议值的替换。
- `extension.js` 和 `patch_zh.py` 仍由同一规则文件驱动；新增内容不产生入口间的规则集或补丁结果分叉。
- 新增正向、负向、边界与原始样本回归测试均已在最终代码上通过；标准单元测试、JS 语法、Python 编译和 JSON 解析全部通过。
- 真实样本验证只修改临时复制品，并证明至少一个新增规则在实际原始样本中命中、输出保持可解析；缺少原始样本时如实记录来源、查找路径和未能验证的影响。
- `git diff --check` 通过，改动仅位于允许范围；无 `product.json` 或对照仓库改动。

## 验证命令

```powershell
# 执行目录：D:\project\Antigravity-IDE-cn
python -m unittest discover -s tests -v
node --check extension.js
python -m py_compile patch_zh.py
node -e "for (const p of ['package.json','translations/main.i18n.json','translations/patch_rules.json']) JSON.parse(require('fs').readFileSync(p,'utf8')); console.log('JSON OK')"
git diff --check
git status --short
```

真实样本验证应作为新增测试的受控入口运行，不得直接运行 `python patch_zh.py` 或在安装目录激活扩展。命令必须接收临时复制品路径（或在测试内用 `TemporaryDirectory` 创建），并在输出中报告样本版本/哈希、命中规则、备份和解析结果。

## 验证契约

| 类型 | 契约与成功判据 |
| --- | --- |
| 正向 | 新增候选在目标模块的完整原始片段命中，输出含指定中文，补丁标记与备份符合现有约定。 |
| 负向 | 对照词条仅存在于 v2 私有 ASAR/菜单/托盘/加载页，或目标 bundle 不含该精确源串时，不产生规则、不命中、不修改文件。 |
| 边界 | 短串不会抢先覆盖长串；占位符、模板变量和权限机器值保持不变；NLS 读写后仍能由 JSON 解析。 |
| 回归 | 既有 Settings、权限下拉框、安全模式、NLS、活动语言包合并和 checksum 测试继续通过。 |
| 真实链路 | 仅对安装文件的临时副本运行；验证后重新读取副本并执行 JS/JSON 解析，不写入真实安装路径、用户配置或 product.json。 |

- 命令执行目录：仓库根目录。
- 前置条件：`python`、`node` 可用；真实样本必须是已确认未打补丁的当前支持版本文件，或对应 `.bak`，且可读取。
- 是否会修改运行态数据：标准测试不会；真实样本测试只写入临时目录和该目录内的备份。
- 安全隔离方式：每次验证创建唯一临时目录；验证前断言解析后的路径不位于 Antigravity 安装根、用户配置目录或本仓库；结束后由临时目录机制清理。
- 成功判据：所有关键命令退出码为 0，且测试输出来自最终执行结果。关键命令失败时状态为 `blocked`；缺少真实样本须记录为测试缺口，不得伪造通过。

## 收口要求

- 二审报告：[`docs/reviews/review_20260722_T01_expand-localization-coverage.md`](../../reviews/review_20260722_T01_expand-localization-coverage.md)（2026-07-22，未发现阻塞问题；剩余版本兼容性测试缺口见报告）。

- coder 将覆盖盘点表、实际新增规则数、未适配/待目标原文项、每条验证命令的最终输出摘要写回本任务文件。
- coder 完成后将状态改为 `review_pending`，提交独立 reviewer 二审；reviewer 报告写入 `docs/reviews/review_20260722_T01_expand-localization-coverage.md` 并从此处链接。
- reviewer 重点检查精准匹配、三模块映射、两入口同步、真实样本隔离、负向保护及是否误把 v2 专属能力带入本项目。P0/P1 交回 coder；P2/P3 可记录或低风险修复。
- 连续两轮返修未收敛时停止扩展词条，重新评估目标 IDE 版本、样本真实性和规则粒度；不要继续批量猜测字符串。

## 风险与回滚

- 压缩 bundle 随 IDE 版本变化，按对照仓库词典直接套用会导致未命中、误伤或 JS 语法损坏；因此以目标版本原文和隔离样本为准。
- 本任务不得改写安装目录。未来实际部署仍沿用既有首次备份、`--revert` 与 JSON 精确更新校验和的流程；若新增规则导致样本验证失败，只回退本任务新增规则/翻译与测试，不回退用户或 IDE 文件。
- 未做事项：不承诺将 v2 的系统菜单、托盘、登录/安装向导、加载页完整复刻到 VS Code 衍生的 Antigravity IDE；这些属于产品与架构差异，只有发现本项目存在等价、可精确定位的目标文本时才另行适配。
