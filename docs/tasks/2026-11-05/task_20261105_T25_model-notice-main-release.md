# T25 - 模型套餐提示补漏与 main/tag 同步

> 状态：review_passed（源码收口，主控执行已授权的 Git 写入）
> 风险等级：L3（受管缓存身份及 Git 标签迁移；不重装真实 IDE）
> 主控负责规则/CLI/最终验收与 Git；独立 reviewer 负责新差异和交付门禁
> 使用：implementation-verification、git-workflow、releasing-antigravity-localization、task-writing、agents-route；独审使用 code-review-checklist

## 授权与目标

用户接受目前实装状态，要求补齐截图套餐提示、提交本轮改动、将现有 2.6.0 注释标签迁到 main 最新提交并推送。包括 T23/T24 当前全部已审查未提交改动及本轮必要补漏。允许本地编辑、临时候选验证、提交、dev/main 快进和有旧值 lease 的标签迁移/推送；不创建 Release 页面，不改其他标签，不强推分支，不重装/重启当前 IDE，不操作 UI 或业务数据。

截图提示来自模型 tagDescription 显示字段，原映射为 November 2, 2026，实际新句为 November 18, 2026。保留 Opus/Sonnet 名称、模型 ID、日期值和未知提示；只做完整句的显示翻译。原生三 bundle 和 HTTP 两前端的真实消费者均应覆盖，不能只证明 helper 包含同文案。

## 范围与必要兼容

- 沿用 T23/T24 已验实现与实装证据，不重审未变化的健康批次；当前源码基线 dev `b6c066a09da8fd475d125180264d8635f7a05985`，main/旧 2.6.0 peeled 为 `9699171a131590110fdac914f029e7c107b6f187`。Git 写入前重新核验实际本地/远端引用并保存旧注释对象。
- 当前 1.4.12/1.5.0 Hub 规则和缓存摘要绑定不可变 generation。规则内容更新需要新的前端修订身份，不能就地修改已有 profile/cache 导致 T24 旧 active 失效。保留旧 tuple/缓存，显式安装可只刷新当前已准入后端的前端缓存；不能跟随共享槽升级或重新要求每版本 exe 源码白名单。旧动态准入身份也须支持前端修订，仍由官方原件摘要/签名和源码前端映射授权。
- backend coder 独占 `managed_agy.js`、`managed_agy_profiles.js`、`tests/test_managed_agy.js`：保留历史前端策略/legacy pin，选择当前前端修订，给已有可信原件派生受限新前端身份，并测试旧 active/旧动态 tuple 保留与新规则修订；不动 CLI/规则。
- 主控独占规则分片、`patch_cli.js`、相关截图/CLI/缓存契约测试、README/CHANGELOG/CURRENT、本任务及必要发布记录；负责原生三 bundle 映射、Hub 两显示消费者、安装时同后端前端刷新以及提交/main/tag/push。
- 独审只写对应 reviewer 报告，禁止任何代理写真实安装、停止进程、提交/推送/标签操作或相互覆盖。

## 验收

1. [x] 真实显示消费者：截图 Opus 5.5 / November 18 译文正确，等价 Sonnet 完整句覆盖；未知模型/尾句/非字符串、原始对象、按钮及模型标识保持。
2. [x] 两个实际 HTTP 前端完整消费/语法/新缓存摘要；原生真实样本规则匹配与 checksum 键保持；规则审计保留既有重叠诊断，不伪装全 UI 覆盖。
3. [x] 旧静态/动态 tuple 与 generation 仍可检查/回退；同一已准入 backend 的新规则在显式安装时生成新前端代，原执行件和共享槽不变；未知元数据不能自授翻译或扩大官方准入。
4. [x] 复用 T23 已通过完整离线回归；本轮以已完成的受影响定向、临时真实原件链、语法/JSON、diff 和独立 reviewer/主控核对收口，不再扩测；当前实际 IDE 不改动。
5. [ ] 精确暂存本任务与 T23/T24 文件，建立干净源码归档/不可变 tree；commit 后 main 快进到该提交，迁移 2.6.0 注释标签，dev/main/tag 原子推送，远端 peeled/tree 一致；历史标签不动。

## 调度与止损

T25-frontend-revision / code_complex / new / sol_xhigh（gpt-6.1-sol / xhigh）：具体难点为同原文多个规则修订的不可变身份、已有静态/动态准入 profile 的授权继承、旧代回退和仅刷新前端不能触发共享后端升级的交叉不变量；不是因文件多或 Git 发布选档。review_mode=independent_context；独立审查候选同档，对新兼容边界和实际消费者反证，主控保留最终验收。

T25-review 复用 T23 独立 reviewer（reuse，previous/current gpt-6.1-sol / xhigh，independent_context）：复核前端历史 tuple 精确授权、可信旧动态原件离线刷新、原件/运行件与共享槽不变及回退路径，与 T23 原有信任根/并发反例直接衔接；不是因为发布或文件多沿用高档。只审本轮差异和已验 T23/T24 的交付绑定，不重复健康实现。

T25 同题返修复用原 coder（previous/current gpt-6.1-sol / xhigh）：独审真实 NTFS/原件反例证明，合法 not_applied 旧运行件会在前端刷新时重新尝试标题转换并改变字节。修复完整 frontend-only 契约，以旧 generation ID 重新验证并复用同一 backend 的已准入运行件/title，保留全部签名/哈希/绑定门禁；不是仅对 not_applied 补特殊开关。主控接内部参数和两种状态的 CLI 回归，不新增用户配置或 CLI flag。

若旧 active 无法校验、前端映射越权、外部字节变化或引用并发漂移，拒绝安装/迁移/推送；不放宽哈希/签名/ACL，不用回填不可信 manifest 规避。连续两轮不收敛时重查唯一真相源与完整契约。所有测试仅写唯一临时副本，真实 IDE 保持 T24 状态。

## 本轮证据与范围纠正

用户明确指出本轮过度测试和范围扩大：小修只做定向，确定性修改不为形式测试，大版本才全量。此要求覆盖旧流程中机械全跑的解释；本轮停止追加测试和扩展，发布使用现有证据，不掩盖已经发生的失败或将失败全量称为通过。后续总结在本次提交/main/tag/推送完成之后进行，不在此轮继续改治理或另建总结任务。

- 截图显示消费者：Hub 两实际 badge 定向 2/2；原生三 bundle 的真实样本 Python 34/34；两个 HTTP 原文完整规则消费/语法通过（826/864，规则数未增加）。未知句尾、日期/型号和原对象保持。
- 缓存修订：coder 关键定向 13/13，完整 managed 模块退出 0；两真实 Windows 1.4.12/1.5.0 旧→新→旧链退出 0，原件/运行件/旧代四文件不变。
- 独审 P1：合法 not_applied 旧代在仅刷新前端时意外重试标题转换，已改内部 reuseRuntimeGenerationID：重新验证旧代及同 backend、双摘要/source/授权 runtime，完整复用运行件/title，不重签或重试。coder 最终定向 2/2、核心 4/4；主控生产 CLI 真实样本 applied/not_applied 两种状态及父项 3/3，0 fail/skip，约 364.6 秒；幂等、旧代回退与共享槽保持。
- 归档：暂存树 `912bb45b704cac7cdbbfb638c45b1db7585ed98a` 的 tar 原始 UTF-8 名正确，本机 tar 解包导致四中文入口乱码；改用标准 ZIP/UTF-8 解包后四入口正确。字节差异仅 Git attributes 的 CRLF 规范化，独审比对无源码漂移。该树为返修前参考；最终提交仅含之后已复核修复和收口文档。
- 保留失败：正确 UTF-8 归档的全量为 274 collected / 245 pass / 4 fail / 25 skip，四项均系统探测失败或超时（cscript/旧签名探针），不是完整通过；未按惯性再跑全量。规则审计退出 1，为既有 native substring overlaps 206/265/229；source-before 未改变，两 Hub 无缺失/重叠。
- 本轮不重装当前 IDE、不重新计时、不发业务消息；旧 T24 UI/进程证据不升级为新提示实装验收。

候选/反证/测试、Git old tag 对象与最终命令输出均在唯一临时证据目录 `ag260-T25-xrRKEo`，不提交二进制、样本或生成包。Git 发布门禁以实际暂存列表、祖先关系、旧 tag object lease、原子推送和远端引用复核为准。

[独立增量审查](../../reviews/2026-11-05/review_20261105_T25_model-notice-main-release_reviewer.md)已关闭 P1，最终仅静态核对修复及现有 2/2、4/4、CLI 3/3 作者/主控日志，未追加测试。主控最终验收放行本轮源码与用户授权的 Git 操作；完整失败与未重跑边界保留，不冒充全量绿色。旧 main/dev/tag 已以 Git bundle 保存并 verify 通过，远端旧值再次核对一致。此文为提交前快照，实际 commit/main/tag/push 结果以主控执行输出和远端引用为准。
