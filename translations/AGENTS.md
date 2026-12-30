# 翻译资产规则

- `rules/index.json` 声明五个安装内模块（`out_main`、`jetski_main`、`workbench`、`antigravity_extension`、`agy_vscode_extension`）及 HTTP 前端的有序分片：`agy_hub_web` 对应 1.4.12，`agy_hub_web_macos150` 对应 1.5.0，`agy_hub_web_151` 对应 1.5.1，`agy_hub_web_152` 对应 1.5.2，`agy_hub_web_159` 对应 1.5.9，`agy_hub_web_1514` 对应 1.5.14，`agy_hub_web_1515` 对应 1.5.15，`agy_hub_web_1516` 对应 1.5.16，`agy_hub_web_1517` 对应 1.5.17，`agy_hub_web_1518` 对应 1.5.18，`agy_hub_web_1522` 对应 1.5.22，`agy_hub_web_1527` 对应 1.5.27，`agy_hub_web_1530` 对应 1.5.30，`agy_hub_web_1531` 对应 1.5.31，`agy_hub_web_1532` 对应 1.5.32，`agy_hub_web_165` 对应 1.6.5；跨平台共用模块须经原文哈希确认同内容。索引只含路径；所列 JSON 数组是精确替换的唯一规则源。`extensions/*.i18n.json` 是内置扩展 manifest 精确原文映射，不建立 JS/Python/VSIX 平行规则。旧受管代只保留已授权规则/缓存摘要，不复制旧词典作为运行回退源。
- 分片按模块内连续语义段维护，允许主题跨片或混合；不重排或拆开 source/target 对，不抽跨模块公共覆盖层。新增片必须更新索引，加载与打包共用此清单；缺片、未声明片、路径越界或旧 `patch_rules.json` 混放均拒绝。
- 每条规则保留变量、占位符、命令/模型 ID、URL、路径和第三方动态 payload。使用足够长的稳定上下文并核对实际出现次数；禁止裸短词、模糊正则和未经样本证明的旧版本复制。
- 规则声明存在、干净源码实际命中、临时候选通过和真实 UI 可见是不同证据；不得把规则数量表述为汉化覆盖率。
- `antigravity_extension` 对应 `extensions/agy/dist/extension.js` 的精确 UI 规则；`agy_vscode_extension` 对应 `extensions/agy/vscode/extension.js` 中确立的稳定通知与状态提示规则。旧会话恢复行为补丁已在 2.6.0 移除。修改相关模块必须保持精确匹配并同步按钮分支比较；不得把无关产品功能伪装成翻译规则。
- 一两个确定截图缺口按 L1 精确修补；版本升级、明确全量审计或跨多个独立界面的系统性缺口才使用覆盖审计 Skill。
- `agy_hub_web/main.js` 与 `agy_hub_web_macos150/main.js` 是审计样本中的虚拟路径，运行时来源为绑定 IDE 子进程提供的 HTTP 资源。平台配置将原文整体哈希与对应规则一起选择，使用最长单次替换，并要求每条规则的所有出现都实际消费；重叠消费丢失会拒绝候选。既有五模块的自定义原生规则包可以不声明附加 HTTP 模块，项目生产索引明确声明并启用它们。
- 编辑本目录后至少运行规则审计和相关测试；无干净样本时明确报告缺口，不得声称真实命中或 UI 通过。
