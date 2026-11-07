# T34 - Windows agy 1.5.2 实机验证

> 角色：coder
> 负责人：主控执行真实写入；reviewer独立只读复核
> 需要技能：releasing-antigravity-localization、implementation-verification、task-writing、git-workflow、code-review-checklist、agents-route、computer-use
> 状态：completed（2026-11-07实机152→150→152、独立复核与主控验收完成，最终保留152）
> 风险等级：L3
> 审查策略：独立reviewer，主控architect最终验收

## 目标与授权

按用户“验证windows 的1.5.2的实机测试”要求，验证官方Windows x64 agy 1.5.2的动态准入、中文缓存、实际IDE运行与旧150回退。基线源码 `e30940a275686e26d34b64a40a0e3db38b77181d`，工作区干净。IDE 2.6.0 / `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，active为T33保留的150代。

真实目标为本机LocalAppData/Programs/Antigravity IDE及其受管root；本次可关闭/启动精确目标，调用生产显式更新与回退。用户2026-11-07明确选择测试结束保留152，并确认桌面已解锁。未授权提交、tag迁移或推送；其他应用/共享agy、个人Skill、业务数据和安全/账户/模型开关不改动。不发送业务消息。

## 允许修改

- 本任务、对应work/review和CURRENT当前证据边界。
- 生产CLI事务管理的精确目标IDE、外部版本绑定备份及受管代/active。
- 临时目录中的官方原件、隔离样本和证据。无产品代码修改计划；发现阻塞先保留现场并报告，不改门禁求通过。

## 真相源、步骤与验收

1. [x] 固定官方Windows清单实际为1.5.2，下载摘要/Google Authenticode有效，生产严格提取前端pin及868规则完整消费/语法/消费者定向测试通过。
2. [x] 冻结现有14项目标、原备份、旧代、共享agy及语言配置；从已验证原备份重建唯一临时样本，隔离home/root/backups/locale。
3. [x] 临时生产CLI：安装150→更新152→重复安装changed=false→回退150→重新选择152→完整恢复原件；每个动作断言结果/active/旧代/原件保护。
4. [x] 真实写前精确路径进程门禁；正常关闭目标窗口，实装152并check/重复安装，启动核验真实运行件、祖先链、监听源pin、中文HTTP交付和UI。
5. [x] 精确关闭后回退原150并重开验证；按用户选择再启用同一已验152并保留，重开后再验保护对象。
6. [x] 独立复核与主控验收，记录实际结果及缺口；未执行Git提交/tag迁移/推送。

## 验证契约

命令执行目录为仓库根。`node patch_cli.js --check --install-dir <精确安装根>`为只读；更新/回退由IDE自带Electron、`ELECTRON_RUN_AS_NODE=1`、生产runInstallation执行，父进程spawnSync等待真实退出码并保存结构化结果。目标仍运行或进程查询未知即拒绝写入，不按进程名全杀。官方清单在安装时仍须通过真实生产准入，不信任测试夹具扩权。

`tests/test_hub_152.js`使用显式真实Windows raw和提取main.js；复用T33未变的Windows安全/恢复/冷热路径证据，不重跑全仓。负向由现有准入/消费/消费者保护用例覆盖；反证为真实150回退及新旧代/共享槽字节保持。临时安装必须使用显式root/backupRoot/homeDir/localeDirs，不能写真实argv。

失败保留生产journal/备份，按生产恢复处理；不覆盖不明对象。真实完整卸载只在临时副本执行。UI只读查看通用/模型/新版本可触达页面，不改变权限或额度设置。规则数、静态测试、临时链路、真实安装、GUI和Git分别报告。

## 调度与证据

scene_id=code_moderate；复用windows_release_review，实际gpt-6.1-sol medium / independent_context。previous同模型档位，复用理由：同一Windows安装链，新增验证集中152动态产品身份与切代，保留T33安全上下文；不升级档位或重新全审。reviewer仅写对应review，禁止真实写入/进程控制/Git mutation。主控负责最终判断。

原始证据位于外部唯一临时目录 `ag-T34-452ce2e699084480969be4b39bb0eff2`；敏感路径、账号和业务日志不进仓库。

## 当前结果

官方真实Windows样本定向21项：20通过、0失败、1跨平台样本跳过；临时生产完整六阶段退出0，原生标题组件applied，恢复后13项完整app inventory与初始一致。真实26项保护对象保持。详情见[证据](../../work/2026-11-06/T34-windows152-live.md)。

2026-11-06正常关闭目标第二窗口时，电脑操作输入返回`GetCursorPos failed / 0x80070005`；重新定位后捕获返回`IGraphicsCaptureItemInterop.CreateForMonitor / 0x80070057`。当时未通过关闭门禁、未执行真实update/rollback，按电脑操作恢复规则等待桌面恢复，没有将临时结果称实机通过。

2026-11-07用户确认解锁后正常关闭精确目标，通过生产Electron完成真实update152、重复changed=false、rollback150并重开、选择同一152代并重开。三次运行均以实际exe SHA-512、IDE祖先链、监听原文pin与cache pin核验，各有两次redirect/served_200、无native/拒绝/timeout/503；152两轮模型与配额及150通用UI中文加载。最终active152 / `447e9c6617fe5887088a2a4088a622b96f3459b571591e148e25cd02f338e149`，14目标/原备份与26保护对象保持。原件签名Valid，标题运行件HashMismatch，实际bytes与隔离验证一致。

独立[二审](../../reviews/2026-11-06/review_20261106_T34_windows152-live_reviewer.md)通过，无新增P0-P3；独立只读GUI再次确认最终152模型/配额7标签。主控architect最终验收：通过本次有限范围Windows152实装、幂等、真实回退及最终保留验证；源码和正式refs保持e30940a/原tag，只有本次证据文档未提交。最终UI操作后生产check再次通过14/26；governance与diff检查通过。未发送业务消息、未宣称全UI或性能提升；真实完整卸载只在临时副本验证。

## Git收口追加授权（2026-11-07）

用户在实机验收后明确要求“进行提交，迁移tag标签，我来发布”。此前未授权Git的条款是实机验证阶段快照；此次授权仅提交本次4份验收文档，将dev/main与annotated `2.6.0`同步远端，不创建Release或附件。

Git起始main/dev及tag peeled均为`e30940a275686e26d34b64a40a0e3db38b77181d`，旧tag object `da7dcb5ade8cea6415d9fe3e3a043716a51d68d6`。产品源码和已有实测输入未变，复用T31/T34证据；仅做任务文件清单、文档检查、分支快进、tag peeled与expected-old lease门禁，不重跑产品测试或安装。

Git阶段独立复核复用同一reviewer（code_moderate / gpt-6.1-sol medium / independent_context；previous同档），只核验文档候选和引用计划，主控执行全部Git写入并最终验收。本文为提交前快照；最终提交/tag对象及远端核验结果见Git refs与交付回复。

独立Git复核通过，无P0/P1；主控architect接受此次文档与引用收口。暂存白名单仅4份文档，产品源码无差异，governance与diff检查通过。正式发布页/附件由用户负责；未为Git收口重新运行产品测试或安装。
