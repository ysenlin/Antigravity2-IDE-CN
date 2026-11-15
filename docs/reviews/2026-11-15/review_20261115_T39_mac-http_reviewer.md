# T39 Mac HTTP 通知辅助名称独立审查

候选源码 `3e29fb07e538e71920ece2cb31775f76abfc21cb`，Mac IDE `2.7.0` / `71bedb45923debaf49871bdcb7c7d3a47918e247`，受管 agy `1.5.9`。

## 结论

macOS 通知区辅助名称定向验收通过。官方干净样本、原生管理器隔离刷新、真实安装与幂等、后端交付和实际 UI 证据均已复核。P0、P1 无发现，L3 最终验收由主控完成。

## 问题

- P2 已关闭。初版辅助脚本仅在入口检查目标 bundle 的所有进程，且先执行重复安装再跑首次完整后验。修订后将同一全 bundle 探测交给生产 CLI 的 `isProcessRunning` 回调，覆盖最终写前门禁。完整首次校验通过后才执行重复安装，随后重核完整 `check`、manifest、current/original、generation 与保护对象。实际新代 ID 精确绑定至独立隔离结果。复核修订脚本及 `node --check` 退出 `0`。
- P3 无发现。

## 独立离线验证

- 冻结源码 338 个文件逐一通过 SHA-256 清单核对。`git diff --check HEAD^ HEAD` 退出 `0`。产品 diff 仅修改现有 HTTP 1.5.9 有序分片及 profile 补充，测试增加定向契约。加载出的旧 1,018 条规则顺序和内容保持，模块追加 1 条规则。新 profile 优先，三个原有 1.5.9 source/rules/cache 组合及其顺序保持。
- 在冻结源码目录运行 `ANTIGRAVITY_HUB_159_SAMPLE=<官方 Mac agy 1.5.9 提取的 main.js> node --test tests/test_hub_159.js`。退出 `0`，15 项通过，0 失败、跳过、取消或待办。官方原文 12,328,812 字节，SHA-256 `c3338e24…`，1,019 条规则全部消费，候选 12,371,717 字节。完全脚本语法及错误原文拒绝通过，当前规则 SHA-256 `3e772758…`，缓存 `eb8349a8…`。实际输出为私有证据 `t39-mac-review-hub159.tap`。
- 逐条对照原文区间，新增精确规则出现 1 次，与任一其他规则的原文区间均无交叠。生产匹配器消费 1 次。独立编译旧、新候选并逐字节对比，唯一差异为通知区的 `aria-label` 从 `Notifications` 变为 `通知`。执行两段对象字面量确认 `role=region`、`aria-live=polite`、`aria-atomic=false`、`aria-relevant=additions text` 保持。

## macOS 原生隔离刷新

- 在冻结源码目录执行 `node ../evidence/t39-mac-review-isolated.cjs`，退出 `0`。用当前 CLI 读取经过版本绑定备份核对的已安装可信配置，以只读方式校验真实活动旧代 `4b0e65e7…`。将其四项文件复制到唯一本机隔离目录，只替换可信配置的根路径。独立从旧代原件提取 HTTP JS，结果与干净样本逐字节一致。
- 生产 `findOfficialSource` 选择本地已准入原件，官方网络子进程调用 0 次。生产 `prepareGeneration` 复用旧 runtime，生成 `032ad7f7eb98fec23f61aa332bf24f7cea10abc792c5cb8a57ad4c81137920ca`，新规则／缓存摘要符合冻结 profile。新旧 `verifyGeneration` 均通过原件 Google 签名、运行件签名及精确字节检查。原件、运行件摘要和模式保持，原文摘要、标题状态及其理由完全保持。
- 将旧规则提交为新组合时拒绝 `rules-identity`，将旧缓存提交为新组合时拒绝 `cache-identity`。两次失败均保持隔离目录树原样。有效刷新后隔离旧代 4 项文件和真实既有 generation 的 8 项文件摘要与模式保持，真实活动指针字节与模式保持，隔离路径未创建 active。实际输出为私有证据 `t39-mac-review-isolated.log`。此处运行生产管理器入口，完整 Electron 安装事务由真实实装另验。

## 真实安装前门禁

- 主控 preflight 退出 `0`。独立对照 `preflight-check.json`、`preflight-state.json`、冻结清单和辅助脚本。精确版本／commit、完整 marker、严格签名、14 项 current/original 和 203 个保护对象核对通过。记录旧活动指针和 8 项既有 generation 文件，按既有可信配置生成的原生候选与当前文件一致。
- 实机辅助脚本绑定目标 IDE 内置 Electron，以普通退出后的目标 bundle 路径验证进程，保留用户 locale 配置。生产 CLI 从当前已准入旧代的 `original.bin` 刷新，仅复用旧运行件和标题；候选 app 内容和签名先在完整临时副本生成、严格验证。准备期间的原 app 内容、扩展属性、可信代码、manifest 和 active 指针若有改变即拒绝继续。core 在首次写入安装及备份文件前验证五份 JS 的完整语法和 marker、版本绑定 manifest 与 checksum 契约；写入后先验证签名，再提交 active。生产事务处理部分失败与恢复。

## 真实安装后复核

- 主控在目标 IDE 正常退出后使用目标内置 Electron 执行生产安装，退出 `0`。独立核对首次 `ok=true, changed=true`，重复安装 `ok=true, changed=false`。安装前完整 `check` 等于 preflight，安装后、幂等后及独立执行的只读 `check` 完全一致。
- 使用实装的可信配置独立校验新旧代，严格签名通过。实装新代 `032ad7f7…` 和隔离刷新相同，原件、运行件、原文与完整标题元数据保持；8 项既有代文件和模式保持，新代包含 4 项文件，活动指针仅选中新代。实装 profile 仍可校验前一活动代。
- 独立读取实机 manifest 和文件，14 项当前及原备份均通过摘要核对，203 个保护对象保持。14 项 manifest 范围中有且仅有 `out/main.js` 和 `extensions/agy/vscode/extension.js` 两项当前摘要变化，均用于嵌入当前受管前端身份。`product.json` 完整字节保持，校验键和值均保持。独立输出为私有证据 `t39-mac-review-live-proof.log`。
- 最终只读 `final-before.json` 与安装后 `check` 文件逐字节一致，`final-proof.json` 与 `install-proof.json` 的唯一差异是阶段名。

## 实际后端交付与 UI

- 对照 `runtime-proof-t39.json`、实装记录及实际 IDE 日志，1 个活动新代后端的可执行路径、运行件 SHA-512 和目标主 Electron 祖先链吻合。其拥有的 1 个回环监听返回官方 `/main.js` 原文 12,328,812 字节、SHA-256 `c3338e24…`。新日志各记录一次 `decision_redirect` 和 `served_200`，无拒绝、原文回退、超时或 503。中文缓存 `eb8349a8…` 由实装活动代摘要核对，交付经日志和实际 AX 共同验证。GUI 请求的翻译响应体和 `active` 候选摘要日志未取得。
- UI 执行者在同一目标 IDE 的 HTTP 页面确认，原 AX `container Notifications` 对应的元素名称变为“通知”，相邻两个 `Typeahead menu` 保持，外层 workbench 通知按钮仍是独立元素。中文欢迎页正常，消息输入为空，发送禁用，账户状态保持。本次 UI 覆盖固定通知区域的实际辅助名称。播报属性由官方样本对象测试证明，未触发真实通知、消息或其他 HTTP 页面。见 [Mac 实机 UI 记录](../../work/20261115-T39-mac-ui.md)。
- 未执行真实回滚或 Git 发布，Windows 验收由对应任务负责。
