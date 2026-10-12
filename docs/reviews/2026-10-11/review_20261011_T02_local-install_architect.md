# T02 本地安装 architect 验收

日期：2026-10-11。任务：[T02](../../tasks/2026-10-11/task_20261011_T02_audit-fixes-and-coverage.md)。角色：`local_install_acceptance`。

## 问题与结论

未发现阻塞问题，**最终 architect 验收通过，T02 可按已授权范围收口**。最终冻结源码、完整离线测试、临时旧补丁升级/幂等/回滚、独立 reviewer、真实安装与可达 UI 证据均齐备。安装前放行后，主控通过现有包装脚本的精确目标进程门禁完成真实安装；本报告不重复 coder/reviewer 的逐条代码审查。

**当前收口：真实安装文件层及可达 UI 验收通过。** 用户手动解锁后，主控以 CUA 绑定唯一目标，截图与 AX 证明主工作台正常渲染；新增任务完成通知说明完整中文，默认值保持 `60000`；基本会话菜单、历史搜索与空结果提示正常。实机 13 项与候选/原始备份哈希一致。本报告不把运行进程当作可见启动证据，不声称全部低频 UI 已观察。

## 安装前验证契约

| 证据层 | 必须成立的契约 | 当前状态 |
| --- | --- | --- |
| 源码 | HEAD、产品文件逐项哈希及聚合 identity；真实 pre/post 对比冻结源 | 冻结，identity 见下文 |
| 静态/单元 | 最终代码完整离线测试、规则审计、governance 与 diff 检查 | Node、Python、规则、governance、diff 通过，宿主入口缺口见下文 |
| 独立二审 | 最终冻结源码，无未关闭 P0/P1 | 最终签署通过，无未解决产品问题 |
| 临时链路 | 隔离 13 项旧补丁升级、候选、二次应用字节幂等、精确回滚；原始备份哈希保留 | 通过；13 项精确回滚 |
| 真实 preflight | IDE 2.5.5 / `ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8` / patch 2.5.5.1；13 项版本绑定备份、当前哈希、候选语法/JSON/marker；product 非 checksum 字段及键集合保留 | 写入前只读通过；当时运行进程随后由精准门禁关闭 |
| 真实写入 | 唯一已授权目标；现有包装脚本精确结束目标进程，未知进程状态拒绝；候选/备份门禁后事务写入、签名和重启 | 主控执行通过；包装脚本 exit 0 |
| 真实 postcheck | 实际 13 项新哈希等于 preflight 候选；原始备份不变 | 通过；exit 0 |
| 真实 UI | 窗口/可见启动与可达新增中文 UI 分别观察 | 解锁后工作台正常渲染，任务完成通知说明中文；基本菜单/历史搜索 smoke 通过，未触发范围见下文 |

## 计划核对

- 已读根与 docs 规则、architect 角色、实现验证、代码审查、发布技能及 release-gates。当前授权包含本机安装、必要关闭/重启及观察；不包含 Git 提交、推送、标签或发布。
- `/tmp/ag-ide-T02-freeze.js` 形成产品/测试/规则快照；`/tmp/ag-ide-T02-upgrade-and-revert.js` 的所有可变目标限定于独立临时根，验证完整 13 项集合、原始哈希、cache 清理、二次应用及逐文件回滚，保留无关 Git manifest 哈希。未运行或改变主控隔离副本。
- `/tmp/ag-ide-T02-real-verification.js` 核对冻结源、版本、13 项原始/当前哈希、候选、JS marker/语法、JSON、product 非 checksum 字段与 checksum 键集合，并在 post 模式比较 pre 候选及原始哈希。其 `running` 是观测字段，不能单独视为进程已关闭；真正写入由现有 CLI 的精确进程检查与包装脚本 `--stop-running` 控制。
- 现有 macOS 包装脚本使用 bundled Electron、安装失败传播退出码；签名失败进入既有恢复路径，成功后才重启。未修改脚本、真实 IDE、用户数据、备份、进程或产品代码。

## 未执行与证据边界

真实安装文件层与已观察的工作台、任务完成通知设置 UI 有证据；chat 设置精确搜索无结果，仅保留静态/回归证据。低频通知、错误、工具与 MCP 动态流不得因静态替换或测试通过宣称已实际触发。macOS 本地证据不替代 Windows 实机验证；本轮不构建/发布 ZIP，不操作 Git ref，也未做真实回滚（回滚证据来自隔离 13 项链路）。

## 当前实际结果

- 初次冻结 HEAD：`0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`；初次 identity：`ca024c1c63139c392c654405c174c4e0412ec3ab434ebd5046535a6ee1c7c01f`。初次完整冻结清单位于本机临时证据 `/tmp/ag-ide-T02-freeze-initial.json`，不把临时副本视为 Git 提交。
- 初次冻结副本 `npm test` 的 Node 部分：43 tests、41 passed、0 failed、2 Windows 专属 skipped；整体 exit 72，原因是宿主缺少可用 `python` 入口。随后按任务预先规定的 `python3 -X utf8 -m unittest discover -s tests -v` 完成同一完整 Python 套件，最终结果见下文；不宣称标准 `npm test` 整体通过。
- `/tmp/ag-ide-T02-complete-chain-result.json`：旧补丁升级成功，13 项候选；实际改变 6 项（三个 UI bundle、NLS、product、活动语言包）；第二次安装 `changed:false`，cache 清理成立；13 项回滚逐一等于原始哈希，identity 一致。
- `/tmp/ag-ide-T02-real-preflight.json`：只读核对 13 项原始/当前哈希全部匹配；候选 3952/3952（1225+1294+1431+2），syntax/JSON/marker 与 product 保留检查通过，identity 一致；`running:true` 是写入前 UI 基线，必须继续由现有 wrapper/CLI/core 门禁确认精准关闭后才写入。
- 规则审计及 governance 通过；独立审查已正式签署通过，详细结果见下文，不以辅助证据替代独立结论。
- 首轮完整 Python 历史结果：28 tests / 1 failure；失败断言要求保留英文 `"aria-label":"Insert in terminal"`，与本次已授权候选翻译相冲突。tests-only 返修后定向 3 tests / 112.398s / OK；最终完整复跑 28 tests 通过，见下文。
- 最终冻结 identity：`bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`；最终完整冻结清单位于 `/tmp/ag-ide-T02-freeze.json`。独立比较初次与最终 freeze，唯一哈希变化是 `tests/test_patch_regressions.py`；产品、规则、Node 测试和安装门禁脚本均未变化，故复用同产品字节的 Node、临时链路及审计证据。最终只读 preflight 已重新绑定此 identity，13 项与候选检查仍通过。
- 最终完整 Python：28 tests / 329.941s / OK，exit 0；实际日志 `/tmp/ag-ide-T02-python-final.log`。标准 npm 的宿主 `python` 入口失败保留为环境限制，任务约定的同一 `python3` unittest 入口覆盖完整 Python 套件。
- [独立二审](review_20261011_T02_audit-fixes-and-coverage_reviewer.md) 已签署通过，无未解决产品问题；最终 91 项冻结文件哈希无差异，`git diff --check` exit 0。规则审计 `ok=true`、缺失 0，governance 20 路径通过。主控确认安装前无未保存编辑、消息输入为空。
- 实际安装：主控以 `bash 安装中文汉化.command` 执行，包装脚本 exit 0；`/tmp/ag-ide-T02-real-install.log` 的唯一目标是 `/Applications/Antigravity IDE.app/Contents/Resources/app`，日志先确认目标进程成功结束，再校验版本、生成候选及执行写入，之后签名成功。未全局按名结束进程。
- `/tmp/ag-ide-T02-real-postcheck.json`：最终 identity 一致，13 项当前/原始备份均有效；post 脚本严格断言实际新 manifest 哈希等于 preflight 候选，原始备份哈希等于安装前值，syntax/JSON/marker 和 product 非 checksum 保留通过。主控另执行 `codesign --verify --deep --strict` 与 bundled Electron 的 CLI `--check`，均 exit 0。`running:true` 仅证明检测到目标进程。
- UI 历史限制：CUA 首次读取启动超时，第二次明确返回 `The Mac is locked and automatic unlock could not unlock it`；用户随后手动解锁。主控未执行密码或解锁操作，锁屏限制已解除。
- 安装后真实 UI：主控 CUA 绑定 `/Applications/Antigravity IDE.app`，截图与 AX 确认主工作台正常渲染。编辑器设置搜索 `notifyWindow` 找到 1 项；`task.notifyWindowOnTaskCompletion` 说明完整中文，包含窗口未聚焦条件、最短任务运行时间（毫秒）、`-1` 禁用、`0` 始终显示，以及窗口徽标/通知横幅，stepper 保持 `60000`。`chat.notifyWindowOnResponseReceived` 精确搜索仍无结果，不宣称该设置已在真实 UI 可见。主控未改偏好、发送会话或执行工具。
- 主控安装后再次核对 44 项产品文件哈希，0 变化，最终 identity 仍为 `bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`；未因 UI 操作改变产品字节。
- 最终 UI 记录 `/tmp/ag-ide-T02-ui-evidence.json` 与任务、修复记录一致：唯一目标与最终 identity 匹配，工作台渲染、任务通知中文及 `60000` 由主控 native CUA AX/截图观察；“个性化定制”“MCP 服务器”“搜索所有对话...”及“未找到项”是基本界面 smoke，不计为 38 条候选新增覆盖。消息发送与工具执行均为 0，偏好未改变。最新 postcheck（2026-10-11 13:05:18 UTC）exit 0，13 项与候选/备份一致。
- 收口检查：任务状态 `completed`，8 项实现清单全部勾选，任务与修复记录均链接独立 reviewer/architect 报告，测试、安装和 UI 证据层及未验证项一致。此为当前授权范围完成，不包含 Git 提交、推送、标签、ZIP 或发布。

签署：architect `local_install_acceptance`，2026-10-11；最终冻结 identity `bf3a5c34c006e023b2f7060dd8502dcd800801736a2e910f4c4dc5a646e43d4a`。
