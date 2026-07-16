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

    def test_dynamic_conversation_title_prefixes_are_translated(self):
        all_rules = patch_zh.load_rules()

        expected_sources = {
            "out_main": 'RK=e=>{let t=Xxa(e),r=yTa(e);return e?t||r||"Untitled Conversation":""}',
            "jetski_main": 'Yq=e=>{let t=fyi(e),r=zyi(e);return e?t||r||"Untitled Conversation":""}',
            "workbench": 'Ict=t=>{let e=Pvu(t),i=S0u(t);return t?e||i||"Untitled Conversation":""}',
        }

        for module, source in expected_sources.items():
            with self.subTest(module=module):
                target = dict(all_rules[module])[source]
                self.assertIn("_agZhTitle", target)
                self.assertIn('Implementing:"正在实现"', target)
                self.assertIn('Planning:"正在规划"', target)
                self.assertIn('Processing:"正在处理"', target)
                self.assertIn('Testing:"正在测试"', target)
                self.assertIn('Building:"正在构建"', target)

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
