# T16 - 安装计数优化并交付本机实测

> 角色：coder（主控执行真实安装操作）
> 负责人：本机安装与验收
> 需要技能：releasing-antigravity-localization、implementation-verification、git-workflow、task-writing；独立审查使用 code-review-checklist、agents-route、native-delegation
> 状态：completed（真实文件安装与重启完成；截图/整窗性能由用户实测）
> 风险等级：L3
> 审查策略：复用 T14/T15 源码独立审查；安装前核对候选与事务门禁，独立 reviewer 复核，主控作最终安装验收

## 目标

将已审查的 T14 补词与 T15 源码计数优化安装到当前本机 IDE，并重新打开供用户实测。

安装进行中用户新增登录/设置未认证截图漏译，已拆为 [T17](task_20261104_T17_auth-screenshot.md)，实现并审查后随本次安装。

## 背景与授权

用户当前明确要求「你来安装到最新的ide中，我们来实地看看」。授权本次必要的候选、外部版本绑定备份、目标 IDE 正常退出、真实安装及重启；不含下载升级 IDE、Git 提交/发布、改变工具配置或修改用户历史。已动态确认实际安装为 IDE 2.6.0，commit 与 patch_core 声明一致；不是此前的临时 Startup Probe 副本。

## 允许修改

- 仅经项目安装事务核验的目标 IDE 文件、绑定该安装的外部备份/清单，以及安装入口原有语言补充处理。
- 既有 Hub 05 helper 两个已复现 P2 的最小边界修正及 tests/test_hub_followup.js 定向负向回归；不改该批功能范围。
- 本任务与对应独立安装审查报告；外部临时目录的候选和证据。

## 禁止修改

- 除 T17 与已记录 P2 外不改实现、词典或其他现有工作区变更；不提交、推送、打标签。
- 不修改其他桌面客户端、其他 IDE 安装、账号/历史/认证、更新策略、Tools 配置。
- 不按名称全局结束进程；不覆盖未知版本或未知 manifest/hash 状态；不手动复制候选绕过事务门禁。

## 实现清单

1. [x] 核对版本、精确路径、当前进程、现有 marker/manifest/原件及当前文件哈希。
2. [x] 生成隔离候选，证明额外修改仅属本次已审查范围；检查语法、JSON、嵌入工厂、规则、checksum 及临时安装/幂等/恢复。
3. [x] 独立复核门禁后正常关闭目标 IDE，核对全部目标进程消失，再调用标准事务安装。
4. [x] 重算实际落盘哈希、清单和嵌入配置；重新打开目标 IDE，以进程/窗口元数据核对，主控验收并留出用户截图实测。

## 验收标准

- 当前候选与实际版本/commit/安装路径严格绑定；所有既有原件与 manifest 哈希有效。
- 保留当前已安装的其他内容，不将无关待提交修改意外带入；安装工厂必须等于 T15 审查快照，Hub 数量与 T17 后最终规则集一致，候选哈希按最终范围重新生成并绑定实装。
- 原子安装及恢复走现有 patch_core IDE 文件事务；进程状态复用 patch_cli 的精确路径查询，所有真实写入前再次确认目标进程为空；失败则按事务报告回滚，不掩盖 partial。
- 全部落盘目标与预验候选一致；标准 check、幂等检查有效；重启的是实际安装的 IDE。
- 真实窗口/资源与主观加载体验分别记录；不把离线约减半误写为整窗启动收益。

## 验证命令与契约

```powershell
node patch_cli.js --check --install-dir '<动态核对后的 resources/app>'
# 候选、幂等与恢复在独立临时副本；真实安装前复查精确路径/进程/哈希
# 关闭目标 IDE 后，以 IDE 自带 Node 执行受检临时调用器：patch_core.applyPatch + patch_cli.isTargetProcessRunning
git diff --check
```

执行目录为仓库根；只读预检可在 IDE 运行时执行，真实写入必须在目标 IDE 全部退出后。临时路径唯一，不覆写已有候选。既有 T15 完整测试和二审在实现未变化时复用，追加本次真实链路证据。主控保留外部备份及安装前文件快照，失败不删除恢复材料；版本、进程或文件状态不明即停止写入。

## 收口要求

安装 reviewer 报告位于 `docs/reviews/2026-11-04/review_20261104_T16_live-install-counting_reviewer.md`，只读检查代码和候选，不能操作真实安装/进程。主控执行并验收真实写入，记录候选/清单/实际启动与未验项目。不执行发布。

## 风险与回滚

现有安装包含旧 loader 与 809 条规则，清单必须支持精确版本内升级；若存在额外未审修改则先隔离候选而非放宽门禁。保留版本绑定官方原件和安装前旧补丁快照；真实回滚须通过现有事务逐项校验。当前原始等待也包含后端准备，安装源码优化后仍可能出现加载等待。

## 调度

预检与真实操作由主控独占。计划复用 `/root/hub_counting_review`（previous_model/effort=gpt-6.1-sol / medium），scene_id=code_moderate，reuse，independent_context 的原 T15 审查延续；新任务是已验证安装路径的有界候选/备份/进程门禁复核，沿用该档，真实写入仍由主控执行。不增加实现或全库审计，不需要架构模型升级。正式派出前补齐候选证据。

已先派该实例只读复核候选范围：工作区原有的 3 个原生分片各新增相同 GPT-OSS 11 月 18 日通知映射，Hub 05 分片补充额度/退役显示分支；这些变更此前完整测试包含，但未在 T15 计数审查范围中。审查其独立正确性及与原先「几个补词一并处理」的安装批次关系，不能把已有测试当作已审查。T17 的 Luna 实现完成后由该 Sol 实例 cross_model 审查。模型/effort 沿用 fixed sol_medium，宿主没有额外回传运行时型号。

## 初步预检

- 实际版本/commit 与目标精确匹配，标准 CLI check 通过；原件和当前 14 个目标的 manifest 哈希逐项核对通过，尚未真实写入。
- 候选相对旧安装的初始差异为 out/main.js、out/jetskiAgent/main.js、workbench.desktop.main.js 及 product.json；初次辅助脚本以「只有 Hub bootstrap 变化」的预期拒绝，继而定位到上述既有补词，并未绕过门禁安装。
- 保留临时目录中的 before/original/candidate 与原 manifest；T17 完成后重新生成最终独立候选与 source 快照，不复用此未收口候选的哈希。

## 收紧与实际操作边界

- 既有 Hub 05 的 mH/mH5 现只接受标准数字/日时分组合，未知 duration 原样保留；月份改为 Object.hasOwn 查表。补充 11 个未知 duration/继承键回归，定向测试 1/1 通过，待最终独立复核。
- 当前外部 agy 为已允许的旧本地身份 `77d0…510fe9`，本轮不升级 Go 提示词二进制。标准 CLI 安装会附带升级它，因此此次有意只调用现有 IDE 文件事务，不声称执行了整个 CLI 的外部事务；运行时 owner/binary/source 白名单及全部 IDE 安装门禁保留。安装前后额外核对该文件哈希不变。
- Tools 重新出现在运行态；如其干预目标退出，将依据此前「临时退出，测完恢复」授权在本次同一实测过程中临时退出并恢复，精确路径与创建时间先核对，保留当前是否运行状态。

## 最终候选与离线验收

- T17 新增截图补译经独立 Sol 对 Luna 实现复核通过；P2 另经 34 个时长/月字段边界反证通过。主控此后未改生产代码。
- 最后完整 `npm test`：Node 142 collected、141 passed、0 failed、1 skipped（macOS 专属 owner）；Python 33 passed。HTTP 826 条完整消费，候选 11,189,053 字节，SHA-256 `b648d5de281220c1c5f6ba6c4a807007c0c559a7b82cd198b174cb62349cc0fe`。
- 系统临时目录 `ag260-T16-3d086f11b3db40f6b261721265d1bc73/final` 冻结 54 个生产源文件，并保留版本绑定原件、当前旧补丁、候选及清单。前端由旧/新计数算法处理最终规则，输出逐字节相同且可解析。
- 14 个目标的真实当前/官方备份/manifest 逐项校验通过；最终改动仅为 out/main.js、jetskiAgent/main.js、workbench.desktop.main.js、agy/vscode/extension.js 和既有 product.json checksum 值。非 checksum 字段和 checksum 键集保持。
- 初次隔离升级预演因镜像遗漏 Git 扩展的非目标 package.json 元数据而拒绝（没有真实写入）；补齐只读扩展元数据后继续，已有快照仅在字节相同时允许复用，不覆盖。隔离原有 14 项 manifest 的升级、第二次幂等、恢复到 14 个官方原件的精确哈希均通过；未修改安装器。
- 最终 preflight.json SHA-256 为 `53d4cbe27c92338c4a9905d109f8f6b83f7cd6a01c42c8b55fba767015f37ade`。真实写入必须由宿主明确传入此绑定及许可，实际进程退出后才执行。
- 用户后续负责截图；此前一次捕获落在前台浏览器，作废后激活精确 IDE 路径已核对安装前界面，此后停止 UI 截图操作。

## 真实安装与主控最终验收

- 安装前独立审查通过。关闭阶段宿主因 PID 身份复查不一致而安全退出；随后重新按精确可执行路径确认 IDE=0、Tools=0，才进入写入。未强制结束 IDE，未在该保护退出前写安装；具体哪条旧 PID 变化未另存，不作为产品缺陷归因。
- 以真实 IDE 自带 Node 运行受检 guard，宿主显式传入安装许可及上述 preflight SHA。core.applyPatch 退出 0、changed=true，14 目标逐项匹配候选，第二次 applyPatch 幂等；官方原件备份保持完整，外部 agy 与 IDE 主程序哈希均未变。
- 新清单 SHA-256 为 `ea6c810fdd863aee33b766144bfb612790ac2a14492888c111757b7a51356196`。标准 CLI check（版本/marker）与 guard postcheck（14 项/源码/原件/清单/agy/exe）通过。
- 已重新打开同一实际 IDE/项目。进程元数据确认目标持续运行且有主窗口，窗口标题为 `Antigravity-IDE-cn - Antigravity IDE - Antigravity 设置`；Tools 按安装前运行状态恢复，精确路径进程数为 1。未再操作或截取用户界面，未点击登录/认证/删除/创建等真实业务动作。
- 独立 reviewer 再次只读核对实际落盘、14 原件、54 源快照、新清单和当前 factory/826 配置/product 均与预验一致，实际文件验收通过。详见 [T16 独立报告](../../reviews/2026-11-04/review_20261104_T16_live-install-counting_reviewer.md)。主控据此放行本机文件安装与重启交付。
- `final/install.json`、`restart.json`、`post-launch.json` 保存外部临时证据。未提交、推送、打标签或发布；运行态 HTTP 实际 served 哈希、全部截图显示、真实登录/MCP/插件业务与整窗性能数字仍未验，不把离线约减半写成整窗启动收益。
