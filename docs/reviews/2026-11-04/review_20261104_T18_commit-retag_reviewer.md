# T18 提交与本地标签迁移独立审查

## 当前结论

review_passed：首次归档的 P1 换行缺陷已按最小边界解决，新归档完整回归与治理通过，交付范围/文档/隐私核对通过，无未解决 P0–P3。本结论放行主控后续已授权的本地提交与标签迁移，不声称 Git 写入已完成。未执行任何 Git 写入、真实安装、进程或 UI 操作；首轮失败事实保留如下。

## 范围与审查方法

用户授权为本地提交与迁移现有 2.6.0 注释标签，远端 push 另行确认；不包含 main、其他历史标签或 Release 页面。已读 T18 任务、code-review-checklist、releasing-antigravity-localization 及其 release-gates；归档故障调查追加使用 defect-investigation。

复用原独立 reviewer，scene_id=code_moderate，实际固定角色 sol_medium（gpt-6.1-sol / medium）；选择理由为既有实现之后的有界交付文档/暂存树/归档核对，不重复已通过实现审查。独立审查方法分别选择为 staged/tree 差分、文档原文审阅、交付依赖核对、隐私模式扫描及失败反证；没有递归派出。

审查基准：tree=`91788b35e211756d74da3ad2ef01be276ecb403f`；HEAD=`5ded3c86d8f0a8667abcb7785074eac5d8f070dc`；旧注释标签对象=`5a72aabe33b6596e40720f6c19d2ad612ef19e65`，peeled=`7ae6784031a462f6b9b159666d0140319d78f447`。本实例只读确认本地引用与任务一致，未独立联网核验远端。

## 问题

### P1 - 官方精确 fixture 的换行转换导致干净源码归档回归失败

状态：已解决，见末尾“返修与最终归档复核”。本节记录首次失败，不代表最终树仍有缺陷。

- 文件：`tests/fixtures/hub-tool-cards-260.txt` 与其 Git 文本属性；失败入口 `tests/test_hub_tool_cards.js`，断言位于 `tests/hub_tool_card_contract.js:164`。
- 事实：归档完整 npm 日志为 Node 142 collected / 140 passed / 1 failed / 1 macOS skipped，Python 因前段失败未执行。actual 为 `Explored 2 个文件, ran commands, edited 1 个文件`，expected 为 `已探索 2 个文件，已运行 2 个命令，已编辑 1 个文件`。
- 主根因（已复现与反证）：仓库 fixture 实际 LF，归档在当前 core.autocrlf=true 下含 36 处 CRLF。JSON 精确规则保留 LF；测试先筛选 `source.includes(before)`，导致一个跨行规则被滤掉。按实际测试管线，root fixture 命中 8 条并通过；archive fixture 命中 7 条并失败；仅将 archive 输入在内存 CRLF→LF 后命中恢复为 8 且通过。未改规则、断言或产品文件。
- 违反契约：干净 Git tree 归档必须可完整验证，不能以工作区绿色代替交付归档回归。促成因素是该精确官方摘录未约束 LF；表面现象为未完整翻译的摘要断言失败。
- 影响面：新 fixture 是源码归档新增依赖；这不是生产规则模糊匹配问题，也没有当前真实 IDE 文件损坏证据。
- 最小修复边界：稳定该官方摘录的规范 LF（例如显式 text eol=lf）或在测试输入唯一入口规范化换行；不得放宽生产精确匹配或删断言。对新 tree 重新导出归档，保留安装入口的既有 BAT CRLF / command LF 策略。
- 验收：归档定向用例通过，真实原文规则命中恢复；完整归档 npm 与治理检查通过，54 项生产文件仍与已审 T16 快照只有允许的文本换行差异。新报告/任务文档加入后应最终记录实际提交 tree。

## 已完成的独立检查

- `git diff --cached 91788... --name-only` 无输出；35 项精确暂存文件与审查基准树相同，`git diff --cached --check` 退出 0。没有安装备份、真实运行日志、用户数据或完整 IDE 产物进入这 35 项。
- README/CHANGELOG准确区分 826 条完整 HTTP 候选、Windows 14 目标实际安装/幂等/重启与尚未核验的 macOS 真机、逐项 UI、整窗启动收益。809/812 性能数字明确限于离线 translate；未把规则数说成 UI 覆盖率。T13 作为历史记录链接，不将其历史 hold 追溯成当前 tag 政策。
- 从基准树读取清单，归档全部 197 个跟踪文件均存在；16 个安装/恢复入口、核心、fixture 与新测试文件内容归一化 CRLF 后和 Git blob 相同。两个 command 实际保持 LF；14 个关键文本与 blob 的原始字节差异只有换行（此事实本身不能免除上面的 fixture 语义失败）。
- 归档 rules_loader 可加载 41 个索引/分片文件，Hub=826；新增 tool-cards/conversation/auth 三个测试均注册且文件存在。新 fixture 为固定官方源码摘录，没有用户会话/工具运行数据。
- 对 35 项实际 staged 内容检查个人 Users 路径/用户名、私钥头和常见长 API-key 模式，0 命中；人工范围审阅未发现凭据。模式扫描不是穷尽秘密检测的保证。归档不含 `.git`。
- 首轮独立关键文件原始字节断言遇到换行差异后，按 `.gitattributes` 与 core.autocrlf 实际设置定位；没有把归一化相同等同于测试必然正确。随后读取完整失败日志并执行上列原管线反证，确认实际阻塞。

## 待补项与边界

待主控修复 fixture 换行并提供新 tree 的归档完整测试、治理与生产文件对比结果，再复核收口。独立 reviewer 不执行 commit、tag、push；本地提交/注释标签与最终 tree/peeled 一致性由主控执行后核对。remote push 尚未授权，不应执行。

macOS 真机、真实 UI 逐项截图及整窗性能仍未核验；不重复 T16 实装或操作当前 IDE/Tools。

## 返修与最终归档复核

继续复用固定 sol_medium / gpt-6.1-sol / medium、code_moderate；范围仅为已知换行 P1 的修复与最终交付产物核对。独立方法为 Git 属性/新树差分、原失败管线执行、逆向换行反证、实际文件逐字节对比和最终日志读取，没有重复全套测试或实现审查。

- `.gitattributes` 仅新增 `tests/fixtures/hub-tool-cards-260.txt text eol=lf`；生产规则、算法与测试断言未改。`git check-attr` 确认 text=set、eol=lf，既有 BAT CRLF / command LF 策略不变。
- 复验基准 tree=`a8bcf26c967f75d90d67456996a509b337cc7a40`，37 项暂存文件。与首轮基准树的增量仅为 `.gitattributes`、本 T18 审查报告和 T18 任务元数据；当时 `git diff --cached <复验tree> --name-only` 无输出。
- 从新树导出的独立“复验 源码”归档共有 198 个跟踪文件，独立逐项确认均存在。fixture 无 CR 字节，且与该树 Git blob 逐字节一致。
- 独立按原 `source.includes → replaceExact → verifyToolCards` 管线执行：归档实际 LF 输入命中 8 条并通过原 contract。再只在内存强制 LF→CRLF，仍命中不足并失败；确认补丁是固定输入表示，没有掩盖旧错误或放宽精确规则。
- 独立读取并逐字节比较 54 个生产文件，新归档与 T16 已审冻结源全部相同，不只是换行归一化相同。主控 production-comparison-final.json 为补充记录，不代替该独立文件检查。
- 直接读取 archive-npm-test-final.log：Node 142 collected / 141 passed / 0 failed / 1 skipped（macOS owner），Python 33 passed / OK；archive-governance-final.log 显示 20 个关键路径存在、层级路由与污染检查通过。完整运行归主控执行，本实例未重复或冒充独立全测。首轮 Node 1 项失败/Python 未执行的日志仍保留，不将失败记录覆盖为成功。
- 主控补充最终工具退出码：归档 npm test=0，治理检查=0；与最终成功日志一致。

最终报告收口与任务元数据会改变最终 tree；主控应在本地提交前核对差异仅限本次收口文档，记录最终提交 tree，并在创建新注释 tag 后确认 peeled commit 等于预定提交。实际 commit/tag 尚待主控执行；不要求因纯文档收口重复已经通过的完整归档测试。

无未解决阻塞。交付结论仍保留 macOS 真机、真实 UI 逐项截图和整窗性能未验限制；本次没有扩展真实安装或 CLI 外部事务证据，也没有授权 remote push、main 或 Release 写入。
