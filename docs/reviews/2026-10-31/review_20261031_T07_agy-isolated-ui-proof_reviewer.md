# T07 独立资源定位和隔离候选验证

2026-10-31。[任务与验收清单](../../tasks/2026-10-31/task_20261031_T07_agy-isolated-ui-proof.md)。实际服务资源、正常 IDE 双入口中文及恢复后英文均已观察。完整批量适配仍受签名及版本门禁约束。

## 来源和修改面

目标为 Windows IDE 2.6.0、commit `9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd` 配 agy 1.4.12。后者的 SHA-512 与 T06 记录一致。独立资源分析定位到 Go 代码的 `Server.setUpHTTPServeMux → agy_hub_web_bundle.GetFS → archive/zip.NewReader`。此版 PE 的 ZIP 位于半开区间 `[189115372,194364599)`，547 个条目中的 `main.js` 与实际服务脚本完全相同。对本版本已检查的命令帮助、环境名称及上述加载分支，未发现已验证的外部目录或语言包开关。

试验对解包后脚本的完整语境做精确替换。设置仅更改 `Plan Review Policy` 的显示标签为“计划审阅策略”。侧栏只更改两种布局的 `sidebar-search-button` 无障碍名称及其同一提示文字为“搜索会话”。两种布局使用同一搜索动作。命令面板中的同名英文保留。逐项逆替换可还原原始脚本。

试验用标准 ZIP 本地额外字段填充新压缩流省出的空间，重算本地头与中央目录的 CRC 和长度。全归档 CRC 验证通过，独立复算的 547 个成员中仅 `main.js` 内容有差异，PE 的 ZIP 区段外完全一致。原版签名为 `Valid`，候选签名为 `HashMismatch`。该方法已证明资源位置，签名影响仍是正式安装的门禁。

## 可复验的结果

证据根为 `%TEMP%/ag260-T07-da6325cea9/`。试验脚本和二进制均位于该目录。

| 检查与命令 | 证据及结果 |
|---|---|
| `python build_candidate.py`，`node --check candidate/main.js`，`python swap.py build` | 退出 0。固定 SHA 对应 547 成员与两处 UI。候选 `--version` 为 1.4.12。错误当前哈希拒绝恢复。见 `evidence/candidate.json`、`swap-manifest.json`。 |
| `python pilot.py prepare` 与 `launch stock` | IDE、后端、扩展、home、用户数据与临时目录绑定独立根。实际内置 Node 22.21.1 的 homedir / tmpdir 已核对。升级检查限于独立回环 503 端点，主控未手工更改官方元数据。启动逻辑会刷新临时 sidecar，具体差异见下文。 |
| 首次副本启动失败 | 默认复制未保留原程序对渲染子进程的文件读取 ACL，Chromium 报 GPU 进程退出，见 `evidence/diag-chrome.log`。按原软件访问权限重新复制后，同一份未改动的 IDE 可执行文件正常显示窗口。 |
| `python served.py ideStock` | 官方脚本 SHA-256 为 `c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`，11,147,908 字节。核对副本的监听 PID、父进程与两条路由，浏览器树中的 iframe 地址与监听吻合。 |
| `python served.py sideChineseHost` | 隔离候选真实返回 11,147,876 字节，SHA-256 为 `6bbf2e1bdc4082450b692e09415a4ca7fb3db8711d2a862e53cfff844d24c3fe`。中央与侧栏路由引用同一脚本。直启首次仅传 `--hub` 时客户端请求得到 404；按 IDE 扩展真实环境补入 `AGY_ENABLE_HUB=1`、`ANTIGRAVITY_VSCODE_HOST=1` 等后复现正常提供资源。 |
| `swap.py rehearsal-apply` → `served.py rehearsalChinese` → `swap.py rehearsal-restore` → `served.py rehearsalRestored` | 四步退出 0，同一路径先提供候选脚本，恢复后重新启动提供原始脚本。两次二进制哈希相符，恢复后的签名再次为 Valid。见相应 receipt 和 served JSON。 |
| 隔离 IDE 人工入口 | 用户自行完成首次启动后，`baseline-settings-search.*` 记录两处英文。关闭副本，`swap.py apply` 与 `pilot.py launch chinese` 退出 0。`chinese-settings.*` 记录中央“计划审阅策略”，`chinese-search-open.*` 记录搜索正常打开，`chinese-search-closed.*` 同图记录中文标签与右栏“搜索会话”提示。 |
| IDE 实际资源绑定 | `served.py ideChinese` 退出 0，候选脚本 SHA 与前述相同。UI 树的 54691 回环 origin 与监听 PID、隔离 agy 路径及隔离 IDE 父进程对应。 |
| IDE 恢复实屏 | 关闭副本，`swap.py restore` 与 `pilot.py launch restored` 退出 0。`served.py ideRestored` 验证原始脚本，origin 53494 与实际两条 iframe 路由对应。`restored-settings.*`、`restored-search-open.*`、`restored-search-closed.*` 记录中央与右栏均恢复英文，搜索仍可打开。签名复验 Valid。 |

独立 reviewer 复算 PE、ZIP 和资源哈希，确认两套侧栏 aria/提示文字、保留的按钮调用及策略值，复查进程门禁、固定根和签名影响。最终独立查看两处中文与恢复后英文的实际截图/树，核对对应服务来源、隔离二进制原始哈希和 Valid 签名，接受 T07 隔离实验，无新增 P0/P1。用户日常安装中的 agy 哈希也与 T06 记录一致。截图和 profile 已含用户亲自操作后的账户信息，均保留本机私有目录，报告仅记脱敏描述。

恢复边界补充。隔离二进制和 served 脚本已恢复，但临时 `agy.version.json` 经官方启动逻辑刷新，SHA-256 从 `b2dc5910949ff5c31491459d879a111be0c2b6b40100ba1d0674f856bc556081` 变为 `b22bf3628b6c359bcf92ec2d4cc2d00748d07191f3d4cf756d8c5c395336cfe0`。其中版本/大小仍对应原版，文件时间、inode、安装时间和本实验回环 releaseBaseUrl 被重新记录。本次恢复结论限定于后端文件、签名和实际资源。最终隔离 IDE 与本次 guard 均已关闭，见 `evidence/final-closed.json`。

本轮只确认两个显示点及搜索打开动作，未更改权限下拉选项或触发模型请求。后续按 [T08](../../tasks/2026-10-31/task_20261031_T08_agy-batch-adaptation.md) 先通过保留签名的加载方式准入，再建立真实运行前端的批量词条。T06 的整体 UI P1 继续保留。
