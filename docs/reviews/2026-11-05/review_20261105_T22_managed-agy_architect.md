# T22 受管 agy 最终架构验收

## 结论

**L3 最终架构验收通过，当前无未闭合 P0/P1。** 结论限于 macOS arm64、Antigravity IDE 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`、受支持 agy 1.5.0，以及本次已验证的安装、官方更新、受管启动、预编译前端交付与恢复契约。不是 Git 发布许可、未知版本兼容承诺或完整 UI 覆盖声明。

本 architect 只读核对冻结源码、独立二审、运行日志及证据文件，独立复算文件摘要并解析实际 HTTP 正文，仅写本报告；没有操作真实安装、进程、共享槽、备份或发布。真实安装与 UI 由主控执行，独立二审与主控证据分别标明，不冒充本角色重新执行。

主控尚需完成任务、README、CURRENT、CHANGELOG 的最终事实同步，并在文档收口后执行一次治理和差异检查。这是既定收口工作，不要求再次扩大测试或进行启动计时。

## 验收基线

- 任务：[T22](../../tasks/2026-11-05/task_20261105_T22_managed-agy.md)。独立二审：[T22 reviewer](review_20261105_T22_managed-agy_reviewer.md)，最终 v5 结论通过，五项 P1 及同根边界闭合。
- 临时证据根：`/private/tmp/ag260-T22-managed-x2bIhB/`。以下文件名均相对此根；临时证据可能被系统清理，不作为交付程序依赖。
- 冻结候选：`candidate-source-v5`；清单：`candidate-v5-inventory.json`。本角色逐项复算 225 个冻结文件，零不一致；另对当前工作区 73 个 runtime 文件逐项核对，零漂移。
- runtime 清单标识：`fa011d9941fb7ba7d7615652174a161377f780d495312db3fd800a9480ff8fae`。后续文档收口不改变该运行时基线。

## 架构契约判定

1. **官方槽位与运行身份隔离成立。** 受管 generation 按安装、平台、IDE version/commit 和内容身份绑定，active 只选择受限代 ID。可信摘要来自源码 catalog，manifest 无法扩充信任。共享 agy、旧标题事务及原备份不由本版恢复或覆盖；未知共享版本不破坏已验证 active。
2. **启动关键路径不依赖更新或实时翻译。** manager 在官方 acquisition 前选择受管路径，preflight/recovery 保留身份验证；冷进程完整读取并验证 binary/cache，仅同进程以文件指纹复用。Hub 直接使用预编译缓存，保留随机路由、30 秒 TTL、监听者及祖先链重新检查。READY 后只读 manifest probe 不下载、不切 active，也没有关闭 IDE 官方更新。
3. **发布与恢复职责统一。** CLI 持完整 journal，core 不再提前局部恢复。脚本、备份、manifest 与签名额外文件进入同一事务；实际写入经过目标 membership、before/after 内容、mode、no-links 守卫。新临时 fd 精确落实权限后 fsync/rename，既有非法权限拒绝而非隐式修改。恢复先全写集预检，第三方冲突保留现场和 fence。
4. **签名采用确定候选发布。** 完整临时 app 使用真实绑定生成并签名、验签；真实侧发布冻结字节而不再现场重签。active 最后提交，明确 journal 状态决定崩溃恢复方向，fence 最后清理。首次旧 runtime 尚不识别新 fence 的启动竞争已披露，真实写入前和提交前仍检查进程，不声称绝对消除竞态。
5. **实际执行宿主差异已闭合。** CLI 仅在 Electron 进程首次 require 前启用物理文件语义，避免 ASAR 虚拟目录污染盘点和清理；实际 bundled Electron 的安装、幂等、恢复、clone 清理和 JSONC 保留验证成立。没有改变正常 GUI 的 ASAR 设置。
6. **元数据例外严格限于一个键。** 候选等价判断仅允许精确 `com.apple.provenance` 的已实证系统重新赋值，不主动写、删或伪造，不承诺原字节回滚。真实源写前基线仍比较全部原始属性；其他未知及用户属性严格保护，quarantine 按原事务恢复。不能推导该属性安全无关或全部元数据精确恢复。
7. **官方更新协议身份分层成立。** catalog 分别固定 transport archive 与 raw binary 身份，归档摘要未进入 runtime 可执行接受集。显式更新先校验归档，再用系统 tar 有界读取唯一固定普通 entry，继续 raw 摘要、Google 签名、内嵌 ZIP/source、规则/cache 及原事务门禁。后台提示仍只读，缓存绑定 catalog 策略及 generation，旧错误提示自动失效，未知资产保持 active。

## 当前证据

| 层级 | 已核对证据 | 判定与边界 |
| --- | --- | --- |
| 标准离线及样本 | `full-test-v5.log` | Node 230 tests / 221 pass / 0 fail / 9 Windows-only skip；Python 34/34，标准命令成功。含实际 bundled Electron、完整 app、raw/archive、HTTP 与 JSONC 样本，不把 Windows skip 当作实机证明。 |
| 独立协议复审 | `reviewer-v5-runtime.log`、`reviewer-v5-transport.log`、`reviewer-v5-archive-chain.json/.log` | runtime 11/11、archive 3/3；实际 bundled Electron 从已下载 pinned archive 经 tar、Google 签名、原 ZIP/cache 到临时代完整通过，无 active 写入。该独立链不冒充真实网络更新。 |
| 隔离完整事务与恢复 | `rehearsal-v2.log`、`rehearsal-results.json` 及二审故障注入记录 | 11 项隔离演练通过：幂等、未知来源保留、两代回退、中断恢复、foreign 冲突保留 fence、committed 收口及英文恢复；完整 app 精确还原和系统严格验签成立。v3/v4 实际宿主及元数据差异另有定向完整链，v5 archive 更新链另行验证。 |
| 实际安装和默认官方更新 | `real-official-update-v5.log`、`real-post-update-checks.json` | 冻结 v5 的默认官方 manifest/download、transport/raw 校验和完整受管切换成功；其后幂等与 check 均 exit 0。不是只验证本地导入或伪造 manifest。 |
| 真实文件、签名、运行身份 | `real-installed-proof.json`、`real-verify-v5.log` | 14 项 current/backup 证据、strict/deep 签名、共享双槽及 legacy 保持、旧 IDE manifest 精确归档；唯一实际 managed 后端祖先链到目标 IDE，active 版本 1.5.0。 |
| 实际 HTTP 交付 | `real-ui-http-v4.json`、`real-ui-served-main-v4.js` | 主控在实际 DevTools 重定向后取得 HTTP 200/no-store 正文。本角色独立复算 11,505,276 bytes、SHA-256 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`，并用 `vm.Script` 完整解析通过。此为 v4 取样；v5 未改变该前端 cache，真实 active/cache 摘要再次一致，不冒称 v5 重抓响应。 |
| 真实更新提示 | `real-update-hint-v5-proof.json` | 旧无绑定 `available_unsupported/supported:false` 自动变为绑定当前 catalog/generation 的 `up_to_date/supported:true`，没有手工删除或重置真实提示缓存。 |
| 真实 UI | `real-ui-v4-observations.json`、`real-ui-v5-observations.json` | 主控 fresh GUI/reload 观察中文通用、模型/升级文案；v5 官方更新后重开观察通用、全局权限、执行和输入提示正常。未发送业务消息或修改权限、套餐，不扩称全部 UI 覆盖。 |

## 保留边界

- 未执行真实英文卸载/回滚；恢复证明来自完整隔离 app、实际 bundled Electron 与故障注入，不以其替代真实卸载声明。实际应用保持已验证中文状态。
- 未计时，不声明 5–10 秒问题消失或具体提速。已证明的是 acquisition、下载、源 fetch 和实时 translate 不再成为受管启动依赖；冷启动本地完整 hash 仍保留。
- Windows 保留旧流程，未做 Windows 实机验证；未知未来 IDE、agy 或前端版本不承诺自动兼容或翻译。
- 原生规则历史重叠、未覆盖动态英文等既有 P2 边界未扩范围；不声明全量 UI 100% 中文。
- `com.apple.provenance` 原值回滚不保证，其他属性保护及签名门禁不因此放宽。
- 未提交、推送、打标签或发布；本报告不授权这些动作。

既定高风险链路已有相应层级证据，五项真实 P1 均完成根因修复和回归保护。当前可以完成文档与治理收口，无需追加与已知风险无关的调查或测试。
