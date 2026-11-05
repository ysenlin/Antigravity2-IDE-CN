# T23 - Windows 受管 agy 启动与更新分离

> 角色：主控 / coder
> 负责人：Windows 受管生命周期
> 需要技能：implementation-verification、task-writing、git-workflow、agents-route；独立审查使用 code-review-checklist
> 状态：completed（源码与临时副本范围；未实装/发布）
> 风险等级：L3（启动、身份、文件事务与恢复边界；本轮仅源码及离线副本）
> 审查策略：独立 reviewer 加主控最终验收

## 目标与授权

用户要求 Windows 按现有受管 agy 架构适配，将启动与更新分开，保留校验并做回归。范围为本地源码、测试、临时副本和文档；不改真实 IDE、共享 agy、用户配置或真实备份，不结束/重启真实 IDE 进程，不提交、推送或迁移标签。进程停止测试仅针对本轮自行创建的临时测试子进程。

基线为 dev / b6c066a09da8fd475d125180264d8635f7a05985，工作区干净。目标仍限 Windows x64、IDE 2.6.0 / commit 9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd；macOS arm64 1.5.0 原有支持必须保持。不顺带扩展 Windows arm64 或未知 IDE 外壳。

用户后续明确两项修正：规避 PowerShell，原生能力优先，Windows 受管启动/交付/提示冷暖链路均无 PowerShell；后端不再逐版本源码白名单，采用「官方来源与签名校验；已知前端自动复用汉化，未知前端保留原文」。只读确认本机 IDE 实际启动的共享 agy.exe 已从旧版升级为 1.5.0，外壳/汉化 marker 未变；其前端与 Mac 1.5.0 完全一致，可复用现有 864 条规则。

## 契约

- 受管安装按真实安装路径、IDE 身份、平台/架构隔离，以 Windows agy.exe 和预编译中文前端建立不可变代；原共享槽和官方更新配置保留。
- 扩展 acquire/recovery 直接选择并复核合法受管路径；常规启动不调用官方下载/更新获取链、不 fetch 原前端、不实时翻译。已有 active 不因共享槽升级为未知版本而失效。
- 更新提示为 READY 后限频只读查询，不把未验证清单标成已准入；只有显式 update/rollback/recover 才能准备和切代。官方产品清单固定来源/域/平台/摘要及原生 Google 签名在可信 CLI 准入，不能仅凭任意 Google 签名 EXE 或本地自报 proof。
- 采用「动态准入、运行静态 pin」：显式更新将实际原件/运行件/前端模式/缓存摘要纳入本次 IDE 源码配置，并与 active 一起事务发布；运行时仍仅接受内嵌 tuple，manifest 不能扩权。旧 tuple 保留可回滚。已知旧原件可离线引导，未知本地原件仍须匹配固定官方产品清单。旧已安装 IDE 代码属于既有可信安装层，core manifest 哈希比较仅辅助完整性，不作为独立认证。
- 前端兼容性与后端版本分开：只有原件提取的真实 source 指纹命中源码 map 才能选规则/中文缓存；未知内容保留原文，严格结构/安全校验失败则保留旧 active。启动不因共享槽升级而切代，官方 IDE 更新配置保留。
- 保留版本/commit、精确进程路径、PID/启动身份/祖先链、哈希、备份、清单、marker、缓存、事务 fence/journal 和已有 checksum 键限制。
- Windows 使用实际 NTFS 访问控制与 Authenticode 语义，不以不存在的 POSIX uid/mode 证明私有，不吞权限/路径校验错误；拒绝链接/重解析绕过、普通用户宽写、内容漂移和未知身份。保留 macOS 权限/签名与事务门禁。
- 新代、候选及全写集先验证，进程状态未知拒绝写入。IDE 文件、清单和 active 的失败/中断要可恢复；第三方改动拒绝覆盖，旧代/原件不就地改写。

## 文件与责任

- backend coder：managed_agy.js、managed_agy_profiles.js、managed_windows.js、tests/test_managed_agy.js；负责 Windows 原生权限/签名、存储/原件/代与事务公共能力。
- runtime coder：managed_runtime.js、hub_loader.js、tests/test_managed_runtime.js、tests/test_hub_loader.js；负责 Windows reader、更新提示、owner 和中文缓存交付。
- 主控：patch_cli.js、patch_core.js、package.json、相关集成回归与新 Windows CLI 测试；负责连接安装/更新/恢复、真实 Windows 样本的临时副本和文档。
- 文档：README.md、CHANGELOG.md、docs/architecture/CURRENT.md、本任务和 docs/reviews/2026-11-05/review_20261105_T23_windows-managed-agy_reviewer.md；架构改变同步根 AGENTS.md 的跨目录不变量。必要的新内部平台能力先协调唯一写入者，不增平行真相源。
- 禁止各 coder 相互覆盖所列源码；不修改其他项目、真实安装、真实备份、.git 内部、依赖或生成包。所有人保留并发改动，不自行提交/推送或递归派出。

## 实现与验收

1. [x] 确认 Windows 1.4.12/1.5.0 原件和前端、规则/缓存身份；实现官方签名准入及独立前端 map，保留 macOS 与旧代校验。
2. [x] Windows 私有目录、文件名、签名、原件导入、代验证、锁/fence/事务和显式更新可用，非法状态失败不写入。
3. [x] 自包含 runtime 和 extension/main.js 接入 Windows；正常 acquire 不联网，owner/cache/二进制漂移拒绝；只读更新提示与显式切换隔离。
4. [x] Windows CLI 安装/幂等、受支持更新、回滚、恢复、失败回滚和第三方变化拒绝；原共享槽与备份不变。
5. [x] 正向、负向、边界及 macOS 回归；完整 npm test、治理、语法/JSON/diff；固定原件在临时副本跑真实调用链，明确合成/样本/真实 UI 层级。
6. [x] 独立审查关闭 P0/P1，主控最终验收并同步架构与使用边界。

新策略方向经独立 Astra medium 只读复审：每次显式更新已重建 IDE 配置，因此可用安装时准入后内嵌的完整摘要维持冷启动完整性，不引入常驻服务或冷启动编译/签名/网络。该复审不是实现验收；最终仍由独立 reviewer 与主控核对完整代码和回归。

## 当前验证记录

- 只读观测：IDE 外壳 2.6.0 / commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd` 与补丁 marker 仍在；实际 IDE 子进程的 agy 为 1.5.0，Google Authenticode 为 Valid。不能由此反推用户最初安装的 agy 必为 1.4.11；旧备份证明此前已使用 1.4.12。
- Windows 1.5.0 官方原件 SHA-256 为 `48e846b330280ce5fe9550915d8d5dc98fb2c6a307bdc6038562a84192517554`。前端原文为 `b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f`；复用既有 864 条规则，缓存为 `361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7`。固定旧样本与未知新后端准入是不同证据。
- 第一轮 `node --test tests/test_managed_windows_cli.js`：4 pass / 0 fail（当时四项测试），真实原件副本跑通 install 1.4.12 / repeat / invalid reject / update 1.5.0 / rollback / recover-noop / revert；1576 次原生调用、PowerShell 0。此后补入独立进程停止和原文提示测试，以最终全量结果为准。
- Windows journal/core 返检：`node --test --test-name-pattern="journal-owned apply and revert|production core publication guards" tests/test_patch_core.js`，12 pass / 0 fail，约 518 秒。覆盖失败回滚和完整写集在替换前的外部变化、悬空链接拒绝。首轮失败源于旧泛平台 fixture 使用 POSIX 权限/普通 rename；已改为真实 Windows 平台绑定、原生发布器及无特权 junction，不降低生产校验。
- 原文提示回归发现显式 update 的提前 return 绕过提示，已将提示统一放在命令分支之前；定向 1/1 通过。
- 八个新增/受影响核心及新 CLI 测试文件 `node --check` 通过；`npm run governance:check` 20 个关键路径通过；`git diff --check` 通过。
- 首轮冻结候选 233 文件位于唯一系统临时目录的 `中文 回归/source`，内容清单为 `source-snapshot-sha256.json`；完整 `npm test` 使用显式干净 IDE、1.4.12/1.5.0 官方原件、真实 Windows 1.5.0 前端样本。最终执行对象为下方 v2，具体本机样本路径不纳入仓库。
- 已知原件用真实 Windows 签名与 NTFS 权限验证；未来未知后端的正向准入用明确合成的官方网络/OS 签名 fixture，不能宣称已验证任意未来发布。macOS 实机签名、UI 和真实安装不在本轮 Windows 主机验证范围。

## 独立审查返修

1. P1：首次安装中断后，已发布备份被 `coreBackupPlan` 从待创建列表移除，CLI 恢复据此缩小 allowedTargets，使合法 journal 报 `journal-invalid`。独立反证覆盖“仅第一个备份”和“全部备份加一个 app 文件、core manifest 未发布”两种现场。修复复用 core 既有 producer 目标，生成全部精确版本绑定备份路径；恢复不重建翻译候选、不信任 journal 自报扩权。新增真实 NTFS / CLI 小型回归，部分 marker、无 core manifest、第三方备份变化拒绝、合法恢复与幂等均通过（1 pass / 0 fail，约 56 秒）。
2. P1：publish/recovery 批次开始后的完整文件预检期间，进程状态若从停止变为运行，最终替换未再次确认。独立反证使用真实 NTFS journal 和明确合成的进程状态变化；不启动/结束真实 IDE。修复将进程检查放入统一 `assertJournalImage` 的最终 mutation guard，并覆盖 active 和恢复 before/after；macOS 元数据写入前同样检查。新增 publish/recover/active 各自的运行/探测抛错六种回归通过（1 test pass / 0 fail，约 106 秒）；独立旧反例复测也拒绝且保留现场。
3. P1：可信配置读取与 clone/事务加锁之间，另一完整提交可能被当作新 baseline，旧 tuple 集随后覆盖新 tuple。独立临时副本用真实 1.4.12 准入及明确合成的已提交新增 tuple 复现。修复在读取可信配置前捕获 main、extension、core manifest、active 的内容身份，在准备后、候选冻结后、取得事务锁后的写入前再次检查；同内容幂等分支也重查。任一准备期变化要求重试，不能用旧配置覆盖。实际 CLI 生命周期回归新增“准备后清单变化，拒绝且保持 active/并发字节”的变体；最终全量通过。

独立 reviewer 已复核冻结 v2（234 文件 / 0 mismatch），原 P1-3 反例现在拒绝，合成并发 tuple 保持 4→4；另对 active-only 锁后清单变化做 Buffer 精确断言，并发字节和 active 保持，既有恢复清除 fence。三项 P1 全部关闭，源码定向独审通过；详见 [reviewer 报告](../../reviews/2026-11-05/review_20261105_T23_windows-managed-agy_reviewer.md)。

最终执行候选为 `中文 回归 v2/source`，绑定 `source-snapshot-v2-sha256.json`。首轮完整 `npm test` 已退出 0：Node collected 266 / pass 240 / fail 0 / skipped 26，约 934 秒；Python 34/34，约 49 秒。首轮包含审查发现的缺陷，不能替代返修后的最终全量。

## 最终验证与主控验收

| 命令/证据 | 最终结果 | 边界 |
|---|---|---|
| 冻结 v2 内 `npm test` | 退出 0；Node collected 268 / passed 242 / failed 0 / cancelled 0 / skipped 26，370.375 秒；Python 34 passed，32.184 秒 | 显式干净 IDE、真实 Windows 原件副本、真实 NTFS + 合成网络/owner/进程状态 fixture，未写真实安装 |
| 实际 Windows CLI 生命周期（属于上述全量） | install 1.4.12 / repeat / invalid reject / 准备期变化拒绝 / update 1.5.0 / rollback / recover / revert；1773 次 native，PowerShell 0 | 全链只写临时副本；共享槽和旧代字节保持 |
| `ANTIGRAVITY_MACOS150_SAMPLE=<同哈希 Windows 1.5.0 JS>`，单跑 `explicit macOS 1.5.0 HTTP sample` | 1 pass / 0 fail，约 1.36 秒 | 全量使用另一环境变量名，故此一项被跳过；补验真实 JS 的生产平台交付链，不代表 Mac 真机 |
| `npm run governance:check` | 退出 0，20 个关键路径、层级路由与污染检查通过 | 工作区源码/文档 |
| `git diff --check`；语法与 JSON | 退出 0；核心与新测试语法通过，完整候选/JSON 已在全量中验证 | 未暂存/提交 |
| 冻结 v2 与工作区全部 JS/JSON SHA-256 对比 | 0 漂移 | 全量后仅文档收口；实现未改动 |
| 独立 reviewer | 三项 P1 全部关闭；v2 234 文件 / 0 mismatch | 不将作者全量冒充独立执行；具体独立命令和反例见 reviewer 报告 |

完整日志为证据目录内 `full-npm-test-v2.log` 与退出结果 `full-npm-test-v2-result.json`。26 个跳过项主要涉及 POSIX uid/mode、Mac 真签名/xattr/进程探测、官方 tar 传输样本、完整签名 .app 与 bundled Electron；平台 loader 样本缺项已如上补验。Windows 主机的这些结果不证明 Mac 实机回归或任意未来官方版本真实下载准入。

主控最终架构验收：通过本轮源码与临时副本范围。官方产品准入、内容前端映射、运行固定摘要和 manifest 选择权限保持分离；旧 tuple/原件可回退，准备期并发变化与运行/未知进程状态拒绝，恢复入口不再按已发布备份缩小写集。唯一规则源、原始动态 payload、已有 checksum 键、共享槽和旧备份边界保持。

未执行真实 IDE 安装/回滚、真实 UI 与整机启动耗时测量、未知未来 release 的真实下载、Mac 实机或 Git 提交/推送/tag。当前日常 IDE 不因源码完成而自动换装。未来 IDE 壳或后端资源格式变化仍需重新判断；未知前端原文模式须明确提示，不承诺无限版本自动汉化。

## 验证契约

仓库根运行定向 node --test、npm test、npm run governance:check、git diff --check。样本和签名原件通过显式环境路径传入；证据与副本使用唯一系统临时目录，不入仓。测试不能写真实 IDE/共享 agy/用户配置、结束进程或真实联网更新。真实安装/UI 需要用户后续另行授权。

非 Windows/macOS 主机无法替代对应实机签名/文件系统证据；Windows 主机须至少对真实原件副本、权限和安装事务作本地非破坏验证。跳过必须列明，不将合成 fixture 作为实际签名/权限通过。

## 调度与止损

scene_id=code_complex；backend 与 runtime 均 new / sol_xhigh（gpt-6.1-sol / xhigh），理由分别是 Windows ACL/签名/不可变代与跨平台事务守恒、以及自包含 reader 的平台绑定/异步校验/缓存与 owner 生命周期耦合。不是因文件多或流程等级选档。主控承担 CLI/core 集成；独立 reviewer 复用同项目独立实例，按冻结候选实际难点选择档位并记录，不重审无关健康批次。

实现审查另启独立上下文：T23-review / code_complex / new / sol_xhigh（gpt-6.1-sol / xhigh）。具体难点是官方产品准入到 IDE 内嵌身份、代清单与运行时的权限流，以及 Windows DACL、core 发布与 active/fence/失败恢复的交叉不变量。需要排除“自报清单扩权”“ACL 丢失后错误回滚”“旧 active 被共享槽更新破坏”等反例；不是因 L3 或多文件使用 xhigh。review_mode=independent_context，主控保留最终架构判断。

返修复核复用同一 reviewer（reuse，previous/current gpt-6.1-sol / xhigh）：仅复测已掌握反例的 P1-3 与 v2 实现差异，不重跑健康范围。具体难点为准备期快照、可信 tuple 来源、事务加锁后再次确认及 active-only/幂等分支的丢更新窗口；保持独立 reviewer 原有反例上下文比另启实例重建更合适。

接口改变先协调并保持旧调用兼容；关键校验不能通过跳过 Windows 检查、扩大哈希白名单或吞异常达成。两轮返修不收敛先重查根因和契约。任何真实安装目标、未知权限或生产写入停止在实际写入之前，不根据本任务自动扩大授权。
