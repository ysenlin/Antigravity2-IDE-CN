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
        self.assertEqual(patch_zh.PATCH_VERSION, package_json["version"] + ".2")

        extension_source = Path("extension.js").read_text(encoding="utf-8")
        self.assertIn('PATCH_VERSION = context.extension.packageJSON.version + ".2";', extension_source)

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

        self.assertEqual(len(matching), 1)
        module, old, new = matching[0]
        self.assertEqual(module, "jetski_main")
        self.assertIn('"Google Drive":"Google 云端硬盘"', new)
        self.assertIn('"Permissions":"操作权限"', new)
        self.assertIn('"Customizations":"个性化与技能"', new)
        self.assertIn('"Editor":"编辑器"', new)
        self.assertNotEqual(old, new)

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
            '"Open {0} User Settings"',
            {old for old, _ in rules["workbench"]},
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

    def test_nls_settings_entry_is_patched_as_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            nls_messages = Path(tmp) / "nls.messages.json"
            nls_messages.write_text(
                json.dumps(["before", "Open {0} User Settings", "after"]),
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


if __name__ == "__main__":
    unittest.main()
