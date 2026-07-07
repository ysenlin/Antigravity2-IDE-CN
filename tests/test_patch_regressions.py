import base64
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import patch_zh


def checksum(path):
    return base64.b64encode(hashlib.sha256(path.read_bytes()).digest()).decode("ascii").rstrip("=")


class PatchRegressionTests(unittest.TestCase):
    def test_patch_versions_stay_in_sync(self):
        package_json = json.loads(Path("package.json").read_text(encoding="utf-8"))
        self.assertEqual(patch_zh.PATCH_VERSION, package_json["version"] + ".5")

        extension_source = Path("extension.js").read_text(encoding="utf-8")
        self.assertIn('PATCH_VERSION = context.extension.packageJSON.version + ".5";', extension_source)

    def test_checksum_update_only_updates_existing_out_relative_keys(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            targets = {
                "out_main": base / "out/main.js",
                "jetski_main": base / "out/jetskiAgent/main.js",
                "workbench": base / "out/vs/workbench/workbench.desktop.main.js",
            }
            for name, path in targets.items():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(f"patched {name}", encoding="utf-8")

            product_json = base / "product.json"
            product_json.write_text(
                json.dumps(
                    {
                        "checksums": {
                            "jetskiAgent/main.js": "old",
                            "vs/workbench/workbench.desktop.main.js": "old",
                            "out/main.js": "legacy-invalid",
                            "out/jetskiAgent/main.js": "legacy-invalid",
                            "out/vs/workbench/workbench.desktop.main.js": "legacy-invalid",
                        }
                    }
                ),
                encoding="utf-8",
            )

            original_base = patch_zh.BASE
            original_targets = patch_zh.TARGETS
            original_product_json = patch_zh.PRODUCT_JSON
            try:
                patch_zh.BASE = str(base)
                patch_zh.TARGETS = {key: str(path) for key, path in targets.items()}
                patch_zh.PRODUCT_JSON = str(product_json)
                patch_zh.update_checksums()
            finally:
                patch_zh.BASE = original_base
                patch_zh.TARGETS = original_targets
                patch_zh.PRODUCT_JSON = original_product_json

            checksums = json.loads(product_json.read_text(encoding="utf-8"))["checksums"]
            self.assertFalse(any(key.startswith("out/") for key in checksums))
            self.assertNotIn("main.js", checksums)
            self.assertEqual(checksums["jetskiAgent/main.js"], checksum(targets["jetski_main"]))
            self.assertEqual(
                checksums["vs/workbench/workbench.desktop.main.js"],
                checksum(targets["workbench"]),
            )

    def test_settings_navigation_rule_targets_jetski_bundle(self):
        rules = patch_zh.load_rules()
        matching = [
            (module, old, new)
            for module, replacements in rules.items()
            for old, new in replacements
            if "settings-nav-item-${e}" in old
        ]

        self.assertEqual(len(matching), 2)
        self.assertEqual({module for module, _, _ in matching}, {"jetski_main"})
        for _, old, new in matching:
            self.assertIn('"Google Drive":"Google 云端硬盘"', new)
            self.assertIn('"Permissions":"操作权限"', new)
            self.assertIn('"Editor":"编辑器"', new)
            self.assertNotEqual(old, new)

        self.assertTrue(
            any('"Customizations":"个性化与技能"' in new for _, _, new in matching)
        )
        self.assertTrue(
            any('"Customizations":"个性化定制"' in new for _, _, new in matching)
        )

    def test_image2_settings_rules_target_the_rendering_bundles(self):
        rules = patch_zh.load_rules()
        required_jetski_rules = {
            'children:["Settings - ",e]',
            'label:"Enable Telemetry"',
            'children:["Your Plan: ",I]',
            'label:"Conversation History"',
            'label:"Knowledge"',
            'label:"Open Agent on Reload"',
            'label:"Enable Sounds for Agent"',
            'label:"Auto-Expand Changes Overview"',
            'label:"[Dev] GCP Project ID"',
        }
        jetski_sources = {old for old, _ in rules["jetski_main"]}

        self.assertTrue(required_jetski_rules <= jetski_sources)
        self.assertIn(
            '"Permissions":"操作权限"',
            dict(rules["jetski_main"])['children:["Settings - ",e]'],
        )
        self.assertIn(
            '"Open {0} User Settings"',
            {old for old, _ in rules["workbench"]},
        )

    def test_antigravity_211_settings_rules_cover_changed_jetski_bundle(self):
        rules = dict(patch_zh.load_rules()["jetski_main"])

        ai_credit_description = (
            "description:`When toggled on, ${o} will use your AI credits to fulfill "
            "model requests once you're out of model quota. ${o} will always use your "
            "model quota first before using AI credits.`"
        )
        self.assertIn("${o} 将使用您的 AI 额度", rules[ai_credit_description])
        self.assertEqual(
            rules['label:`Available AI Credits: ${k??"0"}`'],
            'label:`可用 AI 额度: ${k??"0"}`',
        )

        nav_rule = next(old for old in rules if old.startswith('v6=({text:e,onClick:t'))
        self.assertIn('"Customizations":"个性化定制"', rules[nav_rule])
        self.assertIn('"Permissions":"操作权限"', rules[nav_rule])

        self.assertEqual(
            rules['children:"Open MCP Config"'],
            'children:"打开 MCP 配置"',
        )
        self.assertIn(
            'children:[o?"正在刷新...":"刷新"',
            rules['children:[o?"Refreshing...":"Refresh",m(Pe,{name:"cached",size:14,className:o?"animate-spin":""})]'],
        )

        terminal_rule = next(old for old in rules if old.startswith('m(YX,{label:"Terminal Command Auto Execution"'))
        self.assertIn('label:"终端命令自动执行"', rules[terminal_rule])
        self.assertIn('"请求审查"', rules[terminal_rule])

    def test_antigravity_211_remaining_screenshot_rules_are_covered(self):
        all_rules = patch_zh.load_rules()
        out_main = dict(all_rules["out_main"])
        jetski = dict(all_rules["jetski_main"])
        workbench = dict(all_rules["workbench"])

        self.assertIn(
            "children:[\"请选择\",t?\"两个\":\"三个\"",
            jetski[
                'children:["Select one of the ",t?"two":"three"," options. Agent settings and permissions can be further customized below."'
            ],
        )
        self.assertIn(
            "Tab 智能补全",
            jetski[
                'var y8i=()=>m(Pd,{title:"Tab",description:"Configure tab completion, suggestions, and navigation behavior.",children:m(Vht,{screen:"Tab"})})'
            ],
        )
        self.assertIn(
            'case lG.FAST:return"快速"',
            jetski[
                'resolveOptionToString:t=>{switch(t){case lG.FAST:return"Fast";case lG.SLOW:return"Slow";default:return"Fast"}}'
            ],
        )
        self.assertIn(
            "_agZhModelText",
            jetski[
                'function OTi(e){return{remainingFraction:e.remaining.case==="remainingFraction"?e.remaining.value:void 0,refreshText:e.description||"",disabled:e.disabled??!1}}'
            ],
        )
        self.assertIn(
            "_agZhModelText(r.userTier.upgradeButtonText",
            jetski['children:r.userTier.upgradeButtonText||"Upgrade"'],
        )
        self.assertEqual(
            jetski['Ue=i||"Ask anything, @ to mention"+(xe?", / for actions":"")'],
            'Ue=i||"输入消息，@ 提及上下文"+(xe?"，/ 调用操作":"")',
        )
        self.assertIn(
            "个后台进程运行中",
            jetski['Jki=()=>{let e=Pki(),t=e.length,r=`${t} Background Process${t===1?"":"es"} Running`'],
        )
        self.assertIn(
            "个文件有变更",
            jetski['f=`${s.length} File${s.length===1?"":"s"} With Changes`'],
        )
        self.assertIn(
            'case uH.FAST:return"快速"',
            out_main[
                'resolveOptionToString:t=>{switch(t){case uH.FAST:return"Fast";case uH.SLOW:return"Slow";default:return"Fast"}}'
            ],
        )
        self.assertIn(
            'case tOe.FAST:return"快速"',
            workbench[
                'resolveOptionToString:e=>{switch(e){case tOe.FAST:return"Fast";case tOe.SLOW:return"Slow";default:return"Fast"}}'
            ],
        )
        self.assertEqual(workbench['children:"Past Conversations"'], 'children:"历史对话"')
        self.assertEqual(workbench['label:"Download Diagnostics"'], 'label:"下载诊断信息"')
        self.assertEqual(
            workbench['description:"Google Data Cloud for your intelligent IDE."'],
            'description:"适用于智能 IDE 的 Google Data Cloud。"',
        )

    def test_agent_activity_dynamic_status_rules_are_covered(self):
        all_rules = patch_zh.load_rules()
        out_main = dict(all_rules["out_main"])
        jetski = dict(all_rules["jetski_main"])
        workbench = dict(all_rules["workbench"])

        expected = {
            "out_main": (
                out_main,
                {
                    't>=0?A($t,{children:["Thinking for ",Math.max(1,t),"s"]}):A($t,{children:["Thinking",A(nK,{})]})':
                        "思考中",
                    'case 4:return"Running";case 3:return"Waiting";case 5:return"Agent is analyzing videos";case 2:return"Thinking";default:{let n=wDa(r);return n?`Executing task: ${n}`:"Working"}}else return"Agent Stopped"':
                        "正在分析视频",
                    'prefix:qa(e)?"Searching":"Searched",content:A($t,{children:[o,A("span",{className:"text-secondary-foreground mx-1",children:"for"}),A("span",{children:[\'"\',t.query,\'"\']})]})':
                        "关键词",
                    'content:qa(t)?"Reading Browser Page in Browser":"Read Browser Page in Browser"':
                        "正在读取浏览器页面",
                    'prefix:e===Gn.ERROR?"Failed to read":s?"Reading":"Read"':
                        "读取失败",
                    'r?"Creating":n?"Canceled creation of":"Created"':
                        "已取消创建",
                    'oe=T?A($t,{children:["Stop Recording ",A("span",{className:"opacity-50",children:ne})]}):"Recording"':
                        "停止录音",
                    'n=KQ("  Tools",t.tools,1);n&&r&&r.length>0&&(n.subRows=r);let a=[KQ("Input",t.input),KQ("Cache",t.cacheRead),KQ("Output",t.output),KQ("  Thinking",t.thinking,1),KQ("  Response",t.response,1),n,t.generationCount>0?{label:"Generations"':
                        "生成次数",
                    'i+=" To continue using this model now, enable AI Credit overages."':
                        "AI 额度超限使用",
                },
            ),
            "jetski_main": (
                jetski,
                {
                    't>=0?m(Ot,{children:["Thinking for ",Math.max(1,t),"s"]}):m(Ot,{children:["Thinking",m(hq,{})]})':
                        "思考中",
                    'case 4:return"Running";case 3:return"Waiting";case 5:return"Agent is analyzing videos";case 2:return"Thinking";default:{let n=e9i(r);return n?`Executing task: ${n}`:"Working"}}else return"Agent Stopped"':
                        "正在分析视频",
                    'prefix:Za(e)?"Searching":"Searched",content:m(Ot,{children:[o,m("span",{className:"text-secondary-foreground mx-1",children:"for"}),m("span",{children:[\'"\',t.query,\'"\']})]})':
                        "关键词",
                    'content:Za(t)?"Reading Browser Page in Browser":"Read Browser Page in Browser"':
                        "正在读取浏览器页面",
                    'prefix:e===Tn.ERROR?"Failed to read":s?"Reading":"Read"':
                        "读取失败",
                    'I=N?"Creating":V?"Canceled creation of":"Created"':
                        "已取消创建",
                    'ae=x?m(Ot,{children:["Stop Recording ",m("span",{className:"opacity-50",children:re})]}):"Recording"':
                        "停止录音",
                    'n=XX("  Tools",t.tools,1);n&&r&&r.length>0&&(n.subRows=r);let a=[XX("Input",t.input),XX("Cache",t.cacheRead),XX("Output",t.output),XX("  Thinking",t.thinking,1),XX("  Response",t.response,1),n,t.generationCount>0?{label:"Generations"':
                        "生成次数",
                    'i+=" To continue using this model now, enable AI Credit overages."':
                        "AI 额度超限使用",
                },
            ),
            "workbench": (
                workbench,
                {
                    'e>=0?C(Ui,{children:["Thinking for ",Math.max(1,e),"s"]}):C(Ui,{children:["Thinking",C(tct,{})]})':
                        "思考中",
                    'case 4:return"Running";case 3:return"Waiting";case 5:return"Agent is analyzing videos";case 2:return"Thinking";default:{let n=ySu(i);return n?`Executing task: ${n}`:"Working"}}else return"Agent Stopped"':
                        "正在分析视频",
                    'prefix:el(t)?"Searching":"Searched",content:C(Ui,{children:[a,C("span",{className:"text-secondary-foreground mx-1",children:"for"}),C("span",{children:[\'"\',e.query,\'"\']})]})':
                        "关键词",
                    'content:el(e)?"Reading Browser Page in Browser":"Read Browser Page in Browser"':
                        "正在读取浏览器页面",
                    'prefix:t===js.ERROR?"Failed to read":o?"Reading":"Read"':
                        "读取失败",
                    'A=E?"Creating":S?"Canceled creation of":"Created"':
                        "已取消创建",
                    'ge=x?C(Ui,{children:["Stop Recording ",C("span",{className:"opacity-50",children:ce})]}):"Recording"':
                        "停止录音",
                    'n=V4e("  Tools",e.tools,1);n&&i&&i.length>0&&(n.subRows=i);let r=[V4e("Input",e.input),V4e("Cache",e.cacheRead),V4e("Output",e.output),V4e("  Thinking",e.thinking,1),V4e("  Response",e.response,1),n,e.generationCount>0?{label:"Generations"':
                        "生成次数",
                    's+=" To continue using this model now, enable AI Credit overages."':
                        "AI 额度超限使用",
                },
            ),
        }

        for module, (rules, module_expected) in expected.items():
            with self.subTest(module=module):
                for source, target_fragment in module_expected.items():
                    self.assertIn(target_fragment, rules[source])

    def test_antigravity_211_absorbed_reference_rules_are_covered(self):
        all_rules = patch_zh.load_rules()
        out_main = dict(all_rules["out_main"])
        jetski = dict(all_rules["jetski_main"])
        workbench = dict(all_rules["workbench"])

        expected_common = {
            '"Model must be available on the Gemini API and use the gemini-api scheme."':
                '"模型必须在 Gemini API 上可用，且使用 gemini-api 方案。"',
            '"Your quota for this model is running low."':
                '"您此模型的配额已不多。"',
            '"Confirm the command is safe to run outside of the sandbox with full network and disk access."':
                '"确认该命令在沙箱外运行是安全的（将拥有完整的网络和磁盘访问权限）。"',
            '"A new workspace will be created for you when you start a conversation"':
                '"当您开始对话时，将为您创建一个新的工作区"',
            '"No internet. Agent features may not work."':
                '"无网络连接。智能体功能可能无法正常工作。"',
            '"Open IDE"':
                '"打开 IDE"',
        }

        for source, target in expected_common.items():
            self.assertEqual(out_main[source], target)
            self.assertEqual(jetski[source], target)
            self.assertEqual(workbench[source], target)

        self.assertEqual(workbench['"AI Shortcuts"'], '"AI 快捷键"')
        self.assertEqual(jetski['"Installing..."'], '"正在安装..."')
        self.assertEqual(
            jetski['"The browser subagent can be invoked by typing /browser in the conversation input box."'],
            '"您可以通过在对话输入框中输入 /browser 来调用浏览器子智能体。"',
        )

    def test_security_mode_descriptions_keep_distinct_meanings(self):
        rules = dict(patch_zh.load_rules()["jetski_main"])
        expected = {
            'children:"Agents have full access to your machine and external resources."':
                'children:"智能体可以完全访问您的计算机和外部资源。"',
            'children:"Agents run in a secure sandbox that restricts access to external resources outside of your trusted folders."':
                'children:"智能体在安全沙箱中运行，仅能访问受信任文件夹内的资源，并限制访问外部资源。"',
            'children:"Terminal commands always require review and the agent cannot access files outside of its given workspaces."':
                'children:"终端命令始终需要审查，并且智能体无法访问指定工作区之外的文件。"',
        }

        for source, target in expected.items():
            self.assertEqual(rules[source], target)
            self.assertNotIn("智能体列表", target)

    def test_permission_dropdown_translates_labels_without_changing_values(self):
        rules = dict(patch_zh.load_rules()["jetski_main"])
        sources = [
            'options:["allow","ask","deny"],displayResolver:g=>g',
            'options:["allow","ask","deny"],displayResolver:I=>I',
        ]

        for source in sources:
            target = rules[source]
            self.assertIn('options:["allow","ask","deny"]', target)
            self.assertIn('"允许"', target)
            self.assertIn('"询问"', target)
            self.assertIn('"拒绝"', target)

    def test_permission_dropdown_trigger_uses_display_resolver(self):
        rules = dict(patch_zh.load_rules()["jetski_main"])
        source = 'children:[p("span",{className:"capitalize",children:e}),p(qe,{name:"keyboard_arrow_down"'
        self.assertIn("children:r(e)", rules[source])

    def test_nls_messages_are_patched_as_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            nls_messages = Path(tmp) / "nls.messages.json"
            nls_messages.write_text(
                json.dumps([
                    "before",
                    "Open {0} User Settings",
                    "Provide Feedback",
                    "Download Diagnostics",
                    "Open Folder...",
                    "Clone Repository",
                    "Workspaces",
                    "Show More...",
                    "Google Extensions",
                    "Download",
                    "Choose your theme",
                    "Copy Path",
                    "Running tests...",
                    "Click to expand",
                    "Collapse All",
                    "Expand All",
                    "Contact Support",
                    "Mark as Unread",
                    "Mark as Read",
                    "Working...",
                    "after",
                ]),
                encoding="utf-8",
            )
            original = patch_zh.NLS_MESSAGES
            try:
                patch_zh.NLS_MESSAGES = str(nls_messages)
                self.assertTrue(patch_zh.patch_nls_messages())
            finally:
                patch_zh.NLS_MESSAGES = original

            messages = json.loads(nls_messages.read_text(encoding="utf-8"))
            self.assertEqual(messages[1], "打开 {0} 用户设置")
            self.assertIn("提供反馈", messages)
            self.assertIn("下载诊断信息", messages)
            self.assertIn("打开文件夹...", messages)
            self.assertIn("克隆仓库", messages)
            self.assertIn("工作区列表", messages)
            self.assertIn("显示更多...", messages)
            self.assertIn("Google 扩展", messages)
            self.assertIn("下载", messages)
            self.assertIn("选择您的主题", messages)
            self.assertIn("复制路径", messages)
            self.assertIn("正在运行测试...", messages)
            self.assertIn("点击展开", messages)
            self.assertIn("全部折叠", messages)
            self.assertIn("全部展开", messages)
            self.assertIn("联系支持", messages)
            self.assertIn("标记为未读", messages)
            self.assertIn("标记为已读", messages)
            self.assertIn("正在运行...", messages)
            self.assertEqual(
                json.loads((Path(str(nls_messages) + ".bak")).read_text(encoding="utf-8"))[1],
                "Open {0} User Settings",
            )

    def test_active_vscode_translation_is_merged_without_replacing_existing_contents(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            active_translation = base / "main.i18n.json"
            active_translation.write_text(
                json.dumps(
                    {
                        "contents": {
                            "existing/module": {"existingKey": "保留的基础翻译"},
                            patch_zh.SETTINGS_TRANSLATION_MODULE: {"existingSettingKey": "保留"},
                        }
                    }
                ),
                encoding="utf-8",
            )
            language_packs = base / "languagepacks.json"
            language_packs.write_text(
                json.dumps(
                    {"zh-cn": {"translations": {"vscode": str(active_translation)}}}
                ),
                encoding="utf-8",
            )

            original_language_packs = patch_zh.LANGUAGE_PACKS_JSON
            try:
                patch_zh.LANGUAGE_PACKS_JSON = str(language_packs)
                self.assertTrue(patch_zh.patch_active_vscode_translation())
            finally:
                patch_zh.LANGUAGE_PACKS_JSON = original_language_packs

            contents = json.loads(active_translation.read_text(encoding="utf-8"))["contents"]
            self.assertEqual(contents["existing/module"]["existingKey"], "保留的基础翻译")
            self.assertEqual(
                contents[patch_zh.SETTINGS_TRANSLATION_MODULE],
                {
                    "existingSettingKey": "保留",
                    "openAntigravitySettings": "打开 {0} 用户设置",
                },
            )

            backup = Path(str(active_translation) + patch_zh.ACTIVE_TRANSLATION_BACKUP_SUFFIX)
            self.assertEqual(
                json.loads(backup.read_text(encoding="utf-8"))["contents"],
                {
                    "existing/module": {"existingKey": "保留的基础翻译"},
                    patch_zh.SETTINGS_TRANSLATION_MODULE: {"existingSettingKey": "保留"},
                },
            )

    def test_package_does_not_replace_the_active_vscode_language_pack(self):
        package = json.loads(Path("package.json").read_text(encoding="utf-8"))
        translations = package["contributes"]["localizations"][0]["translations"]
        vscode = [entry for entry in translations if entry["id"] == "vscode"]
        self.assertEqual(vscode, [])

        git = [entry for entry in translations if entry["id"] == "vscode.git"]
        self.assertEqual(
            git,
            [{"id": "vscode.git", "path": "./translations/extensions/vscode.git.i18n.json"}],
        )


if __name__ == "__main__":
    unittest.main()
