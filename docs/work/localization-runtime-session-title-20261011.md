# IDE 自动会话标题：隔壁实现追踪与迁入契约

日期：2026-10-11。范围：只读研究；仅新增本报告。未修改产品、测试、二进制、备份、用户会话、Git 引用或 UI。工作区已有 T02/T03/T04 等改动保持不动。按 `defect-investigation`、`implementation-verification` 与 `git-workflow` 区分静态、历史运行态和本轮运行态证据。

## 结论

**事实**：隔壁 `antigravity2-cn/lib/title-prompt.js` 在独立语言服务中替换标题生成 prompt；不是翻译任意生成后的会话名。普通 prompt 要求模型仅返回标题，新增约束为跟随用户请求语言，中文用简体，字母语言保留 3–5 个 title-cased 单词。当前 IDE 的普通模板完整英文命中 1 次、本地化模板 0 次，现有四个 JS bundle 补丁没有覆盖这处生成策略。

**推断**：如果主控新建中文会话仍获得英文自动标题，该语言服务 prompt 是可迁入的最小策略入口。仅凭英文 prompt 不能断言实际输出必然英文，也不能把历史英文会话名当作新 prompt 的生效测试。主根因仍须主控的新会话运行态证据与反证完成后确认。

建议单独 L3 处理普通标题模板，不将 Role、附件模板、toolSummary 一并迁入。本轮未找到标题语言配置或 JS 层生成 prompt；JS 手动重命名接口会写会话 annotations，不能作为无副作用的自动标题策略替代。此结论仅限下列定向检查范围，不声称证明所有隐藏配置均不存在。

## 隔壁实际实现及验证链

| 来源 | 直接证据 | 适用边界 |
| --- | --- | --- |
| `lib/title-prompt.js:7-30, 94-158` | 普通、附件标题及 Role/摘要分别完整匹配；UTF-8 Buffer 计长，目标短于原文则以 `0x20` 空格补齐；未知同族模板/重复命中拒绝 | 可复用提示词意图、等长算法和排他性门禁；不能照搬五模板范围 |
| `lib/title-prompt.js:193-397` | 官方结构门禁、strict hash 或自举 SHA 锁定、`.bak` 与 `.meta.json`、预期补丁整文件比较、恢复官方备份；macOS 先签语言服务 | 隔壁版本/路径/白名单与 IDE 不同；原厂签名将变为本地 ad-hoc |
| `localization_engine.js:156-175` | 标题补丁在外层应用重签之前；补丁或签名失败走安装事务回滚 | IDE 现有事务尚不管理此文件面，不能只挂一个写文件步骤 |
| `tests/installer-governance.test.js:535-724, 815-985` | 等长、幂等、重复/未知模板拒绝、部分升级与无关字节拒绝、备份还原、macOS 签名顺序、strict hash 与自举等契约测试 | 本轮仅阅读；未重跑测试，fixture 不等于当前 IDE 实机 |
| `docs/work/local-install-2026-10-07.md:7-31` | 历史 macOS 真实安装、还原哈希、语言服务与应用验签退出 0，明确为 ad-hoc 签名 | 历史安装证据，不替代 IDE 2.5.5 的 UI 标题验收 |
| `docs/work/upgrade-2.22.0-2026-10-10.md:80-148` | 发现旧补丁只覆盖普通模板，补全附件/Role；后来真实 Windows 截图和独立新会话观察中文标题；旧上下文仍可保留英文 | 历史报告而非本轮重现；Windows 2.22.0 不替代 macOS IDE。报告明确 macOS 旧重签文件补全与部分运行面未验收 |

隔壁 macOS 幂等分支在 `title-prompt.js:311-315` 仅凭已本地化 prompt 状态直接成功，不能排除其他字节修改；不建议原样迁入。其结构自举也不是官方来源证明。IDE 应先建立干净官方输入与版本/commit/hash 锁定契约，再考虑采用严格门禁。

## 本轮 IDE 定向证据

目标：`/Applications/Antigravity IDE.app`，Info.plist `CFBundleShortVersionString/CFBundleVersion` 均为 `2.5.5`；`product.json` commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`。`package.json` 的 `1.107.0` 是基础编辑器版本，不能替代产品版本。

语言服务：`Contents/Resources/app/extensions/antigravity/bin/language_server_macos_arm`，131,368,464 字节，SHA-256 `9dea4758b661f2ec210aa5ec389ec15a1d75b8e827cbc91ed635b7003eb33548`，与 T01 一致。本轮没有重新下载官方样本、建立备份或执行 `codesign --verify`；`codesign --display --verbose=2` 显示 arm64 Mach-O、runtime、Google LLC Developer ID 签名信息。这是签名信息观察，不等于验签通过。

| 隔壁完整模板 | 英文 | 本地化 | 原文/目标 UTF-8 字节 |
| --- | ---: | ---: | --- |
| 普通标题 | 1 | 0 | 399 / 359 |
| 附件标题 | 0 | 0 | 522 / 432 |
| Role 描述 | 1 | 0 | 244 / 238 |
| 通用摘要 | 0 | 0 | 188 / 156 |

普通标题同族前缀 `You are a conversation title generator.` 共 1 处。迁入普通目标需要补 40 字节空格。不存在的模板不能按照隔壁版本假定补入；Role 是独立显示字段，不能等同标题生成。

`out/jetskiAgent/main.js` 的静态执行链：`JFs` → `_w` → `ers`/会话摘要 selector，缺省使用 `messageDisplayText` 和已中文的“未命名对话”；祖先会话直接使用 `summaries[id].summary`。服务封装 `getAllCascadeTrajectories` 委托 language-server client。`Ww` 的 `handleRename` 则更新 optimistic summary 后调用 `updateConversationAnnotations(cascadeId, {title}, true)`。因此静态标签、自由生成 summary 与用户手动改名是三类数据。

实际执行的反证：定向检查 jetskiAgent/workbench/扩展 JS，未找到 `generateConversationTitle`、`generateCascadeTitle`、`titleGenerator`、`autoTitle` 或 `titleGeneration`；扩展贡献配置只有市场地址、搜索文件数、Cursor 导入、persistentLanguageServer 等项，没有标题语言项。二进制 `title_language/titleLanguage` 也无匹配。此检查削弱“现成 JS prompt/公开配置即可解决”的假设，但不证明不存在未知命名的私有配置。没有读取用户会话存储或输出私有标题。

## 精确迁入契约与止损

1. **授权/范围**：现有请求只允许研究。实施需单独授权本地补丁功能；真实语言服务写入、精确目标进程退出、签名与真实还原须明确授权。只处理普通标题 prompt；不改用户历史标题、ID、主请求、模型正文、Role 或 toolSummary。
2. **唯一真相源**：为二进制模板建立单一声明与消费入口，避免放入四个 JS 精确规则分片或双源 fallback。目标路径依平台精确校验，不复用隔壁 `resources/bin/language_server` 路径。
3. **写入前**：校验 IDE 产品版本、commit、架构、官方来源与完整 SHA；普通原文唯一且同族前缀恰好 1 处，无未知模板或已改文状态。备份必须与版本/commit/平台/hash 绑定，外部唯一目录存放，已有备份不覆盖。当前本机哈希是观察基线，不自动认定为新下载的官方基线。
4. **候选**：先对唯一隔离副本作 399 字节替换：359 字节目标+40 空格；签名前大小不变，指定区间外每字节不变，原文0/目标1；再重复处理验证完全幂等。零匹配、双匹配、未知变体、目标超长、UTF-8 无效、版本错、坏备份、无关字节改动全部 fail closed 且原始文件不变。
5. **签名**：读取并保留实际权限需求，不能盲目认为隔壁仅 `allow-jit` 满足 IDE。先语言服务重签和 strict 验签，再外层应用签名/验签；原厂 Developer ID 不能保留，签后整文件大小/hash可能改变。分别记录官方、签前候选、签后候选 hash，签后幂等不能只检查 prompt；必须核验签名、元数据与完整预期候选。签名顺序或阶段失败不能报告成功。
6. **回滚**：从完整官方备份直接恢复，禁止反向字符串替换。事务覆盖新增二进制面与外层签名影响；故障注入验证 patch/sign/outer-sign 失败能恢复原始文件，并保留可用备份。核验原始完整 hash 与启动状态；签名恢复必须设计清楚，不能把外层再次 ad-hoc 签名称作原厂整包恢复。
7. **运行态验收**：授权后冷启动目标路径进程，用普通中文新会话观察自动标题；无额外“标题请用中文”的用户提示。另测英文请求、包含代码/URL/路径的中文请求、未知输入、旧会话标题不被批量改写。标题输出仅标题且符合用户意图，不回答用户内容。记录模型/版本/新会话证据与失败例；模型自由生成仍不能保证所有标题必定中文。

未执行：产品或测试修改、候选生成、真实新会话、签名验签、安装、备份、还原、全量测试、提交/推送。主控负责本轮真实新会话证据；本报告不能描述为修复完成。
