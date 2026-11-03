# T10 独立功能与双语复核

## 结论

通过本批源码与实际 HTTP 前端候选复核；最终候选未发现 P0/P1 或待修复的 P2/P3。此结论不包含真实安装、真实窗口或九图逐屏验收，也不承担既有 T09 改动的重新验收。

- 审查角色：独立 reviewer；实际模型 GPT-6.1 Sol，medium。任务为中等代码审查，涉及多来源显示数据和完整译文语义，使用实际候选函数回放与来源反证审查；未递归派出。
- 输入：根及目录规则、reviewer 角色、代码审查/实现验证/Git 工作流 Skill、T10 任务、实际原始 Hub 脚本、相关 diff 与四个显示契约测试。
- 范围：Hub 04/08/11/12/新增14及索引、四个 `hub_*_contract.js` 和 `test_hub_integration.js` 的 T10 接入；保留工作区其他既有修改。
- 原始脚本 SHA-256：`c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913`。
- 最终候选 SHA-256：`4700059c84552049f195107d7d23f0ec77ef61b2e154cbd9764b889d6a0cd3ea`；11,185,499 字节；739 条 Hub 规则。独立内存构造所得哈希与主控冻结值相同。

## 问题与返修复核

### P0 / P1

未发现。

### P2 - 插件集展开文案残留英文尾部（已修复）

首次候选实际表达式在折叠态显示 `在插件集中查看更多undles`，原因为 source 仅截取到 `See more in B`。主控将 source/target 延长至完整字符串；最终 `hub_catalog_contract.js` 回放实际表达式的两态，分别为“在插件集中查看更多”和“在插件集中收起”，通过。

### P2 - 正式读写工具的同类终态未翻译（已修复）

首次实际 `t_b` renderer 反证：正式 `read_file`、单个 file titleParts，在 CANCELED / INTERRUPTED 状态仍显示 `Canceled` / `Interrupted`。原因是原门禁只接受 Analyzing/Analyzed，拒绝和取消后的宿主状态不可达译文 helper；write_file 同类。

最终门禁在保留正式工具名、metadata 同名与文件结构校验的基础上接受宿主拒绝/取消/中断分支。实际候选测试覆盖 read_file/write_file 三态；第三方工具、工具名 override 不符、非文件结构、仅恰好相同的用户标题均透传。最终回放通过。

### P3

无新增待处理项。

## 验证与证据边界

独立在仓库根运行 `node --test tests/test_hub_integration.js`，设置显式干净样本 `ANTIGRAVITY_SAMPLE_DIR` / `ANTIGRAVITY_HUB_SAMPLE` 及实际缓存目录 `ANTIGRAVITY_MARKETPLACE_DIR`。最终结果为 **5 passed、0 failed、0 skipped**，诊断为 `catalogEntries:67, displayPaths:8, verifiedCatalogEntries:67`。HTTP 样本来自真实前端字节；回放使用隔离 owner/binary 身份 fixture，不是目标 IDE 的真实请求或真实安装。

独立内存构造同哈希候选并执行：完整 `new vm.Script(body)`、739 条 source 两两包含检查（0 overlap）、活动/菜单/斜杠三份契约，全部通过。定向 `git diff --check` 退出码 0；Git 仅提示既有换行转换警告。工作区无 `.codegraph/`，因此按规则使用实际函数提取与调用点检查。

- **市场说明**：人工逐项对照 17 官方 + 50 合作方的完整英文与中文；没有发现实质遗漏或技术意思改变。产品名、CLI/命令、API 和品牌标识保留，预览状态、凭据要求、只读限定、写入确认、审批和自托管要求均保留。实际本地目录中的 marketplace/name/displayName/完整 description 与候选映射逐项精确一致。主控另行记录的 SearchMarketplace / GetMarketplaceCustomization 实机取样未由 reviewer 重复调用，不能当作本报告的独立 RPC 证据。
- **八个显示入口**：列表、插件集成员、已安装、精选、详情、冲突当前/传入、聊天卡片均在实际候选表达式上回放。来源/ID/显示名/原说明联合匹配；未知来源、同名不同来源、更新说明、skill、缺少身份信息均原样透传。详情仍优先本地说明；输入对象不变，搜索请求和搜索原始描述未改。卡片路由、参数、回调和高亮参数保留。
- **运行卡片**：实际 renderer 回放读文件、读写笔记本、搜索、命令状态、命令输入、等待批准、工作中与任务日志；文件 URI、行号、命令标识、用户输入、错误 payload 与第三方标题保持原值。读写终态补充反证如上。
- **斜杠命令**：九项命令与两项技能完整译文保留技术意思。最终测试使用实际 YO 类及 `getRenderInfo()`，验证菜单真正使用中文描述；命令名和交付给执行器的数据不变。类型、名称、插件来源、definitionPath 与完整英文门禁覆盖同名用户技能/工作流、伪目录、`xgemini`、说明更新及不同标题。另独立直接提取 YO/zjb，验证 goal 的真实显示及三种来源负例，均通过。
- **菜单**：项目选择器、计数侧栏、两处概览、置顶/归档状态、复制/拆分子菜单实际表达式与回调通过；第三方 placeholder 不受影响。

## 未执行与剩余边界

完整 `npm test`、全模块规则审计与治理门禁由主控负责最终运行，本次独立复核未重复宣称其结果。未修改产品代码、任务文件或其他报告，未安装、结束进程、提交或发布。真实窗口中的布局、截断、九图逐屏及实际菜单交互仍须在授权后的 UI 验收确认；本结论只覆盖当前固定原文哈希的本批候选。
