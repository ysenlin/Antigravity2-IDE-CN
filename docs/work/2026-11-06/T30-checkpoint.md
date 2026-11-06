# T30 关机检查点与恢复入口

> 后续状态：用户另行授权的 [T31](../../tasks/2026-11-06/task_20261106_T31_mac152-live.md) 已完成本机 1.5.2 实装、真实回退 1.5.1 并再启用 1.5.2。下文“本机仍 1.5.1”是 T30 源码收口时的历史状态，当前安装状态以 T31 和 CURRENT 为准。

> 本文原关机段落是历史快照。用户已以“开始吧，继续”恢复，源码交付已收尾；有界返修及最终验收见下方保存节点，不将原缓存身份当作返修后的当前身份。

## 恢复后的最终保存节点

- T30 源码适配、隔离验证、独立审查及主控验收完成。任务和 reviewer 报告为当前结论入口；原关机段落与私有原始检查点保持，不覆盖历史证据。
- 续审修复 152 项目选择器四处空态条件，补真实消费者回归；旧 151 规则及 T29 行为不变，新 tuple 优先、旧 152 中文 tuple 完整保留。当前 source/rules/cache 为 `feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878` / `c72a33f3e6e7f98a06e15ee8e6c7e18a6f0ecdd68fff19172d485a5accf7eeeb` / `63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac`，缓存 11,826,837 bytes。
- 新证据目录：`/Users/ysl/.codex/checkpoints/Antigravity2-IDE-CN/2026-11-06-T30-resume-c6u3g8vw/`；冻结源码为其 `source-repaired-_i3j06_w/`，manifest SHA-256 `6e0aab84dac5e7cb668955d36512cba98011d380506fa94886110a62b7e7c1bc`。`source-path.txt`、`final-owned-files.json`、`repair-incremental.diff` 可核验当前产品；收口文档另存 `closure-docs/`。
- 最终定向测试 38/38、868 条定向生产审计、完整语法通过；新原生 cache proof 验证新旧 tuple 可选、后端/旧代不变及精确 HTTP 新缓存。安装/回退事务复用原九阶段健康证据。独立 reviewer 已设 `review_passed`；两项日志/无障碍英文 P3 非阻塞，细节见报告。
- 真实安装 40 项基线保持；本机仍为 1.5.1。未真实安装 152、未控制进程、未做 Windows 原生验收，未暂存/提交/推送/发布。后续若要求实装，须按实装任务重新核验实时状态，不能直接拿本次隔离证明代替真实门禁。

## 原关机记录（历史，恢复步骤已完成）

> 当时用户已明确暂停，等待后续指令恢复；不自动实装或发布。以下“当前”“最终”和“恢复后”均指当时检查点。

## 已保存位置

- 工作区：`/Users/ysl/projects/Antigravity2-IDE-CN`，分支 `dev`，HEAD `5cc50995172ec9a38938915e0dea1ced0f61091a`。
- 持久检查点：`/Users/ysl/.codex/checkpoints/Antigravity2-IDE-CN/2026-11-06-T30-agy152-ibaa9s5m/`；最近指针为同级目录的 `LATEST-T30.txt`。该私有目录保存完整工作区源码归档、Git 差异/状态、T28/T29/T30 样本与证据、干净签名 app 和 SHA-256 校验清单。
- Git 未提交/未推送；T28、T29 和 T30 的工作区变更全部保留。恢复前先检查状态，不丢弃并发改动，不自动覆盖工作区。
- 仓库任务：[T30](../../tasks/2026-11-06/task_20261106_T30_agy152-localization.md)；审查：[T30 partial reviewer](../../reviews/2026-11-06/review_20261106_T30_agy152_reviewer.md)。报告若仍标 partial 就不是最终通过。

## 当前成果

- T29 macOS 官方身份动态准入源码已独立审查通过，未实装；真实本机保持 T28 的 1.5.1。
- T30 新增共享 1.5.2 前端模块，18 分片 / 868 条；不增加 1.5.2 后端静态白名单，不改 T29 准入/运行时/CLI。
- coder 26 个所有权文件与冻结源码 `t30/source-79k30yrz/` 一致；279 文件清单 SHA-256 `780a5a54179152673dcdf996e5a11056c084a8972db9263e631530c909958030`。完整文件清单与 hash 位于 `t30/frontend-152-snapshot-check.json`。
- 最终 source/rules/cache SHA-256：`feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878` / `64ae2f22fd6666aeb2d353273608b2c87be81a4aab1ff9671bf467096ffe7e7b` / `ac60559f852f951f88eef4ac348a2e615d1bb068f663a338eb7e61b145d0e51a`。
- 37/37 前端/旧版回归/原生审计合约、模块路径 1/1、Python coverage 2/2、868/868 定向 audit、完整语法通过。主控实际 bundled Electron 原生隔离双流程九阶段通过，临时 app 已精确恢复且清理；详见 `t30/native-localization-proof.json`。owner 为合成适配器，不是真实 GUI。
- 本轮未实装，没有结束/重开真实 IDE，也没有升级当前后端或写共享槽/用户配置。

## 恢复后先做

1. 读取本交接、任务和 partial reviewer；核对持久清单与当前 Git 状态。工作区仍在时直接继续，不从归档覆盖它。
2. 临时目录可能已被系统清理。需要重放工具时，先运行检查点内 `restore-pointers.py` 恢复三个临时路径指针到持久证据，并按 `path-map.json` 解读历史绝对路径。不要改写原始证据中的历史路径或哈希。
3. 继续独立审查：非 literal AST 差异/动态 payload 与协议字段；两项 P3 的独立消费者复核；核对已完成的主控九阶段原生日志。新实例读报告后续审，不依赖旧 agent 仍存活。
4. 没有源码/规则变化时复用 37/37 和原生双流程证据，不重复整套测试。若发现 P0/P1，修其完整契约、更新 tuple 并只重验受影响范围。
5. 主控最后补 CURRENT/README 的 T30 结果、治理与差异检查、本机 40 项只读基线复核；再决定源码收口。真实安装或 Git 提交/发布不在本轮授权内。

## 审计特别注意

- `gUc/hUc` 英文下载明细解析键不译，只在 `dt` 显示标签处映射；动态 URL/文件名/路径原样。三种允许 scope 的完整 payload 和遥测保持。
- Voice `AFb` 的完整英文错误比较哨兵不译；仅显示片段中文，`open` 动作保持。协议 `Skipped`、`download_url`、`resolve-download`、`downloadId`、MCP/浏览器错误和纯遥测字段不译。
- MCP/provider 授权码输入/切换/提交、动态身份和回调已做消费者对照。辅助只读报告在 `t30/ui-delta-scan/review.md`。
- coder P3 为共享插件失败 fallback、权限请求 aria 英文提示；可见审批题目/选项/明细已中文。后续 reviewer 判断是否合理遗留，不为清英文改共享协议/日志值。
- Windows raw 已核官方摘要且前端与 Mac 同源，未执行 EXE，未做 Windows 原生签名/安装/GUI。

## 同机与异机边界

持久目录是私有工作备份，不是发布包。里面的真实 Mac 路径/摘要仅供只读取证，不得在另一台机器套用其安装备份、active 或代目录；异机须重新定位和验收。本机原安装、会话及用户配置保留原样。
