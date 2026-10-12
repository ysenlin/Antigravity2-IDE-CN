> 独立审计子任务 `ide_audit_contract_review` 的只读结果；主控基线与迁移结论见 [深度审计总报告](../../work/localization-deep-audit-20261011.md)。这里的“未运行完整测试”仅指该独立子任务。

# Antigravity IDE 2.5.5 深度审计独立反证

日期：2026-10-11
范围：`rules_loader.js`、`scripts/audit_patch_rules.js`、`patch_core.js` 及现有测试对动态、通知、会话、工具场景的证明力。仅只读检查与 `/tmp` 临时样本；未改仓库、未安装或写真实 IDE、未运行完整测试（由主控执行）。

## 结论

发现两项 P2：补丁核心可能把另一规则刚生成的相同 target 误计为当前 source 命中；模型说明 helper 在识别已知前缀后会丢弃后续未知文字。另确认定时器 helper 对任意 `Timed ...` 输入部分汉化，保留其余文字，属于未知格式边界与测试缺口，风险低于信息丢失项。当前目标样本据主控已核定 3,833 条规则 source 均命中；这些反例没有证明当前 2.5.5 干净样本已漏译。

## 问题

### P2 - 相同译文会掩盖未命中 source

- 文件：`patch_core.js:253-275`。
- 证据：`replaceExact` 先做全局精确替换，再把未命中规则的 target 放入 `presentTargets`；只要 target 已出现在 output（包括刚由其他规则替换产生的 target），该 source 就从 `missing` 中去掉。`buildCandidates` 因而可报告全模块匹配。
- 真实规则碰撞：生产规则中重复 target 组计数为 `out_main 16`、`jetski_main 17`、`workbench 20`、扩展 0。`out_main` 真实规则第 103 与 440 条 source 分别是 `children:"Sign in"` 和 `children:"Sign In"`，target 都是 `children:"登录"`。
- 最小复验：临时安装 bundle 只放第一条真实 source，候选实际返回 `ok:true`、`matched:2,total:2,missing:[]`，输出只替换第一条。完整脚本如下；它只在 `os.tmpdir()` 建立 fixture，调用 `buildCandidates`，最后删除临时目录。

```js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildCandidates } = require('./patch_core');
const { loadRuleSet } = require('./rules_loader');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-duplicate-target-'));
const put = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};
try {
  const install = path.join(root, 'install');
  const pkg = path.join(root, 'package');
  const production = loadRuleSet(process.cwd()).rules;
  const duplicated = production.out_main.filter(([, target]) => target === 'children:"登录"');
  const rules = {
    out_main: duplicated,
    jetski_main: [['"Beta"', '"乙"']],
    workbench: [['"Gamma"', '"丙"']],
    antigravity_extension: [['"Delta"', '"丁"']],
  };
  put(path.join(install, 'product.json'), JSON.stringify({
    ideVersion: '2.5.5', commit: 'ecfbad74d93962fc8ca485d93ab9b4f3d4cb6cf8', checksums: {},
  }));
  put(path.join(install, 'out/main.js'), `${duplicated[0][0]};\n`);
  put(path.join(install, 'out/jetskiAgent/main.js'), 'const x="Beta";\n');
  put(path.join(install, 'out/vs/workbench/workbench.desktop.main.js'), 'const x="Gamma";\n');
  put(path.join(install, 'extensions/antigravity/dist/extension.js'), 'const x="Delta";\n');
  put(path.join(install, 'out/nls.messages.json'), '[]');
  put(path.join(install, 'extensions/antigravity/package.json'), JSON.stringify({
    publisher: 'google', name: 'antigravity', contributes: { commands: [] },
  }));
  const index = {};
  for (const [module, pairs] of Object.entries(rules)) {
    const rel = `${module}/01-fixture.json`;
    put(path.join(pkg, 'translations/rules', rel), JSON.stringify(pairs));
    index[module] = [rel];
  }
  put(path.join(pkg, 'translations/rules/index.json'), JSON.stringify(index));
  put(path.join(pkg, 'translations/extensions/google.antigravity.i18n.json'),
    JSON.stringify({ contents: { bundle: {} } }));
  const result = buildCandidates({
    installDir: install, packageDir: pkg, backupRoot: path.join(root, 'backups'),
    isProcessRunning: () => false,
  });
  console.log(JSON.stringify({
    sources: duplicated.map(([source]) => source),
    input: fs.readFileSync(path.join(install, 'out/main.js'), 'utf8'),
    ok: result.ok,
    ruleResults: result.ruleResults.out_main,
    candidate: result.files?.['out/main.js']?.toString(),
  }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
```

实际输出：

```json
{
  "sources": ["children:\"Sign in\"", "children:\"Sign In\""],
  "input": "children:\"Sign in\";\n",
  "ok": true,
  "ruleResults": {"matched": 2, "total": 2, "missing": []},
  "candidate": "/* zh-hans-patched-v2.5.5.1 */\nchildren:\"登录\";\n"
}
```

- 测试盲区：`tests/test_patch_core.js:286-298` 的缺失源反例使用独立 target，target 不会由其他匹配规则产生。`tests/test_patch_regressions.py:75-86` 的辅助应用器也接受任何已存在 target，因此相同变体不会被发现。
- 风险：在源文本漂移或错误规则下，候选的“全规则匹配”报告可能隐瞒一条没有执行的翻译。当前固定版本干净样本全源命中，所以这是门禁缺陷，不是当前样本漏译证据。
- 修复边界：源匹配数与已存在 target 的幂等兼容判断需能区分；一个规则只能由它自己的 source 命中，或由可验证的同一规则先前应用证据判定为已翻译。相同 target 的其他规则不能代替命中。
- 验收：保留上述两条真实生产规则，构造仅含第一条 source 的临时 bundle；候选必须失败并列出第二条 source；另保留首次成功、重新应用和真实干净样本的现有验证。

### P2 - 已知模型说明前缀会吞掉未知后缀

- 文件：`translations/rules/out_main/03-lifecycle-settings-mixed.json:36`；`jetski_main`、`workbench` 对应 helper 同语义。
- 证据：生产 helper 以 `e.startsWith("Within each group, models share a weekly limit")` 命中后直接返回固定中文句，不保留余下输入。用生产 target 提取并实际执行函数：已知完整说明得到预期中文；在已知内容后追加 ` New service wording: supports 3 tiers.`，输出仍是固定中文，后缀不存在。该字段由 `e.description` 等动态响应文本传入 helper；服务端增补文案可在 IDE 版本不变时出现。
- 测试盲区：`tests/test_patch_regressions.py:416-449` 断言 helper 仅出现一次且若干词典项存在，没有调用 `_agZhModelText` 验证未知后缀。`tests/test_patch_regressions.py:560-572` 对 MCP payload 做静态片段约束，不覆盖模型说明扩展。
- 风险：服务端扩展该说明时，新增限制/政策文字会被整个丢弃。
- 修复边界：完整已知说明可翻译；无法确认的后缀必须保留原文，或整句回退原文。用带未知附加句和动态模型名/额度信息的输入回归。

实际 helper 反例：

```text
input:  Within each group, models share a weekly limit. New service wording: supports 3 tiers.
output: 在每个分组内，模型共享周配额和 5 小时配额。配额消耗与 Token 成本成正比；较短任务或更具性价比的模型可延长额度使用时间。5 小时配额可平滑总体峰值需求以公平分配全球算力，而周配额则与您的个人套餐等级直接关联。
suffixRetained: false
```

### 非阻塞边界 - 未知 `Timed ...` 变体会部分汉化

- 文件：`translations/rules/out_main/00-runtime-actions-mixed.json:4`；另两主 bundle 同语义。
- 实际执行 helper：`Timed 2 seconds while checking widgets` -> `已计时 2 秒 while checking widgets`；`Timed novel future state` -> `已计时 novel future state`。输入剩余部分保留，没有丢失动态文字，但未知格式被部分翻译，可能造成中英混排。
- 现有覆盖：`tests/test_patch_regressions.py:766-845` 调用三个生产 helper，覆盖 `Timed 10 seconds`、`Timed 5 seconds >`、task ID、项目名及 `Schedule timer for tests: Timer is active` 原样回退。未覆盖未知但共用 `Timed ` 前缀的输入。
- 级别：P2 测试/文案边界；现有已知 task ID 保留测试可解释 `task-82` 等标识不会被吞。本次没有证据表明目标 2.5.5 产生这两种陌生输入，也没有信息丢失，不作为安装阻塞。

## 审计工具、loader 与规则替换

- `rules_loader.js:21-60,76-115,185-245` 校验四模块、二元字符串、非空 source、重复 source、分片路径、索引顺序及未声明 JSON 分片；旧聚合源存在即拒绝。`scripts/audit_patch_rules.js:18-65,93-101` 分开报告 ruleCount、sourceOccurrences、零命中和多命中，并明示不是 UI 覆盖率。
- `tests/test_patch_core.js:1207-1263` 对 CLI 作了可执行断言：多命中示例仍返回状态 0、但报告 `multiMatchCount`；零命中与重复 source/未知模块返回非零。`docs/tasks/2026-09-04/task_20260904_T01_governance-calibration.md:51-63` 明确多命中是报告项。因此状态 0 应解读为“结构合法且每个 source 至少一次出现”，不能解读为每条恰好一次或 UI 覆盖。
- 精确替换按 source 长度降序合并成一次字面量替换，避免替换结果再次级联；`tests/test_patch_core.js:199-284,461-484` 覆盖已知动态值保留、近似 miss 不改动、语法和最长优先。候选语法/marker 门禁、写入回滚、幂等由 `tests/test_patch_core.js:498-565` 覆盖。
- Loader 符号链接：临时创建指向规则目录外的 `translations/rules/index.json`，`loadRuleSet` 实际拒绝并报 `规则路径符号链接或 junction 越出规则目录: translations/rules/index.json`（由规则目录扫描间接检查）；不记缺陷。

## 动态、会话、工具与通知测试矩阵

当前测试对 bundle 级静态 seam 和动态 helper 有实质覆盖，但不是可见 UI 验收：

- 会话/工作区：`tests/test_patch_regressions.py:156-187` 检查 picker 的可见 label 与 `openInCurrentWindow`/workspace path 控制值分离，并检查 pending conversation 仅消费一次、恢复调用顺序及无 timeout；这是强的静态行为断言。
- 工具/任务摘要：`tests/test_patch_regressions.py:766-845` 实际执行 timer helper，覆盖任务名、ID、动词状态、单位及未知状态；`:851-923` 检查运行/命令/MCP 摘要、时间占位符和 shell 描述；`:925-981` 检查错误与权限文案。其余大多验证 production target 和原始样本规则应用，不执行完整 UI 渲染器。
- 动态 payload：`:560-572` 只静态证明若干 MCP 服务字段未进入 target，并证明 `View MCP settings` 保留 `n.error`；近似 miss/动态字段保留另有 `tests/test_patch_core.js:199-284` 的媒体/语义卡片 fixture。对未知服务端错误 detail、URL、路径、tool name 的实际 helper 输出覆盖有限。
- 通知：在本次范围内没有找到 browser/native `Notification` 构造、连续更新、options/API 不变的专门用例。可先从目标 bundle 的实际通知渲染 seam 取证，再决定是否属于待覆盖 surface。
- 配额/模型：已有规则覆盖多个典型值，但 `_agZhModelText` 和 `_agZhQuotaText` 的测试主要检查 helper 存在和目标片段，不执行 helper 的完整已知、未知、扩展 payload 表；本次模型反例已实际证明其价值。

可借鉴相邻 `antigravity2-cn/tests/dynamic-acceptance.test.js` 与 `dynamic-boundaries.test.js` 的场景维度，而非实现：会话阶段连续变化；允许/拒绝/失败/重试/取消；已知到未知再回到已知；未知未来文案原子回退；通知连续事件且保留 API options；错误保留命令、路径、引号和 payload；数值单位仅在完整认可序列中翻译；任务、服务名、URL、查询串保留。当前 IDE 应把这些输入落在自身稳定 render seam/helper 上。

## 实际检查与边界

- `git rev-parse HEAD`：`0f8e3e5e09e66ba671bf874a5d1bd33196e8b57e`，与指派一致；检查前后 `git status --short` 均为空。
- 读取了根/测试/agents/translations/scripts/docs 的项目规则、reviewer 角色文件、review checklist、implementation verification、localization audit skill 和当前架构文档。
- `.codegraph/` 不存在，且未发现可用 CodeGraph 工具；以 `rg`、源码调用链和测试读取完成等价静态检查。
- 实际运行两个 `/tmp` 候选生成反例，以及生产 helper VM 探针；未运行完整 `npm test`，避免重复主控任务；未执行真实安装、UI 或发布验证。
