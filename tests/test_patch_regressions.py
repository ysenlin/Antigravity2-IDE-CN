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
BUNDLE_RELS = {
    "out_main": Path("out/main.js"),
    "jetski_main": Path("out/jetskiAgent/main.js"),
    "workbench": Path("out/vs/workbench/workbench.desktop.main.js"),
    "antigravity_extension": Path("extensions/antigravity/dist/extension.js"),
}
CORE_BUNDLES = ("out_main", "jetski_main", "workbench")
BUNDLES = (
    {name: INSTALL_APP / rel for name, rel in BUNDLE_RELS.items()}
    if INSTALL_APP
    else {}
)
PROJECT_ROOT = Path(__file__).resolve().parents[1]
RULES_ROOT = PROJECT_ROOT / "translations" / "rules"
RULES_INDEX_PATH = RULES_ROOT / "index.json"
EXTENSION_TRANSLATIONS = Path("translations/extensions/google.antigravity.i18n.json")
ANTIGRAVITY_MANIFEST = (
    INSTALL_APP / "extensions/antigravity/package.json" if INSTALL_APP else None
)
PATCH_MARKER = "/* zh-hans-patched-v2.5.5.1 */"
BACKUP_FILES_VALUE = os.environ.get("ANTIGRAVITY_SAMPLE_BACKUP_DIR")
BACKUP_FILES = (
    Path(BACKUP_FILES_VALUE).resolve() if BACKUP_FILES_VALUE else None
)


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
        self.assertEqual(set(index), set(BUNDLE_RELS))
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
            targets = "\n".join(target for _, target in pairs)
            for fragment in expected_fragments:
                self.assertIn(fragment, targets, f"{module}: {fragment}")

    def test_online_plugin_catalog_payloads_remain_runtime_data(self):
        targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        for payload in (
            '"Android":"',
            '"Modern Web Guidance":"',
            '"Google Antigravity SDK":"',
            '"Chrome DevTools":"',
            '"Dart and Flutter":"',
            'Core tools and knowledge required to develop for Android',
        ):
            self.assertNotIn(payload, targets)

    def test_conversation_workspace_picker_keeps_control_values_out_of_labels(self):
        pairs = self.rules["antigravity_extension"]
        self.assertEqual(len(pairs), 2)
        source, target = next(
            pair for pair in pairs if 'Open in current window' in pair[0]
        )
        self.assertIn('if("Open in current window"===i.label)', source)
        self.assertIn('openInCurrentWindow:!0', target)
        self.assertIn('if(i.openInCurrentWindow)', target)
        self.assertIn('workspacePath:t', target)
        self.assertIn('const r=i.workspacePath', target)
        self.assertNotIn('===i.label', target)
        self.assertNotIn('const r=i.description', target)

    def test_workspace_activation_consumes_the_pending_conversation_once(self):
        source, target = next(
            pair
            for pair in self.rules["antigravity_extension"]
            if "ANTIGRAVITY_EXTENSION_ACTIVATED" in pair[0]
        )
        self.assertNotIn("getCascadeIdForCurrentWorkspace", source)
        self.assertEqual(target.count("getCascadeIdForCurrentWorkspace"), 1)
        self.assertIn(
            'await l.commands.executeCommand("workbench.action.smartFocusConversation",e)',
            target,
        )
        self.assertLess(
            target.index("getCascadeIdForCurrentWorkspace"),
            target.index("workbench.action.smartFocusConversation"),
        )
        self.assertIn('catch(e){console.error("Failed to restore workspace conversation:"', target)
        self.assertNotIn("setTimeout", target)


class PatchRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not SAMPLE_DIR_VALUE:
            raise unittest.SkipTest(
                "未设置 ANTIGRAVITY_SAMPLE_DIR；真实样本回归未运行，不能据此声明完整样本验收"
            )
        missing = [str(path) for path in BUNDLES.values() if not path.exists()]
        if missing:
            raise unittest.SkipTest(f"缺少 Antigravity IDE 2.5.5 样本: {missing}")
        cls.rules = load_rules()
        cls.raw = {}
        cls.production_outputs = None
        cls.original_sample_dir = INSTALL_APP
        for name, path in BUNDLES.items():
            content = path.read_text(encoding="utf-8")
            if content.startswith(PATCH_MARKER):
                if BACKUP_FILES is None:
                    raise unittest.SkipTest(
                        "样本已打补丁且未设置 ANTIGRAVITY_SAMPLE_BACKUP_DIR；真实样本回归未运行"
                    )
                backup = BACKUP_FILES / BUNDLE_RELS[name]
                if not backup.exists():
                    raise unittest.SkipTest(f"当前安装已打补丁且缺少官方备份: {backup}")
                content = backup.read_text(encoding="utf-8")
                cls.original_sample_dir = BACKUP_FILES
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
            "Loading plugin...",
            "Creating terminal...",
            "Loading worktrees...",
            "Creating environment...",
            "Loading logs...",
            "Loading events...",
            "Loading workspace customizations...",
            "No conversations found",
            "New Conversation in Workspace",
            "Sends on next turn",
            "Sends after agent finishes working",
            "No more older messages",
            "No conversations available",
            "Are you sure you want to mark 1 conversation as read? This action cannot be undone.",
            "User cancelled agent execution.",
            "Remove From Split",
            "Fork in current workspace",
            "Don't show this for 2 days",
            "Added to allowlist",
            "Add to allowlist",
            "Drop to add to Agent",
            "Upload to Agent",
            "Insert in terminal",
            "Copy code",
            "Open in Preview Pane",
            "Opens in the in-app preview pane. Some sites don't support iframe embedding and may not load.",
            "Open preview in embedded pane",
            "Failed to install plugin. Please try again.",
            "Failed to load plugins. Please try again.",
            "Failed to resolve permissions. Please try again.",
            "Failed to submit comment. Please try again.",
            "Failed to update permissions. Please try again.",
            "Command is required",
            "Configuration saved successfully!",
            "Hook with this name already exists",
            "Are you sure you want to delete this hook card?",
            "Agent execution failed.",
            "Agent encountered an internal error.",
        )
        self.assertEqual(len(audited_literals), 38)
        outputs = self.production_candidates()
        for module in CORE_BUNDLES:
            for literal in audited_literals:
                with self.subTest(module=module, literal=literal):
                    self.assertNotIn(json.dumps(literal), outputs[module])

    def test_audit_state_seams_preserve_counts_conditions_and_payloads(self):
        outputs = self.production_candidates()
        parameters = {
            "out_main": ("e", "t", "r", "e", "B", "V(I)", "T", "I"),
            "jetski_main": ("e", "t", "r", "e", "Z", "S(I)", "T", "I"),
            "workbench": ("t", "e", "i", "t", "T", "y(A)", "F", "A"),
        }
        for module, values in parameters.items():
            page, shown, total, count, allowed, action, tooltip, detail = values
            candidate = outputs[module]
            pagination = (
                f'"aria-label":{page}?`加载更早的消息，已显示 ${{{shown}}} 条，共 ${{{total}}} 条`'
                f':`没有更早的消息，已显示 ${{{shown}}} 条，共 ${{{total}}} 条`'
                f',"aria-disabled":!{page},children:{page}?"加载更早的消息":"没有更早的消息"'
            )
            confirmation = (
                f'children:{count}===1?"确定要将 1 个会话标记为已读吗？此操作无法撤销。"'
                f':`确定要将全部 ${{{count}}} 个会话标记为已读吗？此操作无法撤销。`'
            )
            fallback = f'children:{detail}||"智能体遇到内部错误。"'
            for context in (
                pagination,
                confirmation,
                f'"aria-label":{allowed}?"已添加到允许列表":"添加到允许列表",onClick:()=>{{{action}}},disabled:{allowed}',
                f'id:`add-to-allowlist-${{{tooltip}}}`,place:"top",children:{allowed}?"已添加到允许列表":"添加到允许列表"',
                fallback,
            ):
                self.assertEqual(candidate.count(context), 1, (module, context))
            self.assertNotIn("No more older messages, showing", candidate, module)
            self.assertNotIn("Are you sure you want to mark all", candidate, module)

            # Execute the expressions read from the production output, including
            # both branches and a nonempty server detail containing English text.
            actual_pagination = candidate[
                candidate.index(pagination):candidate.index(pagination) + len(pagination)
            ].split(',"aria-disabled":', 1)[0].split(":", 1)[1]
            actual_confirmation = candidate[
                candidate.index(confirmation):candidate.index(confirmation) + len(confirmation)
            ].split(":", 1)[1]
            actual_fallback = candidate[
                candidate.index(fallback):candidate.index(fallback) + len(fallback)
            ].split(":", 1)[1]
            script = (
                f"const page=new Function('{page}','{shown}','{total}',"
                f"'return '+{json.dumps(actual_pagination)});"
                f"const confirm=new Function('{count}',"
                f"'return '+{json.dumps(actual_confirmation)});"
                f"const detail=new Function('{detail}',"
                f"'return '+{json.dumps(actual_fallback)});"
                "console.log(JSON.stringify([page(true,3,9),page(false,3,9),"
                "confirm(1),confirm(7),detail('server/ERROR English payload'),detail('')]))"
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
                "确定要将 1 个会话标记为已读吗？此操作无法撤销。",
                "确定要将全部 7 个会话标记为已读吗？此操作无法撤销。",
                "server/ERROR English payload",
                "智能体遇到内部错误。",
            ], module)

    def test_all_rules_are_unique_exact_252_sources(self):
        self.assertEqual(set(self.rules), set(BUNDLES))
        banned_bare_sources = {
            '"On"', '"Off"', '"Edit"', '"Agent"', '"Tab"', '"Manage"', '"Start"'
        }
        for module, pairs in self.rules.items():
            sources = [source for source, _ in pairs]
            self.assertEqual(len(sources), len(set(sources)), module)
            self.assertFalse(banned_bare_sources.intersection(sources), module)
            for source, target in pairs:
                self.assertIn(source, self.raw[module], f"{module}: {source[:120]}")
                self.assertNotEqual(source, target)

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
            'textContent="个性化定制"',
            'textContent="管理"',
            'textContent="暂停"',
            '?"取消":"开始"',
            'textContent="高级设置"',
            'children:"查看 MCP 设置"',
        ):
            self.assertIn(text, targets)

        all_targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        self.assertIn('children:"编辑"', all_targets)
        self.assertIn('"Request Review":"请求审查"', all_targets)

    def test_settings_sidebar_translates_display_text_without_changing_route_keys(self):
        expected = {
            "out_main": (
                'O.map(re=>p(FU,{text:re,onClick:()=>{M(re)},isActive:Q&&i===re},re)),H.map(re=>p(FU,{text:re,onClick:()=>{M(re)},isActive:Q&&i===re},re))',
                'O.map(re=>p(FU,{text:({Account:"账户",Accounts:"账户"}[re]??re),onClick:()=>{M(re)},isActive:Q&&i===re},re)),H.map(re=>p(FU,{text:({General:"通用",Generals:"通用",Appearance:"外观",Appearances:"外观",Notification:"通知",Notifications:"通知",Model:"模型",Models:"模型",Customization:"个性化",Customizations:"个性化",Browser:"浏览器",Browsers:"浏览器",Developer:"开发者",Developers:"开发者",Tab:"Tab 补全",Tabs:"Tab 补全",Editor:"编辑器",Editors:"编辑器"}[re]??re),onClick:()=>{M(re)},isActive:Q&&i===re},re))',
            ),
            "jetski_main": (
                'L.map(q=>f(Iw,{text:q,onClick:()=>{M(q)},isActive:Q&&a===q},q)),K.map(q=>f(Iw,{text:q,onClick:()=>{M(q)},isActive:Q&&a===q},q))',
                'L.map(q=>f(Iw,{text:({Account:"账户"}[q]??q),onClick:()=>{M(q)},isActive:Q&&a===q},q)),K.map(q=>f(Iw,{text:({General:"通用",Appearance:"外观",Notifications:"通知",Models:"模型",Customizations:"个性化",Browser:"浏览器",Developer:"开发者",Tab:"Tab 补全",Editor:"编辑器"}[q]??q),onClick:()=>{M(q)},isActive:Q&&a===q},q))',
            ),
            "workbench": (
                'G.map(ne=>E($xe,{text:ne,onClick:()=>{Z(ne)},isActive:j&&r===ne},ne)),z.map(ne=>E($xe,{text:ne,onClick:()=>{Z(ne)},isActive:j&&r===ne},ne))',
                'G.map(ne=>E($xe,{text:({Account:"账户",Accounts:"账户"}[ne]??ne),onClick:()=>{Z(ne)},isActive:j&&r===ne},ne)),z.map(ne=>E($xe,{text:({General:"通用",Generals:"通用",Appearance:"外观",Appearances:"外观",Notification:"通知",Notifications:"通知",Model:"模型",Models:"模型",Customization:"个性化",Customizations:"个性化",Browser:"浏览器",Browsers:"浏览器",Developer:"开发者",Developers:"开发者",Tab:"Tab 补全",Tabs:"Tab 补全",Editor:"编辑器",Editors:"编辑器"}[ne]??ne),onClick:()=>{Z(ne)},isActive:j&&r===ne},ne))',
            ),
        }
        route_calls = {
            "out_main": "onClick:()=>{M(re)}",
            "jetski_main": "onClick:()=>{M(q)}",
            "workbench": "onClick:()=>{Z(ne)}",
        }
        for module, (source, target) in expected.items():
            mapping = dict(self.rules[module])
            self.assertEqual(mapping.get(source), target, module)
            patched = apply_rules(self.raw[module], self.rules[module])
            self.assertNotIn(source, patched, module)
            self.assertIn(target, patched, module)
            self.assertIn(route_calls[module], target, module)

    def test_uss_quick_settings_use_exact_contextual_rules(self):
        workbench = dict(self.rules["workbench"])
        expected = {
            '{isUssSetting:!0,label:"Tab to Jump",type:WEe.Enum,description:["Predict the location of your next edit and navigates you there with a tab keypress"],topic:"uss-tabPreferences",options:[{label:S2.OFF,value:ese.DISABLED},{label:S2.ON,value:ese.ENABLED,description:"Enable navigation suggestions that predict your next edit",isDefaultWhenAvailable:!0}],category:K9.ANTIGRAVITY_TAB,statusBarCategory:S8.ANTIGRAVITY_TAB,resolveTopicToValue:i=>bfa(i),generateSettingUpdate:i=>_fa(i)}':
                '{isUssSetting:!0,label:"Tab 智能跳转",type:WEe.Enum,description:["预测您下一次编辑的位置，按 Tab 键即可跳转"],topic:"uss-tabPreferences",options:[{label:S2.OFF,value:ese.DISABLED},{label:S2.ON,value:ese.ENABLED,description:"启用可预测下一次编辑位置的导航建议",isDefaultWhenAvailable:!0}],category:K9.ANTIGRAVITY_TAB,statusBarCategory:S8.ANTIGRAVITY_TAB,resolveTopicToValue:i=>bfa(i),generateSettingUpdate:i=>_fa(i)}',
            '{isUssSetting:!0,label:"Auto Execution",type:WEe.Enum,description:["Always Proceed - Agent never asks for confirmation before executing terminal commands (except those in the Deny List)","Request Review - Agent always asks for confirmation before executing terminal commands (except those in the Allow List)"],topic:"uss-agentPreferences",options:[{label:"Always Proceed",value:E4.EAGER,description:"Always auto-execute commands unless they are in your deny list. This also allows Agent to auto-execute Browser controls."},{label:"Request Review",value:E4.OFF,description:"Never auto-execute commands unless they are in your allow list.",isDefaultWhenAvailable:!0}],category:K9.CASCADE_CONFIGURATION,statusBarCategory:S8.CASCADE,overrideSentinelKey:dw.TERMINAL_AUTO_EXECUTION_POLICY,resolveTopicToValue:TZn,generateSettingUpdate:K1t}':
                '{isUssSetting:!0,label:"自动执行",type:WEe.Enum,description:["始终运行 - 智能体在执行终端命令前从不请求确认（拒绝清单中的命令除外）","请求审查 - 智能体在执行终端命令前总是请求确认（允许清单中的命令除外）"],topic:"uss-agentPreferences",options:[{label:"始终运行",value:E4.EAGER,description:"除拒绝清单外，始终自动执行终端命令。这还允许智能体自动执行浏览器控件操作。"},{label:"请求审查",value:E4.OFF,description:"除非命令在您的允许清单中，否则绝不自动执行。",isDefaultWhenAvailable:!0}],category:K9.CASCADE_CONFIGURATION,statusBarCategory:S8.CASCADE,overrideSentinelKey:dw.TERMINAL_AUTO_EXECUTION_POLICY,resolveTopicToValue:TZn,generateSettingUpdate:K1t}',
        }
        for source, target in expected.items():
            self.assertEqual(workbench.get(source), target)

        patched = apply_rules(self.raw["workbench"], self.rules["workbench"])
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
            "分享会话失败",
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
            "工作区不匹配",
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
            'children:"No MCP Servers"': 'children:"暂无 MCP 服务器"',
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
            "智能体设置（项目）",
            "智能体终端自定义",
            "权限预设",
            "权限设置",
            "没有活动终端",
            "没有打开的浏览器页面",
            "读取 URL 内容？",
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
                "选择模型，当前：",
                "发送消息",
                "未选择模型",
                "启用个人自定义",
                "通过配套网站管理您的对话",
                "输入昵称...",
                "选择默认分支",
                "工作目录中的未提交更改",
                "在此项目中智能体执行每条命令前运行的 Shell 初始化脚本",
                "切换使用“重新加载窗口”按钮时是否显示确认提示",
                "终端命令将在沙箱限制下运行",
                "对敏感操作请求权限",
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
            jetski['`\n\nSteps to Reproduce:\n${s}`'],
            '`\n\n重现步骤：\n${s}`',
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
                    'className:Qt("max-w-[240px] whitespace-normal",r),'
                    "children:_agZhModelText(e)",
                    1,
                ),
            ),
            "jetski_main": (
                ("children:_agZhModelText(e.tagTitle)", 2),
                ("children:_agZhModelText(e.tagDescription)", 1),
                (
                    'className:Lt("max-w-[240px] whitespace-normal",r),'
                    "children:_agZhModelText(e)",
                    1,
                ),
            ),
            "workbench": (
                ("children:_agZhModelText(t.tagTitle)", 2),
                ("children:_agZhModelText(t.tagDescription)", 1),
                (
                    'className:yi("max-w-[240px] whitespace-normal",i),'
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
                text.replace("5.5", "5.6"),
            ):
                if changed != text:
                    samples.append(changed)
                    expected.append(changed)
        unknown_removal_date = screenshot_warnings[-1][0].replace(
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
            "let AQe;let calls=0;const sOo=value=>{calls++;return value;};"
            f"function initialize(){{{target};}}initialize();"
            'console.log(JSON.stringify({outputs:["2 minutes","0 seconds",'
            '"2 hours","about 2 hours"].map(AQe),calls,'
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
        self.assertEqual(workbench.count("k5u=({cascadeId:t,onClick:e})=>"), 1)
        self.assertIn(
            "h=a?.lastModifiedTime?bzt(new Date(kb(a.lastModifiedTime))):void 0",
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
            "out_main": ("AQe", "e"),
            "jetski_main": ("xCe", "e"),
            "workbench": ("bzt", "t"),
        }
        for module, (formatter_name, formatter_param) in formatter_names.items():
            candidate = outputs[module]
            self.assertEqual(candidate.count("_agZhRecentTimeText((()=>{"), 1, module)
            self.assertTrue("_agZhRecentTimeText=e=>{" in candidate, module)
            if module == "out_main":
                self.assertIn("AQe=e=>{let _agZhRecentTimeText=", candidate)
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

        patched = apply_rules(self.raw["workbench"], self.rules["workbench"])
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
            'y&&n?.dismissNotification?.(`agent-finished-responding-${s}`),'
            '_&&C?n?.sendNotification({id:`agent-input-needed-${s}`,'
            'title:"Gemini Coder",body:"需要用户输入。"}):'
            'A&&n?.dismissNotification?.(`agent-input-needed-${s}`),'
            '_&&b&&!l&&n?.sendNotification({id:`agent-finished-responding-${s}`,'
            'title:"Gemini Coder",body:"智能体回复已完成。"})',
            candidate,
        )
        self.assertIn("e?.enableNotificationsForSpecialEvents??!1", candidate)
        self.assertIn("document.hasFocus()&&n?.dismissNotification?.(f)", candidate)
        self.assertIn('window.addEventListener("focus",g)', candidate)
        self.assertIn('window.removeEventListener("focus",g)', candidate)

    def test_mcp_server_error_expression_preserves_runtime_payload(self):
        payloads = [
            'Connection refused at https://localhost:8080/mcp; CONFIGURATION_ERROR',
            'failed to get tools for server "x"; calling "tools/list": 2025-03-26',
            "Rust MCP request failed: unsupported protocol version: v2",
            "/tmp/CONFIGURATION_ERROR/config.json https://localhost:8080/mcp?failure=Connection%20refused",
            "/tmp/Connection refused.log  CONFIGURATION_ERROR",
            '  Rust MCP request failed:  unsupported protocol version: v2  ',
            {"error": "CONFIGURATION_ERROR", "path": "/private/workspace"},
            None,
        ]
        expected = json.dumps(payloads, ensure_ascii=False)

        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            matching = [
                (source, target)
                for source, target in pairs
                if "View MCP settings" in source
            ]
            self.assertEqual(len(matching), 1, module)
            source, target = matching[0]
            self.assertIn('children:[": ",n.error]', source)
            self.assertIn('children:[": ",n.error]', target)
            self.assertNotIn("n.error.replaceAll(", target)
            self.assertIn('children:"查看 MCP 设置"', target)

            expression = target.split('children:[": ",', 1)[1].split("]", 1)[0]
            self.assertEqual(expression, "n.error", module)
            script = (
                f"const errors={expected};"
                f"console.log(JSON.stringify(errors.map(error=>{{const n={{error}};"
                f"return {expression};}})))"
            )
            result = subprocess.run(
                ["node", "-e", script],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(json.loads(result.stdout), payloads, module)

    def test_both_user_screenshot_batches_are_covered_without_translating_payloads(self):
        all_targets = "\n".join(
            target for pairs in self.rules.values() for _, target in pairs
        )
        for translated in (
            'e.Account="账户"',
            'e.General="通用"',
            'e.Appearance="外观"',
            'e.Customization="个性化"',
            'e.Models="模型"',
            'children:C?"隐藏明细"',
            'children:"键盘快捷键"',
            'return"立即发送"',
            'return"排队"',
            'return"始终执行"',
            'return"在沙箱中执行"',
            'return"请求审查"',
            'displayResolver:f=>f==="allow"?"允许"',
            'label:"详细智能体对话"',
            'title:"Tab 键补全"',
            'return"快速"',
            'children:["添加 MCP"',
            '"正在刷新...":"刷新"',
            '个工具（已启用）',
            'children:["错误：",S.error]',
            'children:"智能体安全模式"',
            'title:"编辑器专属设置"',
            'void 0,"查看更新日志"',
            '"Weekly Limit Remaining":"剩余周额度"',
            '您已使用部分',
            '该组中的模型：',
            '请选择以下',
            '个选项之一。您还可以在下方进一步自定义智能体设置和权限。',
            '在此项目中工作时继承常规设置。',
            '手动自定义各项设置。',
            '工作区文件访问权限',
            '智能体可以在此工作区中读取的路径。',
            '智能体可以在此工作区中修改的路径。',
            '配置全局允许和拒绝的资源权限。',
            '在此项目中还包括',
            'children:"全局设置"',
            'MCP 错误：${',
            '访问此资源',
            '`允许${',
            '是，并在本次对话中始终允许',
            '其他（请填写答案）',
            '（推荐）',
            '?"提交":"继续"',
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
            '已浏览',
            '个有更改的文件',
            '个问题',
            '已跳过',
            '未提供答案',
            '跳过 (esc)，全部跳过',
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
            self.assertIn('children:[": ",n.error]', targets, module)
            self.assertNotIn('n.error.replaceAll(', targets, module)
            self.assertIn("_agZhQuotaText", targets)
            self.assertNotIn("6 天", targets)
            self.assertNotIn("lato-erp-data", targets)
            self.assertNotIn("设备文件访问权", targets)

        review_targets = {
            "out_main": 'children:["审查",f>0&&',
            "jetski_main": 'children:["审查",m>0&&',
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
            for source, target in pairs:
                if "View MCP settings" in source:
                    self.assertIn("n.error", source)
                    self.assertIn("n.error", target)

    def test_screenshot_delta_seams_are_exactly_localized(self):
        expected = {
            "out_main": (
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
                    'children:[E?"Compacting":hGa,p(wye,{})]',
                    'children:[E?"正在压缩上下文":hGa,p(wye,{})]',
                ),
                (
                    'id:"status-blocked",label:"Blocked",items:Ae,icon:p(Ye,{name:"error",size:16,className:"text-muted-foreground"})',
                    'id:"status-blocked",label:"已阻塞",items:Ae,icon:p(Ye,{name:"error",size:16,className:"text-muted-foreground"})',
                ),
                (
                    'e.skipped&&p(JI,{disabled:!0,className:"px-2 py-1 text-xs bg-secondary text-secondary-foreground text-muted-foreground cursor-not-allowed shrink-0",children:"Skipped"})',
                    'e.skipped&&p(JI,{disabled:!0,className:"px-2 py-1 text-xs bg-secondary text-secondary-foreground text-muted-foreground cursor-not-allowed shrink-0",children:"已跳过"})',
                ),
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
                    'children:[E?"Compacting":kms,f(vNe,{})]',
                    'children:[E?"正在压缩上下文":kms,f(vNe,{})]',
                ),
                (
                    'id:"status-blocked",label:"Blocked",items:pe,icon:f(xe,{name:"error",size:16,className:"text-muted-foreground"})',
                    'id:"status-blocked",label:"已阻塞",items:pe,icon:f(xe,{name:"error",size:16,className:"text-muted-foreground"})',
                ),
                (
                    'e.skipped&&f(PC,{disabled:!0,className:"px-2 py-1 text-xs bg-secondary text-secondary-foreground text-muted-foreground cursor-not-allowed shrink-0",children:"Skipped"})',
                    'e.skipped&&f(PC,{disabled:!0,className:"px-2 py-1 text-xs bg-secondary text-secondary-foreground text-muted-foreground cursor-not-allowed shrink-0",children:"已跳过"})',
                ),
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
                    'title:{...re(15090,"Close Window"),mnemonicTitle:p(15076,null)',
                    'title:{...re(15090,"关闭窗口"),mnemonicTitle:p(15076,null)',
                ),
                (
                    'children:[g?"Compacting":lxu,E(u$t,{})]',
                    'children:[g?"正在压缩上下文":lxu,E(u$t,{})]',
                ),
                (
                    'id:"status-blocked",label:"Blocked",items:we,icon:E($e,{name:"error",size:16,className:"text-muted-foreground"})',
                    'id:"status-blocked",label:"已阻塞",items:we,icon:E($e,{name:"error",size:16,className:"text-muted-foreground"})',
                ),
                (
                    't.skipped&&E(sae,{disabled:!0,className:"px-2 py-1 text-xs bg-secondary text-secondary-foreground text-muted-foreground cursor-not-allowed shrink-0",children:"Skipped"})',
                    't.skipped&&E(sae,{disabled:!0,className:"px-2 py-1 text-xs bg-secondary text-secondary-foreground text-muted-foreground cursor-not-allowed shrink-0",children:"已跳过"})',
                ),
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

        for module, rules in expected.items():
            mapping = dict(self.rules[module])
            patched = apply_rules(self.raw[module], self.rules[module])
            for source, target in rules:
                self.assertEqual(mapping.get(source), target, module)
                self.assertEqual(self.raw[module].count(source), 1, f"{module}: {source}")
                self.assertNotIn(source, patched, module)
                self.assertIn(target, patched, module)

    def test_screenshot_delta_seams_preserve_adjacent_runtime_values(self):
        expected = {
            "out_main": (
                'children:r?"已复制！":"复制命令"',
                'l&&n&&p("button",{onClick:d,className:zje,"aria-label":"插入到终端",children:p(A9,{className:"h-3.5 w-3.5"})',
                'name:"alternate_email"',
                '" insertion"',
                '" deletion"',
                'children:[E?"正在压缩上下文":hGa,p(wye,{})]',
                'id:"status-blocked",label:"已阻塞",items:Ae,icon:p(Ye,{name:"error"',
                'e.skipped&&p(JI,{disabled:!0,className:"px-2 py-1 text-xs',
            ),
            "jetski_main": (
                'children:r?"已复制！":"复制命令"',
                'l&&n&&f("button",{onClick:d,className:ZVt,"aria-label":"插入到终端",children:f(jR,{className:"h-3.5 w-3.5"})',
                'name:"alternate_email"',
                '" insertion"',
                '" deletion"',
                'children:[E?"正在压缩上下文":kms,f(vNe,{})]',
                'id:"status-blocked",label:"已阻塞",items:pe,icon:f(xe,{name:"error"',
                'e.skipped&&f(PC,{disabled:!0,className:"px-2 py-1 text-xs',
            ),
            "workbench": (
                'children:i?"已复制！":"复制命令"',
                'l&&n&&E("button",{onClick:d,className:i5n,"aria-label":"插入到终端",children:E(sZ,{className:"h-3.5 w-3.5"})',
                'name:"alternate_email"',
                '" insertion"',
                '" deletion"',
                'children:[g?"正在压缩上下文":lxu,E(u$t,{})]',
                'workbench.action.closeWindow',
                'id:"status-blocked",label:"已阻塞",items:we,icon:E($e,{name:"error"',
                't.skipped&&E(sae,{disabled:!0,className:"px-2 py-1 text-xs',
            ),
        }
        copy_seams = {
            "out_main": 'children:r?"Copied!":"Copy Command"',
            "jetski_main": 'children:r?"Copied!":"Copy Command"',
            "workbench": 'children:i?"Copied!":"Copy Command"',
        }

        for module, fragments in expected.items():
            patched = apply_rules(self.raw[module], self.rules[module])
            for fragment in fragments:
                self.assertIn(fragment, patched, f"{module}: {fragment}")
            self.assertNotIn('"aria-label":"Insert in terminal"', patched, module)
            self.assertNotIn(copy_seams[module], patched, module)
            self.assertNotIn("Copy Command", patched, module)
            self.assertIn("Copied!", patched, module)
            self.assertNotIn("At mention code block", patched, module)
            self.assertNotIn("Compacting", patched, module)
            self.assertNotIn('children:"Document Answers"', patched, module)
            self.assertNotIn('children:"Image Answers"', patched, module)

        self.assertIn('n===ni.RUNNING&&!e.skipped&&p(JI,{onClick:E', apply_rules(self.raw["out_main"], self.rules["out_main"]))
        self.assertIn('n===wn.RUNNING&&!e.skipped&&f(PC,{onClick:E', apply_rules(self.raw["jetski_main"], self.rules["jetski_main"]))
        self.assertIn('n===lo.RUNNING&&!t.skipped&&E(sae,{onClick:g', apply_rules(self.raw["workbench"], self.rules["workbench"]))
        self.assertIn('||n("Skipped")==="true"', apply_rules(self.raw["out_main"], self.rules["out_main"]))
        self.assertIn('||n("Skipped")==="true"', apply_rules(self.raw["jetski_main"], self.rules["jetski_main"]))
        self.assertIn('||n("Skipped")==="true"', apply_rules(self.raw["workbench"], self.rules["workbench"]))

    def test_task_timeout_localizes_immediate_and_timer_branches(self):
        source = (
            'o<=0?this._lastTaskState.set({...this._task,status:"cancelled",statusMessage:"Task timed out."},void 0)'
            ':n.add(Qu(()=>{const a=this._lastTaskState.get();mlr(a)||this._lastTaskState.set({...a,status:"cancelled",statusMessage:"Task timed out."},void 0)},o))'
        )
        target = source.replace('Task timed out.', '任务已超时。')
        mapping = dict(self.rules["workbench"])
        self.assertEqual(mapping.get(source), target)
        self.assertEqual(self.raw["workbench"].count(source), 1)
        self.assertEqual(self.raw["workbench"].count('statusMessage:"Task timed out."'), 2)

        patched = apply_rules(self.raw["workbench"], self.rules["workbench"])
        self.assertNotIn(source, patched)
        self.assertNotIn('statusMessage:"Task timed out."', patched)
        self.assertEqual(patched.count('statusMessage:"任务已超时。"'), 2)
        for fragment in (
            'o<=0?',
            'n.add(Qu(()=>',
            'this._lastTaskState.set',
            'status:"cancelled"',
            '},o))',
        ):
            self.assertIn(fragment, patched)

    def test_dynamic_timer_step_titles_are_localized_at_the_generic_renderer(self):
        seams = {
            "out_main": (
                "function rQo(e){",
                "Z=T?.titlePrefix||void 0,U=T?.title||t.args?.toolAction||N",
                "Z=_agZhTimerTitle(T?.titlePrefix)||void 0,U=_agZhTimerTitle(T?.title||t.args?.toolAction||N)",
            ),
            "jetski_main": (
                "function SRs(e){",
                "U=T?.titlePrefix||void 0,k=T?.title||t.args?.toolAction||N",
                "U=_agZhTimerTitle(T?.titlePrefix)||void 0,k=_agZhTimerTitle(T?.title||t.args?.toolAction||N)",
            ),
            "workbench": (
                "function zDu(t){",
                "V=F?.titlePrefix||void 0,k=F?.title||e.args?.toolAction||_",
                "V=_agZhTimerTitle(F?.titlePrefix)||void 0,k=_agZhTimerTitle(F?.title||e.args?.toolAction||_)",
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

            patched = apply_rules(self.raw[module], self.rules[module])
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
            "2 小时", "24 小时",
        ]
        for module, formatter in (
            ("out_main", "tye"),
            ("jetski_main", "TCe"),
            ("workbench", "Ezt"),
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
            for flag in ("killed", "terminatedEarly"):
                prefix = f'l.{flag}?"Stopped after":"Worked for"'
                prefix_zh = f'l.{flag}?"停止前运行了":"处理了"'
                seam = next(
                    pair for pair in self.rules[module]
                    if prefix in pair[0] and f"{formatter}(" in pair[0]
                )
                self.assertEqual(self.raw[module].count(seam[0]), 1, module)
                self.assertEqual(candidate.count(seam[1]), 1, module)
                self.assertIn(prefix_zh, seam[1], module)
                self.assertEqual(seam[0].replace(prefix, prefix_zh), seam[1], module)
                self.assertNotIn(seam[0], candidate, module)
            self.assertNotIn('"Stopped after":"Worked for"', candidate, module)

    def test_common_interaction_statuses_and_slash_descriptions_are_localized(self):
        expected = {
            "out_main": (
                'children:r(e)',
                'hGa="正在处理"',
                'headerText:`处理了 ${tye(i)}`',
                'r=`${t} 个后台进程正在运行`',
                'this.type===0?"文件":this.type===1?"目录":"代码上下文项"',
                'return`已创建 ${i}`',
                'return n?`已编辑 ${i}`:null',
                '}[r.description]??r.description',
                '" 已完成"',
                '`等待命令完成（最多 ${e.waitDurationSeconds} 秒）`',
                '["等待 "," "',
            ),
            "jetski_main": (
                'children:r(e)',
                'kms="正在处理"',
                'headerText:`处理了 ${TCe(a)}`',
                'r=`${t} 个后台进程正在运行`',
                'this.type===0?"文件":this.type===1?"目录":"代码上下文项"',
                'return`已创建 ${a}`',
                'return n?`已编辑 ${a}`:null',
                '}[r.description]??r.description',
                '" 已完成"',
                '`等待命令完成（最多 ${e.waitDurationSeconds} 秒）`',
                '["等待 "," "',
            ),
            "workbench": (
                'resolveOptionToString:e=>e===D_.TURBO?"始终运行":e===D_.ALWAYS?"始终询问":"请求审查"',
                'DVu=(t,e)=>El(t)?"正在运行":t===lo.DONE?"已运行":e?"已拒绝":t===lo.CANCELED?"已取消":t===lo.ERROR?"运行出错":"终端"',
                'headerText:`处理了 ${Ezt(r)}`',
                'i=`${e} 个后台进程正在运行`',
                'let t=this.type===0?"文件":this.type===1?"目录":"代码上下文项"',
                'return`已创建 ${r}`',
                'return n?`已编辑 ${r}`:null',
                '}[i.description]??i.description',
                '" 已完成"',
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
            "已查看 ${",
            "已运行命令：",
            "已使用 MCP 工具：",
            "已生成图像：",
            "已使用工具：",
        )
        for module, fragments in expected.items():
            targets = "\n".join(target for _, target in self.rules[module])
            for fragment in (
                *fragments,
                *slash_translations,
                *common_summary_translations,
                'tooltip:"复制"',
            ):
                self.assertIn(fragment, targets, f"{module}: {fragment}")

            patched = apply_rules(self.raw[module], self.rules[module])
            for residual in (
                'Background Process${',
                '"Files":this.type===1?"Directories":"Code Context Items"',
                'headerText:`Worked for ${',
            ):
                self.assertNotIn(residual, patched, f"{module}: {residual}")
            self.assertIn("持续运行，直到指定目标完全完成。", patched, module)

    def test_active_thinking_and_interaction_error_shells_are_localized(self):
        expected_fragments = (
            'children:["思考了 ",Math.max(1,',
            'children:["正在思考",',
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
            'default:return"工具执行时出错"',
            '["错误 ID：",',
            'title:"完整错误"',
            '"智能体遇到内部错误。"',
            'children:`智能体需要权限才能操作 ${l}`',
            'label:"仅允许一次",onClick:',
            'tooltip:"取消所有任务"',
            'content:"取消任务"',
            '"aria-label":"取消步骤"',
            'children:"取消步骤"',
            'children:"部分差异加载失败"',
            'title:"重命名会话失败"',
            'children:"正在加载轨迹..."',
            '"aria-label":"关闭错误提示"',
            'children:"代码更改摘要"',
            'children:"审查更改"',
            'children:"审查并行对战分支与基线工作区之间的文件更改。"',
            'children:"扩展正在加载"',
        )
        for module in CORE_BUNDLES:
            pairs = self.rules[module]
            targets = "\n".join(target for _, target in pairs)
            for fragment in expected_fragments:
                self.assertIn(fragment, targets, f"{module}: {fragment}")

        for module in ("jetski_main", "workbench"):
            targets = "\n".join(target for _, target in self.rules[module])
            self.assertIn('title:"复制思考内容"', targets, module)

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
        expected = {
            "Kill Language Server and Reload Window": "终止语言服务器并重新加载窗口",
            "Toggle Persistent Language Server and Reload Window": "切换语言服务器常驻状态并重新加载窗口",
            "Open Persistent Language Server Log": "打开常驻语言服务器日志",
            "Antigravity Editor": "Antigravity 编辑器",
            "Changes the base URL for marketplace search results. [Available Options](https://github.com/VSCodium/vscodium/blob/master/docs/index.md#extensions-marketplace). You must restart Antigravity to use the new marketplace after changing this value.": "更改扩展市场搜索结果的基础 URL。[可用选项](https://github.com/VSCodium/vscodium/blob/master/docs/index.md#extensions-marketplace)。修改后必须重启 Antigravity 才能使用新的扩展市场。",
            "Changes the base URL on each extension page. [Available Options](https://github.com/VSCodium/vscodium/blob/master/docs/index.md#extensions-marketplace). You must restart Antigravity to use the new marketplace after changing this value.": "更改各扩展页面的基础 URL。[可用选项](https://github.com/VSCodium/vscodium/blob/master/docs/index.md#extensions-marketplace)。修改后必须重启 Antigravity 才能使用新的扩展市场。",
            "Keep the Language Server running after the editor is closed.": "编辑器关闭后继续保持语言服务器运行。",
        }
        manifest = json.loads(ANTIGRAVITY_MANIFEST.read_text(encoding="utf-8"))
        manifest_strings = set(strings_in(manifest))
        if not set(expected).issubset(manifest_strings) and BACKUP_FILES is not None:
            backup_manifest = BACKUP_FILES / "extensions/antigravity/package.json"
            if backup_manifest.exists():
                manifest_strings = set(
                    strings_in(json.loads(backup_manifest.read_text(encoding="utf-8")))
                )
        for source, target in expected.items():
            self.assertIn(source, manifest_strings)
            self.assertEqual(translations.get(source), target)

    def test_rules_apply_idempotently_to_temporary_copies_and_parse(self):
        formatter_names = {
            "out_main": ("AQe", "e"),
            "jetski_main": ("xCe", "e"),
            "workbench": ("bzt", "t"),
        }
        production = self.production_candidates()
        with tempfile.TemporaryDirectory() as temp_dir:
            for module, source_path in BUNDLES.items():
                patched = apply_rules(self.raw[module], self.rules[module])
                self.assertEqual(patched.count(PATCH_MARKER), 1)
                if module in formatter_names:
                    formatter_name, formatter_param = formatter_names[module]
                    self.assertTrue("_agZhRecentTimeText=e=>{" in patched, module)
                    if module == "out_main":
                        self.assertIn("AQe=e=>{let _agZhRecentTimeText=", patched)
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
