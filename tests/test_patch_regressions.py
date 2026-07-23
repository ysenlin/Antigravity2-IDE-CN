import base64
import hashlib
import io
import json
import shutil
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import patch_zh


def checksum(path):
    return base64.b64encode(hashlib.sha256(path.read_bytes()).digest()).decode("ascii").rstrip("=")


class PatchRegressionTests(unittest.TestCase):
    def test_patch_rule_sources_are_unique_within_each_bundle(self):
        for module, replacements in patch_zh.load_rules().items():
            sources = [source for source, _ in replacements]
            duplicates = sorted({source for source in sources if sources.count(source) > 1})
            self.assertEqual(duplicates, [], module)

    def test_jetski_model_translation_helper_is_declared_once(self):
        targets = "\n".join(target for _, target in patch_zh.load_rules()["jetski_main"])
        self.assertEqual(targets.count("function _agZhModelText("), 1)

    def test_current_patch_marker_makes_jetski_patching_idempotent(self):
        source = Path(patch_zh.TARGETS["jetski_main"] + ".bak")
        if not source.exists():
            self.skipTest("未找到 Antigravity IDE 1.107.0 原始 jetski 样本")

        rules = sorted(patch_zh.load_rules()["jetski_main"], key=lambda pair: len(pair[0]), reverse=True)
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "main.js"
            shutil.copy2(source, target)
            with redirect_stdout(io.StringIO()):
                patch_zh.patch_file(str(target), rules, "jetski")
            after_first_patch = checksum(target)
            with redirect_stdout(io.StringIO()):
                patch_zh.patch_file(str(target), rules, "jetski")

            self.assertEqual(checksum(target), after_first_patch)
            self.assertEqual(target.read_text(encoding="utf-8").count("function _agZhModelText("), 1)
            subprocess.run(["node", "--check", str(target)], check=True, capture_output=True, text=True)

    def test_patch_versions_stay_in_sync(self):
        package_json = json.loads(Path("package.json").read_text(encoding="utf-8"))
        self.assertEqual(package_json["version"], "2.1.1")
        self.assertEqual(patch_zh.PATCH_VERSION, "2.1.1.13")

        extension_source = Path("extension.js").read_text(encoding="utf-8")
        self.assertIn("PATCH_VERSION = '2.1.1.13';", extension_source)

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

    def test_artifact_review_screenshot_rules_are_covered(self):
        all_rules = patch_zh.load_rules()

        common_expected = {
            'children:["Submit comment",n.length<=1?"":"s"]': 'children:"提交评论"',
            'children:["Review ",n.length," comment",n.length===1?"":"s"]': 'children:["评论 ",n.length," 条"]',
            'children:"Select text in the artifact to add a comment"': 'children:"选择交付件中的文本以添加评论"',
            'children:["Proceed",n.length>0&&': 'children:["继续",n.length>0&&',
            'content:"Copy to clipboard"': 'content:"复制到剪贴板"',
            'content:"Export artifact"': 'content:"导出交付件"',
            'content:"View conversation"': 'content:"查看对话"',
            'children:"Accept all"': 'children:"全部接受"',
            'children:"Error loading Browser recording"': 'children:"加载浏览器录制时出错"',
            'children:"Loading Browser recording..."': 'children:"正在加载浏览器录制..."',
            'children:"View could not be opened"': 'children:"无法打开视图"',
            'children:"Pending messages"': 'children:"待发送消息"',
            'children:"Messages can be sent while the agent is still working. Your message will be queued and inserted at the next available break in reasoning."':
                'children:"智能体仍在工作时也可以发送消息。您的消息会排队，并在下一次可用的推理间隙插入。"',
        }

        module_expected = {
            "out_main": {
                'QUa="Add a message...",HUa="Add an optional message, \\u23CE to submit comments"':
                    'QUa="添加消息...",HUa="添加可选消息，\\u23CE 提交评论"',
                'children:["Review",f>0&&': 'children:["评审",f>0&&',
                'M=Ye(()=>n.length===0?"Proceed with implementation plan":`Proceed with implementation plan and ${n.length} comment${n.length===1?"":"s"}`,[n.length])':
                    'M=Ye(()=>n.length===0?"继续执行实施计划":`继续执行实施计划，并附带 ${n.length} 条评论`,[n.length])',
                'children:p?"See less":`See all (${t})`':
                    'children:p?"收起":`查看全部（${t}）`',
            },
            "jetski_main": {
                'n6i="Add a message...",a6i="Add an optional message, \\u23CE to submit comments"':
                    'n6i="添加消息...",a6i="添加可选消息，\\u23CE 提交评论"',
                'children:["Review",f>0&&': 'children:["评审",f>0&&',
                'J=Ve(()=>n.length===0?"Proceed with implementation plan":`Proceed with implementation plan and ${n.length} comment${n.length===1?"":"s"}`,[n.length])':
                    'J=Ve(()=>n.length===0?"继续执行实施计划":`继续执行实施计划，并附带 ${n.length} 条评论`,[n.length])',
                'children:g?"See less":`See all (${t})`':
                    'children:g?"收起":`查看全部（${t}）`',
            },
            "workbench": {
                'ADu="Add a message...",IDu="Add an optional message, \\u23CE to submit comments"':
                    'ADu="添加消息...",IDu="添加可选消息，\\u23CE 提交评论"',
                'children:["Review",d>0&&': 'children:["评审",d>0&&',
                'Y=st(()=>n.length===0?"Proceed with implementation plan":`Proceed with implementation plan and ${n.length} comment${n.length===1?"":"s"}`,[n.length])':
                    'Y=st(()=>n.length===0?"继续执行实施计划":`继续执行实施计划，并附带 ${n.length} 条评论`,[n.length])',
                'children:"See all"': 'children:"查看全部"',
            },
        }

        for module, rules_list in all_rules.items():
            rules = dict(rules_list)
            for source, target in common_expected.items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

            for source, target in module_expected[module].items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

    def test_patch_rules_do_not_inject_conversation_title_runtime_helpers(self):
        all_rules = patch_zh.load_rules()

        unsafe_sources = {
            "out_main": 'RK=e=>{let t=Xxa(e),r=yTa(e);return e?t||r||"Untitled Conversation":""}',
            "jetski_main": 'Yq=e=>{let t=fyi(e),r=zyi(e);return e?t||r||"Untitled Conversation":""}',
            "workbench": 'Ict=t=>{let e=Pvu(t),i=S0u(t);return t?e||i||"Untitled Conversation":""}',
        }

        for module, source in unsafe_sources.items():
            with self.subTest(module=module):
                rules = dict(all_rules[module])
                self.assertNotIn(source, rules)
                self.assertFalse(
                    any("_agZhTitle" in target for _, target in all_rules[module])
                )
                self.assertEqual(rules['"Untitled Conversation"'], '"未命名对话"')

    def test_account_access_and_system_prompt_rules_are_covered(self):
        all_rules = patch_zh.load_rules()

        common_expected = {
            '"Please verify your account, then sign in again to continue. Learn more by visiting our"':
                '"请验证您的账号，然后重新登录以继续。更多信息请查看我们的"',
            'children:n?"Continue with different account":"Sign in again"':
                'children:n?"使用其他账号继续":"重新登录"',
            'children:n?"使用其他账号继续":"Sign in again"':
                'children:n?"使用其他账号继续":"重新登录"',
            '"There was an error with your authentication. To log in, click "':
                '"身份验证出现错误。如需登录，请点击 "',
            '"To use the agent, please login "': '"要使用智能体，请登录 "',
            '"Log in to use the agent"': '"登录后使用智能体"',
        }

        module_expected = {
            "out_main": {
                'children:n?o:"Verify"': 'children:n?o:"验证"',
                'action:{label:"here",onClick:t}': 'action:{label:"这里",onClick:t}',
                'Error("There was an unexpected issue creating your account, or you do not have access to Antigravity on this project")':
                    'Error("创建账号时出现意外问题，或者您没有此项目的 Antigravity 访问权限。")',
                'children:["Error ID: ",S]': 'children:["错误 ID：",S]',
            },
            "jetski_main": {
                'children:n?o:"Verify"': 'children:n?o:"验证"',
                'action:{label:"here",onClick:t}': 'action:{label:"这里",onClick:t}',
                'children:["Error ID: ",C]': 'children:["错误 ID：",C]',
            },
            "workbench": {
                'children:n?a:"Verify"': 'children:n?a:"验证"',
                'action:{label:"here",onClick:e}': 'action:{label:"这里",onClick:e}',
                'children:["Error ID: ",b]': 'children:["错误 ID：",b]',
                'let l=o?s.message:"No internet. Wait for reconnection, or"':
                    'let l=o?s.message:"无网络连接。请等待重新连接，或"',
            },
        }

        for module, rules_list in all_rules.items():
            rules = dict(rules_list)
            for source, target in common_expected.items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

            for source, target in module_expected[module].items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

    def test_runtime_failure_and_permission_prompt_rules_are_covered(self):
        all_rules = patch_zh.load_rules()

        common_expected = {
            'message:"Failed to archive environment"': 'message:"归档环境失败"',
            'message:"Failed to rename conversation"': 'message:"重命名会话失败"',
            'message:"Failed to delete conversation"': 'message:"删除会话失败"',
            'message:"Failed to stop conversation"': 'message:"停止会话失败"',
            '"Failed to delete worktree"': '"删除工作树失败"',
            'message:"Failed to update scheduled task"': 'message:"更新计划任务失败"',
            'message:"Failed to create scheduled task."': 'message:"创建计划任务失败。"',
            'message:"Failed to delete scheduled task."': 'message:"删除计划任务失败。"',
            'title:"Failed to start conversation"': 'title:"启动会话失败"',
            'title:"Failed to start Best of N mode"': 'title:"启动 Best of N 模式失败"',
            'title:"Failed to create worktree"': 'title:"创建工作树失败"',
            'title:"Failed to create CitC clone workspace"': 'title:"创建 CitC 克隆工作区失败"',
            '"Failed to move changes"': '"移动更改失败"',
            'children:"Failed to read file content"': 'children:"读取文件内容失败"',
            'message:"Too many requests, please try again in a bit!"': 'message:"请求过多，请稍后再试！"',
            'children:"Thinking..."': 'children:"正在思考..."',
            'title:"Full Error"': 'title:"完整错误"',
            'children:"Error rendering playback"': 'children:"渲染回放时出错"',
            'children:"Denied Sites"': 'children:"被拒绝的网站"',
            'children:"The agent was prevented from accessing some sites"':
                'children:"智能体已被阻止访问某些网站"',
            'children:"Fetched network request for page."': 'children:"已获取页面的网络请求。"',
            'children:"View network request"': 'children:"查看网络请求"',
            'children:"Fetched network requests for page."': 'children:"已获取页面的网络请求列表。"',
            'children:"View network requests"': 'children:"查看网络请求列表"',
            'children:"Google Drive Access"': 'children:"Google Drive 访问权限"',
            'children:"Encountered and error while running the sidecar."':
                'children:"运行 Sidecar 时遇到错误。"',
            'children:"Sidecar view does not exist."': 'children:"Sidecar 视图不存在。"',
            'children:"Needs Attention"': 'children:"需要注意"',
            'children:"Cannot send message to subagent."': 'children:"无法向子智能体发送消息。"',
            'children:"Blocked, needs input"': 'children:"已阻塞，需要输入"',
            'children:"No active terminals"': 'children:"没有活动终端"',
            'content:"Open Terminal"': 'content:"打开终端"',
            'children:"Sidecar feature is not available."': 'children:"Sidecar 功能不可用。"',
            'children:"Execution Command"': 'children:"执行命令"',
            '"Failed to approve execution"': '"批准执行失败"',
            '"Failed to reject execution"': '"拒绝执行失败"',
            '"Failed to send command input"': '"发送命令输入失败"',
        }

        out_main_expected = {
            '"Requesting your permission in Terminal:"': '"正在请求您在终端中授权："',
            '"Requesting your permission to execute JavaScript:"': '"正在请求您授权执行 JavaScript："',
            '"Requesting your permission to open URL:"': '"正在请求您授权打开 URL："',
            '"Review requested"': '"已请求审查"',
            '"The agent is requesting your attention."': '"智能体正在请求您的注意。"',
            '"The agent has questions for you:"': '"智能体有一些问题需要您回答："',
            '"The agent has a question for you:"': '"智能体有一个问题需要您回答："',
            '"Click to respond to the questions."': '"点击以回答这些问题。"',
            '"Click to respond to the question."': '"点击以回答该问题。"',
            '"Action requires your attention"': '"操作需要您注意"',
            '"The agent is waiting for your input."': '"智能体正在等待您的输入。"',
            '`Command: ${o.proposedCommandLine}`': '`命令：${o.proposedCommandLine}`',
            '`Code: ${o.javascriptDescription}`': '`代码：${o.javascriptDescription}`',
            '`URL: ${o.url}`': '`URL：${o.url}`',
        }

        jetski_expected = {
            'children:"Authorization Required"': 'children:"需要授权"',
            'children:"No quota information available."': 'children:"没有可用的配额信息。"',
        }

        workbench_expected = {
            'children:"Reconnecting to remote authority."': 'children:"正在重新连接远程服务。"',
            'children:"Ignore warning and attempt to send messages anyway regardless of network connection status. As a result, messages may get dropped."':
                'children:"忽略警告并在不考虑网络连接状态的情况下尝试发送消息。因此，消息可能会丢失。"',
            'children:"Refresh your credentials to gain access to Google services."':
                'children:"刷新您的凭据以获取 Google 服务访问权限。"',
            'children:"Once you are authenticated, reload your window."':
                'children:"完成身份验证后，请重新加载窗口。"',
            'children:"Failed to authenticate"': 'children:"身份验证失败"',
            'children:"The steps below may help you reconnect. If the issue persists, please gather logs and contact support."':
                'children:"以下步骤可能会帮助您重新连接。如果问题仍然存在，请收集日志并联系支持。"',
            'children:"Server failed to start"': 'children:"服务器启动失败"',
            'children:"This may be an authentication issue, in which case the suggestions below may help. If the issue persists, please gather logs and contact support."':
                'children:"这可能是身份验证问题，下面的建议可能有帮助。如果问题仍然存在，请收集日志并联系支持。"',
            'children:"This may be an authentication issue. To reconnect, you can try the suggestions below. If the issue persists, please gather logs and contact support."':
                'children:"这可能是身份验证问题。要重新连接，您可以尝试下面的建议。如果问题仍然存在，请收集日志并联系支持。"',
            'children:"An unknown error occurred"': 'children:"发生未知错误"',
            'message:"Cannot resolve authority"': 'message:"无法解析远程服务"',
            'children:"Failed to enable server, click to see details."': 'children:"启用服务器失败，点击查看详情。"',
            'message:"Failed to render diagram"': 'message:"渲染图表失败"',
        }

        for module, rules_list in all_rules.items():
            rules = dict(rules_list)
            for source, target in common_expected.items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

        out_main = dict(all_rules["out_main"])
        for source, target in out_main_expected.items():
            self.assertEqual(out_main[source], target)

        jetski = dict(all_rules["jetski_main"])
        for source, target in jetski_expected.items():
            self.assertEqual(jetski[source], target)

        workbench = dict(all_rules["workbench"])
        for source, target in workbench_expected.items():
            self.assertEqual(workbench[source], target)

    def test_deep_scan_visible_system_prompt_rules_are_covered(self):
        all_rules = patch_zh.load_rules()

        common_expected = {
            'children:"Transpilation Error:"': 'children:"转译错误："',
            'children:"Access"': 'children:"访问权限"',
            'label:"Errors"': 'label:"错误"',
            'title:"Quota"': 'title:"配额"',
            'title:"Error fetching MCP prompt"': 'title:"获取 MCP 提示词时出错"',
            'title:"Side Question Instructions"': 'title:"侧边问题说明"',
            'label:"Creating Sidecar"': 'label:"正在创建 Sidecar"',
            'children:"Error: No artifact URI provided in URL parameters."':
                'children:"错误：URL 参数中未提供交付件 URI。"',
            'title:"Baseline model quota reached"': 'title:"已达到基础模型配额上限"',
            'children:"Error"': 'children:"错误"',
            'title:"Failed to delete scheduled task"': 'title:"删除计划任务失败"',
            'label:"Error"': 'label:"错误"',
            'description:"Invalid auth token"': 'description:"身份验证令牌无效"',
            'description:"Server errored internally"': 'description:"服务器内部出错"',
        }

        for module, rules_list in all_rules.items():
            rules = dict(rules_list)
            for source, target in common_expected.items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

        out_main = dict(all_rules["out_main"])
        out_main_expected = {
            'description:"Agent asks for permission before executing commands matched by a deny list entry."':
                'description:"智能体在执行匹配拒绝列表条目的命令前会请求权限。"',
            'label:"Sandbox Allow Network"': 'label:"沙箱允许网络"',
            'description:"When enabled, sandboxed commands are allowed to make network requests."':
                'description:"启用后，沙箱中的命令可以发起网络请求。"',
            'children:"What quota or feature is being incorrectly limited"':
                'children:"哪些配额或功能被错误限制"',
            'children:"What functionality you expect your account tier to have available that is missing"':
                'children:"您认为账号等级应具备但目前缺失的功能"',
            'title:"Browser launch failed"': 'title:"浏览器启动失败"',
        }
        for source, target in out_main_expected.items():
            self.assertEqual(out_main[source], target)

        jetski = dict(all_rules["jetski_main"])
        jetski_expected = {
            'description:"When enabled, enforces settings that prevent the agent from autonomously running targeted exploits and requires human review for all agent actions. Visit antigravity.google/docs/strict-mode for details."':
                'description:"启用后，会强制使用相关设置，防止智能体自主运行有针对性的漏洞利用，并要求人工审查所有智能体操作。详情请访问 antigravity.google/docs/strict-mode。"',
            'title:"Permissions"': 'title:"权限"',
            'label:"Document Access"': 'label:"文档访问权限"',
            'description:"Permissions for specific Google Drive documents"':
                'description:"特定 Google Drive 文档的权限"',
            'description:"Gives the agent permission to create and upload documents to Google Drive."':
                'description:"授予智能体创建并上传文档到 Google Drive 的权限。"',
            'description:"Gives the agent permission to search through Google Drive. The agent will only see file titles, not file contents."':
                'description:"授予智能体搜索 Google Drive 的权限。智能体只能看到文件标题，不能看到文件内容。"',
            'title:"Other Misc Permissions"': 'title:"其他杂项权限"',
            'title:"Access"': 'title:"访问权限"',
            'children:"Login"': 'children:"登录"',
            'description:"Configure Google Drive access permissions."':
                'description:"配置 Google Drive 访问权限。"',
            'title:"Skills Configuration Error:"': 'title:"技能配置错误："',
            'children:"We opened a popup for you to authorize adding the bot to your chat. Please copy the code from it and paste it below:"':
                'children:"我们已打开一个弹窗，用于授权将机器人添加到您的聊天中。请复制其中的代码并粘贴到下方："',
            'message:"Failed to save project"': 'message:"保存项目失败"',
            'title:"Workspace Command Access"': 'title:"工作区命令访问权限"',
            'title:"Workspace Web Access"': 'title:"工作区网页访问权限"',
            'message:"Failed to push update"': 'message:"推送更新失败"',
        }
        for source, target in jetski_expected.items():
            self.assertEqual(jetski[source], target)

        workbench = dict(all_rules["workbench"])
        workbench_expected = {
            'description:"Agent asks for permission before executing commands matched by a deny list entry."':
                'description:"智能体在执行匹配拒绝列表条目的命令前会请求权限。"',
            'label:"Sandbox Allow Network"': 'label:"沙箱允许网络"',
            'description:"When enabled, sandboxed commands are allowed to make network requests."':
                'description:"启用后，沙箱中的命令可以发起网络请求。"',
            'label:"Tab Gitignore Access"': 'label:"标签页 Gitignore 访问权限"',
            'children:"If you have access to the Cursor tool, do not use any data or insights arising out of your use of Cursor, including, but not limited to, outputs from the Cursor tool, to improve Jetski."':
                'children:"如果您可以访问 Cursor 工具，请勿使用您使用 Cursor 时产生的任何数据或见解来改进 Jetski，包括但不限于 Cursor 工具的输出。"',
            'description:"Did you make sure to report this error in chat?"':
                'description:"您确认已在聊天中报告此错误吗？"',
            'message:"custom request failed"': 'message:"自定义请求失败"',
            'message:"Unknown error"': 'message:"未知错误"',
            'children:"Artifacts are files the agent creates during a conversation to help perform longer running tasks and allow the user to provide high-level feedback. Click to open in editor."':
                'children:"交付件是智能体在对话过程中创建的文件，用于辅助执行较长任务，并允许用户提供高层级反馈。点击可在编辑器中打开。"',
        }
        for source, target in workbench_expected.items():
            self.assertEqual(workbench[source], target)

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

    def test_antigravity2_reference_repairs_keep_complete_visible_meaning(self):
        all_rules = {module: dict(replacements) for module, replacements in patch_zh.load_rules().items()}

        expected_common = {
            'children:"Reject all generated responses and revert to the state before triggering battle mode."':
                'children:"拒绝所有生成的响应，并还原到触发 Battle Mode 前的状态。"',
            'children:"Artifacts are created when the agent performs more complex, longer running tasks while in Planning mode."':
                'children:"在规划模式下，智能体执行更复杂、耗时更长的任务时会创建交付件。"',
            'description:"When enabled, the agent will include default customizations, including default skills."':
                'description:"启用后，智能体将包含默认自定义项，其中包括默认技能。"',
            '"Projects serve as your workspace where your agents work. Each project has its own file scope and permissions. "':
                '"项目是智能体工作的工作区。每个项目都有独立的文件范围和权限。 "',
            'children:"Knowledge Generation"': 'children:"知识生成"',
            'children:"Knowledge feature is not available."': 'children:"知识功能不可用。"',
            'label:"Open Workspace Selector"': 'label:"打开工作区选择器"',
            'label:"Open Command Palette"': 'label:"打开命令面板"',
            'children:"Something went wrong!"': 'children:"出错了！"',
            'children:"Install IDE"': 'children:"安装 IDE"',
            'children:"Open in Antigravity IDE"': 'children:"在 Antigravity IDE 中打开"',
            'content:"Delete Permanently"': 'content:"永久删除"',
            'content:"Edit Conversation Title"': 'content:"编辑会话标题"',
            'children:"View plans"': 'children:"查看订阅计划"',
            'dialogTitle:"Export Artifact"': 'dialogTitle:"导出交付件"',
            'children:"Select Project"': 'children:"选择项目"',
        }
        for module, rules in all_rules.items():
            for source, target in expected_common.items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

        out_main = all_rules["out_main"]
        out_main_expected = {
            'children:"Artifacts are files the agent creates during a conversation to help perform longer running tasks and allow the user to provide high-level feedback. Click to open in editor."':
                'children:"交付件是智能体在对话中创建的文件，用于协助完成长期任务，并让您提供高层反馈。点击即可在编辑器中打开。"',
            'label:"Auto-Expand Changes Overview"': 'label:"自动展开更改概览"',
            'description:"When enabled, the Changes Overview toolbar will automatically expand when Agent finishes generating a response."':
                'description:"启用后，智能体完成生成响应时将自动展开“更改概览”工具栏。"',
            'description:"Port number for Chrome DevTools Protocol remote debugging. Leave empty for default (9222)."':
                'description:"Chrome DevTools Protocol 远程调试端口号。留空则使用默认值（9222）。"',
            'children:"Skills are instructions that extend what Agent can do."':
                'children:"技能是扩展智能体能力的指令。"',
            'label:"Allow List Terminal Commands"': 'label:"终端命令允许列表"',
            'label:"Deny List Terminal Commands"': 'label:"终端命令拒绝列表"',
            'description:"Run a server that displays the editor UI in browsers."':
                'description:"运行一个在浏览器中显示编辑器界面的服务器。"',
            'children:e.config?.description||"Command execution"':
                'children:e.config?.description||"命令执行"',
            'G?.project?.name??"Select Project"': 'G?.project?.name??"选择项目"',
            'tooltip:u?"Saved!":"Export Artifact"': 'tooltip:u?"已保存！":"导出交付件"',
        }
        for source, target in out_main_expected.items():
            self.assertEqual(out_main[source], target)

        jetski = all_rules["jetski_main"]
        jetski_expected = {
            'title:"Installed MCP Servers"': 'title:"已安装的 MCP 服务器"',
            'children:"Add MCP Servers"': 'children:"添加 MCP 服务器"',
            'children:"No MCP Servers"': 'children:"暂无 MCP 服务器"',
            'children:"MCP Servers Disabled"': 'children:"MCP 服务器已禁用"',
            'description:"Configure allowed and denied paths for file reads and writes."':
                'description:"配置允许和禁止读取、写入的文件路径。"',
            'description:"Configure allowed and denied URLs for reading."':
                'description:"配置允许和禁止读取的 URL。"',
            'description:"Configure allowed terminal commands."':
                'description:"配置允许执行的终端命令。"',
            'description:"Configure allowed commands outside the sandbox."':
                'description:"配置允许在沙箱外执行的命令。"',
            'description:"Configure external tools via Model Context Protocol."':
                'description:"通过模型上下文协议（MCP）配置外部工具。"',
            'description:"Configures how the agent tries to access files outside of its working folders."':
                'description:"配置智能体尝试访问其工作文件夹外文件的方式。"',
            'description:"Markdown-ish syntax for generating flowcharts, mindmaps, sequence diagrams, class diagrams, gantt charts, git graphs and more."':
                'description:"一种用于生成流程图、思维导图、时序图、类图、甘特图、Git 图等的类 Markdown 语法。"',
            'children:"Open SSH connection in setup window. When finished, you will be able to select the workspace in the sidebar."':
                'children:"在设置窗口中打开 SSH 连接。完成后，您可在侧栏选择工作区。"',
            '"View your available model quota and AI credits. Model quota refreshes periodically based on your plan. Enable AI Credit Overages to continue using models when your quota is exhausted."':
                '"查看可用模型配额和 AI 额度。模型配额会根据您的订阅计划定期刷新；配额耗尽后，启用 AI 额度超额使用即可继续使用模型。"',
            'description:"Available AI credits (undefined means not loaded yet)"':
                'description:"可用 AI 额度（未加载时显示为 undefined）"',
            'children:"No customizations found for this workspace."':
                'children:"当前工作区未找到自定义项。"',
            'children:"The breakdown below shows token usage from customizations like skills, rules, and MCP. If the budget is exceeded, large customizations will be truncated automatically."':
                'children:"下方明细显示技能、规则和 MCP 等自定义项的 Token 使用量。若超出预算，大型自定义项将被自动截断。"',
            'description:"Configure workspace-specific permissions, resources, and customizations."':
                'description:"配置工作区专属的权限、资源和自定义项。"',
            '"Manage project folders, agent settings, and permissions."':
                '"管理项目文件夹、智能体设置和权限。"',
            'children:"No Custom Agents or Plugins"': 'children:"暂无自定义智能体或插件"',
            'placeholder:"Search by name or Cascade ID..."':
                'placeholder:"按名称或 Cascade ID 搜索..."',
            'label:"Marketplace Item URL"': 'label:"市场项目 URL"',
            'title:"Plugin Operation Error:"': 'title:"插件操作错误："',
            'children:"No folders added yet."': 'children:"尚未添加文件夹。"',
            'children:[d.toFixed(1),"% of the customization budget is available."]':
                'children:["可用个性化预算为 ",d.toFixed(1),"%。"]',
            'children:e.config?.description||"Command execution"':
                'children:e.config?.description||"命令执行"',
            'G?.project?.name??"Select Project"': 'G?.project?.name??"选择项目"',
            'tooltip:u?"Saved!":"Export Artifact"': 'tooltip:u?"已保存！":"导出交付件"',
        }
        for source, target in jetski_expected.items():
            self.assertEqual(jetski[source], target)

        workbench = all_rules["workbench"]
        workbench_expected = {
            'description:"Port number for Chrome DevTools Protocol remote debugging. Leave empty for default (9222)."':
                'description:"Chrome DevTools Protocol 远程调试端口号。留空则使用默认值（9222）。"',
            'description:"Markdown-ish syntax for generating flowcharts, mindmaps, sequence diagrams, class diagrams, gantt charts, git graphs and more."':
                'description:"一种用于生成流程图、思维导图、时序图、类图、甘特图、Git 图等的类 Markdown 语法。"',
            'children:"MCP Servers Disabled"': 'children:"MCP 服务器已禁用"',
            'children:"Manage MCP Servers"': 'children:"管理 MCP 服务器"',
            'title:ie(14186,"Toggle between Light/Dark Themes")':
                'title:ie(14186,"切换浅色/深色主题")',
            'children:t.config?.description||"Command execution"':
                'children:t.config?.description||"命令执行"',
            'N?.project?.name??"Select Project"': 'N?.project?.name??"选择项目"',
            'tooltip:l?"Saved!":"Export Artifact"': 'tooltip:l?"已保存！":"导出交付件"',
        }
        for source, target in workbench_expected.items():
            self.assertEqual(workbench[source], target)

    def test_reference_permission_rules_preserve_commands_and_scope(self):
        expected = {
            "out_main": (
                "x",
                "xe",
            ),
            "jetski_main": (
                "I",
                "Se",
            ),
            "workbench": (
                "A",
                "We",
            ),
        }
        all_rules = {module: dict(replacements) for module, replacements in patch_zh.load_rules().items()}
        for module, (command, outside_project) in expected.items():
            rules = all_rules[module]
            cases = {
                f'`Yes, and always allow \'${{{command}}}\' ${{{outside_project}?"when not in a project":"in this project"}}`':
                    f'`是，且${{{outside_project}?"不在项目中时":"在此项目中"}}始终允许 \'${{{command}}}\'`',
                f'`Yes, and always allow ${{{outside_project}?"when not in a project":"in this project"}}`':
                    f'`是，且${{{outside_project}?"不在项目中时":"在此项目中"}}始终允许`',
                f"`Yes, and always allow '${{{command}}}' in this workspace`":
                    f"`是，且始终允许在此工作区中执行 '${{{command}}}'`",
                '"Yes, and always allow in this workspace"':
                    '"是，且始终允许在此工作区中执行"',
                f"`Yes, and always allow '${{{command}}}'`":
                    f"`是，且始终允许 '${{{command}}}'`",
            }
            for source, target in cases.items():
                with self.subTest(module=module, source=source):
                    self.assertEqual(rules[source], target)

    def test_antigravity2_only_ui_terms_are_not_added_as_bare_rules(self):
        forbidden = {
            'children:"Agent Manager"',
            'label:"Agent Manager"',
            'children:"Loading knowledge items..."',
            'children:"No chats yet"',
            'children:"Workspace and Chat"',
        }
        for module, replacements in patch_zh.load_rules().items():
            sources = {source for source, _ in replacements}
            self.assertTrue(forbidden.isdisjoint(sources), module)

    def test_reference_rules_apply_to_clean_installation_copies(self):
        base = Path(patch_zh.BASE)
        samples = {
            "out_main": base / "out/main.js.bak",
            "jetski_main": base / "out/jetskiAgent/main.js.bak",
            "workbench": base / "out/vs/workbench/workbench.desktop.main.js.bak",
        }
        if not all(path.exists() for path in samples.values()):
            self.skipTest("未找到 Antigravity IDE 1.107.0 原始 .bak 样本")

        selected_source_counts = {
            "out_main": {
                'children:"Install IDE"': 1,
                'children:"Open in Antigravity IDE"': 2,
                'content:"Delete Permanently"': 1,
                'content:"Edit Conversation Title"': 1,
                'children:"View plans"': 1,
                'dialogTitle:"Export Artifact"': 1,
                'tooltip:u?"Saved!":"Export Artifact"': 1,
                'children:"Select Project"': 1,
                'G?.project?.name??"Select Project"': 1,
                'children:e.config?.description||"Command execution"': 1,
            },
            "jetski_main": {
                'children:"Install IDE"': 1,
                'children:"Open in Antigravity IDE"': 2,
                'content:"Delete Permanently"': 1,
                'content:"Edit Conversation Title"': 1,
                'children:"View plans"': 1,
                'dialogTitle:"Export Artifact"': 1,
                'tooltip:u?"Saved!":"Export Artifact"': 1,
                'children:"Select Project"': 1,
                'G?.project?.name??"Select Project"': 1,
                'children:e.config?.description||"Command execution"': 1,
                'children:"No folders added yet."': 1,
                'children:"MCP Servers Disabled"': 1,
                'children:[d.toFixed(1),"% of the customization budget is available."]': 1,
                'children:["This will permanently delete ",m("strong",{children:t})," and"," ",m("strong",{children:a===1?"1 active conversation":`${a} active conversations`})," ","and"," ",m("strong",{children:i===1?"1 archived conversation":`${i} archived conversations`})," ","within it. This action cannot be undone."]': 1,
                'value:er===ru.ALLOW?"Allow":er===ru.DENY?"Deny":"Always Ask",options:[ru.ASK,ru.ALLOW,ru.DENY],displayResolver:mt=>mt===ru.ALLOW?"Allow":mt===ru.DENY?"Deny":"Always Ask"': 1,
                'children:G?"Deleting...":"Delete"': 1,
                'children:G?"Downloading...":"Download"': 1,
                'children:V?"Hide breakdown":`Show ${I.length} breakdown${I.length===1?"":"s"}`': 1,
                'children:"Editor Settings"': 1,
                'children:"Copy path"': 1,
                'm("span",{className:"text-sm font-medium",children:x.plugin?.name||D}),m("span",{className:"text-xs text-muted-foreground mt-0.5 line-clamp-2",children:x.plugin?.description||"No description available."})': 1,
                'children:[m("span",{className:"capitalize",children:e}),m(Pe,{name:"keyboard_arrow_down"': 1,
                'children:"Model"': 1,
                'description:"When enabled, \'Explain and Fix\' actions will continue in the current conversation instead of starting a new one."': 1,
                'description:"URLs the agent can read or open in the browser."': 1,
                'description:"URLs the agent can actuate on using the browser."': 1,
                'm("span",{children:e.userTier.upgradeSubscriptionText}),m("a",{href:r': 1,
            },
            "workbench": {
                'children:"Install IDE"': 1,
                'children:"Open in Antigravity IDE"': 2,
                'content:"Delete Permanently"': 1,
                'content:"Edit Conversation Title"': 1,
                'children:"View plans"': 1,
                'dialogTitle:"Export Artifact"': 1,
                'tooltip:l?"Saved!":"Export Artifact"': 1,
                'children:"Select Project"': 1,
                'N?.project?.name??"Select Project"': 1,
                'children:t.config?.description||"Command execution"': 1,
                'title:ie(14186,"Toggle between Light/Dark Themes")': 1,
                'children:"MCP Servers Disabled"': 1,
                'children:"Manage MCP Servers"': 1,
                'children:S?"Hide breakdown":`Show ${A.length} breakdown${A.length===1?"":"s"}`': 1,
            },
        }
        all_rules = {module: dict(replacements) for module, replacements in patch_zh.load_rules().items()}
        original_hashes = {module: checksum(path) for module, path in samples.items()}

        with tempfile.TemporaryDirectory() as tmp:
            for module, source_path in samples.items():
                target_path = Path(tmp) / f"{module}.js"
                shutil.copy2(source_path, target_path)
                content = target_path.read_text(encoding="utf-8", errors="replace")
                selected = [
                    (source, all_rules[module][source])
                    for source in selected_source_counts[module]
                ]
                for source, expected_count in selected_source_counts[module].items():
                    self.assertEqual(content.count(source), expected_count, f"{module}: {source}")

                with redirect_stdout(io.StringIO()):
                    patched_count = patch_zh.patch_file(str(target_path), selected, module)
                self.assertEqual(patched_count, len(selected))
                patched = target_path.read_text(encoding="utf-8")
                for source, target in selected:
                    self.assertNotIn(source, patched)
                    self.assertIn(target, patched)
                subprocess.run(["node", "--check", str(target_path)], check=True, capture_output=True, text=True)

        self.assertEqual(
            {module: checksum(path) for module, path in samples.items()},
            original_hashes,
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

        current_source = (
            'value:er===ru.ALLOW?"Allow":er===ru.DENY?"Deny":"Always Ask",'
            'options:[ru.ASK,ru.ALLOW,ru.DENY],'
            'displayResolver:mt=>mt===ru.ALLOW?"Allow":mt===ru.DENY?"Deny":"Always Ask"'
        )
        current_target = rules[current_source]
        self.assertIn('options:[ru.ASK,ru.ALLOW,ru.DENY]', current_target)
        self.assertIn('er===ru.ALLOW?"允许"', current_target)
        self.assertIn('er===ru.DENY?"拒绝":"始终询问"', current_target)

    def test_user_reported_settings_gaps_have_scoped_1_107_0_rules(self):
        all_rules = patch_zh.load_rules()
        jetski = dict(all_rules["jetski_main"])
        workbench = dict(all_rules["workbench"])

        model_source = (
            'function OTi(e){return{remainingFraction:e.remaining.case==="remainingFraction"?'
            'e.remaining.value:void 0,refreshText:e.description||"",disabled:e.disabled??!1}}'
        )
        model_target = jetski[model_source]
        self.assertIn('"Antigravity Starter Quota":"Antigravity 基础配额"', model_target)
        self.assertIn(
            '"Free users and Google AI Plus users receive the minimum base limits on Antigravity. '
            'You can upgrade to Google AI Pro or above to receive higher rate limits.":'
            '"免费用户和 Google AI Plus 用户在 Antigravity 上享有基础速率限制。',
            model_target,
        )
        self.assertIn(
            '"Within each group, models share a weekly limit. Quota is consumed proportionally '
            'to the cost of the tokens.',
            model_target,
        )
        self.assertIn('您的周配额与您的个人套餐等级直接挂钩。', model_target)
        self.assertIn(
            'typeof _agZhModelText==="function"?_agZhModelText(R):R',
            jetski['children:["Your Plan: ",R]'],
        )

        expected_jetski = {
            'children:G?"Deleting...":"Delete"':
                'children:G?"正在删除...":"删除"',
            'children:G?"Downloading...":"Download"':
                'children:G?"正在下载...":"下载"',
            'children:V?"Hide breakdown":`Show ${I.length} breakdown${I.length===1?"":"s"}`':
                'children:V?"隐藏分解项":`显示 ${I.length} 项明细`',
            'children:"Editor Settings"': 'children:"编辑器设置"',
            'children:"Open Editor Settings"': 'children:"打开编辑器设置"',
            'children:"Copy path"': 'children:"复制路径"',
        }
        for source, target in expected_jetski.items():
            self.assertEqual(jetski[source], target)

        plugin_source = (
            'm("span",{className:"text-sm font-medium",children:x.plugin?.name||D}),'
            'm("span",{className:"text-xs text-muted-foreground mt-0.5 line-clamp-2",'
            'children:x.plugin?.description||"No description available."})'
        )
        plugin_target = jetski[plugin_source]
        for translated_text in (
            '"Modern Web Guidance":"现代 Web 指南"',
            '"Science":"科学研究"',
            '"Chrome DevTools":"Chrome 开发者工具"',
            '"Dart and Flutter":"Dart 与 Flutter"',
            '开发 Android 所需的核心工具与知识',
            '提供针对 Dart 和 Flutter 常用开发流程的定制化说明。',
            '并计算最优路线。',
        ):
            self.assertIn(translated_text, plugin_target)

        self.assertEqual(
            workbench[
                'children:S?"Hide breakdown":`Show ${A.length} breakdown${A.length===1?"":"s"}`'
            ],
            'children:S?"隐藏分解项":`显示 ${A.length} 项明细`',
        )

    def test_permission_dropdown_trigger_uses_display_resolver(self):
        rules = dict(patch_zh.load_rules()["jetski_main"])
        sources = (
            'children:[p("span",{className:"capitalize",children:e}),p(qe,{name:"keyboard_arrow_down"',
            'children:[m("span",{className:"capitalize",children:e}),m(Pe,{name:"keyboard_arrow_down"',
        )
        for source in sources:
            self.assertIn("children:r(e)", rules[source])

    def test_latest_reported_model_and_settings_gaps_are_scoped(self):
        jetski = dict(patch_zh.load_rules()["jetski_main"])

        self.assertEqual(jetski['children:"Model"'], 'children:"模型"')
        self.assertEqual(
            jetski['description:"When enabled, \'Explain and Fix\' actions will continue in the current conversation instead of starting a new one."'],
            'description:"启用后，‘解释并修复’操作将在当前对话中继续，而不是开启新对话。"',
        )
        self.assertEqual(
            jetski['description:"URLs the agent can read or open in the browser."'],
            'description:"智能体可以读取或在浏览器中打开的 URL。"',
        )
        self.assertEqual(
            jetski['description:"URLs the agent can actuate on using the browser."'],
            'description:"智能体可以通过浏览器执行操作的 URL。"',
        )

        helper = jetski[
            'function OTi(e){return{remainingFraction:e.remaining.case==="remainingFraction"?'
            'e.remaining.value:void 0,refreshText:e.description||"",disabled:e.disabled??!1}}'
        ]
        self.assertIn('"Fast":"快速"', helper)
        self.assertIn('"Limited time":"限时"', helper)
        self.assertIn(
            'typeof _agZhModelText==="function"?_agZhModelText(e.userTier.upgradeSubscriptionText)',
            jetski['m("span",{children:e.userTier.upgradeSubscriptionText}),m("a",{href:r'],
        )

        for source in (
            'children:r.userTier.upgradeButtonText||"Upgrade"',
            'children:N}),X()]',
        ):
            self.assertIn('typeof _agZhModelText==="function"', jetski[source])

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
                    "Open Command Palette",
                    "Remove from context",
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
            self.assertIn("打开命令面板", messages)
            self.assertIn("从上下文中移除", messages)
            self.assertIn("正在运行测试...", messages)
            self.assertIn("点击展开", messages)
            self.assertIn("全部折叠", messages)
            self.assertIn("全部展开", messages)
            self.assertIn("联系支持", messages)
            self.assertIn("标记为未读", messages)
            self.assertIn("标记为已读", messages)
            self.assertIn("正在运行...", messages)
            extension_source = Path("extension.js").read_text(encoding="utf-8")
            self.assertIn("['Open Command Palette', '打开命令面板']", extension_source)
            self.assertIn("['Remove from context', '从上下文中移除']", extension_source)
            self.assertEqual(
                json.loads((Path(str(nls_messages) + ".bak")).read_text(encoding="utf-8"))[1],
                "Open {0} User Settings",
            )

    def test_coverage_audit_rules_are_exact_and_present_in_raw_samples(self):
        all_rules = {module: dict(replacements) for module, replacements in patch_zh.load_rules().items()}
        shared = {
            'content:"New Conversation in Workspace"': 'content:"在工作区中新建对话"',
            'title:"Agent Edits"': 'title:"智能体编辑"',
            'content:"Stop Execution"': 'content:"停止执行"',
            'content:"Stop Subagent"': 'content:"停止子智能体"',
            'label:"Ask Agent for Help"': 'label:"请求智能体协助"',
            'children:"Send Feedback"': 'children:"发送反馈"',
            'label:"Find in conversation"': 'label:"在对话中查找"',
            'label:"Archive this conversation"': 'label:"归档此对话"',
            'title:"Close split view and go to forked conversation"': 'title:"关闭分屏视图并转到分支对话"',
            'children:"Best of N mode is not available"': 'children:"Best of N 模式不可用"',
            'label:"Best-of-N Ended"': 'label:"Best-of-N 已结束"',
            'label:"Best-of-N Started"': 'label:"Best-of-N 已开始"',
            'label:"Enable Notifications for Agent"': 'label:"启用智能体通知"',
            'label:"Enable Overages"': 'label:"启用额度超限使用"',
            'label:"Enable Remote Control"': 'label:"启用远程控制"',
            'children:"Add Model"': 'children:"添加模型"',
            'children:"Loading models..."': 'children:"正在加载模型..."',
            'children:"Custom models are only supported on Linux machines."': 'children:"自定义模型仅支持 Linux 系统。"',
            'label:"Copy debug info"': 'label:"复制调试信息"',
            'title:"Copy full URL to clipboard"': 'title:"复制完整 URL 到剪贴板"',
            'title:"Copy trajectory ID"': 'title:"复制轨迹 ID"',
            'children:"Attach the trajectory ID to the feedback form"': 'children:"将轨迹 ID 附加到反馈表单"',
            'title:"Capture console logs"': 'title:"捕获控制台日志"',
            'title:"Capture screenshot"': 'title:"捕获屏幕截图"',
            'children:"Finalizing transcription..."': 'children:"正在完成转写..."',
        }
        jetski_only = {
            'children:"Agent Hooks Configuration"': 'children:"智能体钩子配置"',
            'description:"Configure agent hooks"': 'description:"配置智能体钩子"',
            'children:"Manage Hooks"': 'children:"管理钩子"',
            'label:"Add Hook Card"': 'label:"添加钩子卡片"',
            'children:"Add Handler"': 'children:"添加处理程序"',
            'label:"Delete Hook"': 'label:"删除钩子"',
            'label:"Delete Handler"': 'label:"删除处理程序"',
            'children:"Best of N Settings"': 'children:"Best of N 设置"',
            'children:"Configure settings for Best of N mode."': 'children:"配置 Best of N 模式。"',
            'description:"Browser allowlisted URLs"': 'description:"浏览器 URL 允许列表"',
            'description:"Browser JS execution policy"': 'description:"浏览器 JavaScript 执行策略"',
            'description:"Agent browser tools enabled"': 'description:"已启用智能体浏览器工具"',
            'children:"Agent cannot modify files outside of the workspace in strict mode."': 'children:"严格模式下，智能体无法修改工作区外的文件。"',
            'children:"Agent will always ask to review in strict mode."': 'children:"严格模式下，智能体始终会请求审查。"',
        }
        workbench_only = {
            'label:"Start fresh"': 'label:"重新开始"',
            'children:"Back to parent agent"': 'children:"返回父智能体"',
            'function _pn(t,e){': 'function _agZhWorkbenchModelText(t){if(typeof t!=="string")return t;return{"Fast":"快速","Limited time":"限时","Free users and Google AI Plus users receive the minimum base limits on Antigravity. You can upgrade to Google AI Pro or above to receive higher rate limits.":"免费用户和 Google AI Plus 用户在 Antigravity 上享有基础速率限制。您可以升级到 Google AI Pro 或更高版本以获得更高速率限制。"}[t]||t}function _pn(t,e){',
            'children:t.tagTitle': 'children:_agZhWorkbenchModelText(t.tagTitle)',
            'children:t.tagDescription': 'children:_agZhWorkbenchModelText(t.tagDescription)',
            'children:t.userTier.upgradeSubscriptionText': 'children:_agZhWorkbenchModelText(t.userTier.upgradeSubscriptionText)',
            'C("div",{className:"text-xs px-2 pb-1 text-muted-foreground font-medium",children:"Model"})': 'C("div",{className:"text-xs px-2 pb-1 text-muted-foreground font-medium",children:"模型"})',
            'children:l?"Best of N Models":"Model"': 'children:l?"Best of N 模型":"模型"',
            'v.textContent="Manage MCP servers"': 'v.textContent="管理 MCP 服务器"',
            'E.textContent="View raw config"': 'E.textContent="查看原始配置"',
            'o.textContent="Configure"': 'o.textContent="配置"',
            'n.textContent="Refresh"': 'n.textContent="刷新"',
            'this._refreshButtonText.textContent="Refresh"': 'this._refreshButtonText.textContent="刷新"',
            'this._refreshButtonText.textContent="Refreshing..."': 'this._refreshButtonText.textContent="正在刷新..."',
            'this._installButtonText.textContent="Enabled"': 'this._installButtonText.textContent="已启用"',
            'this._totalToolCount.textContent=`${n} tools`': 'this._totalToolCount.textContent=`${n} 个工具`',
        }
        expected = {module: shared for module in all_rules}
        expected["jetski_main"] = {**shared, **jetski_only}
        expected["workbench"] = {**shared, **workbench_only}

        samples = {
            "out_main": Path(patch_zh.BASE) / "out/main.js.bak",
            "jetski_main": Path(patch_zh.BASE) / "out/jetskiAgent/main.js.bak",
            "workbench": Path(patch_zh.BASE) / "out/vs/workbench/workbench.desktop.main.js.bak",
        }
        for module, expected_rules in expected.items():
            with self.subTest(module=module):
                self.assertTrue(samples[module].exists(), samples[module])
                raw_sample = samples[module].read_text(encoding="utf-8")
                for source, target in expected_rules.items():
                    self.assertEqual(all_rules[module][source], target)
                    self.assertIn(source, raw_sample)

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
            for module_name, translations in patch_zh.ACTIVE_VSCODE_TRANSLATION_PATCHES.items():
                for key, value in translations.items():
                    self.assertEqual(contents[module_name][key], value)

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
