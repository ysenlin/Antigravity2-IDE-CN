# T27 - 移除受管 Hub 注入中的旧翻译数据和运行链

> 角色：coder
> 负责人：Hub 实现代理及主控
> 需要技能：implementation-verification、git-workflow、code-review-checklist
> 状态：完成（本地源码，未实装/提交）
> 风险等级：L2
> 审查策略：新上下文独立 reviewer

## 目标与背景
受管 Hub 已交付预编译缓存。将精确编译器保留在安装期，GUI 注入不再携带两套规则、编译器和共享槽即时翻译/PowerShell 回退。同步清理已核实的纯文案和重复测试。

## 允许修改与所有权
- Hub 实现代理：`hub_loader.js`、`patch_core.js`、`tests/test_hub_loader.js`、`tests/test_hub_integration.js`、`tests/test_auth_screenshot.js`、`tests/test_live_sample_integration.js`、`tests/test_managed_runtime.js`。
- 主控：`tests/test_patch_regressions.py`、`tests/test_patch_core.js`、`README.md`、`docs/architecture/CURRENT.md`、本任务。
- 其他必要调用者先报告主控，避免并发写入冲突。

## 禁止修改
真实安装/进程、Git refs、翻译规则、历史 profile、备份导入/回退、受管准入与权限策略。不增加依赖或测试框架，不跑全量。

## 实现清单
1. [x] 独立安装期编译器，算法与导出签名保持。
2. [x] GUI 工厂只交付受管缓存；保留归属、身份、路由生命周期和失败关闭。
3. [x] 注入不含两套词典/编译算法/旧 fallback，并量化同配置前后字节差。
4. [x] 更新受影响消费者测试，删除旧行为专测及确认可退役的纯文案测试。
5. [x] 定向验证、独立复核、记录未验范围。

## 验收标准
- 安装期原文哈希、规则结构/完整消费/重叠拒绝、不级联、缓存摘要及语法契约保持。
- 受管交付仍 acquire、owner、revalidate、owner；原生探测不可用拒绝交付，不能回退共享槽/fetch/PowerShell。
- `createHubLoader.toString()` 不含规则和编译器；生产 bootstrap 不含 828/866 条规则正文。
- 五模块无 Hub 的原生候选 API 保持；无受管配置的低层离线候选不生成旧运行链，明确记录仅原生候选边界。跨平台 runtime 未创建时不进行旧回退。
- 原生请求安全分支、watcher、回调和动态 payload 保持；原始备份与历史代身份不变。

## 验证契约
仓库内按影响选择 `node --test` 的 Hub/编译器/受管交付用例、语法检查、Python 保留用例、`git diff --check`。使用合成与显式临时干净样本，测试不得写真实安装或结束 IDE。不并发多套原生探测测试。失败只返修相关契约，不扩大到全量。源码体积变化不推导启动耗时；无真实 UI 授权则明确未验。

## 派工记录
- scene_id=code_moderate；Hub 编码复用 `/root/hub_legacy_deletion_audit`，gpt-6.1-sol / medium（前次同档）；已完成精确调用链调查，复用可减少重复定位。范围内有界改造，不需要 xhigh。
- 主控负责无重叠测试清理、候选大小取证和文档整合。
- 独立 reviewer 候选：新上下文 Sol medium，检查数据移除、失败关闭及现有安装升级风险，不以作者自检替代。

## 风险与收口
主要风险为低层 API 语义及旧测试 fixture 对非受管路径的依赖；不能以删除行为断言掩盖退化。纯文字测试退役意味着不再逐句自动报警，结构/消费/行为检查保留。上一轮 T26 改动保持，不提交/推送/tag 或实装。

## 最终结果与证据
- 同一 Windows 样例受管配置（配置 JSON 10,772 bytes、同一原生 seam）调用修改前后 `injectHubLoader`，新增 bootstrap 从 779,226 降至 77,672 bytes，减少 701,554 bytes（90.0%）。规则 JSON 687,840 bytes 不再被序列化；GUI 工厂从 32,787 降至 20,194 bytes。不以这些数值推导实际启动耗时。
- 临时干净 2.6.0 / `9e3a5da5` 样本，HTTP 原文 SHA-256 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`；828 条规则的新旧编译结果逐字节相同，11,189,681 bytes，SHA-256 `8770e93fc4a44b186141877545929f3f3e7c2f9d91d805a1a9d35247a8835842`。
- 显式临时样本运行 `node --test tests/test_hub_loader.js tests/test_hub_integration.js tests/test_auth_screenshot.js`：29 收集、27 通过、0 失败、2 个 macOS 专属探测跳过。
- `node --test --test-name-pattern="Hub serves precompiled|install-time Hub compiler|Windows cold runtime" tests/test_managed_runtime.js`：实际命中 3 条，3/3 通过；原生探测 11 次、PowerShell 0 次。
- Node 核心定向筛选 `buildCandidates patches all supported|buildCandidates fails closed when any exact|applyPatch is byte-idempotent|CLI rejects unsupported platform|agy_hub_web rules have zero substring`：5/5 通过。
- Python `LocalizationRuleCoverageTests` 剩余规则索引/动态 catalog 保护 2/2 通过，Python AST 语法通过。纯文案退役不新增逐句替代测试。
- 新注入的完整 ESM 语法断言放入已有 `actual main safety handler` 用例，最终显式样本实际匹配 1 条、1/1 通过；原生拒绝分支保持。
- 独立 reviewer `/root/managed_hub_cleanup_review`，Sol medium、新上下文，通过；12 个合成定向用例通过，0 失败/跳过。确认编译算法、受管校验、无 managed/跨平台拒绝及既有安装读取格式不变。
- 编辑 JS 语法检查、`git diff --check`、治理检查 20 个路径通过。此前 loader 重组漏声明造成的语法失败已修复，最终 Hub 三文件统一验证通过。
- 相对上一轮统计，生产/辅助脚本 5,222 → 5,059 行，测试代码 10,007 → 9,189 行，合计额外净减 981 行（含空行/注释，不含文档）。
- 未做全量、完整临时安装/恢复、真实 IDE 写入或 UI/启动计时。用户正在使用的安装尚未应用本轮源码；已保留上一轮 T26 未提交改动。
