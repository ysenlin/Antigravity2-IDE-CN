# T24 Windows 受管 agy 实装独立复核

## 当前结论

安装前、隔离演练、真实安装及受管进程启动证据通过独立核对，没有发现已确认 P0/P1。真实 UI 和启动耗时仍待用户验证，不作 UI 通过结论。L3 最终验收由主控负责。

## 范围与方法

- 对照 T24 任务、仓库/文档规则、reviewer 角色及 code-review-checklist、implementation-verification、releasing-antigravity-localization、git-workflow Skill；复用 T23 三个 P1 的独立修复复测，不重复源码全量审查或完整离线测试。
- 调度：`code_moderate / gpt-6.1-sol / medium / independent_context`。本轮是不改实现的有界实装证据核验，已有明确 manifest/hash/NTFS/进程归属契约；独立复核方法为重算实际文件摘要、生产只读接口与原生安全查询，对照作者日志，未递归委派。
- 仓库唯一写入为本报告；临时诊断置于本轮唯一临时证据目录。未写真实 IDE、备份、受管 root、共享 agy 或用户配置，未停止/启动真实 IDE 或 agy，未控制 UI、安装/回滚、暂存/提交/推送/tag 或下载。
- 报告不保存真实个人路径清单。源基线为 `dev / b6c066a09da8fd475d125180264d8635f7a05985` 加 T23 已审查未提交实现。

## 独立实际核验

1. 重算 T23 冻结 v2 inventory 中全部 107 个 JS/JSON：当前工作区 0 漂移。文档仍可由主控更新，未把文档差异混作代码漂移。
2. 对 `candidate.json` 所列 13 个候选实际文件重算 SHA-256：0 mismatch；五个 bundle marker 各为 1。完整候选 5 个 JS 由 `vm.SourceTextModule` 解析、8 个 JSON 由 `JSON.parse` 解析，通过（Node 提示 VM Modules 实验特性 warning）。
3. 安装前 `preflight.json` 的 14 项 current/original，在真实 current 与版本绑定 backup 上独立重算：0 mismatch。IDE 绑定 2.6.0 / `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd`，既有 patch 2.6.0.1。
4. 安装前共享原件重算 SHA-256 与 preflight 一致：`48e846b330280ce5fe9550915d8d5dc98fb2c6a307bdc6038562a84192517554`。独审曾以 PowerShell `Get-AuthenticodeSignature` 得到 Valid；这是独立诊断，不能计入产品实装链的零 PowerShell 结论。后续按主控要求仅用现成原生安全接口。
5. 已审阅实际隔离演练脚本：install、profile、language pack、backup、managed root 与 shared slot 均重定向到本轮唯一临时子目录；原件副本输入与真实安装读取分离。演练的 `isProcessRunning:()=>false` 限隔离目标，不代表真实进程停止门禁。
6. 演练 revert 后独立重算 14 项原件：0 mismatch；隔离 active 不存在，隔离 shared slot 字节保持。

## 作者证据

已读取 `rehearsal-result.json` 及 install/第二次 install/revert 输出：实际 bundled Electron 39.2.3 / Node 22.21.1，三步 `ok=true`；第二次 `changed=false`，generation 保持；14 原件精确恢复、shared unchanged。该生命周期由主控执行，独审只重算其产物，未冒充独立执行。候选声明五模块规则全部命中（2067/2141/2236/2/20），规则数不代表 UI 覆盖率。

T23 最终 v2 完整离线测试由主控报告 Node collected 268 / pass 242 / fail 0 / skipped 26、Python 34 pass；本轮沿用而未重复执行，不计作 T24 独审测试。

## 实装后核验

主控实装与启动完成通知后执行一次 `node reviewer-live.cjs`（`cmd.exe` 宿主，非 PowerShell），退出 0；结果保存在唯一临时证据目录的 `reviewer-live-result.json`。

- 生产 `inspectInstallation`：patched=true、partiallyPatched=false；core manifest 的 14 项 file set、target、backup 绑定与旧清单一致。每项 actual current=patchedSha256、actual backup=originalSha256；旧 originalSha256 全部保留。
- 生产 `readInstalledManagedConfig` 与 `inspectManaged` 成功：main/extension 内嵌配置一致，版本/commit/root 绑定一致，真实 NTFS owner/DACL/重解析点/普通文件检查通过；active/generation/profile/runtime/cache 全摘要验证通过，无 fence/journal/lock。
- 实际 generation：`d37eee370b75878d78b0f78be8a8c155a48d569e2e22d55ff97d7fbed50d2b76`；1.5.0、title=applied、frontendMode=translated；cache SHA-256=`361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`。
- managed original.bin 与安装前共享原件 SHA-256 一致，共享槽实际文件 SHA-256 保持。原生 `createWindowsSecurity(require).signature` 独立查询原件及共享槽均为 Google LLC / Valid。受管运行件为已准入的 title 修改摘要；其签名 HashMismatch 是预期身份，未误称为官方签名有效原件。
- 原生 `processes` 独立采到 GUI main PID 31180（创建时间北京时间 12:54:27.280829，与 `launch.json` 一致），其精确 exe 路径命中目标安装；managed agy PID 26468 → 父 PID 1648 → GUI main PID 31180，实际 exe 路径精确命中 active generation。没有把此前 ElectronRunAsNode 诊断进程当成 GUI，也没有把安装前共享 agy 当作新受管进程。

已读作者 `live-install.log/live-install-exit.json`、`live-idempotency.log/live-idempotency-exit.json`、`post-install.json`、`cli-audit-result.json`：实装退出 0，重复安装退出 0 且提示已是最新，重复后 core 字节保持；CLI native audit 306 次调用、PowerShell 0。该零 PowerShell 数字仅属于作者追踪的两次产品 CLI 调用，包含安装准备期编译，不等于运行时会编译；不包含独审早期签名诊断。post-install 中唯一短暂 Electron 进程是 bundled Node 验证入口，本报告以上述独立 GUI/agy 身份链为启动证据。

作者 `runtime-probe.json` 的监听证据为两个 loopback listener，均归属上述 managed PID 26468，祖先链与独审原生采证一致；其 `hubLogs=[]`。截至本报告未获得实际 HTTP 缓存响应/main.log 交付证据，故不声称 HTTP 交付或界面渲染通过。

## 问题与边界

当前没有已确认 P0/P1；P2/P3 无新增。未执行真实 UI、启动耗时验收、未来官方版本下载准入、真实恢复英文或 Git 发布。进程/HTTP 成功只能证明运行链路，用户截图负责 UI 验收。core manifest 哈希用于一致性检查，不是独立签名证明。
