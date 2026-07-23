#!/usr/bin/env python3
"""
Antigravity IDE 中文汉化补丁脚本
修改以下关键文件以汉化设置、快速浮窗和聊天面板：
  - out/main.js                        → Settings 面板主逻辑
  - out/jetskiAgent/main.js            → 快速状态栏浮窗
  - out/vs/workbench/workbench.desktop.main.js → 主界面 UI 与聊天逻辑

用法:
  python3 patch_zh.py          # 应用汉化
  python3 patch_zh.py --revert # 恢复原文件
"""

import shutil
import os
import sys
import json
import hashlib
import base64
import re

def get_app_base():
    if sys.platform == 'win32':
        candidates = [
            os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'Antigravity IDE', 'resources', 'app'),
            os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'Antigravity', 'resources', 'app'),
            os.path.join(os.environ.get('ProgramFiles', 'C:\\Program Files'), 'Antigravity IDE', 'resources', 'app'),
            os.path.join(os.environ.get('ProgramFiles', 'C:\\Program Files'), 'Antigravity', 'resources', 'app'),
            os.path.join(os.environ.get('ProgramFiles(x86)', 'C:\\Program Files (x86)'), 'Antigravity IDE', 'resources', 'app'),
        ]
    else:
        candidates = [
            '/Applications/Antigravity IDE.app/Contents/Resources/app',
            '/Applications/Antigravity.app/Contents/Resources/app',
            os.path.expanduser('~/Applications/Antigravity IDE.app/Contents/Resources/app'),
            os.path.expanduser('~/Applications/Antigravity.app/Contents/Resources/app'),
        ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return None

BASE = get_app_base()
if not BASE:
    print("❌ 未找到 Antigravity IDE 的安装目录，请确认是否已安装该 IDE。")
    sys.exit(1)

TARGETS = {
    'out_main': os.path.join(BASE, 'out', 'main.js'),
    'jetski_main': os.path.join(BASE, 'out', 'jetskiAgent', 'main.js'),
    'workbench': os.path.join(BASE, 'out', 'vs', 'workbench', 'workbench.desktop.main.js'),
}
PRODUCT_JSON = os.path.join(BASE, 'product.json')
NLS_MESSAGES = os.path.join(BASE, 'out', 'nls.messages.json')

def get_language_packs_json():
    if sys.platform == 'win32':
        return os.path.join(os.environ.get('APPDATA', ''), 'Antigravity IDE', 'languagepacks.json')
    else:
        return os.path.expanduser('~/Library/Application Support/Antigravity IDE/languagepacks.json')

LANGUAGE_PACKS_JSON = get_language_packs_json()
ACTIVE_TRANSLATION_BACKUP_SUFFIX = '.antigravity-zh.bak'
SETTINGS_TRANSLATION_MODULE = (
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/'
    'antigravitySettingsPage.contribution'
)
ACTIVE_VSCODE_TRANSLATION_PATCHES = {
    SETTINGS_TRANSLATION_MODULE: {
        'openAntigravitySettings': '打开 {0} 用户设置',
    },
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravityStatusBarSettingsPanel': {
        'openQuickSettingsPanel': '快速设置面板',
        'openQuickSettingsPanelDescription': '打开 {0} 快速设置面板。',
    },
    'vs/workbench/contrib/antigravityFeedback/browser/antigravityFeedback.contribution': {
        'openDocs': '文档',
        'reportIssue': '报告问题',
        'AntigravityChangelog': '更新日志',
    },
    'vs/workbench/contrib/antigravityBrowser/browser/browserToolbarAction': {
        'openBrowser': '打开浏览器（预览）',
    },
    'vs/workbench/contrib/antigravityCascade/browser/antigravityCascade.contribution': {
        'openAgent': '切换智能体',
    },
    'vs/workbench/browser/actions/quickAccessActions': {
        'quickOpenWithModes': '快速打开',
    },
    'vs/workbench/browser/parts/titlebar/titlebarPart': {
        'quickOpen': '快速打开',
    },
    'vs/workbench/browser/parts/globalCompositeBar': {
        'antigravity profile': '个人资料',
    },
}

PATCH_VERSION = '2.1.1.13'
PATCH_MARKER = f'/* zh-hans-patched-v{PATCH_VERSION} */'

def load_rules():
    """从本地 translations/patch_rules.json 加载翻译替换对"""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    rules_path = os.path.join(script_dir, 'translations', 'patch_rules.json')
    if not os.path.exists(rules_path):
        print(f"❌ 找不到汉化规则文件: {rules_path}")
        sys.exit(1)

    try:
        with open(rules_path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"❌ 加载汉化规则 JSON 失败: {e}")
        sys.exit(1)

def patch_file(filepath, replacements, name):
    """对单个文件应用替换"""
    backup = filepath + '.bak'

    if not os.path.exists(filepath):
        print(f'  ❌ 文件不存在: {filepath}')
        return 0

    with open(filepath, 'r', encoding='utf-8', errors='replace') as f:
        if f.read(100).startswith(PATCH_MARKER):
            print(f'  ⏭️ 当前补丁已生效，跳过: {os.path.basename(filepath)}')
            return len(replacements)

    # 备份原始文件
    if not os.path.exists(backup):
        shutil.copy2(filepath, backup)
        print(f'  ✅ 已备份: {os.path.basename(backup)}')
    else:
        # 如果已经打过旧补丁且没有备份，需要先恢复备份
        with open(filepath, 'r', encoding='utf-8', errors='replace') as f:
            head = f.read(100)
        if 'zh-hans-patched' in head and not head.startswith(PATCH_MARKER):
            shutil.copy2(backup, filepath)
            print(f'  🔄 检测到旧版本补丁，已从备份还原: {os.path.basename(filepath)}')

    with open(filepath, 'r', encoding='utf-8', errors='replace') as f:
        content = f.read()

    # 移除旧补丁标识
    content = re_clean_old_marker(content)

    count = 0
    failed = []

    for old, new in replacements:
        if old in content:
            content = content.replace(old, new)
            count += 1
        else:
            # 如果翻译已经存在，视为匹配成功
            if new in content:
                count += 1
            else:
                failed.append(old[:50])

    # 写入新内容，头部加上补丁版本标记
    content = PATCH_MARKER + '\n' + content
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

    print(f'  🎉 {name}: 成功替换 {count}/{len(replacements)} 处')
    if failed and len(failed) < 10: # 只展示少量未匹配项以防屏刷
        print(f'  ⚠️  未匹配 {len(failed)} 处:')
        for f_str in failed:
            print(f'    - {repr(f_str)}...')
    elif failed:
        print(f'  ⚠️  未匹配 {len(failed)} 处，已省略日志。')

    return count

def re_clean_old_marker(content):
    return re.sub(r'/\* zh-hans-patched[^*]*\*/\n?', '', content)

def patch_nls_messages():
    """通过 JSON 解析修复 Workbench 和欢迎页中未走 bundle 规则的文本。"""
    if not os.path.exists(NLS_MESSAGES):
        return False

    backup = NLS_MESSAGES + '.bak'
    if not os.path.exists(backup):
        shutil.copy2(NLS_MESSAGES, backup)

    with open(NLS_MESSAGES, 'r', encoding='utf-8') as f:
        messages = json.load(f)

    replacements = {
        'Open {0} User Settings': '打开 {0} 用户设置',
        'Provide Feedback': '提供反馈',
        'Download Diagnostics': '下载诊断信息',
        'Toggle Agent': '切换智能体',
        'Quick Open': '快速打开',
        'Open Browser (Preview)': '打开浏览器（预览）',
        'Profile': '个人资料',
        'Quick Settings Panel': '快速设置面板',
        'Open the {0} quick settings panel.': '打开 {0} 快速设置面板。',
        'Docs': '文档',
        'Report Issue': '报告问题',
        'Changelog': '更新日志',
        'Recent': '最近',
        'in {0}': '{0} 后',
        'now': '刚刚',
        '{0} second ago': '{0} 秒前',
        '{0} sec ago': '{0} 秒前',
        '{0} seconds ago': '{0} 秒前',
        '{0} secs ago': '{0} 秒前',
        '{0} minute ago': '{0} 分钟前',
        '{0} min ago': '{0} 分钟前',
        '{0} minutes ago': '{0} 分钟前',
        '{0} mins ago': '{0} 分钟前',
        '{0} hour ago': '{0} 小时前',
        '{0} hr ago': '{0} 小时前',
        '{0} hours ago': '{0} 小时前',
        '{0} hrs ago': '{0} 小时前',
        '{0} day ago': '{0} 天前',
        '{0} days ago': '{0} 天前',
        '{0} week ago': '{0} 周前',
        '{0} weeks ago': '{0} 周前',
        '{0} month ago': '{0} 个月前',
        '{0} months ago': '{0} 个月前',
        '{0} year ago': '{0} 年前',
        '{0} yr ago': '{0} 年前',
        '{0} years ago': '{0} 年前',
        '{0} yrs ago': '{0} 年前',
        '{0} second': '{0} 秒',
        '{0} sec': '{0} 秒',
        '{0} seconds': '{0} 秒',
        '{0} secs': '{0} 秒',
        '{0} minute': '{0} 分钟',
        '{0} min': '{0} 分钟',
        '{0} minutes': '{0} 分钟',
        '{0} mins': '{0} 分钟',
        '{0} hour': '{0} 小时',
        '{0} hr': '{0} 小时',
        '{0} hours': '{0} 小时',
        '{0} hrs': '{0} 小时',
        '{0} day': '{0} 天',
        '{0} days': '{0} 天',
        '{0} week': '{0} 周',
        '{0} wk': '{0} 周',
        '{0} weeks': '{0} 周',
        '{0} wks': '{0} 周',
        '{0} month': '{0} 个月',
        '{0} mo': '{0} 个月',
        '{0} months': '{0} 个月',
        '{0} mos': '{0} 个月',
        '{0} year': '{0} 年',
        '{0} yr': '{0} 年',
        '{0} years': '{0} 年',
        '{0} yrs': '{0} 年',
        'Today': '今天',
        'Yesterday': '昨天',
        'Open Folder': '打开文件夹',
        'Open Folder...': '打开文件夹...',
        'Clone Repository': '克隆仓库',
        'Workspaces': '工作区列表',
        'Show More...': '显示更多...',
        'Google Extensions': 'Google 扩展',
        'Download': '下载',
        'Choose your theme': '选择您的主题',
        'Copy Path': '复制路径',
        'Open Command Palette': '打开命令面板',
        'Remove from context': '从上下文中移除',
        'Running tests...': '正在运行测试...',
        'Click to expand': '点击展开',
        'Collapse All': '全部折叠',
        'Expand All': '全部展开',
        'Contact Support': '联系支持',
        'Mark as Unread': '标记为未读',
        'Mark as Read': '标记为已读',
        'Working...': '正在运行...',
    }
    changed = False
    for index, message in enumerate(messages):
        if message in replacements:
            messages[index] = replacements[message]
            changed = True

    if changed:
        with open(NLS_MESSAGES, 'w', encoding='utf-8') as f:
            json.dump(messages, f, ensure_ascii=False, separators=(',', ':'))
    return any(target in messages for target in replacements.values())

def get_active_vscode_translation_path():
    """返回当前 zh-cn 语言包实际使用的 VS Code 主翻译文件。"""
    if not os.path.exists(LANGUAGE_PACKS_JSON):
        return None

    with open(LANGUAGE_PACKS_JSON, 'r', encoding='utf-8') as f:
        language_packs = json.load(f)
    return language_packs.get('zh-cn', {}).get('translations', {}).get('vscode')

def patch_active_vscode_translation():
    """向当前生效语言包精准合并 Antigravity 设置入口翻译。"""
    filepath = get_active_vscode_translation_path()
    if not filepath or not os.path.exists(filepath):
        return False

    backup = filepath + ACTIVE_TRANSLATION_BACKUP_SUFFIX
    if not os.path.exists(backup):
        shutil.copy2(filepath, backup)

    with open(filepath, 'r', encoding='utf-8') as f:
        translation = json.load(f)

    contents = translation.setdefault('contents', {})
    for module_name, translations in ACTIVE_VSCODE_TRANSLATION_PATCHES.items():
        module = contents.setdefault(module_name, {})
        module.update(translations)

    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(translation, f, ensure_ascii=False, indent='\t')
    return True

def revert_active_vscode_translation():
    """恢复应用补丁前的当前 VS Code 主翻译文件。"""
    filepath = get_active_vscode_translation_path()
    if not filepath:
        return False

    backup = filepath + ACTIVE_TRANSLATION_BACKUP_SUFFIX
    if not os.path.exists(backup):
        return False
    shutil.copy2(backup, filepath)
    return True

def update_checksums():
    """更新 product.json 中的文件校验值，消除'安装似乎损坏'提示"""
    if not os.path.exists(PRODUCT_JSON):
        print('  ⚠️  product.json 不存在，跳过 checksum 更新')
        return

    # Backup
    backup = PRODUCT_JSON + '.bak'
    if not os.path.exists(backup):
        shutil.copy2(PRODUCT_JSON, backup)

    with open(PRODUCT_JSON, 'r', encoding='utf-8') as f:
        product = json.load(f)

    checksums = product.get('checksums', {})
    updated = 0

    for filepath in TARGETS.values():
        # product.json 的 checksum 键以 out/ 目录为根。旧版本错误添加的
        # out/... 键会被完整性检查解释成 out/out/...，必须清理。
        rel_key = os.path.relpath(filepath, BASE).replace(os.sep, '/')
        if rel_key.startswith('out/') and rel_key in checksums:
            del checksums[rel_key]
            updated += 1

        checksum_key = rel_key[4:] if rel_key.startswith('out/') else rel_key
        if os.path.exists(filepath) and checksum_key in checksums:
            with open(filepath, 'rb') as f:
                data = f.read()
            checksums[checksum_key] = base64.b64encode(
                hashlib.sha256(data).digest()
            ).decode('ascii').rstrip('=')
            updated += 1

    product['checksums'] = checksums
    with open(PRODUCT_JSON, 'w', encoding='utf-8') as f:
        json.dump(product, f, indent='\t', ensure_ascii=False)
    print(f'  ✅ 已更新 {updated} 个文件校验值')

def apply_patch():
    """应用汉化补丁"""
    total = 0
    all_rules = load_rules()

    # 按照原文长度降序排列规则对，防止子串提前替换冲突
    for key in all_rules:
        all_rules[key].sort(key=lambda x: len(x[0]), reverse=True)

    print('📦 [1/3] 汉化 Settings 面板 (out/main.js)...')
    total += patch_file(TARGETS['out_main'], all_rules.get('out_main', []), 'Settings')

    print()
    print('📦 [2/3] 汉化快速状态浮窗 (out/jetskiAgent/main.js)...')
    total += patch_file(TARGETS['jetski_main'], all_rules.get('jetski_main', []), 'Quick Settings')

    print()
    print('📦 [3/3] 汉化主界面与聊天逻辑 (workbench.desktop.main.js)...')
    total += patch_file(TARGETS['workbench'], all_rules.get('workbench', []), 'Workbench')

    print()
    print('📦 [4/4] 更新文件校验值 (消除"安装损坏"提示)...')
    update_checksums()
    patch_nls_messages()
    patch_active_vscode_translation()

    print(f'\n🎉 全部完成！共替换 {total} 处')
    shortcut = 'Alt+F4 或关闭窗口' if sys.platform == 'win32' else 'Cmd+Q'
    print(f'📌 请完全退出 Antigravity ({shortcut}) 后重新打开即可生效')

def revert_patch():
    """恢复所有原文件"""
    for name, filepath in TARGETS.items():
        backup = filepath + '.bak'
        if os.path.exists(backup):
            shutil.copy2(backup, filepath)
            print(f'  ✅ 已恢复: {name} ({os.path.basename(filepath)})')
        else:
            print(f'  ⏭️  无需恢复 (无备份): {name}')

    # Restore product.json
    pj_backup = PRODUCT_JSON + '.bak'
    if os.path.exists(pj_backup):
        shutil.copy2(pj_backup, PRODUCT_JSON)
        print(f'  ✅ 已恢复: product.json')

    nls_backup = NLS_MESSAGES + '.bak'
    if os.path.exists(nls_backup):
        shutil.copy2(nls_backup, NLS_MESSAGES)
        print('  ✅ 已恢复: nls.messages.json')

    if revert_active_vscode_translation():
        print('  ✅ 已恢复: 当前 VS Code 中文语言包主翻译')

    shortcut = 'Alt+F4 或关闭窗口' if sys.platform == 'win32' else 'Cmd+Q'
    print(f'📌 请完全退出 Antigravity ({shortcut}) 后重新打开即可生效')

if __name__ == '__main__':
    if '--revert' in sys.argv:
        revert_patch()
    else:
        apply_patch()
