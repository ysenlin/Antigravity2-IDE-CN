# T33 Windows 旧版 agy 实装独立复核

## 范围与调度

- 候选：`21c60c80743d80499ec67a27842fe0f85ecedf6c`，对比原发布 `5cc50995172ec9a38938915e0dea1ced0f61091a`。
- 本次只审 Windows IDE 2.6.0 / 内部 commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`、既有受管 agy 1.5.0 的安装及配置迁移。独立 PATH 1.4.12、共享槽和其他应用均为保护对象。
- scene_id=`code_moderate`；实际模型/档位 `gpt-6.1-sol medium`；独立新上下文。选型理由：现有契约下有界 Windows 交付复核。单独选择的复核方法为源码调用链/差异检查、独立隔离测试、主控原始实机证据交叉核对，不重审 Mac 全量实现。
- reviewer 没有修改产品、真实安装、真实进程、Git 引用或共享槽；仅写本报告。临时测试中的自有进程由已有测试管理。

## 静态复核

- Windows 主要变化为 Hub 阶段诊断、151/152 frontend catalog 扩充及已安装配置读取一致性加固；Mac 动态产品准入分支不会由普通 Windows 旧版安装触发。
- 普通 `install` 在 active 1.5.0 且缓存无刷新时选择原 `status.active`，不从共享槽选择新后端。若发生前端刷新，源固定为该代 `original.bin`，复用运行件须通过原件、运行件、版本和前端源摘要一致性校验。
- 已安装配置须由 main/扩展两个相同声明和版本绑定备份摘要共同验证；新增重复读取比较防止解析字节与校验字节不同。旧 profile tuple 保留。
- Hub redirect 与静态 GET 均经过 owner/managed revalidate；日志只接受固定 stage 与毫秒数，异常不能改变回调。超时仍保留原文，HTTP 交付失败关闭。

## 独立验证

`node --test tests/test_managed_windows_cli.js tests/test_hub_loader.js`：33 collected，29 passed，0 failed，4 skipped。跳过为两个 macOS owner probe，以及两个需要显式真实样本的 Windows 完整安装测试。覆盖临时事务恢复写集/漂移拒绝、双配置完整性、精确路径临时进程、Hub owner 竞态/超时和原生冷路径禁止 PowerShell。

`node --test tests/test_managed_runtime.js`：21 collected，20 passed，0 failed，1 skipped（macOS official discovery）。覆盖 Windows 实际 DACL 冷/热校验、ctime 漂移、未知共享字节不影响 active、未知前端保留原文、提示缓存迁移/损坏拒绝及固定官方地址。实际 runtime 原生进程调用 11 次，PowerShell 0 次；合成 owner 的 Hub redirect/HTTP 亦通过。

## 问题与结论

**通过本次 Windows 既有 agy 1.5.0 安装与配置迁移的独立复核；无未关闭 P0/P1。** L3 仍由主控 architect 最终验收，Git 引用迁移和推送由主控负责。

### 已关闭 P2：合成 macOS catalog 用例仍断言旧拒绝阶段

初跑 `test_managed_agy.js:1304` 失败：T29 已将未知 Mac raw 送入官方产品 manifest 准入，而该 Win synthetic fixture 只模拟 Windows manifest URL，所以应在固定 Mac URL 的 manifest 读取阶段以 `update-check-error` 拒绝。原断言仍要求旧 `official-identity`。主控仅修正该错误码并增加请求 URL 精确等于 `officialManifestURL(options.binding)` 的断言；没有修改产品逻辑或放宽安全门禁。reviewer 对照实际 catch 和 fakeCP 核实后，独立运行 `node --test --test-name-pattern='synthetic macOS catalog' tests/test_managed_agy.js`，1 collected / 1 passed / 0 failed。正向 fixed raw 仍验证无网络请求；负向未知 raw 现在严格证明进入正确官方 Mac 端点。

## 临时与实机证据复核

已读取[主控原始证据说明](../../work/2026-11-06/T33-windows-live-release.md)，并直接检查本机唯一临时目录 `ag-T33-b917cb534cea4af5a0478175a0849094` 中的 `probe.cjs`、`before.json`、`targeted.log`、最小失败与最终修正日志、`live-repeat.json`、`live-verify.json`、`runtime-probe.cjs`、`runtime.log` 和 `hub-stages.json`。原始本机绝对路径与进程信息不复制入仓库。

- 干净候选由14项原备份和当前摘要逐项核验后重建；生产临时 install/idempotence/syntax/逐字节 revert 用例通过（62.5秒）。临时 Windows CLI 1412→150→1412、未知原件/准备期漂移拒绝、恢复及共享槽隔离通过（256.3秒，1773次原生调用、PowerShell 0）。
- 八模块初跑为225 collected /184 passed /3 failed /38 skipped。上述旧断言修正；另两项 wrapper ENOENT 来自系统 tar 中文文件名解码。reviewer 用 Python tarfile 只读检查归档，四个 UTF-8 `.bat/.command` 成员与 `source-utf8` 逐字节相同。三个受影响用例最终3/3 passed，原184项健康验证复用；没有把原套表述为零失败。
- 实机首次 Electron 安装 stdout 未捕获，空 `live-install.log` 不作为成功证据。生产 Electron 重复安装明确 `ok=true/changed=false`；生产 check 及14项当前/原备份摘要一致、26项保护对象和 active 字节不变，产品非 checksums 字段保留，足以证明当前最终安装一致性。首次精确 changed 值仍未知。
- 运行探针把真实后端 SHA-512、generation 路径、精确 IDE 祖先和监听 PID 绑定。官方 HTTP `/main.js` 200、11,463,990字节，原文摘要符合150 pin；缓存摘要符合既有中文 cache。直接 GET 只证明官方原文来源。独立核对的 `hub-stages.json` 中有 redirect/served_200 各2，无拒绝/超时/503；主控记录该计数来自本次22:18启动的主日志，作为生产中文交付证据。
- 主控通过真实窗口观察通用/模型与用量页中文加载；reviewer 另通过 computer-use 的 `sky.list_apps/get_window/get_window_state` 只读取得唯一 IDE 的当前 Models 页面，独立确认“模型与用量”“升级”“额度”“模型”“用量”均存在。只输出布尔值，没有输入或账户/设置修改。
- 当前源码差异仅一个测试断言修正及本次任务/证据/架构边界文档；没有产品逻辑修改。架构记录准确限定旧150及未覆盖范围。

## 测试缺口

- 38项跳过如主控报告：非本平台原生验证、151/152真实原文或平台二进制、旧前端刷新与JSONC显式样本等；本次普通150安装不发生前端刷新。
- 历史150会话错误卡及部分辅助标签仍有英文，属于已记录覆盖缺口；真实全量卸载/回滚、全部业务动作、完整UI覆盖及启动性能对比未执行。
- macOS 硬件、Windows 1.5.1/1.5.2 真实升级不在范围；Git 发布尚待主控执行与核验。
