# T33 Windows 旧版 agy 本机安装与发布证据

## 身份与授权

- 用户当前明确授权拉取、真实安装、通过后提交、标签迁移和推送，并提醒本机不是 agy 1.5.2。
- 拉取前 dev/main/2.6.0 peeled：`5cc50995172ec9a38938915e0dea1ced0f61091a`；旧 annotated object：`7e383d452eeed9f22171787310fdb2f4c64851ee`。
- 工作区原本干净；fetch 后 `git merge --ff-only origin/dev` 至 `21c60c80743d80499ec67a27842fe0f85ecedf6c`。
- Windows x64 实机 IDE 2.6.0 / `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，patch 2.6.0.1；目标为 LocalAppData/Programs/Antigravity IDE，写前未运行。独立 Antigravity.exe 正在运行，与目标路径不同，不处理。
- 受管 agy 1.5.0，原 generation `1a146dfd6f62ccc94bb77ba8532e4df71ea04a1db7e01f06b268bb3ea26a992f`；共享 .gemini/bin 为1.5.0、独立 PATH agy为1.4.12，两者原件 Authenticode 均 Valid。
- 150 前端 source `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`，866条；rules `87b4c91cdbad4c301607f1b54612d1f746177d1ad2d55749b2f9e569e3ba995e`，cache `11b933d0fff662e5c82541707c63419f49405f0d049251fa57e829c3d29c29cf`。本次普通安装不调用显式更新，不升级后端。

## 外部原始证据

- 唯一临时目录名 `ag-T33-b917cb534cea4af5a0478175a0849094`，位于本机 Temp；原始日志、安装摘要和个人路径只保存在该目录，不进入源码仓库。
- `probe.cjs prepare`：以生产 inspect/readInstalledManagedConfig 核验现状；14条manifest原件和当前摘要一致，再从已验证备份重建临时干净样本；冻结26项旧代/原备份/共享与独立agy/两处argv摘要。
- `source/` 由 `git archive HEAD` 干净解包，绑定21c60c8；测试从该源码目录执行，样本和写入都在临时目录。未复制未提交任务文件进入候选。

## 隔离验证

执行：`node --test --test-concurrency=1 tests/test_patch_core.js tests/test_live_sample_integration.js tests/test_managed_agy.js tests/test_managed_runtime.js tests/test_managed_windows_cli.js tests/test_hub_loader.js tests/test_hub_151.js tests/test_hub_152.js`。

通过环境变量显式提供上述干净样本，以及已验签的1412/150真实官方原件；所有测试仅修改临时副本。`targeted.log` 保存完整输出。初跑225 collected /184 pass /3 fail /38 skip。三项失败已解释并完成定向复测，不能将初跑写成零失败：

- macOS固定pin合成测试末尾仍期待未知raw直接报`official-identity`。T29已改为先走Mac官方清单；Windows fixture只提供Windows清单，Mac请求失败被映射为`update-check-error`。正向固定pin选择及不联网断言在修前就通过，反证排除固定pin回归。只修正2行测试：严格错误码及Mac官方URL断言，不改产品代码。最小复现、一次错误中间预期及最终单项1/1通过分别保存在`catalog-repro.log`、`catalog-fixed.log`和`catalog-fixed-final.log`；独立reviewer另跑1/1通过。
- Windows系统tar将4个中文入口名称转码，导致两个wrapper读取用例ENOENT。核对tar UTF-8原始成员名称正确后，以Python tarfile UTF-8重新提取到`source-utf8`，4个入口字节与archive一致；产品文件未改名。该临时源码仅叠加上述测试修正，三项受影响用例在`extraction-and-test-fixed.log`最终3/3通过，0 skip；健康范围不重复执行。

临时生产Windows CLI契约包含安装、重复安装、未知原件拒绝、准备期漂移拒绝、显式更新、旧代回退及完整恢复，通过（256.3秒）。1412→150→1412、共享槽保持；1773次原生调用，PowerShell 0。另有真实1412/150原件的不可变代生成与回退、DACL/恢复负向通过。干净真实样本安装/幂等/语法/逐字节恢复通过（62.5秒）。38项跳过包括非本平台原生验证、未提供的151/152原文/平台二进制、旧前端refresh样本及JSONC显式样本；不算通过，旧150本次没有刷新前端。

`npm run governance:check`：20个关键路径与路由/污染检查通过。

## 真实安装与 UI

- 用IDE自带Electron和`ELECTRON_RUN_AS_NODE=1`执行生产`runInstallation('install')`。首次GUI子系统直接启动未捕获stdout，不把父PowerShell的早返回作为成功证据；安装进程退出后，改用Node `spawnSync`启动同一Electron的重复安装，准确捕获status=0、stderr为空和`changed=false`，保存在`live-repeat.log/json`。版本绑定manifest相对安装前摘要已改变。
- `probe.cjs verify`和生产CLI `--check`通过：14项当前目标/原备份全部摘要一致；26项保护对象及active字节保持，`product.json`非checksums字段与原件相同。启动后再次verify仍通过。真实完整卸载/回滚未执行，完整恢复证据为临时副本。
- 最终受管代仍为上列150，backend/runtime/cache和旧代完全保持；共享.gemini与独立PATH原件均未变，未调用显式更新。`live-verify.json/log`保留核验结果。
- 使用电脑操作Skill直接观察目标真实窗口：外壳和通用设置中文；点击模型导航后，模型与用量、套餐升级说明、额度描述及配额数据显示中文，加载完成，无黑屏或新崩溃。没有修改账户、权限、模型、额度开关或发送消息。历史会话中仍观察到英文错误卡和部分英文辅助标签，作为既有150覆盖缺口记录，不据此宣称完整汉化。
- `runtime-probe.cjs`以原生process查询验证实际agy运行路径为既有generation、其祖先为精确目标IDE、runtime SHA-512匹配；监听HTTP `/main.js`为200、11,463,990 bytes、source摘要与150 pin一致；中文cache摘要匹配。该直接GET为官方原文，不冒充GUI中文正文。
- 真实`main.log`（本次22:18:00启动）记录：hook_active 1、target_seen/eligible_ok/frame_ok各2、acquire/owner_before/revalidate/owner_after各3、decision_redirect 2、served_200 2；没有native、拒绝、timeout或503。`runtime.log`、`hub-stages.json`为本机原始证据。GUI中文正文未单独捕获；不作启动性能对比结论。

## 审查与 Git

- 独立reviewer为gpt-6.1-sol medium（independent_context），报告见[二审](../../reviews/2026-11-06/review_20261106_T33_windows-live-release_reviewer.md)。主控负责全部真实写入与Git；reviewer未操作真实安装。
- 独立二审通过，无未关闭P0/P1；主控architect核对事务/保护对象、安装后幂等、真实进程/交付与独立UI证据后，同意本次限定范围发布。最终`governance:check`与diff检查通过。
- 本文为提交前验收快照。随后由主控将main快进至含本快照的dev、重建annotated `2.6.0`并使用旧tag object lease原子推送；实际提交SHA、tag object/peeled及远端核验结果以Git refs与本次最终交付回复为准，不提前宣称推送已完成。历史`v2.1.1` object `023430187fcae3547798f33fd66eefd526ed1b98`、peeled `d99b01c72c495eeb3675b91c9077e9f4ac278081`必须保持。

## 边界

本机仅验Windows既有150组合；Windows151/152真实升级、完整macOS硬件、全部业务动作及完整UI覆盖不在本次范围。未创建Release页面、附件或自定义运行包。
