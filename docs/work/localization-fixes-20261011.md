# T02 深度审计修复与补齐记录

本地修改、完整离线验证、独立审查、本机安装与可达 UI 观察已完成。规则命中不代表全部低频界面已实际触发，未验证范围见末节。

## 范围与行为

依据 [T01 审计](localization-deep-audit-20261011.md)、[38 条候选](localization-direct-candidates-20261011.json) 和 [T02 任务](../tasks/2026-10-11/task_20261011_T02_audit-fixes-and-coverage.md)。用户授权本地修复、测试与本机安装观察。本轮没有提交、推送、打标签或发布，相邻项目未修改。

- 原始 source 覆盖独立于替换后的 target；共享中文 target 不能掩盖原文缺失。保持最长匹配及非级联替换，已安装更新读取经校验的原始备份。
- 模型说明仅翻译完整已知文本；未知后缀、继承属性名和非字符串输入保持原样，避免截断或误补旧配额说明。
- 计时标题仅翻译完整已知格式；未知后缀、复合/小数格式和首尾空白保持原样。任务名词典检查自身属性，保留未知名称、路径和 URL。
- MCP `n.error` 原样透传，保留路径、URL、错误码及连续空白；本地按钮继续汉化。
- 38 条候选新增 119 条精确规则：out_main 39、jetski_main 40、workbench 40。已核实的 131 处完整英文 literal 余留清零；分页 aria 和会话单/复数提示的关联模板一并覆盖。
- 两条通知设置同时补入原始 NLS 与活动中文语言包，保留完整 key `chat.notifyWindowOnResponseReceived`、`task.NotifyWindowOnTaskCompletion`，保持未聚焦条件、毫秒、`-1` / `0` 语义及原始默认值。

规则唯一来源仍是索引声明的分片，没有新增替换引擎、双源回退、依赖或版本/marker 变更。

## 独立审查

[独立二审](../reviews/2026-10-11/review_20261011_T02_audit-fixes-and-coverage_reviewer.md) 已签署通过，未解决 P0–P3 产品问题为 0。审查发现的活动语言包 key 前缀遗漏（P1）和计时任务名继承属性问题（P2）均已修复并关闭。

119 对规则的非文案代码骨架和插值表达式保持。除明确的 9 条 P2 目标变化外，3824 条原有 target 的实际出现次数均未下降。完整英文 literal 计数为原始样本 137、旧 HEAD 候选 131、新生产候选 0；这不代表 38 条所有 UI 已观察。模型、计时、MCP 和实际生产输出的状态表达式通过独立 VM/执行探针，未知载荷保持。

[architect 验收](../reviews/2026-10-11/review_20261011_T02_local-install_architect.md) 记录安装门禁、实机文件与 UI 分层结果。

## 验证证据

源码以 HEAD `0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e` 加本次未提交修改为基础，复制到只读临时副本。44 个产品、规则、测试及验证文件的 SHA-256 清单聚合 identity：`bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`。独立审查确认全部 91 个快照文件与工作区一致。

| 证据层 | 实际结果 |
| --- | --- |
| Node 完整入口 | 43 collected、41 passed、0 failed、2 Windows 专属 skipped；包含显式原始样本的临时安装、语法、幂等和回滚。 |
| Python 完整入口 | 最终 `python3 -X utf8 -m unittest discover -s tests -v`：28/28，329.941 秒，exit 0。 |
| 生产候选 | out_main 1225/1225、jetski_main 1294/1294、workbench 1431/1431、扩展 2/2，合计 3952/3952；四个 bundle 的语法/marker 和所有候选 JSON 通过。 |
| 静态规则审计 | 零缺失，所有规则 source 在原始样本存在；不据此声称 3952 个 UI 已观察。 |
| 独立干净样本 | 11 项内部候选临时安装、语法、幂等和逐文件回滚通过；样本缺少未改的 git manifest，不能替代完整实机集合。 |
| 完整临时链路 | 13 项包含活动中文语言包：旧 HEAD 补丁升级成功、二次安装 changed=false、语言包缓存失效、回滚后 13 项原始哈希全部恢复。 |
| 静态治理 | `npm run governance:check` 通过，20 个关键路径和污染检查通过；`git diff --check` 通过。 |

`npm test` 的 Node 阶段通过，但宿主 `python` 入口被 macOS xcode-select 拒绝，整体 exit 72；按任务既定的 python3 等价入口补齐。首轮 Python 唯一失败是旧测试要求保留本次已译的英文 aria；只同步测试并加强相邻条件/回调/图标保护，3 项定向复测通过，随后完整 28 项通过。产品字节未变，已有 Node 和临时链路证据继续适用。

## 真实安装

- 唯一目标：`/Applications/Antigravity IDE.app/Contents/Resources/app`；可执行文件 `Contents/MacOS/Electron`。
- IDE 2.5.5，commit `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8`，补丁版本保持 `2.5.5.1`。
- 写入前核对 13 项原始备份/当前哈希、候选规则、语法/JSON/marker 和版本绑定 manifest；`product.json` 仅更新已有 checksum 键，其他字段及键集合保持。
- 现有 macOS 包装脚本按精确路径关闭目标 IDE，安装、签名和重启命令 exit 0。
- 安装后 13 项实际新哈希等于安装前候选及新 manifest，原始备份哈希保持；`codesign --verify --deep --strict`、CLI `--check` 均 exit 0，目标进程存在。
- 真实回滚没有执行，回滚验证在临时副本完成；没有打包 ZIP 或发布。

## UI 与未验证项

安装前观察到任务完成通知说明为英文，默认值 60000；`chat.notifyWindowOnResponseReceived` 在当前编辑器设置搜索无结果。读取设置和模型页未改配置、发送会话或执行工具。

安装后的锁屏阻塞已由用户手动解锁解除。通过 native CUA 的 AX 与截图观察，真实主工作台、编辑器设置及会话侧栏正常渲染。

- 搜索 `notifyWindow` 返回 1 项，任务完成通知说明显示完整中文，实际配置 ID 为 `task.notifyWindowOnTaskCompletion`，数值仍为 60000。说明包含窗口未聚焦、毫秒以及 `-1` / `0` 语义；本次没有修改配置。
- 精确搜索 `@id:chat.notifyWindowOnResponseReceived` 仍无结果。这条设置的译文已在原始 NLS 和活动语言包候选中验证，不能宣称真实设置 UI 已观察。
- 会话工具栏的“个性化定制”“MCP 服务器”、历史搜索“搜索所有对话...”及无匹配时的“未找到项”正常显示；这些是基本界面观察，不计为 38 条候选的新增实际覆盖。
- 解锁后再次只读核对最终 44 项产品/测试文件哈希无变化；实机 13 项新哈希等于候选及 manifest，原始备份保持。

观察过程没有发送会话消息、执行工具或改变偏好。38 条候选的全部低频位置、错误/加载瞬态、计时/MCP 外部载荷链路和 OS 通知投递未逐一触发，其结论仍限于静态、生产候选及回归证据。Windows 打包和 UI 未实测，2 项 Windows 专属测试在 macOS 跳过。
