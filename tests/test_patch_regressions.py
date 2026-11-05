import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path


SAMPLE_DIR_VALUE = os.environ.get("ANTIGRAVITY_SAMPLE_DIR") or os.environ.get(
    "ANTIGRAVITY_252_SAMPLE_DIR"
)
INSTALL_APP = Path(SAMPLE_DIR_VALUE).resolve() if SAMPLE_DIR_VALUE else None
MACOS150_SAMPLE_VALUE = os.environ.get("ANTIGRAVITY_MACOS150_SAMPLE")
MACOS150_MODULE = "agy_hub_web_macos150"
MACOS150_SAMPLE_REL = Path(MACOS150_MODULE) / "main.js"
PROJECT_ROOT = Path(__file__).resolve().parents[1]
RULES_ROOT = PROJECT_ROOT / "translations" / "rules"
RULES_INDEX_PATH = RULES_ROOT / "index.json"
BUNDLE_RELS = {
    "out_main": Path("out/main.js"),
    "jetski_main": Path("out/jetskiAgent/main.js"),
    "workbench": Path("out/vs/workbench/workbench.desktop.main.js"),
    "antigravity_extension": Path("extensions/agy/dist/extension.js"),
    "agy_vscode_extension": Path("extensions/agy/vscode/extension.js"),
}
RULE_SAMPLE_RELS = {
    **BUNDLE_RELS,
    # Sample-only path; this HTTP source is not an installed file candidate.
    "agy_hub_web": Path("agy_hub_web/main.js"),
    # Optional HTTP source for the separately versioned macOS 1.5.0 frontend.
    MACOS150_MODULE: MACOS150_SAMPLE_REL,
}
CORE_BUNDLES = ("out_main", "jetski_main", "workbench")
EXTENSION_TRANSLATIONS = Path("translations/extensions/google.google-antigravity.i18n.json")
ANTIGRAVITY_MANIFEST = (
    INSTALL_APP / "extensions/agy/package.json" if INSTALL_APP else None
)
PATCH_MARKER = "/* zh-hans-patched-v2.6.0.1 */"


def load_rule_index():
    return json.loads(RULES_INDEX_PATH.read_text(encoding="utf-8"))


def load_rules():
    index = load_rule_index()
    return {
        module: [
            pair
            for shard_rel in shard_paths
            for pair in json.loads((RULES_ROOT / shard_rel).read_text(encoding="utf-8"))
        ]
        for module, shard_paths in index.items()
    }


BUNDLES = (
    {name: INSTALL_APP / rel for name, rel in BUNDLE_RELS.items()}
    if INSTALL_APP
    else {}
)
RULE_SAMPLES = (
    {
        name: INSTALL_APP / rel
        for name, rel in RULE_SAMPLE_RELS.items()
        if name != MACOS150_MODULE
    }
    if INSTALL_APP
    else {}
)
RULE_INDEX_MODULES = set(load_rule_index())
if INSTALL_APP and MACOS150_MODULE in RULE_INDEX_MODULES:
    if MACOS150_SAMPLE_VALUE:
        RULE_SAMPLES[MACOS150_MODULE] = Path(MACOS150_SAMPLE_VALUE).resolve()
    else:
        macos150_sample = INSTALL_APP / MACOS150_SAMPLE_REL
        if macos150_sample.is_file():
            RULE_SAMPLES[MACOS150_MODULE] = macos150_sample


def flatten_translation(document):
    return {
        source: target
        for module in document.get("contents", {}).values()
        if isinstance(module, dict)
        for source, target in module.items()
    }


def strings_in(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from strings_in(item)
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings_in(item)


def apply_rules(content, rules):
    if content.startswith(f"{PATCH_MARKER}\n") or content.startswith(
        f"{PATCH_MARKER}\r\n"
    ):
        return content
    output = content
    for source, target in sorted(rules, key=lambda pair: len(pair[0]), reverse=True):
        if source in output:
            output = output.replace(source, target)
        elif target not in output:
            raise AssertionError(f"规则在应用顺序中失效: {source[:120]}")
    return f"{PATCH_MARKER}\n{output}"


class LocalizationRuleCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rules = load_rules()

    def test_index_reassembles_ordered_shards_without_legacy_aggregate(self):
        index = load_rule_index()
        optional_modules = {MACOS150_MODULE}
        self.assertEqual(set(index) - optional_modules, set(RULE_SAMPLE_RELS) - optional_modules)
        self.assertLessEqual(set(index), set(RULE_SAMPLE_RELS))
        self.assertFalse((PROJECT_ROOT / "translations" / "patch_rules.json").exists())
        for module, shard_paths in index.items():
            self.assertTrue(shard_paths, module)
            self.assertEqual(len(shard_paths), len(set(shard_paths)), module)
            recomposed = []
            for shard_rel in shard_paths:
                shard_path = RULES_ROOT / shard_rel
                self.assertTrue(shard_path.is_file(), shard_rel)
                shard = json.loads(shard_path.read_text(encoding="utf-8"))
                self.assertIsInstance(shard, list, shard_rel)
                self.assertTrue(shard, shard_rel)
                recomposed.extend(shard)
            self.assertEqual(recomposed, self.rules[module], module)

    def test_current_user_visible_gap_seams_are_covered(self):
        expected_fragments = (
            '"Rules":"规则"',
            '"Skills":"技能"',
            '正在加载 Token 用量...',
            '个性化 Token 预算已超出',
            '正在加载插件...',
            '暂无可用插件',
            '暂无说明。',
            '?"正在删除...":"删除"',
            '?"正在下载...":"下载"',
            '共享模型：${',
            '可用 AI 额度：${',
            '有关 Antigravity Business 的用量选项',
            '"aria-label":"刷新配额和额度数据"',
            'return"正在下载更新"',
            'return"安装更新"',
            'return"正在安装更新"',
            'return"重启以更新"',
            '?"仍然更新":"更新"',
            'children:"打开 Antigravity IDE"',
            'text:"后台任务输出"',
            '"aria-label":"智能体回复"',
            '"aria-label":"用户消息"',
        )
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            targets = "\n".join(pair[1] for pair in pairs)
            for fragment in expected_fragments:
                self.assertIn(fragment, targets, f"{module}: {fragment}")
            if module == "workbench":
                self.assertIn('思考了 ${Math.max(1,Number(e.seconds))} 秒', targets, module)
            else:
                self.assertIn('思考了 ${Math.max(1,Number(t.seconds))} 秒', targets, module)

    def test_online_plugin_catalog_payloads_remain_runtime_data(self):
        targets = "\n".join(
            pair[1] for pairs in self.rules.values() for pair in pairs
        )
        for payload in (
            '"Android":"',
            '"Modern Web Guidance":"',
            '"Google Antigravity SDK":"',
            '"Chrome DevTools":"',
            '"Dart and Flutter":"',
        ):
            self.assertNotIn(payload, targets)
        self.assertTrue(any("_agZhPlugins" in pair[1] for pair in self.rules["jetski_main"]))

    def test_dist_extension_rules_translate_git_and_commit_errors(self):
        pairs = self.rules["antigravity_extension"]
        self.assertEqual(len(pairs), 2)
        sources = [pair[0] for pair in pairs]
        targets = [pair[1] for pair in pairs]
        self.assertTrue(any("git repository opened" in s for s in sources))
        self.assertTrue(any("Error generating commit message" in s for s in sources))
        self.assertTrue(any("Git 存储库" in t for t in targets))
        self.assertTrue(any("生成提交信息时出错" in t for t in targets))


class PatchRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not SAMPLE_DIR_VALUE:
            raise unittest.SkipTest(
                "未设置 ANTIGRAVITY_SAMPLE_DIR；真实样本回归未运行，不能据此声明完整样本验收"
            )
        required = [*RULE_SAMPLES.values(), INSTALL_APP / "product.json", INSTALL_APP / "out/nls.messages.json"]
        missing = [str(path) for path in required if not path.is_file()]
        if missing:
            raise AssertionError(f"缺少显式 Antigravity IDE 2.6.0 样本文件: {missing}")
        product = json.loads((INSTALL_APP / "product.json").read_text(encoding="utf-8"))
        if product.get("ideVersion") != "2.6.0" or product.get("commit") != "9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd":
            raise AssertionError("显式样本版本/commit 不匹配 2.6.0")
        for path in required:
            if "zh-hans-patched" in path.read_text(encoding="utf-8"):
                raise AssertionError(f"显式样本包含汉化 marker: {path}")
        cls.rules = load_rules()
        cls.raw = {}
        cls.production_outputs = None
        cls.original_sample_dir = INSTALL_APP
        for name, path in RULE_SAMPLES.items():
            content = path.read_bytes().decode("utf-8")
            cls.raw[name] = content

    @classmethod
    def production_candidates(cls):
        if cls.production_outputs is None:
            with tempfile.TemporaryDirectory(prefix="ag-cn-audit-candidate-") as output:
                script = """
const fs = require('node:fs');
const path = require('node:path');
const { buildCandidates } = require('./patch_core');
const output = process.env.AG_TEST_CANDIDATE_DIR;
const result = buildCandidates({
    installDir: process.env.AG_TEST_ORIGINAL_SAMPLE,
    packageDir: process.cwd(),
    backupRoot: path.join(output, 'backup'),
    languagePacksPath: path.join(output, 'no-languagepacks.json'),
    isProcessRunning: () => false,
});
if (!result.ok) throw new Error(result.reason);
for (const [relative, content] of Object.entries(result.files)) {
    const destination = path.join(output, 'candidate', relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content);
}
"""
                subprocess.run(
                    ["node", "-e", script],
                    cwd=PROJECT_ROOT,
                    env={
                        **os.environ,
                        "AG_TEST_CANDIDATE_DIR": output,
                        "AG_TEST_ORIGINAL_SAMPLE": str(cls.original_sample_dir),
                    },
                    check=True,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                )
                cls.production_outputs = {
                    module: (Path(output) / "candidate" / relative).read_text(
                        encoding="utf-8"
                    )
                    for module, relative in BUNDLE_RELS.items()
                }
        return cls.production_outputs

    def test_direct_audit_ui_literals_are_removed_by_production_candidate(self):
        audited_literals = (
            "Creating terminal...",
            "Loading worktrees...",
            "Loading logs...",
            "Loading workspace customizations...",
            "No conversations found",
            "No more older messages",
            "Remove From Split",
            "Don't show this for 2 days",
            "Added to allowlist",
            "Add to allowlist",
            "Drop to add to Agent",
            "Open in Preview Pane",
            "Opens in the in-app preview pane. Some sites don't support iframe embedding and may not load.",
            "Open preview in embedded pane",
            "Failed to resolve permissions. Please try again.",
            "Failed to submit comment. Please try again.",
            "Failed to update permissions. Please try again.",
            "Command is required",
            "Configuration saved successfully!",
            "Hook with this name already exists",
            "Are you sure you want to delete this hook card?",
            "Agent execution failed.",
            "Agent encountered an internal error.",
            "Enable Recommended Skills",
            "Fix with Agent",
            "Command Setup Script",
            "Plugin update required",
        )
        self.assertEqual(len(audited_literals), 27)
        outputs = self.production_candidates()
        for module in CORE_BUNDLES:
            for literal in audited_literals:
                with self.subTest(module=module, literal=literal):
                    candidate = outputs[module]
                    if literal == "Plugin update required":
                        # The display lookup needs its exact English input key.
                        candidate = candidate.replace('["Plugin update required","需要更新插件"]', '')
                    self.assertEqual(candidate.count(json.dumps(literal)), 0, (module, literal))

        for module, jsx, icon, server, click, checked, change, disabled, status in (
            ("out_main", "h", "me", "n", "r", "a", "u", "o", "kY"),
            ("jetski_main", "d", "de", "r", "n", "a", "u", "s", "BO"),
            ("workbench", "v", "Re", "i", "n", "s", "d", "a", "p3e"),
        ):
            # Verify final adjacent UI output; independently matching overlapping
            # source rules does not prove both the aria label and button survived.
            contexts = [
                (
                    f'checked:{checked},onCheckedChange:{change},disabled:{disabled},'
                    f'children:{jsx}("span",{{title:l,children:"Enable Recommended Skills"}})',
                    [("Enable Recommended Skills", "启用推荐的技能")],
                ),
                (
                    f'"aria-label":`Fix with Agent: ${{{server}}}`,onClick:{click},'
                    f'icon:{jsx}({icon},{{name:"auto_awesome",size:12}}),children:"Fix with Agent"',
                    [("Fix with Agent", "使用智能体修复")],
                ),
                (
                    f'case {status}.PLUGIN_VERSION_TOO_LOW:return{{label:"Plugin update required",'
                    'className:"border-amber-500/30 bg-amber-500/10 text-amber-500"}',
                    [("Plugin update required", "插件需要更新")],
                ),
                (
                    'isProviderSetting:!0,screen:"General",label:"Command Setup Script",'
                    'description:"A shell setup script run before every command the agent executes.",'
                    'settingType:"command-setup-script"',
                    [("Command Setup Script", "命令设置脚本"),
                     ("A shell setup script run before every command the agent executes.",
                      "在智能体执行每条命令前运行的 Shell 初始化脚本。")],
                ),
                (
                    'label:"Command Setup Script",description:"A shell setup script run before every '
                    'command the agent executes in this project. Overrides the global script."',
                    [("Command Setup Script", "命令设置脚本"),
                     ("A shell setup script run before every command the agent executes in this project. Overrides the global script.",
                      "在此项目中智能体执行每条命令前运行的 Shell 初始化脚本。它会覆盖全局脚本。")],
                ),
            ]
            for source, replacements in contexts:
                target = source
                for original, translated in replacements:
                    target = target.replace(original, translated)
                self.assertEqual(self.raw[module].count(source), 1, (module, source))
                self.assertNotIn(source, outputs[module], module)
                self.assertEqual(outputs[module].count(target), 1, (module, target))

    def test_audit_state_seams_preserve_counts_conditions_and_payloads(self):
        outputs = self.production_candidates()
        parameters = {
            "out_main": ("e", "t", "n", "V", "b(v)", "C", "R"),
            "jetski_main": ("e", "t", "r", "S", "A(V)", "C", "R"),
            "workbench": ("t", "e", "i", "w", "E(_)", "y", "S"),
        }
        for module, values in parameters.items():
            page, shown, total, allowed, action, tooltip, detail = values
            candidate = outputs[module]
            pagination = (
                f'"aria-label":{page}?`加载更早的消息，已显示 ${{{shown}}} 条，共 ${{{total}}} 条`'
                f':`没有更早的消息，已显示 ${{{shown}}} 条，共 ${{{total}}} 条`'
                f',"aria-disabled":!{page},children:{page}?"加载更早的消息":"没有更早的消息"'
            )
            fallback = f'children:{detail}||"智能体遇到内部错误。"'
            for context in (
                pagination,
                f'"aria-label":{allowed}?"已添加到允许列表":"添加到允许列表",onClick:()=>{{{action}}},disabled:{allowed}',
                f'id:`add-to-allowlist-${{{tooltip}}}`,place:"top",children:{allowed}?"已添加到允许列表":"添加到允许列表"',
                fallback,
            ):
                self.assertEqual(candidate.count(context), 1, (module, context))
            self.assertNotIn("No more older messages, showing", candidate, module)

            # Execute the expressions read from the production output, including
            # both branches and a nonempty server detail containing English text.
            actual_pagination = candidate[
                candidate.index(pagination):candidate.index(pagination) + len(pagination)
            ].split(',"aria-disabled":', 1)[0].split(":", 1)[1]
            actual_fallback = candidate[
                candidate.index(fallback):candidate.index(fallback) + len(fallback)
            ].split(":", 1)[1]
            script = (
                f"const page=new Function('{page}','{shown}','{total}',"
                f"'return '+{json.dumps(actual_pagination)});"
                f"const detail=new Function('{detail}',"
                f"'return '+{json.dumps(actual_fallback)});"
                "console.log(JSON.stringify([page(true,3,9),page(false,3,9),"
                "detail('server/ERROR English payload'),detail('')]))"
            )
            result = subprocess.run(
                ["node", "-e", script],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), [
                "加载更早的消息，已显示 3 条，共 9 条",
                "没有更早的消息，已显示 3 条，共 9 条",
                "server/ERROR English payload",
                "智能体遇到内部错误。",
            ], module)

    def test_all_rules_are_unique_exact_sources_for_sample_line_endings(self):
        optional_modules = {MACOS150_MODULE}
        self.assertEqual(
            set(self.rules) - optional_modules,
            set(RULE_SAMPLES) - optional_modules,
        )
        self.assertLessEqual(set(RULE_SAMPLES), set(self.rules))
        self.assertLessEqual(set(self.rules) - set(RULE_SAMPLES), optional_modules)
        banned_bare_sources = {
            '"On"', '"Off"', '"Edit"', '"Agent"', '"Tab"', '"Manage"', '"Start"'
        }
        normalize_script = r"""
const fs = require('node:fs');
const { normalizeExactRules } = require('./patch_core');
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const output = Object.fromEntries(Object.entries(input.rules).map(([module, pairs]) =>
    [module, normalizeExactRules(input.samples[module], pairs)]));
process.stdout.write(JSON.stringify(output));
"""
        sample_rules = {module: self.rules[module] for module in self.raw}
        sample_endings = {
            module: "\r\n" if "\r\n" in content else "\n"
            for module, content in self.raw.items()
        }
        normalized = subprocess.run(
            ["node", "-e", normalize_script],
            input=json.dumps({"rules": sample_rules, "samples": sample_endings}),
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        normalized_rules = json.loads(normalized.stdout)
        for module, pairs in self.rules.items():
            sources = [source for source, _ in pairs]
            self.assertEqual(len(sources), len(set(sources)), module)
            self.assertFalse(banned_bare_sources.intersection(sources), module)
            for source, target in pairs:
                self.assertNotEqual(source, target)
            if module in normalized_rules:
                for source, _ in normalized_rules[module]:
                    self.assertIn(source, self.raw[module], f"{module}: {source[:120]}")

    def test_runtime_rule_normalizer_adapts_lf_and_crlf_pairs_exactly(self):
        script = r"""
const { normalizeExactRules } = require('./patch_core');
const crlfRule = [['first\r\nsecond', 'target\r\ntext']];
const lfRule = [['first\nsecond', 'target\ntext']];
process.stdout.write(JSON.stringify([
    normalizeExactRules('first\nsecond', crlfRule),
    normalizeExactRules('first\r\nsecond', lfRule),
]));
"""
        result = subprocess.run(
            ["node", "-e", script],
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        self.assertEqual(
            json.loads(result.stdout),
            [
                [["first\nsecond", "target\ntext"]],
                [["first\r\nsecond", "target\r\ntext"]],
            ],
        )

    def test_audited_quick_settings_and_mcp_shell_are_covered(self):
        targets = "\n".join(target for _, target in self.rules["workbench"])
        for text in (
            '"Agent":"智能体"',
            '"Tab":"Tab 智能补全"',
            '"Agent Auto-Fix Lints":"智能体自动修复 Lint 错误"',
            '"Auto Execution":"自动执行"',
            '"Suggestions in Editor":"编辑器内建议"',
            '"Tab to Jump":"Tab 智能跳转"',
            '"On":"开启"',
            '"Off":"关闭"',
            'label:"个性化定制"',
            'textContent="管理 MCP 服务器"',
            'textContent="查看原始配置"',
            'label:"高级设置"',
        ):
            self.assertIn(text, targets)

        all_targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        self.assertIn('children:"编辑"', all_targets)
        self.assertIn('"Request Review":"请求审查"', all_targets)

    def test_settings_sidebar_translates_display_text_without_changing_route_keys(self):
        # In 2.6.0, settings navigation decouples text (route keys like "Account", "General") from localized labels (a0e/_q/tct).
        # We verify that route click handlers preserve original identifiers and screen switch statements retain canonical English keys.
        nav_seams = {
            "out_main": ("l.map(b=>h(ZEi,{text:b,label:a0e(b),onClick:()=>{E(b)}},b))", "onClick:()=>{E(b)}", 'case"General":return h(Hen,{isActive:!0})'),
            "jetski_main": ("l.map(A=>d(Win,{text:A,label:_q(A),onClick:()=>{g(A)}},A))", "onClick:()=>{g(A)}", 'case"General":return d(Drn,{isActive:!0})'),
            "workbench": ("l.map(E=>v(xVo,{text:E,label:tct(E),onClick:()=>{p(E)}},E))", "onClick:()=>{p(E)}", 'case"General":return v(RDo,{isActive:!0})'),
        }
        for module, (nav_call, click_handler, switch_case) in nav_seams.items():
            patched = self.production_candidates()[module]
            self.assertIn(nav_call, patched, module)
            self.assertIn(click_handler, patched, module)
            self.assertIn(switch_case, patched, module)

    def test_uss_quick_settings_use_exact_contextual_rules(self):
        workbench = dict(self.rules["workbench"])
        expected = {
            '{isUssSetting:!0,label:"Tab to Jump",type:R0e.Enum,description:["Predict the location of your next edit and navigates you there with a tab keypress"],topic:"uss-tabPreferences",options:[{label:uA.OFF,value:zP.DISABLED},{label:uA.ON,value:zP.ENABLED,description:"Enable navigation suggestions that predict your next edit",isDefaultWhenAvailable:!0}],category:NL.ANTIGRAVITY_TAB,statusBarCategory:uCt.ANTIGRAVITY_TAB,resolveTopicToValue:i=>J_n(i),generateSettingUpdate:i=>z_n(i)}':
                '{isUssSetting:!0,label:"Tab 智能跳转",type:R0e.Enum,description:["预测您下一次编辑的位置，按 Tab 键即可跳转"],topic:"uss-tabPreferences",options:[{label:uA.OFF,value:zP.DISABLED},{label:uA.ON,value:zP.ENABLED,description:"启用可预测下一次编辑位置的导航建议",isDefaultWhenAvailable:!0}],category:NL.ANTIGRAVITY_TAB,statusBarCategory:uCt.ANTIGRAVITY_TAB,resolveTopicToValue:i=>J_n(i),generateSettingUpdate:i=>z_n(i)}',
            '{isUssSetting:!0,label:"Auto Execution",type:R0e.Enum,description:["Always Proceed - Agent never asks for confirmation before executing terminal commands (except those in the Deny List)","Request Review - Agent always asks for confirmation before executing terminal commands (except those in the Allow List)"],topic:"uss-agentPreferences",options:[{label:"Always Proceed",value:yte.EAGER,description:"Always auto-execute commands unless they are in your deny list. This also allows Agent to auto-execute Browser controls."},{label:"Request Review",value:yte.OFF,description:"Never auto-execute commands unless they are in your allow list.",isDefaultWhenAvailable:!0}],category:NL.CASCADE_CONFIGURATION,overrideSentinelKey:ry.TERMINAL_AUTO_EXECUTION_POLICY,resolveTopicToValue:iVn,generateSettingUpdate:k7t}':
                '{isUssSetting:!0,label:"自动执行",type:R0e.Enum,description:["始终运行 - 智能体在执行终端命令前从不请求确认（拒绝清单中的命令除外）","请求审查 - 智能体在执行终端命令前总是请求确认（允许清单中的命令除外）"],topic:"uss-agentPreferences",options:[{label:"始终运行",value:yte.EAGER,description:"除拒绝清单外，始终自动执行终端命令。这还允许智能体自动执行浏览器控件操作。"},{label:"请求审查",value:yte.OFF,description:"除非命令在您的允许清单中，否则绝不自动执行。",isDefaultWhenAvailable:!0}],category:NL.CASCADE_CONFIGURATION,overrideSentinelKey:ry.TERMINAL_AUTO_EXECUTION_POLICY,resolveTopicToValue:iVn,generateSettingUpdate:k7t}',
        }
        for source, target in expected.items():
            self.assertEqual(workbench.get(source), target)

        patched = self.production_candidates()["workbench"]
        for source, target in expected.items():
            self.assertNotIn(source, patched)
            self.assertIn(target, patched)

    def test_audited_conversation_and_error_shells_are_covered(self):
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            self.assertEqual(dict(pairs).get('"Try again"'), '"重试"', module)
        targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        for translated in (
            "重试",
            "停止会话失败",
            "停止智能体失败",
            "继续执行失败",
            "创建会话分支失败",
                        "立即发送",
            "取消任务",
            "用户已取消智能体执行。",
            "模型摘要失败",
            "工具参数",
            "工具输出",
            "完整输出已写入",
            "读取 URL 被拒绝",
            "没有可审查的更改",
            "获取差异失败",
            "共享会话",
            "返回首页",
                        "暂无会话",
            "继续回复",
            "轨迹 ID",
        ):
            self.assertIn(translated, targets)

    def test_mature_user_visible_property_gaps_are_covered(self):
        expected = {
            'children:"Preview unavailable"': 'children:"预览不可用"',
            'children:"Queued Messages"': 'children:"排队消息"',
            'children:"View Usage"': 'children:"查看用量"',
            'children:"Open MCP Config"': 'children:"打开 MCP 配置"',
            'children:"No MCP servers installed"': 'children:"未安装 MCP 服务器"',
            'label:"File Reads"': 'label:"文件读取"',
            'label:"MCP Tools"': 'label:"MCP 工具"',
            'title:"Model Quota"': 'title:"模型配额"',
        }
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            mapping = dict(pairs)
            for source, target in expected.items():
                self.assertEqual(mapping.get(source), target, f"{module}: {source}")

    def test_residual_audit_permission_and_error_shells_are_covered(self):
        targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        for translated in (
            "活动任务和会话：",
            "智能体设置",
            "权限预设",
            "权限设置",
            "没有活动终端",
            "没有打开的浏览器页面",
            "读取 URL 被拒绝",
            "MCP 服务器已禁用",
            "工作区命令访问权限",
            "工作区文件访问权限",
            "工作区网页访问权限",
            "输入文件或目录路径",
            "输入 URL 模式",
            "有可用更新",
            "同步和上传失败",
            "浏览器子智能体已被管理员禁用",
            "未找到 Chrome 安装",
        ):
            self.assertIn(translated, targets)

    def test_live_agent_shell_and_second_pass_audit_are_covered(self):
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            targets = "\n".join(target for _, target in pairs)
            for translated in (
                "输入消息，@ 提及上下文",
                "添加上下文",
                "选择模型",
                "发送消息",
                "未选择模型",
                "用于在配套网站中识别此应用的昵称。更改后将重启连接。",
                "选择默认分支",
                "工作目录中的未提交更改",
                "在此项目中智能体执行每条命令前运行的 Shell 初始化脚本",
                "切换使用“重新加载窗口”按钮时是否显示确认提示",
                "终端命令在沙箱内运行时自动执行，否则请求审查。",
                "配置 GitHub 访问策略",
                "截图必须小于 10 MB",
            ):
                self.assertIn(translated, targets, f"{module}: {translated}")

        out_main = dict(self.rules["out_main"])
        jetski = dict(self.rules["jetski_main"])
        workbench = dict(self.rules["workbench"])
        self.assertEqual(
            out_main['label:`About ${this.productService.nameLong}`'],
            'label:`关于 ${this.productService.nameLong}`',
        )
        self.assertEqual(
            jetski['children:"Steps to Reproduce"'],
            'children:"重现步骤"',
        )
        self.assertNotIn("this.productService.checksums||{}", workbench)
        self.assertEqual(workbench['children:"Reload IDE"'], 'children:"重新加载 IDE"')
        self.assertEqual(
            workbench['`${this.productService.nameLong} Settings`'],
            '`${this.productService.nameLong} 设置`',
        )

    def test_dynamic_account_text_uses_current_render_seams_once(self):
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            targets = "\n".join(target for _, target in pairs)
            self.assertEqual(targets.count("function _agZhModelText("), 1, module)
            self.assertIn(
                '"Antigravity Starter Quota":"Antigravity 基础配额"', targets
            )
            self.assertIn(
                '"This account is ineligible for higher rate limits through a Google AI plan at this time.":'
                '"此账户目前无法通过 Google AI 方案获得更高的速率限制。"',
                targets,
            )
            self.assertIn(
                '"Five Hour Limit Remaining":"剩余 5 小时额度"', targets
            )
            self.assertIn(
                '"You can upgrade to a Google AI Ultra plan to receive higher rate limits.":'
                '"您可以升级到 Google AI Ultra 方案以获得更高的速率限制。"',
                targets,
            )
            self.assertIn('"Cancel (^C)":"取消 (^C)"', targets)
            self.assertIn('"Cancel (\\u2303C)"', "\n".join(source for source, _ in pairs))
            self.assertIn('"取消 (\\u2303C)"', targets)
            self.assertIn('"Learn more":"了解更多"', targets)
            self.assertEqual(targets.count("function _agZhQuotaText("), 1, module)
            self.assertIn(
                '"Five Hour Limit Remaining":"剩余 5 小时额度"', targets
            )
            self.assertIn(
                'You have used some of your (weekly|5-hour) limit', targets
            )
            self.assertIn("_agZhModelText", targets)

    def test_model_description_localizes_only_complete_known_text(self):
        known = (
            "Within each group, models share a weekly limit. Quota is consumed "
            "proportionally to the cost of the tokens. Thus, limits will last "
            "longer with shorter tasks or using more cost-effective models. "
            "Your weekly limit is tied directly to your individual tier."
        )
        unknown_with_known_prefix = (
            "Within each group, models share a weekly limit. New service "
            "wording: supports 3 tiers."
        )
        samples = [
            known,
            unknown_with_known_prefix,
            "A new model description  stays unchanged.",
            "constructor",
            "toString",
            "__proto__",
        ]
        expected = [
            "在每个分组内，模型共享周配额。配额消耗与 Token 成本成正比；较短任务或更具性价比的模型可延长额度使用时间。您的周配额与个人套餐等级直接关联。",
            unknown_with_known_prefix,
            "A new model description  stays unchanged.",
            "constructor",
            "toString",
            "__proto__",
        ]

        for module in CORE_BUNDLES:
            helper_targets = [
                target
                for _, target in self.rules[module]
                if "function _agZhModelText(e){" in target
            ]
            self.assertEqual(len(helper_targets), 1, module)
            target = helper_targets[0]
            self.assertNotIn(
                'startsWith("Within each group, models share a weekly limit")',
                target,
                module,
            )
            start = target.index("function _agZhModelText(e){")
            end = target.index("}function ", start) + 1
            helper = target[start:end]
            script = (
                f"{helper};"
                f"console.log(JSON.stringify({json.dumps(samples, ensure_ascii=False)}"
                ".map(_agZhModelText)))"
            )
            result = subprocess.run(
                ["node", "-e", script],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), expected, module)

    def test_model_menu_notice_render_seams_use_exact_known_text_helper(self):
        outputs = self.production_candidates()
        render_seams = {
            "out_main": (
                ("children:_agZhModelText(e.tagTitle)", 2),
                ("children:_agZhModelText(e.tagDescription)", 1),
                (
                    'className:Pe("max-w-[240px] whitespace-normal",n),'
                    "children:_agZhModelText(e)",
                    1,
                ),
            ),
            "jetski_main": (
                ("children:_agZhModelText(e.tagTitle)", 2),
                ("children:_agZhModelText(e.tagDescription)", 1),
                (
                    'className:ke("max-w-[240px] whitespace-normal",r),'
                    "children:_agZhModelText(e)",
                    1,
                ),
            ),
            "workbench": (
                ("children:_agZhModelText(t.tagTitle)", 2),
                ("children:_agZhModelText(t.tagDescription)", 1),
                (
                    'className:ht("max-w-[240px] whitespace-normal",i),'
                    "children:_agZhModelText(t)",
                    1,
                ),
            ),
        }
        known_description = (
            "Within each group, models share a weekly limit. Quota is consumed "
            "proportionally to the cost of the tokens. Thus, limits will last "
            "longer with shorter tasks or using more cost-effective models. "
            "Your weekly limit is tied directly to your individual tier."
        )
        known_model_warning = (
            "Use Gemini 3.8 Flash! As a newer model, it delivers more intelligence "
            "at 2x the speed for 70% less cost than Gemini 3.1 Pro."
        )
        unknown_model_warning = (
            "Use Gemini 3.9 Flash! As a newer model, it delivers more intelligence "
            "at 2x the speed for 70% less cost than Gemini 3.1 Pro."
        )
        screenshot_warnings = [
            (
                "Start using Gemini 3.8 Flash, our best Flash model.",
                "开始使用 Gemini 3.8 Flash，这是我们最出色的 Flash 模型。",
            ),
            (
                "Sonnet 5.5 is now available on paid Pro and Ultra plans. "
                "Third-party model access will no longer be available on your "
                "current plan starting on November 2, 2026.",
                "Sonnet 5.5 现已向付费 Pro 和 Ultra 方案开放。自 2026 年 11 月 2 日起，您当前的方案将不再提供第三方模型访问。",
            ),
            (
                "Opus 5.5 is now available on paid Pro and Ultra plans. "
                "Third-party model access will no longer be available on your "
                "current plan starting on November 2, 2026.",
                "Opus 5.5 现已向付费 Pro 和 Ultra 方案开放。自 2026 年 11 月 2 日起，您当前的方案将不再提供第三方模型访问。",
            ),
            (
                "GPT-OSS will be removed from Antigravity on November 2, 2026.",
                "GPT-OSS 将于 2026 年 11 月 2 日从 Antigravity 移除。",
            ),
            (
                "Opus 5.5 is now available on paid Pro and Ultra plans. "
                "Third-party model access will no longer be available on your "
                "current plan starting on November 18, 2026.",
                "Opus 5.5 现已向付费 Pro 和 Ultra 方案开放。自 2026 年 11 月 18 日起，您当前的方案将不再提供第三方模型访问。",
            ),
            (
                "Sonnet 5.5 is now available on paid Pro and Ultra plans. "
                "Third-party model access will no longer be available on your "
                "current plan starting on November 18, 2026.",
                "Sonnet 5.5 现已向付费 Pro 和 Ultra 方案开放。自 2026 年 11 月 18 日起，您当前的方案将不再提供第三方模型访问。",
            ),
        ]
        samples = [
            "Leaving Soon",
            "Notice",
            "Leaving Soon for gemini-next",
            "Notice: service-specific details",
            known_description,
            known_model_warning,
            known_model_warning + " Updated model terms.",
            unknown_model_warning,
            known_description + " Updated service wording.",
            "gemini-3.1-pro",
            "https://example.test/model?notice=Notice",
            {"modelId": "unknown-model", "description": "Notice"},
            None,
        ]
        expected = [
            "即将下线",
            "提示",
            "Leaving Soon for gemini-next",
            "Notice: service-specific details",
            "在每个分组内，模型共享周配额。配额消耗与 Token 成本成正比；较短任务或更具性价比的模型可延长额度使用时间。您的周配额与个人套餐等级直接关联。",
            "推荐使用 Gemini 3.8 Flash！作为更新的模型，相比 Gemini 3.1 Pro，它更智能，速度提升至 2 倍，成本降低 70%。",
            known_model_warning + " Updated model terms.",
            unknown_model_warning,
            known_description + " Updated service wording.",
            "gemini-3.1-pro",
            "https://example.test/model?notice=Notice",
            {"modelId": "unknown-model", "description": "Notice"},
            None,
        ]

        for text, translation in screenshot_warnings:
            samples.extend([text, text + " Updated service wording."])
            expected.extend([translation, text + " Updated service wording."])
            for changed in (
                text.replace("November 2, 2026", "November 3, 2026"),
                text.replace("November 18, 2026", "November 19, 2026"),
                text.replace("5.5", "5.6"),
            ):
                if changed != text:
                    samples.append(changed)
                    expected.append(changed)
        unknown_removal_date = next(text for text, _ in screenshot_warnings if text.startswith("GPT-OSS will be removed")).replace(
            "November 2, 2026", "November 3, 2026"
        )
        samples.append(unknown_removal_date)
        expected.append(unknown_removal_date)

        for module, fragments in render_seams.items():
            candidate = outputs[module]
            for fragment, count in fragments:
                with self.subTest(module=module, fragment=fragment):
                    self.assertEqual(candidate.count(fragment), count)
            helper_start = candidate.index("function _agZhModelText(e){")
            helper_end = candidate.index("}function ", helper_start) + 1
            script = (
                f"{candidate[helper_start:helper_end]};"
                f"console.log(JSON.stringify({json.dumps(samples, ensure_ascii=False)}"
                ".map(_agZhModelText)))"
            )
            result = subprocess.run(
                ["node", "-e", script],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), expected, module)

    def test_out_main_recent_time_formatter_initializes_in_strict_esm_context(self):
        source, target = next(
            pair for pair in self.rules["out_main"] if "_agZhRecentTimeText" in pair[1]
        )
        self.assertEqual(self.raw["out_main"].count(source), 1)
        self.assertEqual(self.production_candidates()["out_main"].count(target), 1)
        script = (
            "let dq;let calls=0;const Wzs=value=>{calls++;return value;};"
            f"function initialize(){{{target};}}initialize();"
            'console.log(JSON.stringify({outputs:["2 minutes","0 seconds",'
            '"2 hours","about 2 hours"].map(dq),calls,'
            'leaked:Object.hasOwn(globalThis,"_agZhRecentTimeText")}));'
        )
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            check=False,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(
            json.loads(result.stdout),
            {
                "outputs": ["2 分钟前", "刚刚", "2 小时前", "about 2h"],
                "calls": 4,
                "leaked": False,
            },
        )

    def test_welcome_recent_items_translate_only_exact_relative_time_labels(self):
        outputs = self.production_candidates()
        workbench = outputs["workbench"]
        self.assertEqual(workbench.count("SPd=({cascadeId:t,onClick:e})=>"), 1)
        self.assertIn(
            "h=a?.lastModifiedTime?jUe(new Date(mg(a.lastModifiedTime))):void 0",
            workbench,
        )
        self.assertIn(
            'className:"text-nowrap overflow-hidden text-left text-sm text-foreground opacity-60 flex-none",children:h',
            workbench,
        )
        self.assertIn('title:a.summary', workbench)

        samples = [
            "now",
            "1m",
            "21m",
            "2h",
            "3d",
            "4w",
            "2mo",
            "1y",
            "21mx",
            "now (UTC)",
            "about 2h",
            {"time": "21m"},
            None,
        ]
        expected = [
            "刚刚",
            "1 分钟前",
            "21 分钟前",
            "2 小时前",
            "3 天前",
            "4 周前",
            "2 个月前",
            "1 年前",
            "21mx",
            "now (UTC)",
            "about 2h",
            {"time": "21m"},
            None,
        ]
        formatter_names = {
            "out_main": ("dq", "e"),
            "jetski_main": ("lee", "e"),
            "workbench": ("jUe", "t"),
        }
        for module, (formatter_name, formatter_param) in formatter_names.items():
            candidate = outputs[module]
            self.assertEqual(candidate.count("_agZhRecentTimeText((()=>{"), 1, module)
            self.assertTrue("_agZhRecentTimeText=e=>{" in candidate, module)
            if module == "out_main":
                self.assertIn("dq=e=>{let _agZhRecentTimeText=", candidate)
            else:
                self.assertIn(
                    "," + formatter_name + "=" + formatter_param + "=>_agZhRecentTimeText((()=>{",
                    candidate,
                    f"{module}: formatter must remain a variable-list assignment",
                )
            self.assertFalse("function _agZhRecentTimeText" in candidate, module)
            helper_start = candidate.index("_agZhRecentTimeText=e=>{")
            helper_end = (
                candidate.index(";return _agZhRecentTimeText", helper_start)
                if module == "out_main"
                else candidate.index(f"}},{formatter_name}=", helper_start) + 1
            )
            helper_expression = candidate[helper_start:helper_end].split("=", 1)[1]
            script = (
                f"const _agZhRecentTimeText={helper_expression};"
                f"console.log(JSON.stringify({json.dumps(samples, ensure_ascii=False)}"
                ".map(_agZhRecentTimeText)))"
            )
            result = subprocess.run(
                ["node", "-e", script],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), expected, module)

    def test_search_history_current_group_translates_only_its_label(self):
        source = 'r.length>0&&l.push({label:"Current",cascadeIds:r})'
        target = 'r.length>0&&l.push({label:"当前会话",cascadeIds:r})'
        self.assertEqual(self.raw["workbench"].count(source), 1)
        for module in ("out_main", "jetski_main"):
            self.assertEqual(self.raw[module].count(source), 0, module)

        patched = self.production_candidates()["workbench"]
        self.assertFalse(source in patched)
        self.assertEqual(patched.count(target), 1)
        self.assertTrue("cascadeIds:r" in patched)
        production = self.production_candidates()["workbench"]
        self.assertEqual(production.count(target), 1)

    def test_fixed_agent_notification_bodies_localize_without_changing_contract(self):
        for module in ("out_main", "jetski_main"):
            self.assertEqual(
                self.raw[module].count('body:"User input is needed."'), 0, module
            )
            self.assertEqual(
                self.raw[module].count('body:"Agent response finished."'), 0, module
            )
        raw = self.raw["workbench"]
        self.assertEqual(raw.count('body:"User input is needed."'), 1)
        self.assertEqual(raw.count('body:"Agent response finished."'), 1)

        candidate = self.production_candidates()["workbench"]
        self.assertNotIn('body:"User input is needed."', candidate)
        self.assertNotIn('body:"Agent response finished."', candidate)
        self.assertEqual(candidate.count('body:"需要用户输入。"'), 1)
        self.assertEqual(candidate.count('body:"智能体回复已完成。"'), 1)
        self.assertEqual(candidate.count('title:"Gemini Coder"'), 2)
        self.assertIn(
            'E&&n?.dismissNotification?.(`agent-finished-responding-${s}`),'
            'C&&S?n?.sendNotification({id:`agent-input-needed-${s}`,'
            'title:"Gemini Coder",body:"需要用户输入。"}):'
            '_&&n?.dismissNotification?.(`agent-input-needed-${s}`),'
            'C&&b&&!l&&n?.sendNotification({id:`agent-finished-responding-${s}`,'
            'title:"Gemini Coder",body:"智能体回复已完成。"})',
            candidate,
        )
        self.assertIn("e?.enableNotificationsForSpecialEvents??!1", candidate)
        self.assertIn("document.hasFocus()&&n?.dismissNotification?.(f)", candidate)
        self.assertIn('window.addEventListener("focus",g)', candidate)
        self.assertIn('window.removeEventListener("focus",g)', candidate)

    def test_mcp_server_error_expression_preserves_runtime_payload(self):
        script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { raw, patched } = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
function errorText(bundle, details) {
    const start = bundle.indexOf('errorDetailsProp:');
    assert.ok(start > 0, 'actual 2.6.0 MCP renderer');
    const renderer = bundle.slice(start, start + 4000);
    const fields = renderer.match(/\{errorCodePrefix:(\w+),userErrorMessage:(\w+)\}=([\w$]+)\(([et])\)/);
    assert.ok(fields, 'MCP renderer error-details mapper');
    const mapperStart = bundle.indexOf(`${fields[3]}=`);
    const mapper = bundle.slice(mapperStart).match(/^[\w$]+=([et]=>\{[\s\S]*?return\{[^{}]*\}\})/);
    assert.ok(mapper, 'official error-details mapping');
    const unpack = vm.runInNewContext(`(${mapper[1]})`);
    const mapped = unpack(details);
    const expression = renderer.match(/let (\w+)=\[([\w,]+)\]\.filter\(Boolean\)\.join\(": "\)/);
    assert.ok(expression, 'MCP displayed error joins original detail fields');
    assert.equal(expression[2], `${fields[1]},${fields[2]}`);
    assert.ok(renderer.includes(`,${fields[4]}){${expression[0]}`), 'actual error row guard must use errorDetailsProp');
    const fallback = renderer.match(new RegExp(`children:${expression[1]}\\|\\|("[^"]+")`));
    assert.ok(fallback, 'actual MCP error row fallback');
    if (!details) return null;
    const text = vm.runInNewContext(`[${expression[2]}].filter(Boolean).join(": ")`, {
        [fields[1]]: mapped.errorCodePrefix, [fields[2]]: mapped.userErrorMessage,
    });
    return text || JSON.parse(fallback[1]);
}
const payload = 'Unknown service wording: unsupported protocol version; C:\\private\\report.txt https://example.test/a?q=%2F#fragment';
for (const details of [null, undefined, '', {}, 'unknown error object', {userErrorMessage: null}, {userErrorMessage: {message: payload}}, {userErrorMessage: payload}]) {
    const before = errorText(raw, details), after = errorText(patched, details);
    assert.equal(after, before === 'Agent encountered an internal error.' ? '智能体遇到内部错误。' : before,
        'official object/null/string semantics and runtime payload must remain unchanged');
}
assert.equal(errorText(patched, {userErrorMessage: payload}), payload);
assert.equal(errorText(patched, {userErrorMessage: {message: payload}}), '[object Object]');
assert.equal(errorText(patched, null), null);
assert.equal(errorText(raw, {userErrorMessage: null}), 'Agent encountered an internal error.');
assert.equal(errorText(patched, {userErrorMessage: null}), '智能体遇到内部错误。');
console.log('MCP runtime payload contracts passed');
"""
        for module in CORE_BUNDLES:
            result = subprocess.run(
                ["node", "-e", script],
                input=json.dumps({"raw": self.raw[module], "patched": self.production_candidates()[module]}),
                check=True, capture_output=True, text=True, encoding="utf-8",
            )
            self.assertIn("MCP runtime payload contracts passed", result.stdout, module)

    def test_both_user_screenshot_batches_are_covered_without_translating_payloads(self):
        all_targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        for translated in (
            'title:"通用"',
            'title:"外观"',
            'title:"个性化定制"',
            'title:"选择模型"',
            'children:"键盘快捷键"',
            'return"立即发送"',
            'return"排队"',
            'return"始终执行"',
            'return"请求审查"',
            'label:"详细智能体对话"',
            'title:"Tab 键补全"',
            'return"快速"',
            'children:["添加 MCP"',
            '"正在刷新...":"刷新"',
            'children:"智能体安全模式"',
            'title:"编辑器专属设置"',
            'void 0,"查看更新日志"',
            '"Weekly Limit Remaining":"剩余周额度"',
            '您已使用部分',
            '该组中的模型：',
            '请选择以下',
            '个选项之一。您还可以在下方进一步自定义智能体设置和权限。',
            '工作区文件访问权限',
            '智能体可以在此工作区中读取的路径。',
            '智能体可以在此工作区中修改的路径。',
            '配置全局允许和拒绝的资源权限。',
            'children:"前往全局设置"',
            '`允许${',
            '其他（请填写答案）',
            '（推荐）',
            'children:"提交"',
            '更改概览（${',
            '管理 MCP 服务器',
            '查看原始配置',
            '思考了 ${',
            '思考过程',
            '正在等待用户输入',
            'children:"多选"',
            'children:"审查"',
            '已编辑',
            '已运行',
            '个有更改的文件',
            '个问题',
            '已跳过',
            '未提供答案',
            'children:"跳过"',
            '个性化设置可让智能体提供更贴合您的使用体验。',
            'textContent=r?"已启用":"已禁用"',
        ):
            self.assertIn(translated, all_targets, translated)

        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            targets = "\n".join(target for _, target in pairs)
            self.assertEqual(targets.count("function _agZhQuotaText("), 1, module)
            self.assertNotIn("_agZhInteractionText", targets, module)
            self.assertNotIn("_agZhMcpErrorText", targets, module)
            self.assertIn('startsWith("(Recommended) ")', targets, module)
            self.assertNotIn('n.error.replaceAll(', targets, module)
            self.assertIn("_agZhQuotaText", targets)
            self.assertNotIn("6 天", targets)
            self.assertNotIn("lato-erp-data", targets)
            self.assertNotIn("设备文件访问权", targets)

        review_targets = {
            "out_main": 'children:["审查",f>0&&',
            "jetski_main": 'children:["审查",f>0&&',
            "workbench": 'children:["审查",h>0&&',
        }
        for module, expected in review_targets.items():
            targets = "\n".join(target for _, target in self.rules[module])
            self.assertIn(expected, targets, module)

        patch_core = Path("patch_core.js").read_text(encoding="utf-8")
        for translated in (
            "provideFeedback: '提供反馈'",
            "downloadDiagnostics: '下载诊断信息'",
            "'antigravityWelcome.openFolder': '打开文件夹'",
            "'antigravityWelcome.cloneRepository': '克隆仓库'",
            "'antigravityWelcome.recentWorkspaces': '工作区列表'",
            "showAll: '显示更多...'",
            "'antigravityWelcome.googleExtensions': 'Google 扩展'",
            "'antigravityWelcome.googleDataCloud.cta': '下载'",
            "['&&Help', '&&帮助']",
            "['Provide &&Feedback', '提供反馈(&&F)']",
        ):
            self.assertIn(translated, patch_core)

    def test_dynamic_payloads_and_identifiers_are_not_translated(self):
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            sources = "\n".join(source for source, _ in pairs)
            targets = "\n".join(target for _, target in pairs)
            self.assertNotIn("unsupported protocol version", sources.lower())
            self.assertNotIn('"localhost":"', targets)
            self.assertNotIn('serverName:"', targets)

    def test_screenshot_delta_seams_are_exactly_localized(self):
        expected = {
            "out_main": (
                (
                    'children:n?"Copied!":"Copy Command"',
                    'children:n?"已复制！":"复制命令"',
                ),
                (
                    'aria-label":"At mention code block"',
                    'aria-label":"使用 @ 提及代码块"',
                ),
                ('children:"Open Diff"', 'children:"查看差异"'),
                (
                    'font-semibold",children:"Document Answers"',
                    'font-semibold",children:"文档回答"',
                ),
                (
                    'font-semibold",children:"Image Answers"',
                    'font-semibold",children:"图片回答"',
                ),
            ),
            "jetski_main": (
                (
                    'children:r?"Copied!":"Copy Command"',
                    'children:r?"已复制！":"复制命令"',
                ),
                (
                    'aria-label":"At mention code block"',
                    'aria-label":"使用 @ 提及代码块"',
                ),
                ('children:"Open Diff"', 'children:"查看差异"'),
                (
                    'font-semibold",children:"Document Answers"',
                    'font-semibold",children:"文档回答"',
                ),
                (
                    'font-semibold",children:"Image Answers"',
                    'font-semibold",children:"图片回答"',
                ),
            ),
            "workbench": (
                (
                    'children:i?"Copied!":"Copy Command"',
                    'children:i?"已复制！":"复制命令"',
                ),
                (
                    'aria-label":"At mention code block"',
                    'aria-label":"使用 @ 提及代码块"',
                ),
                ('children:"Open Diff"', 'children:"查看差异"'),
                (
                    'font-semibold",children:"Document Answers"',
                    'font-semibold",children:"文档回答"',
                ),
                (
                    'font-semibold",children:"Image Answers"',
                    'font-semibold",children:"图片回答"',
                ),
            ),
        }
        for module, pairs in expected.items():
            mapping = dict(self.rules[module])
            for source, target in pairs:
                self.assertEqual(mapping.get(source), target, f"{module}: {source}")
                self.assertIn(source, self.raw[module], f"{module}: {source}")

    def test_screenshot_delta_seams_preserve_adjacent_runtime_values(self):
        copy_fragments = {
            "out_main": 'children:n?"已复制！":"复制命令"',
            "jetski_main": 'children:r?"已复制！":"复制命令"',
            "workbench": 'children:i?"已复制！":"复制命令"',
        }
        for module in CORE_BUNDLES:
            patched = self.production_candidates()[module]
            self.assertIn(copy_fragments[module], patched, module)
            for fragment in (
                'aria-label":"使用 @ 提及代码块"',
                'children:"查看差异"',
                'font-semibold",children:"文档回答"',
                'font-semibold",children:"图片回答"',
            ):
                self.assertIn(fragment, patched, f"{module}: {fragment}")


    def test_task_timeout_localizes_immediate_and_timer_branches(self):
        source = (
            'o<=0?this._lastTaskState.set({...this._task,status:"cancelled",statusMessage:"Task timed out."},void 0)'
            ':n.add(rd(()=>{const a=this._lastTaskState.get();BJn(a)||this._lastTaskState.set({...a,status:"cancelled",statusMessage:"Task timed out."},void 0)},o))'
        )
        target = source.replace('Task timed out.', '任务已超时。')
        mapping = dict(self.rules["workbench"])
        self.assertEqual(mapping.get(source), target)
        self.assertEqual(self.raw["workbench"].count(source), 1)
        self.assertEqual(self.raw["workbench"].count('statusMessage:"Task timed out."'), 2)

        patched = self.production_candidates()["workbench"]
        self.assertNotIn(source, patched)
        self.assertNotIn('statusMessage:"Task timed out."', patched)
        self.assertEqual(patched.count('statusMessage:"任务已超时。"'), 2)
        for fragment in (
            'o<=0?',
            'n.add(rd(()=>',
            'this._lastTaskState.set',
            'status:"cancelled"',
            '},o))',
        ):
            self.assertIn(fragment, patched)

    def test_dynamic_timer_step_titles_are_localized_at_the_generic_renderer(self):
        seams = {
            "out_main": (
                "function ZAi(e){",
                '_=(u&&y==="Running"?"Ran":y)||(N?"Rejected":I?"Canceled":void 0)',
                '_=(u&&y==="Running"?"已运行":_agZhTimerTitle(y))||(N?"已拒绝":I?"已取消":void 0)',
            ),
            "jetski_main": (
                "function Efn(e){",
                'L=(u&&F==="Running"?"Ran":F)||(N?"Rejected":I?"Canceled":void 0)',
                'L=(u&&F==="Running"?"已运行":_agZhTimerTitle(F))||(N?"已拒绝":I?"已取消":void 0)',
            ),
            "workbench": (
                "function aBo(t){",
                'T=(d&&x==="Running"?"Ran":x)||(A?"Rejected":I?"Canceled":void 0)',
                'T=(d&&x==="Running"?"已运行":_agZhTimerTitle(x))||(A?"已拒绝":I?"已取消":void 0)',
            ),
        }
        samples = {
            "Schedule wake-up timer: Timer has expired": "设置唤醒定时器：定时器已到期",
            "Schedule timer for python tests: Timer has expired >": "为 Python 测试设置定时器：定时器已到期 >",
            "Schedule 60s timer for full python tests: Timer has expired": "为完整 Python 测试设置 60 秒定时器：定时器已到期",
            "Schedule 15s timer for task-686: Timer has expired": "为 task-686 设置 15 秒定时器：定时器已到期",
            "Schedule timer for constructor: Timer has expired": "为 constructor 设置定时器：定时器已到期",
            "Schedule timer for __proto__: Timer has expired": "为__proto__设置定时器：定时器已到期",
            "Schedule timer for toString: Timer has expired": "为 toString 设置定时器：定时器已到期",
            "Wait native:frontend:build: Timer has expired": "等待 native:frontend:build：定时器已到期",
            "Wait for npm test: Timer has expired": "等待 npm test：定时器已到期",
            "Wait for npm test: Timer has expired >": "等待 npm test：定时器已到期 >",
            "Wait for task-82: Timer Cancelled": "等待 task-82：定时器已取消",
            "Wait for task completion: Timer Cancelled": "等待 task completion：定时器已取消",
            "Timer has expired.": "定时器已到期。",
            "Timer Cancelled": "定时器已取消",
            "Timed": "已计时",
            "10 seconds": "10 秒",
            "Timed 10 seconds": "已计时 10 秒",
            "Timed 5 seconds >": "已计时 5 秒 >",
            "Timed 1 minute": "已计时 1 分钟",
            "Timed 2 seconds while checking widgets": "Timed 2 seconds while checking widgets",
            "Timed 1 minute 2 seconds": "Timed 1 minute 2 seconds",
            "Timed 1.5 seconds": "Timed 1.5 seconds",
            "Timed 5 seconds trailing": "Timed 5 seconds trailing",
            " Timed 2 seconds": " Timed 2 seconds",
            "Timed 2 seconds ": "Timed 2 seconds ",
            " Timed": " Timed",
            "Timed ": "Timed ",
            " 10 seconds ": " 10 seconds ",
            " Timer Cancelled ": " Timer Cancelled ",
            "Schedule timer for tests: Timer is active": "Schedule timer for tests: Timer is active",
            "Checked Task: Run npm test": "已检查任务：Run npm test",
            "Checking Task: Run npm test": "正在检查任务：Run npm test",
            "Killed Task: task-28 >": "已终止任务：task-28 >",
            "Killing Task: task-28": "正在终止任务：task-28",
            "Terminated Task: task-28": "已终止任务：task-28",
            "Terminating Task: task-28": "正在终止任务：task-28",
            "Stopped Task: task-28": "已停止任务：task-28",
            "Stopping Task: task-28": "正在停止任务：task-28",
            "Cancelled Task: task-28": "已取消任务：task-28",
            "Cancelling Task: task-28": "正在取消任务：task-28",
            "Ran Task: task-28": "已运行任务：task-28",
            "Running Task: task-28": "正在运行任务：task-28",
            "Sent input to Task: task-28": "已向任务发送输入：task-28",
            "Sending input to Task: task-28": "正在向任务发送输入：task-28",
            "Listed Tasks": "已列出任务",
            "Listing Tasks >": "正在列出任务 >",
            "Checking task status": "正在检查任务状态",
            "Checking command status": "正在检查命令状态",
            "Listing tasks >": "正在列出任务 >",
            "Sending input": "正在发送输入",
            "Background Task": "后台任务",
            "Task: Run npm test": "任务：Run npm test",
        }

        for module, (function_source, title_source, title_target) in seams.items():
            mapping = dict(self.rules[module])
            helper_target = mapping[function_source]
            self.assertEqual(mapping[title_source], title_target, module)
            self.assertEqual(helper_target.count("function _agZhTimerTitle("), 1, module)

            helper = helper_target.removesuffix(function_source)
            script = (
                f"{helper};"
                f"console.log(JSON.stringify({json.dumps(list(samples), ensure_ascii=False)}"
                ".map(_agZhTimerTitle)))"
            )
            result = subprocess.run(
                ["node", "-e", script],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), list(samples.values()), module)

            patched = self.production_candidates()[module]
            self.assertIn(title_target, patched, module)
            self.assertNotIn(title_source, patched, module)

    def test_conversation_elapsed_time_uses_chinese_units_at_all_ui_callers(self):
        outputs = self.production_candidates()
        milliseconds = [
            -1000, 0, 999, 1000, 1999, 8000, 59999, 60000, 65000,
            3599999, 3600000, 3660000, 7200000, 86400000,
        ]
        expected = [
            "1 秒", "1 秒", "1 秒", "1 秒", "1 秒", "8 秒", "59 秒",
            "1 分钟", "1 分钟", "59 分钟", "1 小时", "1 小时 1 分钟",
            "2 小时", "1 天 0 小时 0 分钟",
        ]
        for module, formatter in (
            ("out_main", "hq"),
            ("jetski_main", "cee"),
            ("workbench", "kct"),
        ):
            source, target = next(
                pair for pair in self.rules[module]
                if pair[0].startswith(f"{formatter}=")
            )
            candidate = outputs[module]
            self.assertEqual(self.raw[module].count(source), 1, module)
            self.assertEqual(candidate.count(target), 1, module)
            script = (
                f"const {target};"
                f"console.log(JSON.stringify({json.dumps(milliseconds)}.map({formatter})))"
            )
            result = subprocess.run(
                ["node", "--input-type=module", "-e", script],
                check=True, capture_output=True, text=True, encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), expected, module)
            caller_source = f"headerText:`Worked for ${{{formatter}(i)}}`" if module != "workbench" else f"headerText:`Worked for ${{{formatter}(r)}}`"
            caller_target = f"headerText:`处理了 ${{{formatter}(i)}}`" if module != "workbench" else f"headerText:`处理了 ${{{formatter}(r)}}`"
            self.assertIn(caller_target, candidate, module)
            self.assertNotIn(caller_source, candidate, module)
            self.assertNotIn('"Stopped after":"Worked for"', candidate, module)

    def test_common_interaction_statuses_and_slash_descriptions_are_localized(self):
        expected = {
            "out_main": (
                'wRa="正在处理"',
                'headerText:`处理了 ${hq(i)}`',
                "已查看 ${",
                'n=`${t} 个后台进程正在运行`',
                'let e=this.type===0?"文件":this.type===1?"目录":"代码上下文项"',
                'return`已创建 ${i}`',
                'return r?`已编辑 ${i}`:null',
                '`等待命令完成（最多 ${e.waitDurationSeconds} 秒）`',
                '["等待 "," "',
            ),
            "jetski_main": (
                'XYa="正在处理"',
                'headerText:`处理了 ${cee(i)}`',
                'r=`${t} 个后台进程正在运行`',
                'this.type===0?"文件":this.type===1?"目录":"代码上下文项"',
                '`等待命令完成（最多 ${e.waitDurationSeconds} 秒）`',
                '["等待 "," "',
            ),
            "workbench": (
                'T=(d&&x==="Running"?"已运行":_agZhTimerTitle(x))||(A?"已拒绝":I?"已取消":void 0)',
                'headerText:`处理了 ${kct(r)}`',
                'i=`${e} 个后台进程正在运行`',
                'let t=this.type===0?"文件":this.type===1?"目录":"代码上下文项"',
                'return`已创建 ${r}`',
                'return n?`已编辑 ${r}`:null',
                '`等待命令完成（最多 ${t.waitDurationSeconds} 秒）`',
                '["等待 "," "',
            ),
        }
        slash_translations = (
            '"Run until the specified goal is completely finished.":"持续运行，直到指定目标完全完成。"',
            '"Run an instruction on a recurring schedule or as a one-time timer.":"按周期计划或一次性定时器运行指令。"',
            '"Interview me to align on a plan.":"通过访谈与我对齐计划。"',
            '"Reflect on recent successes or corrections to capture reusable skills or rules.":"复盘近期成功经验或修正内容，沉淀可复用的技能或规则。"',
        )
        common_summary_translations = (
            "已运行命令",
        )
        for module, fragments in expected.items():
            targets = "\n".join(target for _, target in self.rules[module])
            for fragment in (
                *fragments,
                *common_summary_translations,
                'tooltip:"复制内容"',
            ):
                self.assertIn(fragment, targets, f"{module}: {fragment}")

            patched = self.production_candidates()[module]
            if module == "out_main":
                # The bootstrap embeds untranslated Hub search keys as JSON data.
                bootstrap_end = ", zhHubRequire);\n"
                self.assertEqual(patched.count(bootstrap_end), 1, "unique Hub bootstrap boundary")
                bootstrap, seam, patched = patched.partition(bootstrap_end)
                self.assertTrue(seam, "expected native bundle after the Hub bootstrap")
                self.assertTrue(bootstrap.startswith(
                    f'{PATCH_MARKER}\nimport {{ createRequire as zhHubCreateRequire }} from "node:module";\n'
                    'const zhHubRequire = zhHubCreateRequire(import.meta.url);\n'
                    'const zhHubRuntime = (function createHubLoader('
                ), "expected complete ESM Hub bootstrap before the native bundle")
                native_header = self.raw[module].partition("*/")[0] + "*/"
                self.assertTrue(patched.startswith(native_header), "bootstrap boundary must retain the native source start")
                self.assertEqual(patched.count(
                    'E.path.endsWith(".svg")&&!s.has(E.scheme)?g({cancel:!l(m)}):zhHubRuntime.redirect(m,g)}),'
                    '$P.defaultSession.webRequest.onHeadersReceived'
                ), 1, "native request safety seam must remain intact after the bootstrap")
            for residual in (
                'Background Process${',
                '"Files":this.type===1?"Directories":"Code Context Items"',
                'headerText:`Worked for ${',
            ):
                self.assertNotIn(residual, patched, f"{module}: {residual}")

    def test_active_thinking_and_interaction_error_shells_are_localized(self):
        expected_fragments = (
            '正在思考...',
            'children:["编辑时出错"',
            '"编辑文件时出错"',
            'children:["查看时出错"',
            '"查看文件时出错"',
            'children:["编辑笔记本时出错"',
            '"编辑笔记本时出错"',
            'children:["读取笔记本时出错"',
            '"读取笔记本时出错"',
            '`运行时出错：${',
            'return"搜索时出错"',
            'return"搜索文件系统时出错"',
            'return"运行命令时出错"',
            'return"语义搜索时出错"',
            'return"分析目录时出错"',
            'return"搜索网络时出错"',
            'return"运行 MCP 工具时出错"',
            'case"errorMessage":return"错误"',
            '["错误 ID：",',
            'title:"完整错误"',
            '"智能体遇到内部错误。"',
            'children:`智能体需要权限才能操作 ${l}`',
            'label:"仅允许一次",onClick:',
            'tooltip:"取消所有任务"',
            'content:"取消任务"',
            '"aria-label":"取消步骤"',
            'children:"部分差异加载失败"',
            'title:"重命名会话失败"',
            'children:"正在加载轨迹..."',
            '"aria-label":"关闭错误提示"',
            'children:"代码更改摘要"',
            'children:"审查更改"',
        )
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            targets = "\n".join(target for _, target in pairs)
            for fragment in expected_fragments:
                self.assertIn(fragment, targets, f"{module}: {fragment}")

        targets = "\n".join(target for _, target in self.rules["workbench"])
        self.assertIn('title:"复制思考内容"', targets, "workbench")

        patch_core = Path("patch_core.js").read_text(encoding="utf-8")
        for source, target in (
            ("['Thinking...', '正在思考...']", "正在思考"),
            ("['Finished Thinking', '思考完成']", "思考完成"),
            ("['{0} - Working...', '{0} - 正在处理...']", "正在处理"),
        ):
            self.assertIn(source, patch_core, target)

    def test_google_antigravity_manifest_has_the_seven_new_translations(self):
        translations = flatten_translation(
            json.loads(EXTENSION_TRANSLATIONS.read_text(encoding="utf-8"))
        )
        manifest = json.loads(ANTIGRAVITY_MANIFEST.read_text(encoding="utf-8"))
        commands = manifest.get("contributes", {}).get("commands", [])
        self.assertTrue(len(commands) >= 20, "2.6.0 agy extension commands count")
        for cmd in commands:
            title = cmd.get("title")
            if title:
                self.assertIn(title, translations, f"Missing i18n translation for command title: {title}")

    def test_rules_apply_idempotently_to_temporary_copies_and_parse(self):
        formatter_names = {
            "out_main": ("dq", "e"),
            "jetski_main": ("lee", "e"),
            "workbench": ("jUe", "t"),
        }
        production = self.production_candidates()
        with tempfile.TemporaryDirectory() as temp_dir:
            for module, source_path in BUNDLES.items():
                patched = self.production_candidates()[module]
                self.assertEqual(patched.count(PATCH_MARKER), 1)
                if module in formatter_names:
                    formatter_name, formatter_param = formatter_names[module]
                    self.assertTrue("_agZhRecentTimeText=e=>{" in patched, module)
                    if module == "out_main":
                        self.assertIn("dq=e=>{let _agZhRecentTimeText=", patched)
                    else:
                        self.assertIn(
                            "," + formatter_name + "=" + formatter_param + "=>_agZhRecentTimeText((()=>{",
                            patched,
                            f"{module}: formatter must remain a variable-list assignment",
                        )
                    self.assertFalse("function _agZhRecentTimeText" in patched, module)
                second = apply_rules(patched, self.rules[module])
                self.assertEqual(second, patched)
                target = Path(temp_dir) / f"{module}.js"
                target.write_text(patched, encoding="utf-8")
                subprocess.run(
                    ["node", "--check", str(target)],
                    check=True,
                    capture_output=True,
                    text=True,
                )
                production_target = Path(temp_dir) / f"production-{module}.js"
                production_target.write_text(production[module], encoding="utf-8")
                subprocess.run(
                    ["node", "--check", str(production_target)],
                    check=True,
                    capture_output=True,
                    text=True,
                )


if __name__ == "__main__":
    unittest.main()
