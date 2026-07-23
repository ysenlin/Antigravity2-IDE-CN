// Antigravity IDE 中文汉化插件 - 自动补丁引擎
// 在插件激活时自动检测并应用硬编码字符串的中文翻译

const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let PATCH_VERSION = '';
let PATCH_MARKER = '';
const ACTIVE_TRANSLATION_BACKUP_SUFFIX = '.antigravity-zh.bak';
const SETTINGS_TRANSLATION_MODULE = 'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravitySettingsPage.contribution';
const ACTIVE_VSCODE_TRANSLATION_PATCHES = {
    [SETTINGS_TRANSLATION_MODULE]: {
        openAntigravitySettings: '打开 {0} 用户设置',
    },
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravityStatusBarSettingsPanel': {
        openQuickSettingsPanel: '快速设置面板',
        openQuickSettingsPanelDescription: '打开 {0} 快速设置面板。',
    },
    'vs/workbench/contrib/antigravityFeedback/browser/antigravityFeedback.contribution': {
        openDocs: '文档',
        reportIssue: '报告问题',
        AntigravityChangelog: '更新日志',
    },
    'vs/workbench/contrib/antigravityBrowser/browser/browserToolbarAction': {
        openBrowser: '打开浏览器（预览）',
    },
    'vs/workbench/contrib/antigravityCascade/browser/antigravityCascade.contribution': {
        openAgent: '切换智能体',
    },
    'vs/workbench/browser/actions/quickAccessActions': {
        quickOpenWithModes: '快速打开',
    },
    'vs/workbench/browser/parts/titlebar/titlebarPart': {
        quickOpen: '快速打开',
    },
    'vs/workbench/browser/parts/globalCompositeBar': {
        'antigravity profile': '个人资料',
    },
};

// ═══════════════════════════════════════════════════════════════
// 路径配置
// ═══════════════════════════════════════════════════════════════
function getAppBase() {
    const candidates = [];
    if (process.platform === 'win32') {
        candidates.push(
            path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity IDE', 'resources', 'app'),
            path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'resources', 'app'),
            path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Antigravity IDE', 'resources', 'app'),
            path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Antigravity', 'resources', 'app'),
            path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Antigravity IDE', 'resources', 'app')
        );
    } else {
        candidates.push(
            '/Applications/Antigravity IDE.app/Contents/Resources/app',
            '/Applications/Antigravity.app/Contents/Resources/app',
            path.join(process.env.HOME || '', 'Applications/Antigravity IDE.app/Contents/Resources/app'),
            path.join(process.env.HOME || '', 'Applications/Antigravity.app/Contents/Resources/app')
        );
    }
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    // Fallback: 从 vscode 的 appRoot 推导
    const appRoot = vscode.env.appRoot;
    if (appRoot && fs.existsSync(appRoot)) return appRoot;
    return null;
}

function getTargets(base) {
    return {
        out_main: path.join(base, 'out', 'main.js'),
        jetski_main: path.join(base, 'out', 'jetskiAgent', 'main.js'),
        workbench: path.join(base, 'out', 'vs', 'workbench', 'workbench.desktop.main.js'),
    };
}

function getNlsMessagesPath(base) {
    return path.join(base, 'out', 'nls.messages.json');
}

function getLanguagePacksPath() {
    if (process.platform === 'win32') {
        return path.join(
            process.env.APPDATA || '',
            'Antigravity IDE',
            'languagepacks.json'
        );
    } else {
        return path.join(
            process.env.HOME || '',
            'Library',
            'Application Support',
            'Antigravity IDE',
            'languagepacks.json'
        );
    }
}

// ═══════════════════════════════════════════════════════════════
// 补丁核心应用与恢复
// ═══════════════════════════════════════════════════════════════
function getPatchVersion(filepath) {
    if (!fs.existsSync(filepath)) return null;
    try {
        const head = fs.readFileSync(filepath, 'utf-8').substring(0, 100);
        const match = head.match(/\/\* zh-hans-patched-v([\d.]+) \*\//);
        return match ? match[1] : null;
    } catch {
        return null;
    }
}

function isPatchCurrent(filepath) {
    return getPatchVersion(filepath) === PATCH_VERSION;
}

function patchFile(filepath, replacements, name) {
    if (!fs.existsSync(filepath)) {
        return { name, success: 0, total: replacements.length, failed: ['文件不存在'] };
    }
    if (isPatchCurrent(filepath)) {
        return { name, success: replacements.length, total: replacements.length, failed: [] };
    }

    let content = fs.readFileSync(filepath, 'utf-8');

    // Remove old patch markers
    content = content.replace(/\/\* zh-hans-patched[^*]*\*\/\n?/, '');

    // Create backup (from clean content if no backup exists)
    const backup = filepath + '.bak';
    if (!fs.existsSync(backup)) {
        fs.writeFileSync(backup, content, 'utf-8');
    }

    let count = 0;
    const failed = [];

    for (const [oldStr, newStr] of replacements) {
        if (content.includes(oldStr)) {
            content = content.split(oldStr).join(newStr);
            count++;
        } else if (!content.includes(newStr)) {
            // Not found AND translation not already present
            failed.push(oldStr.substring(0, 50));
        } else {
            // Translation already present, count as success
            count++;
        }
    }

    // Add patch marker
    content = PATCH_MARKER + '\n' + content;
    fs.writeFileSync(filepath, content, 'utf-8');

    return { name, success: count, total: replacements.length, failed };
}

function revertFile(filepath) {
    const backup = filepath + '.bak';
    if (fs.existsSync(backup)) {
        fs.copyFileSync(backup, filepath);
        return true;
    }
    return false;
}

function patchNlsMessages(base) {
    const filepath = getNlsMessagesPath(base);
    if (!fs.existsSync(filepath)) return false;

    const backup = filepath + '.bak';
    if (!fs.existsSync(backup)) {
        fs.copyFileSync(filepath, backup);
    }

    const replacements = new Map([
        ['Open {0} User Settings', '打开 {0} 用户设置'],
        ['Provide Feedback', '提供反馈'],
        ['Download Diagnostics', '下载诊断信息'],
        ['Toggle Agent', '切换智能体'],
        ['Quick Open', '快速打开'],
        ['Open Browser (Preview)', '打开浏览器（预览）'],
        ['Profile', '个人资料'],
        ['Quick Settings Panel', '快速设置面板'],
        ['Open the {0} quick settings panel.', '打开 {0} 快速设置面板。'],
        ['Docs', '文档'],
        ['Report Issue', '报告问题'],
        ['Changelog', '更新日志'],
        ['Recent', '最近'],
        ['in {0}', '{0} 后'],
        ['now', '刚刚'],
        ['{0} second ago', '{0} 秒前'],
        ['{0} sec ago', '{0} 秒前'],
        ['{0} seconds ago', '{0} 秒前'],
        ['{0} secs ago', '{0} 秒前'],
        ['{0} minute ago', '{0} 分钟前'],
        ['{0} min ago', '{0} 分钟前'],
        ['{0} minutes ago', '{0} 分钟前'],
        ['{0} mins ago', '{0} 分钟前'],
        ['{0} hour ago', '{0} 小时前'],
        ['{0} hr ago', '{0} 小时前'],
        ['{0} hours ago', '{0} 小时前'],
        ['{0} hrs ago', '{0} 小时前'],
        ['{0} day ago', '{0} 天前'],
        ['{0} days ago', '{0} 天前'],
        ['{0} week ago', '{0} 周前'],
        ['{0} weeks ago', '{0} 周前'],
        ['{0} month ago', '{0} 个月前'],
        ['{0} months ago', '{0} 个月前'],
        ['{0} year ago', '{0} 年前'],
        ['{0} yr ago', '{0} 年前'],
        ['{0} years ago', '{0} 年前'],
        ['{0} yrs ago', '{0} 年前'],
        ['{0} second', '{0} 秒'],
        ['{0} sec', '{0} 秒'],
        ['{0} seconds', '{0} 秒'],
        ['{0} secs', '{0} 秒'],
        ['{0} minute', '{0} 分钟'],
        ['{0} min', '{0} 分钟'],
        ['{0} minutes', '{0} 分钟'],
        ['{0} mins', '{0} 分钟'],
        ['{0} hour', '{0} 小时'],
        ['{0} hr', '{0} 小时'],
        ['{0} hours', '{0} 小时'],
        ['{0} hrs', '{0} 小时'],
        ['{0} day', '{0} 天'],
        ['{0} days', '{0} 天'],
        ['{0} week', '{0} 周'],
        ['{0} wk', '{0} 周'],
        ['{0} weeks', '{0} 周'],
        ['{0} wks', '{0} 周'],
        ['{0} month', '{0} 个月'],
        ['{0} mo', '{0} 个月'],
        ['{0} months', '{0} 个月'],
        ['{0} mos', '{0} 个月'],
        ['{0} year', '{0} 年'],
        ['{0} yr', '{0} 年'],
        ['{0} years', '{0} 年'],
        ['{0} yrs', '{0} 年'],
        ['Today', '今天'],
        ['Yesterday', '昨天'],
        ['Open Folder', '打开文件夹'],
        ['Open Folder...', '打开文件夹...'],
        ['Clone Repository', '克隆仓库'],
        ['Workspaces', '工作区列表'],
        ['Show More...', '显示更多...'],
        ['Google Extensions', 'Google 扩展'],
        ['Download', '下载'],
        ['Choose your theme', '选择您的主题'],
        ['Copy Path', '复制路径'],
        ['Open Command Palette', '打开命令面板'],
        ['Remove from context', '从上下文中移除'],
        ['Running tests...', '正在运行测试...'],
        ['Click to expand', '点击展开'],
        ['Collapse All', '全部折叠'],
        ['Expand All', '全部展开'],
        ['Contact Support', '联系支持'],
        ['Mark as Unread', '标记为未读'],
        ['Mark as Read', '标记为已读'],
        ['Working...', '正在运行...'],
    ]);
    const targets = new Set(replacements.values());
    const messages = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    let changed = false;
    for (let i = 0; i < messages.length; i++) {
        const target = replacements.get(messages[i]);
        if (target) {
            messages[i] = target;
            changed = true;
        }
    }
    if (changed) {
        fs.writeFileSync(filepath, JSON.stringify(messages), 'utf-8');
    }
    return messages.some(message => targets.has(message));
}

function getActiveVscodeTranslationPath() {
    const languagePacksPath = getLanguagePacksPath();
    if (!fs.existsSync(languagePacksPath)) return null;

    const languagePacks = JSON.parse(fs.readFileSync(languagePacksPath, 'utf-8'));
    return languagePacks['zh-cn']?.translations?.vscode || null;
}

function patchActiveVscodeTranslation() {
    const filepath = getActiveVscodeTranslationPath();
    if (!filepath || !fs.existsSync(filepath)) return false;

    const backup = filepath + ACTIVE_TRANSLATION_BACKUP_SUFFIX;
    if (!fs.existsSync(backup)) {
        fs.copyFileSync(filepath, backup);
    }

    const translation = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    translation.contents = translation.contents || {};
    for (const [module, translations] of Object.entries(ACTIVE_VSCODE_TRANSLATION_PATCHES)) {
        translation.contents[module] = {
            ...(translation.contents[module] || {}),
            ...translations,
        };
    }
    fs.writeFileSync(filepath, JSON.stringify(translation, null, '\t'), 'utf-8');
    return true;
}

function revertActiveVscodeTranslation() {
    const filepath = getActiveVscodeTranslationPath();
    if (!filepath) return false;

    const backup = filepath + ACTIVE_TRANSLATION_BACKUP_SUFFIX;
    if (!fs.existsSync(backup)) return false;
    fs.copyFileSync(backup, filepath);
    return true;
}

function updateChecksums(base) {
    const productJsonPath = path.join(base, 'product.json');
    if (!fs.existsSync(productJsonPath)) return 0;

    // Backup original product.json (only once)
    const backup = productJsonPath + '.bak';
    if (!fs.existsSync(backup)) {
        fs.copyFileSync(productJsonPath, backup);
    }

    const raw = fs.readFileSync(productJsonPath, 'utf-8');
    const product = JSON.parse(raw);

    const checksums = product.checksums || {};
    const targets = getTargets(base);
    let updated = 0;

    for (const filepath of Object.values(targets)) {
        const relKey = path.relative(base, filepath).split(path.sep).join('/');

        // product.json 的 checksum 键以 out/ 目录为根。旧版本错误添加的
        // out/... 键会被完整性检查解释成 out/out/...，必须清理。
        if (relKey.startsWith('out/') && relKey in checksums) {
            delete checksums[relKey];
            updated++;
        }

        const checksumKey = relKey.startsWith('out/') ? relKey.substring(4) : relKey;
        if (fs.existsSync(filepath) && checksumKey in checksums) {
            const data = fs.readFileSync(filepath);
            checksums[checksumKey] = crypto.createHash('sha256').update(data).digest('base64').replace(/=/g, '');
            updated++;
        }
    }

    product.checksums = checksums;
    fs.writeFileSync(productJsonPath, JSON.stringify(product, null, '\t'), 'utf-8');
    return updated;
}

function revertChecksums(base) {
    const backup = path.join(base, 'product.json.bak');
    const target = path.join(base, 'product.json');
    if (fs.existsSync(backup)) {
        fs.copyFileSync(backup, target);
        return true;
    }
    return false;
}

// ═══════════════════════════════════════════════════════════════
// 自动更新屏蔽
// ═══════════════════════════════════════════════════════════════
function isAutoUpdateBlocked(base) {
    const productJsonPath = path.join(base, 'product.json');
    const backup = productJsonPath + '.bak';
    if (!fs.existsSync(productJsonPath)) return false;
    try {
        const product = JSON.parse(fs.readFileSync(productJsonPath, 'utf-8'));
        if (!product.updateUrl && fs.existsSync(backup)) {
            const original = JSON.parse(fs.readFileSync(backup, 'utf-8'));
            return !!original.updateUrl;
        }
        return false;
    } catch {
        return false;
    }
}

function blockAutoUpdate(base) {
    const productJsonPath = path.join(base, 'product.json');
    if (!fs.existsSync(productJsonPath)) return false;

    const backup = productJsonPath + '.bak';
    if (!fs.existsSync(backup)) {
        fs.copyFileSync(productJsonPath, backup);
    }

    try {
        const product = JSON.parse(fs.readFileSync(productJsonPath, 'utf-8'));
        if (product.updateUrl) {
            delete product.updateUrl;
            fs.writeFileSync(productJsonPath, JSON.stringify(product, null, '\t'), 'utf-8');
        }
        return true;
    } catch (e) {
        console.error('[antigravity-zh] 屏蔽更新失败:', e);
        return false;
    }
}

function unblockAutoUpdate(base) {
    const productJsonPath = path.join(base, 'product.json');
    const backup = productJsonPath + '.bak';

    if (!fs.existsSync(backup)) return false;

    try {
        const original = JSON.parse(fs.readFileSync(backup, 'utf-8'));
        const product = JSON.parse(fs.readFileSync(productJsonPath, 'utf-8'));
        if (original.updateUrl) {
            product.updateUrl = original.updateUrl;
        }
        fs.writeFileSync(productJsonPath, JSON.stringify(product, null, '\t'), 'utf-8');
        return true;
    } catch (e) {
        console.error('[antigravity-zh] 恢复更新失败:', e);
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════
// 插件激活 / 命令
// ═══════════════════════════════════════════════════════════════
function applyAllPatches(context, silent) {
    const base = getAppBase();
    if (!base) {
        if (!silent) vscode.window.showErrorMessage('未找到 Antigravity 安装目录');
        return false;
    }

    const targets = getTargets(base);
    const results = [];

    // Check if all files have current patch version
    const allCurrent = Object.values(targets).every(f => isPatchCurrent(f));
    if (allCurrent) {
        // 仍需修复旧版本可能写入的无效 checksum 键。
        updateChecksums(base);
        patchNlsMessages(base);
        patchActiveVscodeTranslation();
        if (!silent) vscode.window.showInformationMessage('汉化补丁已是最新状态');
        return true;
    }

    // Revert files that have old patches before re-applying
    for (const filepath of Object.values(targets)) {
        const ver = getPatchVersion(filepath);
        if (ver && ver !== PATCH_VERSION) {
            revertFile(filepath);
        }
    }

    // 读取规则 JSON
    const rulesPath = path.join(context.extensionPath, 'translations', 'patch_rules.json');
    let allRules = {};
    try {
        allRules = JSON.parse(fs.readFileSync(rulesPath, 'utf-8'));
    } catch (e) {
        console.error('[antigravity-zh] 加载汉化词库 JSON 失败:', e);
        if (!silent) vscode.window.showErrorMessage('汉化词库加载失败！');
        return false;
    }

    // 按照原文长度降序排序替换对，防止子串提前替换冲突
    for (const key in allRules) {
        if (Array.isArray(allRules[key])) {
            allRules[key].sort((a, b) => b[0].length - a[0].length);
        }
    }

    // Apply patches
    results.push(patchFile(targets.out_main, allRules.out_main || [], 'Settings'));
    results.push(patchFile(targets.jetski_main, allRules.jetski_main || [], 'Quick Settings'));
    results.push(patchFile(targets.workbench, allRules.workbench || [], 'Workbench'));

    // Update checksums
    updateChecksums(base);
    patchNlsMessages(base);
    patchActiveVscodeTranslation();

    const totalSuccess = results.reduce((s, r) => s + r.success, 0);
    const totalAll = results.reduce((s, r) => s + r.total, 0);
    const detail = results.map(r => `${r.name}: ${r.success}/${r.total}`).join(' | ');

    if (!silent) {
        vscode.window.showInformationMessage(
            `汉化补丁已应用！共 ${totalSuccess} 处 (${detail})。请重启 Antigravity 生效。`,
            '重新加载窗口'
        ).then(choice => {
            if (choice === '重新加载窗口') {
                vscode.commands.executeCommand('workbench.action.reloadWindow');
            }
        });
    } else {
        vscode.window.showInformationMessage(
            '反重力中文汉化包已成功更新补丁规则，请重新加载窗口生效。',
            '重新加载窗口'
        ).then(choice => {
            if (choice === '重新加载窗口') {
                vscode.commands.executeCommand('workbench.action.reloadWindow');
            }
        });
    }

    return true;
}

function revertAllPatches() {
    const base = getAppBase();
    if (!base) {
        vscode.window.showErrorMessage('未找到 Antigravity 安装目录');
        return;
    }

    const targets = getTargets(base);
    let reverted = 0;

    for (const filepath of Object.values(targets)) {
        if (revertFile(filepath)) reverted++;
    }
    revertFile(getNlsMessagesPath(base));
    revertActiveVscodeTranslation();

    revertChecksums(base);

    vscode.window.showInformationMessage(
        `已恢复 ${reverted} 个文件。请重启 Antigravity 生效。`,
        '重新加载窗口'
    ).then(choice => {
        if (choice === '重新加载窗口') {
            vscode.commands.executeCommand('workbench.action.reloadWindow');
        }
    });
}

// 状态栏项（模块级变量）
let updateBlockStatusBar;

function updateStatusBar(base) {
    if (!updateBlockStatusBar) return;
    const blocked = base ? isAutoUpdateBlocked(base) : false;
    if (blocked) {
        updateBlockStatusBar.text = '$(shield) 更新已屏蔽';
        updateBlockStatusBar.tooltip = '已屏蔽 Antigravity 自动更新检测，点击恢复';
        updateBlockStatusBar.color = new vscode.ThemeColor('statusBarItem.warningForeground');
        updateBlockStatusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    } else {
        updateBlockStatusBar.text = '$(shield) 更新正常';
        updateBlockStatusBar.tooltip = '点击屏蔽 Antigravity 自动更新检测';
        updateBlockStatusBar.color = undefined;
        updateBlockStatusBar.backgroundColor = undefined;
    }
}

function activate(context) {
    // 动态加载 package.json 中的版本号
    PATCH_VERSION = '2.1.1.13';
    PATCH_MARKER = `/* zh-hans-patched-v${PATCH_VERSION} */`;

    const base = getAppBase();

    // ── 状态栏 ──
    updateBlockStatusBar = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right, 100
    );
    updateBlockStatusBar.command = 'antigravity-zh.toggleBlockUpdate';
    updateStatusBar(base);
    updateBlockStatusBar.show();
    context.subscriptions.push(updateBlockStatusBar);

    // ── 注册命令 ──
    context.subscriptions.push(
        vscode.commands.registerCommand('antigravity-zh.applyPatch', () => applyAllPatches(context, false)),
        vscode.commands.registerCommand('antigravity-zh.revertPatch', () => revertAllPatches()),
        vscode.commands.registerCommand('antigravity-zh.toggleBlockUpdate', () => {
            const b = getAppBase();
            if (!b) {
                vscode.window.showErrorMessage('未找到 Antigravity 安装目录');
                return;
            }

            const currentlyBlocked = isAutoUpdateBlocked(b);

            if (currentlyBlocked) {
                // 恢复更新
                if (unblockAutoUpdate(b)) {
                    updateStatusBar(b);
                    vscode.window.showInformationMessage(
                        '已恢复 Antigravity 自动更新。请重启 IDE 生效。',
                        '重新加载窗口'
                    ).then(choice => {
                        if (choice === '重新加载窗口') {
                            vscode.commands.executeCommand('workbench.action.reloadWindow');
                        }
                    });
                } else {
                    vscode.window.showErrorMessage('恢复更新失败，请检查文件权限。');
                }
            } else {
                // 屏蔽更新
                vscode.window.showWarningMessage(
                    '屏蔽自动更新后将无法收到新版本通知和安全补丁。确认屏蔽？',
                    '确认屏蔽', '取消'
                ).then(choice => {
                    if (choice === '确认屏蔽') {
                        if (blockAutoUpdate(b)) {
                            updateStatusBar(b);
                            vscode.window.showInformationMessage(
                                '已屏蔽 Antigravity 自动更新检测。请重启 IDE 生效。',
                                '重新加载窗口'
                            ).then(c => {
                                if (c === '重新加载窗口') {
                                    vscode.commands.executeCommand('workbench.action.reloadWindow');
                                }
                            });
                        } else {
                            vscode.window.showErrorMessage('屏蔽更新失败，请检查文件权限。');
                        }
                    }
                });
            }
        })
    );

    // ── 监听配置变更 ──
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('antigravity-zh.blockAutoUpdate')) {
                const b = getAppBase();
                if (!b) return;
                const shouldBlock = vscode.workspace.getConfiguration('antigravity-zh').get('blockAutoUpdate', false);
                if (shouldBlock && !isAutoUpdateBlocked(b)) {
                    blockAutoUpdate(b);
                    updateStatusBar(b);
                } else if (!shouldBlock && isAutoUpdateBlocked(b)) {
                    unblockAutoUpdate(b);
                    updateStatusBar(b);
                }
            }
        })
    );

    // ── 启动时自动检测并应用汉化补丁 ──
    setTimeout(() => {
        try {
            applyAllPatches(context, true);
        } catch (e) {
            console.error('[antigravity-zh] 自动补丁失败:', e);
        }
    }, 3000);
}

function deactivate() { }

module.exports = { activate, deactivate };
