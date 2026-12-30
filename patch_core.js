'use strict';

const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const defaultFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadRuleSet } = require('./rules_loader');
const { createHubLoader } = require('./hub_loader');
const { createManagedRuntime } = require('./managed_runtime');

const TARGET_IDE_VERSION = '2.10.0';
const TARGET_COMMIT = 'e712547946e22d9e25f4b8d2c262da5f6862ac8b';
const PATCH_VERSION = '2.10.0.1';
const PATCH_MARKER = `/* zh-hans-patched-v${PATCH_VERSION} */`;
const ANY_PATCH_MARKER = /^\/\* zh-hans-patched[^*]*\*\//;
const BUNDLE_PATHS = {
    out_main: 'out/main.js',
    jetski_main: 'out/jetskiAgent/main.js',
    workbench: 'out/vs/workbench/workbench.desktop.main.js',
    antigravity_extension: 'extensions/agy/dist/extension.js',
    agy_vscode_extension: 'extensions/agy/vscode/extension.js',
};
const HUB_IDENTITY = Object.freeze({
    expectedIdeVersion: TARGET_IDE_VERSION,
    expectedIdeCommit: TARGET_COMMIT,
    expectedAgySha512: {
        win32: [
            '6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082',
            '77d0f76880ac46533722b2d806795877a9259e12d378abf5386cbed30acac4c9f919639f43706ee68c7e459cf83ea08eb801d6ce56e98e85985ba797e1510fe9',
            'c6d2f63ea6f1057c8c0262c977e27d7ddb4d34f8ddd0584efee2fd9145699c790d6e3fdbc6189f557e8e9d5656d40694ee769385b35f947d2f6c1e303bd98afe',
        ],
        darwin: [
            '7b5736881569eab5cf51fb68a55b7f3319e31e0e916eea0c0f7fa4f956e74cd627ac9ae8ffd6c28bcfef91c4b0f4bbdc8daa5413553696d283cc3b4f7cad3e34',
            'e39b8c7d43a870d0dff2ab5750198847b0542c92204ae403e677e3d8233b7a89281204fe16a9d46cc719f1a51bc958bbf3ddeb62b3420c465a6bd9b6b52e778b',
        ],
    },
    expectedSourceSha256: 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913',
    macos150SourceSha256: 'b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f',
});
const HUB_REQUEST_SEAM = 'E.path.endsWith(".svg")&&!s.has(E.scheme)?g({cancel:!l(m)}):g({cancel:!1})}),$P.defaultSession.webRequest.onHeadersReceived';

function managedRuntimeExpression(config, requireExpression, configExpression = JSON.stringify(config)) {
    const platform = config.binding.platform;
    const factory = platform === 'win32'
        ? `, (${require('./managed_windows').createWindowsSecurity.toString()})` : '';
    return `process.platform === ${JSON.stringify(platform)} ? (${createManagedRuntime.toString()})(${configExpression}, ${requireExpression}${factory}) : undefined`;
}

function injectHubLoader(content, rules, macosRules, managedConfig) {
    if (!rules.length || !managedConfig) return content;
    if (!content.startsWith(PATCH_MARKER + '\n')) throw new Error('hub bundle marker mismatch');
    if (content.split(HUB_REQUEST_SEAM).length !== 2) throw new Error('hub request safety seam mismatch');
    const bootstrap = 'import { createRequire as zhHubCreateRequire } from "node:module";\n'
        + 'const zhHubRequire = zhHubCreateRequire(import.meta.url);\n'
        + `const zhManagedConfig = ${JSON.stringify(managedConfig)};\nconst zhManagedRuntime = ${managedRuntimeExpression(managedConfig, 'zhHubRequire', 'zhManagedConfig')};\n`
        + `const zhHubRuntime = (${createHubLoader.toString()})({managedRuntime:zhManagedRuntime}, zhHubRequire);\n`;
    const hooked = content.replace(HUB_REQUEST_SEAM,
        HUB_REQUEST_SEAM.replace(':g({cancel:!1})}),', ':zhHubRuntime.redirect(m,g,(stage,ms)=>this.logService.warn("[Antigravity Chinese hub] main.js "+stage+" "+ms+"ms"))}),'));
    return hooked.replace(PATCH_MARKER + '\n', () => PATCH_MARKER + '\n' + bootstrap);
}

function injectManagedExtension(content, config) {
    if (!content.startsWith(PATCH_MARKER + '\n')) throw Error('managed extension marker mismatch');
    const replacements = [
        ['async acquireInstalledBinaryPath(a,b,c,d){var g=f.asyncContextStart(),h=g();g=g(1);try{of(process.platform,na.existsSync,c);qf();',
            'async acquireInstalledBinaryPath(a,b,c,d){var g=f.asyncContextStart(),h=g();g=g(1);try{of(process.platform,na.existsSync,c);qf();if(zhManagedRuntime){let managed=g(await h(zhManagedRuntime.acquire()));this.lastCacheHit=!0;this.lastCliVersion=managed.version;this.lastVersionCheckMs=0;this.lastVersionCheckSource="managed_local";this.lastVersionCheckTimeout=!1;this.lastDownloadReason=void 0;this.lastLockWaitMs=0;this.preflightAcquisition=void 0;this.forceVersionCheckOnNextAcquire=!1;this.lastBinaryPath=managed.path;return managed.path;}'],
        ['if(g.skipAcquire&&!this.forceVersionCheckOnNextAcquire&& // secret-detector:ignore\nthis.lastBinaryPath){var Ma=this.lastBinaryPath;this.lastCacheHit=!0;this.lastDownloadReason=R(await V(this.promoteStagedBinaryOnSkipAcquire(Ma)))?"staged_promoted":v;let Tc;this.lastCliVersion=(Tc=this.backgroundInstalledCliVersion)!=null?Tc:H;',
            'if(g.skipAcquire&&!this.forceVersionCheckOnNextAcquire&& // secret-detector:ignore\nthis.lastBinaryPath){var Ma=zhManagedRuntime?R(await V(zhManagedRuntime.revalidate(this.lastBinaryPath))):this.lastBinaryPath;this.lastCacheHit=!0;this.lastDownloadReason=!zhManagedRuntime&&R(await V(this.promoteStagedBinaryOnSkipAcquire(Ma)))?"staged_promoted":v;let Tc;this.lastCliVersion=zhManagedRuntime?H:(Tc=this.backgroundInstalledCliVersion)!=null?Tc:H;'],
        ['let c=this.getInstalledTargetPath(),d=this.getOutputChannelLogs(),g;try{g=a(await b(dc(c)))}catch{a()}',
            'let c=zhManagedRuntime?this.lastBinaryPath||"":this.getInstalledTargetPath(),d=this.getOutputChannelLogs(),g;try{g=zhManagedRuntime?this.runningCliVersion||this.lastCliVersion:a(await b(dc(c)))}catch{a()}'],
        ['let d=a(await b(this.acquireBinaryPathFn()));if(this.disposed)throw Error("HostMicServer is disposed");var c=a(await b(this.getBinaryVersionFn()));',
            'let d=a(await b(this.acquireBinaryPathFn()));if(this.disposed)throw Error("HostMicServer is disposed");const managed=zhManagedRuntime?a(await b(zhManagedRuntime.acquire())):void 0;if(managed&&managed.path!==d)throw Error("managed microphone binary changed");var c=managed?managed.version:a(await b(this.getBinaryVersionFn()));'],
        ['schedulePeriodicUpdateCheck(){this.cancelPeriodicUpdateTimer();if(this.serverProcess&& // secret-detector:ignore\nthis.serverUrl&&!this.isStopping){',
            'schedulePeriodicUpdateCheck(){this.cancelPeriodicUpdateTimer();if(!zhManagedRuntime&&this.serverProcess&& // secret-detector:ignore\nthis.serverUrl&&!this.isStopping){'],
        ['maybePromptStaleServerUpgrade(){if(!this.isStopping&& // secret-detector:ignore\nthis.serverProcess&&this.serverUrl&&!this.promptedUpgradeForRunningServer){',
            'maybePromptStaleServerUpgrade(){if(!zhManagedRuntime&&!this.isStopping&& // secret-detector:ignore\nthis.serverProcess&&this.serverUrl&&!this.promptedUpgradeForRunningServer){'],
        ['m==null||m.logEvent(fa.AntigravityEvent.SERVER_START_SUCCESS,Ic);return this.serverUrl}catch(Ob)',
            'm==null||m.logEvent(fa.AntigravityEvent.SERVER_START_SUCCESS,Ic);if(zhManagedRuntime&&zhManagedRuntime.owns(this.lastBinaryPath))void Promise.resolve().then(()=>zhManagedRuntime.checkUpdates(void 0,{appendLine:line=>{try{this.getOrCreateOutputChannel().appendLine(line)}catch{}}})).catch(()=>{});return this.serverUrl}catch(Ob)'],
    ];
    for (const [from, to] of normalizeExactRules(content, replacements)) {
        if (content.split(from).length !== 2) throw Error('managed extension safety seam mismatch');
        content = content.replace(from, to);
    }
    return content.replace(PATCH_MARKER + '\n', () => PATCH_MARKER + '\n' +
        `const zhManagedConfig = ${JSON.stringify(config)};\nconst zhManagedRuntime = ${managedRuntimeExpression(config, 'require', 'zhManagedConfig')};\n`);
}

const NLS_PATH = 'out/nls.messages.json';
const PRODUCT_PATH = 'product.json';
const REQUIRED_EXTENSION_IDS = new Set(['google.google-antigravity']);
const NLS_TRANSLATIONS = new Map([
    ['Show All Recent Folders {0}', '显示所有最近使用的文件夹 {0}'],
    ['Open {0} User Settings', '打开 {0} 用户设置'],
    ['Provide Feedback', '提供反馈'],
    ['Download Diagnostics', '下载诊断信息'],
    ['Help', '帮助'],
    ['&&Help', '&&帮助'],
    ['Keyboard Shortcuts', '键盘快捷键'],
    ['&&Keyboard Shortcuts Reference', '&&键盘快捷键参考'],
    ['Keyboard Shortcuts Reference', '键盘快捷键参考'],
    ['&&Video Tutorials', '&&视频教程'], ['Video Tutorials', '视频教程'],
    ['Tips and Tri&&cks', '提示与技&&巧'], ['Tips and Tricks', '提示与技巧'],
    ['&&Documentation', '&&文档'], ['Documentation', '文档'],
    ['&&Join Us on YouTube', '&&在 YouTube 上加入我们'], ['Join Us on YouTube', '在 YouTube 上加入我们'],
    ['&&Search Feature Requests', '&&搜索功能请求'], ['Search Feature Requests', '搜索功能请求'],
    ['View &&License', '查看许&&可证'], ['View License', '查看许可证'],
    ['Privac&&y Statement', '隐私声&&明'], ['Privacy Statement', '隐私声明'],
    ['Provide &&Feedback', '提供反馈(&&F)'],
    ['Editor Settings', '编辑器设置'],
    ['Open Workspace Settings', '打开工作区设置'],
    ['Open Workspace Settings (JSON)', '打开工作区设置 (JSON)'],
    ['Show Welcome', '显示欢迎页'], ['Open Help', '打开帮助'],
    ['Open Keyboard Shortcuts', '打开键盘快捷键'],
    ['Open Keyboard Shortcuts (JSON)', '打开键盘快捷键 (JSON)'],
    ['Reset to default shortcuts', '恢复默认快捷键'],
    ['No shortcut', '无快捷键'],
    ['Check for Updates...', '检查更新...'],
    ['Show Release Notes', '显示发行说明'],
    ['Help and feedback', '帮助和反馈'],
    ['Welcome', '欢迎'],
    ['Welcome Page', '欢迎页'],
    ['Toggle Agent', '切换智能体'],
    ['Quick Open', '快速打开'],
    ['Profile', '个人资料'],
    ['Quick Settings Panel', '快速设置面板'],
    ['Open the {0} quick settings panel.', '打开 {0} 快速设置面板。'],
    ['Secondary Activity Bar Position', '辅助活动栏位置'],
    ['Move Secondary Side Bar Left', '将辅助侧栏移到左侧'],
    ['Hide Secondary Side Bar', '隐藏辅助侧栏'],
    ['Docs', '文档'],
    ['Report Issue', '报告问题'],
    ['Changelog', '更新日志'],
    ['Recent', '最近'],
    ['in {0}', '{0} 后'],
    ['now', '刚刚'],
    ['{0} second ago', '{0} 秒前'], ['{0} sec ago', '{0} 秒前'],
    ['{0} seconds ago', '{0} 秒前'], ['{0} secs ago', '{0} 秒前'],
    ['{0} minute ago', '{0} 分钟前'], ['{0} min ago', '{0} 分钟前'],
    ['{0} minutes ago', '{0} 分钟前'], ['{0} mins ago', '{0} 分钟前'],
    ['{0} hour ago', '{0} 小时前'], ['{0} hr ago', '{0} 小时前'],
    ['{0} hours ago', '{0} 小时前'], ['{0} hrs ago', '{0} 小时前'],
    ['{0} day ago', '{0} 天前'], ['{0} days ago', '{0} 天前'],
    ['{0} week ago', '{0} 周前'], ['{0} weeks ago', '{0} 周前'],
    ['{0} wk ago', '{0} 周前'], ['{0} wks ago', '{0} 周前'],
    ['{0} month ago', '{0} 个月前'], ['{0} months ago', '{0} 个月前'],
    ['{0} mo ago', '{0} 个月前'], ['{0} mos ago', '{0} 个月前'],
    ['{0} year ago', '{0} 年前'], ['{0} yr ago', '{0} 年前'],
    ['{0} years ago', '{0} 年前'], ['{0} yrs ago', '{0} 年前'],
    ['{0} second', '{0} 秒'], ['{0} sec', '{0} 秒'],
    ['{0} seconds', '{0} 秒'], ['{0} secs', '{0} 秒'],
    ['{0} minute', '{0} 分钟'], ['{0} min', '{0} 分钟'],
    ['{0} minutes', '{0} 分钟'], ['{0} mins', '{0} 分钟'],
    ['{0} hour', '{0} 小时'], ['{0} hr', '{0} 小时'],
    ['{0} hours', '{0} 小时'], ['{0} hrs', '{0} 小时'],
    ['{0} day', '{0} 天'], ['{0} days', '{0} 天'],
    ['{0} week', '{0} 周'], ['{0} wk', '{0} 周'],
    ['{0} weeks', '{0} 周'], ['{0} wks', '{0} 周'],
    ['{0} month', '{0} 个月'], ['{0} mo', '{0} 个月'],
    ['{0} months', '{0} 个月'], ['{0} mos', '{0} 个月'],
    ['{0} year', '{0} 年'], ['{0} yr', '{0} 年'],
    ['{0} years', '{0} 年'], ['{0} yrs', '{0} 年'],
    ['Today', '今天'], ['Yesterday', '昨天'],
    ['Open Folder', '打开文件夹'], ['Open Folder...', '打开文件夹...'],
    ['Clone Repository', '克隆仓库'], ['Workspaces', '工作区列表'],
    ['Show More...', '显示更多...'], ['Google Extensions', 'Google 扩展'],
    ['Download', '下载'], ['Choose your theme', '选择您的主题'],
    ['Copy Path', '复制路径'], ['Open Command Palette', '打开命令面板'],
    ['Remove from context', '从上下文中移除'], ['Running tests...', '正在运行测试...'],
    ['Click to expand', '点击展开'], ['Collapse All', '全部折叠'],
    ['Expand All', '全部展开'], ['Contact Support', '联系支持'],
    ['Mark as Unread', '标记为未读'], ['Mark as Read', '标记为已读'],
    ['Working...', '正在运行...'],
    ['Thinking...', '正在思考...'], ['Finished Thinking', '思考完成'],
    ['{0} - Working...', '{0} - 正在处理...'],
    ['Code with Agent', '与智能体编写代码'],
    ['Chat: {0}', '会话：{0}'],
    ['Untitled Chat', '未命名会话'],
    ['New chat response.', '收到新的会话回复。'],
    ['Approval needed to continue.', '需要批准才能继续。'],
    ['Task "{0}" finished in {1}.', '任务“{0}”已完成，耗时 {1}。'],
    ['Task finished in {0}.', '任务已完成，耗时 {0}。'],
    ['{0}m {1}s', '{0} 分 {1} 秒'],
    ['{0}m', '{0} 分'],
    ['{0}s', '{0} 秒'],
    ['Controls whether a chat session should present the user with an OS notification when a response is received while the window is not in focus. This includes a window badge as well as notification toast.', '控制窗口未聚焦时，会话收到回复是否向用户显示操作系统通知。包括窗口徽标和通知横幅。'],
    ['Controls the minimum task runtime in milliseconds before showing an OS notification when the task finishes while the window is not in focus. Set to -1 to disable notifications. Set to 0 to always show notifications. This includes a window badge as well as notification toast.', '控制窗口未聚焦时，任务完成后显示操作系统通知所需的最短任务运行时间（毫秒）。设为 -1 禁用通知；设为 0 始终显示通知。包括窗口徽标和通知横幅。'],
    ['Finish onboarding to start using the IDE.', '完成新手引导以开始使用 IDE。'],
    ['Show the welcome screen again.', '再次显示欢迎屏幕。'],
    ['Welcome to {0}', '欢迎使用 {0}'],
    ['Failed to open Antigravity settings: {0}', '打开 Antigravity 设置失败：{0}'],
    ['Antigravity Tab Settings', 'Antigravity Tab 设置'],
    ['Tab Settings', 'Tab 设置'],
    ['Open Antigravity Tab Settings', '打开 Antigravity Tab 设置'],
    ['&&Settings', '设置(&&S)'],
    ['General editor, workbench, and feature preferences', '通用编辑器、工作台及功能偏好设置'],
    ['Antigravity Settings', 'Antigravity 设置'],
    ['Open Antigravity settings panel', '打开 Antigravity 设置面板'],
    ['Select Settings to Open', '选择要打开的设置'],
    ['Migrate Old Settings', '迁移旧设置'],
    ['Migrate Old Conversations', '迁移旧会话'],
]);
const ACTIVE_LANGUAGE_PACK_PATCHES = {
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravitySettingsPage.contribution': {
        openAntigravitySettings: '打开 {0} 用户设置',
        antigravitySettingsError: '打开 Antigravity 设置失败：{0}',
        openAntigravitySettingsWithId: '使用设置 ID 打开 {0} 设置页面',
        showBrowserAllowlist: '显示浏览器允许列表',
        openIssueReporter: '打开问题报告工具',
    },
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravityStatusBarSettings.contribution': {
        antigravityTabSettings: 'Antigravity Tab 设置',
        antigravityTabSettingsText: 'Tab 设置',
        antigravityTabSettingsTooltip: '打开 Antigravity Tab 设置',
    },
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/tabs/keybindingTab': {
        'reset all': '重置为默认快捷键',
        noKeybinding: '无快捷键',
    },
    'vs/workbench/contrib/antigravityAgentSidePanel/browser/agentWorkbenchServiceProvider.contribution': {
        explainAndFixProblem: '{0}：解释并修复问题',
        sendPromptToAgentPanel: '{0}：发送提示词到智能体面板',
    },
    'vs/workbench/contrib/antigravitySidePanelFocus/browser/antigravitySidePanelFocus.contribution': {
        toggleChatFocus: '打开与智能体聊天',
    },
    'vs/workbench/contrib/antigravityMcpService/browser/antigravityMcp.contribution': {
        antigravityPluginPage: '{0} 插件页面',
        antigravityConfigurePluginsPage: '{0} 配置 MCP 页面',
        openConfigurePluginsPage: '{0}：管理 MCP 服务器',
    },
    'vs/workbench/contrib/antigravityOnboarding/browser/antigravityOnboarding.contribution': {
        finishOnboarding: '完成新手引导以开始使用 IDE。',
        resetOnboarding: '重置新手引导',
        resetOnboardingDescription: '再次显示欢迎屏幕。',
        resetPostOnboarding: '重置引导后设置',
        resetPostOnboardingDescription: '重置引导后设置状态。',
        resetManagerOnboarding: '重置管理引导',
        resetManagerOnboardingDescription: '重置管理引导状态。',
    },
    'vs/workbench/contrib/antigravityOnboarding/browser/welcome': {
        'antigravityWelcome.getStarted': '开始使用',
        'antigravityWelcome.title': '欢迎使用 {0}',
    },
    'vs/workbench/contrib/jetskiEasyReload/browser/jetskiEasyReload.contribution': {
        reloadWindow: '重新加载窗口',
        confirmReloadMessage: '确定要重新加载窗口吗？',
        reloadButton: '重新加载(&&R)',
    },
    'vs/workbench/contrib/jetskiArtifactsCustomEditor/browser/jetskiArtifactsCustomEditor.contribution': {
        jetskiArtifacts: '{0} 工件视图',
    },
    'vs/workbench/contrib/jetskiReviewChangesCustomEditor/browser/jetskiReviewChangesEditor.contribution': {
        antigravityReviewChanges: '{0} 审查更改',
    },
    'vs/workbench/contrib/preferences/browser/preferences.contribution': {
        antigravitySettings: 'Antigravity 设置',
        antigravitySettingsDescription: '打开 Antigravity 设置面板',
        selectSettings: '选择要打开的设置',
    },
    'vs/workbench/electron-browser/desktop.contribution': {
        migrateIdeSettings: '迁移旧设置',
        migrateIdeConversations: '迁移旧会话',
    },
    'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravityStatusBarSettingsPanel': {
        openQuickSettingsPanel: '快速设置面板',
        openQuickSettingsPanelDescription: '打开 {0} 快速设置面板。',
    },
    'vs/workbench/contrib/antigravityFeedback/browser/antigravityFeedback.contribution': {
        openDocs: '文档', reportIssue: '报告问题', AntigravityChangelog: '更新日志',
        AntigravityDiagnostics: '下载诊断信息',
    },
    'vs/workbench/contrib/antigravityCascade/browser/antigravityCascade.contribution': {
        openAgent: '切换智能体',
    },
    'vs/workbench/browser/actions/quickAccessActions': { quickOpenWithModes: '快速打开' },
    'vs/workbench/browser/parts/titlebar/titlebarPart': { quickOpen: '快速打开' },
    'vs/workbench/browser/parts/globalCompositeBar': { 'antigravity profile': '个人资料' },
    'vs/workbench/browser/actions/helpActions': {
        provideFeedback: '提供反馈',
        downloadDiagnostics: '下载诊断信息',
    },
    'vs/workbench/browser/parts/editor/editorGroupAntigravityWelcome': {
        'antigravityWelcome.openFolder': '打开文件夹',
        'show more recents': '显示所有最近使用的文件夹 {0}',
        'antigravityWelcome.cloneRepository': '克隆仓库',
        'antigravityWelcome.recentWorkspaces': '工作区列表',
        showAll: '显示更多...',
        'antigravityWelcome.googleExtensions': 'Google 扩展',
        'antigravityWelcome.googleDataCloud.cta': '下载',
    },
    'vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted': {
        showMoreAntigravityShortcuts: '显示更多...',
        'show more recents': '显示所有最近使用的文件夹 {0}',
    },
    'vs/workbench/contrib/chat/browser/chat.contribution': {
        'chat.notifyWindowOnResponseReceived': '控制窗口未聚焦时，会话收到回复是否向用户显示操作系统通知。包括窗口徽标和通知横幅。',
    },
    'vs/workbench/contrib/chat/browser/chatAccessibilityService': {
        chatTitle: '会话：{0}',
        'chat.untitledChat': '未命名会话',
        notificationDetail: '收到新的会话回复。',
    },
    'vs/workbench/contrib/chat/browser/chatContentParts/chatConfirmationWidget': {
        chatTitle: '会话：{0}',
        'chat.untitledChat': '未命名会话',
        notificationDetail: '需要批准才能继续。',
    },
    'vs/workbench/contrib/tasks/browser/abstractTaskService': {
        'task.longRunningTaskCompletedWithLabel': '任务“{0}”已完成，耗时 {1}。',
        'task.longRunningTaskCompleted': '任务已完成，耗时 {0}。',
        'task.longRunningTaskDurationMinutesSeconds': '{0} 分 {1} 秒',
        'task.longRunningTaskDurationMinutes': '{0} 分',
        'task.longRunningTaskDurationSeconds': '{0} 秒',
    },
    'vs/workbench/contrib/tasks/browser/task.contribution': {
        'task.NotifyWindowOnTaskCompletion': '控制窗口未聚焦时，任务完成后显示操作系统通知所需的最短任务运行时间（毫秒）。设为 -1 禁用通知；设为 0 始终显示通知。包括窗口徽标和通知横幅。',
    },
};

function io(options) {
    return options.fs || defaultFs;
}

function packageDir(options) {
    return path.resolve(options.packageDir || __dirname);
}

function backupRoot(options) {
    if (options.backupRoot) return path.resolve(options.backupRoot);
    const platform = options.platform || process.platform;
    const homeDir = options.homeDir || os.homedir();
    const appDataRoot = platform === 'darwin'
        ? path.join(homeDir, 'Library', 'Application Support')
        : process.env.LOCALAPPDATA || path.join(homeDir, 'AppData', 'Local');
    return path.join(appDataRoot, 'Antigravity IDE Chinese Patch', 'backups');
}

function versionBackupDir(options) {
    return path.join(backupRoot(options), `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`);
}

function manifestPath(options) {
    return path.join(versionBackupDir(options), 'manifest.json');
}

function sha256(value) {
    return crypto.createHash('sha256').update(value).digest('hex');
}

function productChecksum(value) {
    return crypto.createHash('sha256').update(value).digest('base64').replace(/=+$/, '');
}

function readJson(fsApi, filepath) {
    return JSON.parse(fsApi.readFileSync(filepath, 'utf8'));
}

function jsonBuffer(value) {
    return Buffer.from(`${JSON.stringify(value, null, '\t')}\n`, 'utf8');
}

function getInstallDir(options) {
    if (!options.installDir) throw new Error('installDir is required');
    return path.resolve(options.installDir);
}

function inspectInstallation(options = {}) {
    const fsApi = io(options);
    let installDir;
    try {
        installDir = getInstallDir(options);
    } catch (error) {
        return { ok: false, reason: error.message };
    }
    const productPath = path.join(installDir, PRODUCT_PATH);
    if (!fsApi.existsSync(productPath)) {
        return { ok: false, reason: `product.json not found: ${productPath}` };
    }
    let product;
    try {
        product = readJson(fsApi, productPath);
    } catch (error) {
        return { ok: false, reason: `invalid product.json: ${error.message}` };
    }
    if (product.ideVersion !== TARGET_IDE_VERSION) {
        return { ok: false, reason: `unsupported IDE version: ${product.ideVersion || 'unknown'}` };
    }
    if (product.commit !== TARGET_COMMIT) {
        return { ok: false, reason: `unsupported commit: ${product.commit || 'unknown'}` };
    }
    const missing = Object.values(BUNDLE_PATHS)
        .concat([NLS_PATH])
        .filter(relative => !fsApi.existsSync(path.join(installDir, relative)));
    if (missing.length) {
        return { ok: false, reason: `missing installation files: ${missing.join(', ')}` };
    }
    const bundleContents = Object.values(BUNDLE_PATHS).map(relative =>
        fsApi.readFileSync(path.join(installDir, relative), 'utf8'));
    const markerStates = bundleContents.map(content => content.startsWith(PATCH_MARKER));
    if (bundleContents.some((content, index) => ANY_PATCH_MARKER.test(content) && !markerStates[index])) {
        return { ok: false, reason: 'unsupported or foreign Chinese patch marker found' };
    }
    return {
        ok: true,
        installDir,
        ideVersion: product.ideVersion,
        commit: product.commit,
        patched: markerStates.every(Boolean),
        partiallyPatched: markerStates.some(Boolean) && !markerStates.every(Boolean),
    };
}

function loadRules(options, fsApi) {
    return loadRuleSet(packageDir(options), fsApi).rules;
}

function literalPattern(values) {
    return new RegExp([...values]
        .sort((a, b) => b.length - a.length)
        .map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|'), 'g');
}

function normalizeExactRules(content, rules) {
    const isCRLF = content.includes('\r\n');
    return rules.map(([source, replacement]) => {
        if (!isCRLF && source.includes('\r\n')) {
            return [source.replace(/\r\n/g, '\n'), replacement.replace(/\r\n/g, '\n')];
        }
        if (isCRLF && !source.includes('\r\n') && source.includes('\n')) {
            return [source.replace(/\n/g, '\r\n'), replacement.replace(/\n/g, '\r\n')];
        }
        return [source, replacement];
    });
}

function replaceExact(content, rules) {
    const normalizedRules = normalizeExactRules(content, rules);
    const sourceContent = content.replace(/^\/\* zh-hans-patched[^*]*\*\/\r?\n?/, '');
    let output = sourceContent;
    const replacements = new Map(normalizedRules);
    const presentSources = new Set(normalizedRules
        .filter(([source]) => sourceContent.includes(source))
        .map(([source]) => source));
    if (replacements.size) {
        output = output.replace(literalPattern(replacements.keys()), source => replacements.get(source));
    }
    const missing = normalizedRules
        .filter(([source]) => !presentSources.has(source))
        .map(([source]) => source);
    return { content: `${PATCH_MARKER}\n${output}`, matched: presentSources.size, missing };
}

function getSourceContent(options, fsApi, installDir, relative, existingManifest) {
    const backupRel = safeBackupName(relative);
    const backupPath = path.join(versionBackupDir(options), backupRel);
    if (fsApi.existsSync(backupPath)) {
        if (!existingManifest || !existingManifest.files || !existingManifest.files[relative]
            || sha256(fsApi.readFileSync(backupPath)) === existingManifest.files[relative].originalSha256) {
            return fsApi.readFileSync(backupPath);
        }
    }
    return fsApi.readFileSync(path.join(installDir, relative));
}

function flattenTranslationMap(document) {
    const translations = new Map();
    for (const module of Object.values(document.contents || {})) {
        if (!module || typeof module !== 'object' || Array.isArray(module)) continue;
        for (const [source, target] of Object.entries(module)) translations.set(source, target);
    }
    return translations;
}

function patchNlsMessages(messages) {
    return messages.map(message => NLS_TRANSLATIONS.get(message) || message);
}

function findExtensionManifest(fsApi, installDir, extensionId) {
    const extensionsDir = path.join(installDir, 'extensions');
    if (!fsApi.existsSync(extensionsDir)) return null;
    for (const directory of fsApi.readdirSync(extensionsDir, { withFileTypes: true })) {
        if (!directory.isDirectory()) continue;
        const filepath = path.join(extensionsDir, directory.name, 'package.json');
        if (!fsApi.existsSync(filepath)) continue;
        try {
            const manifest = readJson(fsApi, filepath);
            if (`${manifest.publisher}.${manifest.name}` === extensionId) return filepath;
        } catch {
            // Ignore unrelated invalid extension manifests; the target must parse below.
        }
    }
    return null;
}

function extensionTranslationTarget(fsApi, manifestPath) {
    const nlsPath = path.join(path.dirname(manifestPath), 'package.nls.json');
    return fsApi.existsSync(nlsPath) ? nlsPath : manifestPath;
}

function translateManifestValue(value, translations, matched) {
    if (typeof value === 'string') {
        if (translations.has(value)) {
            matched.add(value);
            return translations.get(value);
        }
        for (const [source, target] of translations) {
            if (target !== value) continue;
            matched.add(source);
            return value;
        }
        return value;
    }
    if (Array.isArray(value)) return value.map(item => translateManifestValue(item, translations, matched));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value)
        .map(([key, item]) => [key, translateManifestValue(item, translations, matched)]));
}

function discoverExtensionCandidates(options, fsApi, installDir, existingManifest) {
    const translationsDir = path.join(packageDir(options), 'translations', 'extensions');
    if (!fsApi.existsSync(translationsDir)) return [];
    const candidates = [];
    for (const filename of fsApi.readdirSync(translationsDir)) {
        if (!filename.endsWith('.i18n.json')) continue;
        const extensionId = filename.slice(0, -'.i18n.json'.length);
        const manifestPath = findExtensionManifest(fsApi, installDir, extensionId);
        if (!manifestPath) {
            if (REQUIRED_EXTENSION_IDS.has(extensionId)) {
                throw new Error(`required extension manifest not found: ${extensionId}`);
            }
            continue;
        }
        const target = extensionTranslationTarget(fsApi, manifestPath);
        const relative = path.relative(installDir, target).split(path.sep).join('/');
        const sourceBuf = getSourceContent(options, fsApi, installDir, relative, existingManifest);
        const current = JSON.parse(sourceBuf.toString('utf8'));
        const overlay = flattenTranslationMap(readJson(fsApi, path.join(translationsDir, filename)));
        if (path.basename(target) === 'package.nls.json') {
            const missingKeys = [...overlay.keys()].filter(key => !Object.hasOwn(current, key));
            if (missingKeys.length) {
                throw new Error(`extension translation keys missing in ${extensionId}: ${missingKeys.join(' | ')}`);
            }
            for (const [key, translated] of overlay) current[key] = translated;
            candidates.push([relative, jsonBuffer(current)]);
            continue;
        }
        const matched = new Set();
        const translated = translateManifestValue(current, overlay, matched);
        const missing = [...overlay.keys()].filter(source => !matched.has(source));
        if (missing.length) {
            throw new Error(`extension translation sources missing in ${extensionId}: ${missing.join(' | ')}`);
        }
        candidates.push([relative, jsonBuffer(translated)]);
    }
    return candidates;
}

function activeLanguagePackPath(options, fsApi) {
    const platform = options.platform || process.platform;
    const homeDir = options.homeDir || os.homedir();
    const appDataRoot = platform === 'darwin'
        ? path.join(homeDir, 'Library', 'Application Support')
        : process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
    const languagePacksPath = options.languagePacksPath
        || path.join(appDataRoot, 'Antigravity IDE', 'languagepacks.json');
    if (!languagePacksPath || !fsApi.existsSync(languagePacksPath)) return null;
    const configured = readJson(fsApi, languagePacksPath)['zh-cn']?.translations?.vscode;
    return configured && fsApi.existsSync(configured) ? path.resolve(configured) : null;
}

function activeLanguagePackCachePath(options, fsApi) {
    const platform = options.platform || process.platform;
    const homeDir = options.homeDir || os.homedir();
    const appDataRoot = platform === 'darwin'
        ? path.join(homeDir, 'Library', 'Application Support')
        : process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
    const languagePacksPath = options.languagePacksPath
        || path.join(appDataRoot, 'Antigravity IDE', 'languagepacks.json');
    if (!languagePacksPath || !fsApi.existsSync(languagePacksPath)) return null;
    const languagePack = readJson(fsApi, languagePacksPath)['zh-cn'];
    if (!languagePack?.hash) return null;
    return path.join(path.dirname(languagePacksPath), 'clp', `${languagePack.hash}.zh-cn`, TARGET_COMMIT);
}

function invalidateActiveLanguagePackCache(options, fsApi) {
    const cachePath = activeLanguagePackCachePath(options, fsApi);
    if (cachePath && fsApi.existsSync(cachePath)) fsApi.rmSync(cachePath, { recursive: true, force: true });
}

function reportProgress(options, stage, message, extra = {}) {
    if (typeof options.onProgress === 'function') {
        try {
            options.onProgress({ stage, message, ...extra });
        } catch (_) {}
    }
}

function buildCandidates(options = {}) {
    const fsApi = io(options);
    const inspection = inspectInstallation(options);
    if (!inspection.ok) return inspection;
    try {
        const installDir = inspection.installDir;
        reportProgress(options, 'verify', '正在校验 Antigravity IDE 版本与环境...');
        reportProgress(options, 'verify', `目标环境匹配：Antigravity IDE ${inspection.ideVersion} (commit: ${inspection.commit.slice(0, 10)})`);
        const rules = loadRules(options, fsApi);
        const manifestFile = manifestPath(options);
        const existingManifest = fsApi.existsSync(manifestFile) ? readJson(fsApi, manifestFile) : null;
        const files = {};
        const ruleResults = {};
        for (const [name, relative] of Object.entries(BUNDLE_PATHS)) {
            reportProgress(options, 'modify', `正在向 ${relative} 注入汉化代码...`, { file: relative });
            const sourceText = getSourceContent(options, fsApi, installDir, relative, existingManifest).toString('utf8');
            const result = replaceExact(sourceText, rules[name]);
            files[relative] = Buffer.from(result.content, 'utf8');
            ruleResults[name] = { matched: result.matched, total: rules[name].length, missing: result.missing };
            reportProgress(options, 'modify', `${relative} 汉化注入成功！(匹配 ${result.matched}/${rules[name].length} 条规则)`, {
                file: relative,
                matched: result.matched,
                total: rules[name].length,
            });
        }
        const incompleteRules = Object.entries(ruleResults).filter(([, result]) => result.missing.length > 0);
        if (incompleteRules.length) {
            const summary = incompleteRules.map(([name, result]) => `${name} ${result.matched}/${result.total}`).join(', ');
            return { ok: false, reason: `translation rules do not fully match this installation: ${summary}`, ruleResults };
        }

        reportProgress(options, 'modify', '正在更新 out/nls.messages.json 多语言本地化资源...', { file: NLS_PATH });
        if (options.managedRuntime || Object.keys(rules).some(name => name.startsWith('agy_hub_web'))) {
            files['out/main.js'] = Buffer.from(injectHubLoader(files['out/main.js'].toString('utf8'), rules.agy_hub_web || [],
                rules.agy_hub_web_macos150, options.managedRuntime), 'utf8');
            reportProgress(options, 'verify',
                options.managedRuntime ? '已配置受管 agy 预编译前端缓存；启动时校验受管运行文件与缓存身份。' :
                    '仅生成原生汉化候选；未配置受管 agy，未注入 Hub 交付。');
        }
        if (options.managedRuntime) {
            const extensionPath = BUNDLE_PATHS.agy_vscode_extension;
            files[extensionPath] = Buffer.from(injectManagedExtension(files[extensionPath].toString('utf8'), options.managedRuntime));
        }
        const nlsMessages = JSON.parse(getSourceContent(options, fsApi, installDir, NLS_PATH, existingManifest).toString('utf8'));
        files[NLS_PATH] = jsonBuffer(patchNlsMessages(nlsMessages));
        reportProgress(options, 'modify', 'out/nls.messages.json 本地化资源更新成功！', { file: NLS_PATH });

        for (const [relative, content] of discoverExtensionCandidates(options, fsApi, installDir, existingManifest)) {
            reportProgress(options, 'modify', `正在更新扩展清单 ${relative}...`, { file: relative });
            files[relative] = content;
            reportProgress(options, 'modify', `扩展清单 ${relative} 更新成功！`, { file: relative });
        }

        const externalFiles = {};
        const languagePackPath = activeLanguagePackPath(options, fsApi);
        if (languagePackPath) {
            reportProgress(options, 'modify', '正在应用语言包补充汉化...', { file: languagePackPath });
            const languagePack = readJson(fsApi, languagePackPath);
            languagePack.contents ||= {};
            for (const [module, translations] of Object.entries(ACTIVE_LANGUAGE_PACK_PATCHES)) {
                languagePack.contents[module] = { ...(languagePack.contents[module] || {}), ...translations };
            }
            externalFiles[languagePackPath] = jsonBuffer(languagePack);
            reportProgress(options, 'modify', '语言包补充汉化应用成功！', { file: languagePackPath });
        }

        reportProgress(options, 'verify', '正在同步 product.json 完整性校验和...', { file: PRODUCT_PATH });
        const product = JSON.parse(getSourceContent(options, fsApi, installDir, PRODUCT_PATH, existingManifest).toString('utf8'));
        if (product.checksums && typeof product.checksums === 'object' && !Array.isArray(product.checksums)) {
            for (const [relative, content] of Object.entries(files)) {
                if (!relative.startsWith('out/')) continue;
                const checksumKey = relative.slice('out/'.length);
                if (Object.hasOwn(product.checksums, checksumKey)) {
                    product.checksums[checksumKey] = productChecksum(content);
                }
            }
        }
        files[PRODUCT_PATH] = jsonBuffer(product);
        reportProgress(options, 'verify', 'product.json 校验和已同步！', { file: PRODUCT_PATH });

        return { ok: true, files, externalFiles, ruleResults, inspection };
    } catch (error) {
        return { ok: false, reason: `candidate generation failed: ${error.message}`, error };
    }
}

function processIsRunning(options) {
    return typeof options.isProcessRunning === 'function' && options.isProcessRunning();
}

function targetEntries(candidates, installDir) {
    const entries = Object.entries(candidates.files).map(([relative, content]) => ({
        key: relative,
        target: path.join(installDir, relative),
        content: Buffer.isBuffer(content) ? content : Buffer.from(content),
    }));
    for (const [target, content] of Object.entries(candidates.externalFiles)) {
        entries.push({ key: '@active-language-pack', target, content: Buffer.isBuffer(content) ? content : Buffer.from(content) });
    }
    return entries;
}

function safeBackupName(key) {
    return key === '@active-language-pack' ? 'external/active-language-pack.json' : `files/${key}`;
}

function matchesRestoreTarget(options, key, recorded, target) {
    if (recorded === target) return true;
    // The IDE may rewrite the drive letter of the active language pack on startup.
    return key === '@active-language-pack' && (options.platform || process.platform) === 'win32'
        && typeof recorded === 'string' && /^[A-Za-z]:\\/.test(recorded) && /^[A-Za-z]:\\/.test(target)
        && recorded[0].toUpperCase() === target[0].toUpperCase() && recorded.slice(1) === target.slice(1);
}

function allowedRestoreTargets(options, fsApi, installDir) {
    const targets = new Map([
        ...Object.values(BUNDLE_PATHS).map(relative => [relative, path.resolve(installDir, relative)]),
        [NLS_PATH, path.resolve(installDir, NLS_PATH)],
        [PRODUCT_PATH, path.resolve(installDir, PRODUCT_PATH)],
    ]);
    const translationsDir = path.join(packageDir(options), 'translations', 'extensions');
    if (fsApi.existsSync(translationsDir)) {
        for (const filename of fsApi.readdirSync(translationsDir)) {
            if (!filename.endsWith('.i18n.json')) continue;
            const extensionId = filename.slice(0, -'.i18n.json'.length);
            const manifestPath = findExtensionManifest(fsApi, installDir, extensionId);
            if (!manifestPath) continue;
            const target = extensionTranslationTarget(fsApi, manifestPath);
            const relative = path.relative(installDir, target).split(path.sep).join('/');
            targets.set(relative, path.resolve(target));
        }
    }
    const languagePack = activeLanguagePackPath(options, fsApi);
    if (languagePack) targets.set('@active-language-pack', path.resolve(languagePack));
    return targets;
}

function managedRecoveryTargets(options) {
    const targets = allowedRestoreTargets(options, io(options), path.resolve(options.installDir));
    // Recovery must retain published backups in its allowlist, independent of current contents.
    return [manifestPath(options), ...[...targets].flatMap(([key, target]) =>
        [target, path.join(versionBackupDir(options), safeBackupName(key))])];
}

function writeAtomic(fsApi, target, content, beforeAtomicReplace, replaceAtomic) {
    fsApi.mkdirSync(path.dirname(target), { recursive: true });
    const temporary = `${target}.ag-patch-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    try {
        if (fsApi === defaultFs && process.platform === 'darwin' && fsApi.existsSync(target)) {
            childProcess.execFileSync('/bin/cp', ['-p', target, temporary], { stdio: 'pipe' });
        }
        fsApi.writeFileSync(temporary, content);
        if (typeof fsApi.fsyncSync === 'function') {
            const fd = fsApi.openSync(temporary, 'r+');
            try { fsApi.fsyncSync(fd); } finally { fsApi.closeSync(fd); }
        }
        beforeAtomicReplace?.(target, content);
        if (replaceAtomic) replaceAtomic(temporary, target);
        else fsApi.renameSync(temporary, target);
        if (process.platform !== 'win32' && typeof fsApi.fsyncSync === 'function') {
            const fd = fsApi.openSync(path.dirname(target), 'r');
            try { fsApi.fsyncSync(fd); } finally { fsApi.closeSync(fd); }
        }
    } finally {
        if (fsApi.existsSync(temporary)) fsApi.rmSync(temporary, { force: true });
    }
}

function sameBytes(fsApi, filepath, content) {
    return fsApi.existsSync(filepath) && fsApi.readFileSync(filepath).equals(content);
}

function validateBundleCandidates(options, fsApi, files) {
    const validator = options.validateJavaScript || ((content, relative) => {
        const temporary = path.join(os.tmpdir(), `ag-patch-validate-${process.pid}-${crypto.randomBytes(6).toString('hex')}.js`);
        try {
            fsApi.writeFileSync(temporary, content);
            childProcess.execFileSync(process.execPath, ['--check', temporary], {
                env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
                stdio: 'pipe',
                windowsHide: true,
            });
        } finally {
            if (fsApi.existsSync(temporary)) fsApi.rmSync(temporary, { force: true });
        }
    });
    for (const relative of Object.values(BUNDLE_PATHS)) {
        const content = files[relative];
        if (!content) throw new Error(`bundle candidate is missing: ${relative}`);
        const text = content.toString('utf8');
        const markerCount = text.split(PATCH_MARKER).length - 1;
        if (!text.startsWith(`${PATCH_MARKER}\n`) || markerCount !== 1) {
            throw new Error(`bundle candidate marker must appear exactly once: ${relative}`);
        }
        validator(content, relative);
    }
}

function validateExistingManifest(options, fsApi, entries, manifest) {
    if (!manifest || manifest.schemaVersion !== 1 || manifest.ideVersion !== TARGET_IDE_VERSION
        || manifest.commit !== TARGET_COMMIT
        || !manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) {
        return { ok: false, reason: 'backup manifest does not match the current patch' };
    }
    const isCoreKey = key => key !== '@active-language-pack';
    const expected = new Map(entries.map(entry => [entry.key, entry]));
    const manifestKeys = Object.keys(manifest.files).sort();
    const expectedKeys = [...expected.keys()].sort();
    const manifestCoreKeys = manifestKeys.filter(isCoreKey);
    const expectedCoreKeys = expectedKeys.filter(isCoreKey);
    const isExactMatch = manifestCoreKeys.length === expectedCoreKeys.length
        && manifestCoreKeys.every((key, index) => key === expectedCoreKeys[index]);
    const isExpandingUpgrade = !isExactMatch
        && manifestCoreKeys.every(key => expected.has(key))
        && expectedCoreKeys.filter(key => !manifest.files[key]).every(key => {
            const target = path.join(getInstallDir(options), key);
            return fsApi.existsSync(target) && !ANY_PATCH_MARKER.test(fsApi.readFileSync(target, 'utf8'));
        });
    if (!isExactMatch && !isExpandingUpgrade) {
        return { ok: false, reason: 'backup manifest file set does not match the current installation' };
    }
    const root = path.resolve(versionBackupDir(options));
    const allCandidateSame = entries.every(entry => sameBytes(fsApi, entry.target, entry.content));
    if (allCandidateSame && manifest.patchVersion !== PATCH_VERSION) {
        return { ok: false, reason: 'backup manifest version does not match the current patch' };
    }
    for (const key of manifestKeys) {
        const entry = expected.get(key);
        const record = manifest.files[key];
        const expectedBackup = safeBackupName(key);
        if (!entry) {
            if (key !== '@active-language-pack' || !record || record.backup !== expectedBackup) {
                return { ok: false, reason: `invalid backup manifest entry for ${key}` };
            }
            const backup = path.resolve(root, record.backup);
            if (!backup.startsWith(`${root}${path.sep}`) || !fsApi.existsSync(backup)) {
                return { ok: false, reason: `invalid or missing backup for ${key}` };
            }
            if (record.originalSha256 !== sha256(fsApi.readFileSync(backup))) {
                return { ok: false, reason: `backup manifest hashes do not match for ${key}` };
            }
            continue;
        }
        if (!record || !matchesRestoreTarget(options, key, record.target, path.resolve(entry.target))
            || record.backup !== expectedBackup) {
            return { ok: false, reason: `invalid backup manifest entry for ${key}` };
        }
        const backup = path.resolve(root, record.backup);
        if (!backup.startsWith(`${root}${path.sep}`) || !fsApi.existsSync(backup)) {
            return { ok: false, reason: `invalid or missing backup for ${key}` };
        }
        const originalSha256 = sha256(fsApi.readFileSync(backup));
        const patchedSha256 = sha256(entry.content);
        const currentSha256 = fsApi.existsSync(entry.target) ? sha256(fsApi.readFileSync(entry.target)) : null;
        if (record.originalSha256 !== originalSha256) {
            return { ok: false, reason: `backup manifest hashes do not match for ${key}` };
        }
        if (allCandidateSame && record.patchedSha256 !== patchedSha256) {
            return { ok: false, reason: `backup manifest hashes do not match for ${key}` };
        }
        if (key !== '@active-language-pack' && currentSha256 !== originalSha256 && currentSha256 !== record.patchedSha256) {
            return { ok: false, reason: `target file hash does not match backup or manifest: ${key}` };
        }
    }
    return { ok: true };
}

function verifyCurrentPatch(options, candidates) {
    const fsApi = io(options);
    const current = inspectInstallation(options);
    if (!current.ok) return current;
    if (!candidates.ok || candidates.inspection.installDir !== current.installDir) return { ok: false, reason: 'candidate installation mismatch' };
    const entries = targetEntries(candidates, current.installDir);
    if (!entries.every(entry => sameBytes(fsApi, entry.target, entry.content))) return { ok: false, reason: 'current files differ from the candidate' };
    const manifestFile = manifestPath(options);
    if (!fsApi.existsSync(manifestFile)) return { ok: false, reason: 'backup manifest not found' };
    return validateExistingManifest(options, fsApi, entries, readJson(fsApi, manifestFile));
}

function applyPatch(options = {}) {
    const fsApi = io(options);
    if (processIsRunning(options)) return { ok: false, reason: 'Antigravity IDE is running' };
    const candidates = options.preparedCandidates || buildCandidates(options);
    if (!candidates.ok) return candidates;
    if (options.preparedCandidates) {
        const current = inspectInstallation(options);
        if (!current.ok) return current;
        if (current.installDir !== candidates.inspection.installDir || current.ideVersion !== candidates.inspection.ideVersion ||
            current.commit !== candidates.inspection.commit) return { ok: false, reason: 'prepared candidate installation mismatch' };
    }
    try {
        validateBundleCandidates(options, fsApi, candidates.files);
    } catch (error) {
        return { ok: false, reason: `candidate validation failed: ${error.message}` };
    }
    const installDir = candidates.inspection.installDir;
    const entries = targetEntries(candidates, installDir);
    const manifestFile = manifestPath(options);
    const existingManifest = fsApi.existsSync(manifestFile) ? readJson(fsApi, manifestFile) : null;
    const originalManifest = fsApi.existsSync(manifestFile) ? fsApi.readFileSync(manifestFile) : null;
    let manifestWritten = false;
    if (candidates.inspection.partiallyPatched) {
        const canUpgrade = existingManifest && existingManifest.files
            && Object.values(BUNDLE_PATHS).every(relative => {
                const target = path.join(installDir, relative);
                const content = fsApi.existsSync(target) ? fsApi.readFileSync(target, 'utf8') : '';
                return content.startsWith(PATCH_MARKER) || !ANY_PATCH_MARKER.test(content);
            });
        if (!canUpgrade) return { ok: false, reason: 'patch marker is incomplete' };
    }
    if (candidates.inspection.patched && !existingManifest) return { ok: false, reason: 'backup manifest not found' };
    if (existingManifest) {
        const validation = validateExistingManifest(options, fsApi, entries, existingManifest);
        if (!validation.ok) return validation;
    }
    if (entries.every(entry => sameBytes(fsApi, entry.target, entry.content))) {
        try { options.afterManifestWrite?.({ manifest: existingManifest, candidates }); }
        catch (error) { return { ok: false, reason: `post-manifest operation failed: ${error.message}` }; }
        return { ok: true, changed: false, manifestPath: manifestFile, ruleResults: candidates.ruleResults };
    }

    const originals = new Map();
    const backups = new Map();
    const pendingBackups = new Set();
    const manifest = {
        schemaVersion: 1,
        ideVersion: TARGET_IDE_VERSION,
        commit: TARGET_COMMIT,
        patchVersion: PATCH_VERSION,
        files: {},
    };
    try {
        for (const entry of entries) {
            const currentTargetContent = fsApi.existsSync(entry.target) ? fsApi.readFileSync(entry.target) : Buffer.alloc(0);
            originals.set(entry.target, currentTargetContent);
            const backupRelative = safeBackupName(entry.key);
            const backupPath = path.join(versionBackupDir(options), backupRelative);
            let originalContent;
            if (fsApi.existsSync(backupPath)) {
                const existingBackup = fsApi.readFileSync(backupPath);
                const existingBackupSha = sha256(existingBackup);
                const currentTargetSha = sha256(currentTargetContent);
                const recorded = existingManifest?.files?.[entry.key];
                const externalReplaced = entry.key === '@active-language-pack' && recorded
                    && currentTargetSha !== recorded.originalSha256 && currentTargetSha !== recorded.patchedSha256;
                if (recorded) {
                    if (existingBackupSha !== recorded.originalSha256) {
                        throw new Error(`stale backup does not match current original: ${entry.key}`);
                    }
                } else if (!candidates.inspection.patched && existingBackupSha !== currentTargetSha) {
                    throw new Error(`stale backup does not match current original: ${entry.key}`);
                }
                if (externalReplaced) {
                    originalContent = currentTargetContent;
                    backups.set(backupPath, originalContent);
                    pendingBackups.add(backupPath);
                } else {
                    originalContent = existingBackup;
                    backups.set(backupPath, existingBackup);
                }
            } else {
                if (candidates.inspection.patched && currentTargetContent && ANY_PATCH_MARKER.test(currentTargetContent.toString('utf8'))) {
                    throw new Error(`cannot backup already-patched file: ${entry.key}`);
                }
                originalContent = currentTargetContent;
                backups.set(backupPath, originalContent);
                pendingBackups.add(backupPath);
            }
            manifest.files[entry.key] = {
                target: entry.target,
                backup: backupRelative,
                originalSha256: sha256(originalContent),
                patchedSha256: sha256(entry.content),
            };
        }
        options.beforeWrite?.();
        if (options.managedRuntime) {
            for (const [target, original] of originals) {
                if (!sameBytes(fsApi, target, original)) throw Error('third-party change before write');
            }
        }
        if (backups.size > 0) {
            reportProgress(options, 'backup', '正在创建原始版本绑定备份...');
            for (const [backupPath, content] of backups) {
                if (fsApi.existsSync(backupPath) && !pendingBackups.has(backupPath)) {
                    continue;
                }
                fsApi.mkdirSync(path.dirname(backupPath), { recursive: true });
                if (options.managedRuntime) {
                    writeAtomic(fsApi, backupPath, content, options.beforeAtomicReplace, options.replaceAtomic);
                    continue;
                }
                fsApi.writeFileSync(backupPath, content);
                if (typeof fsApi.fsyncSync === 'function') {
                    const fd = fsApi.openSync(backupPath, 'r+');
                    try { fsApi.fsyncSync(fd); } finally { fsApi.closeSync(fd); }
                    if (process.platform !== 'win32') {
                        const dirFd = fsApi.openSync(path.dirname(backupPath), 'r');
                        try { fsApi.fsyncSync(dirFd); } finally { fsApi.closeSync(dirFd); }
                    }
                }
            }
            reportProgress(options, 'backup', '原始文件备份完成。');
        }
        reportProgress(options, 'write', '正在安全写入汉化文件到目标目录...');
        for (const entry of entries) {
            if (!sameBytes(fsApi, entry.target, entry.content)) writeAtomic(fsApi, entry.target, entry.content, options.beforeAtomicReplace, options.replaceAtomic);
        }
        reportProgress(options, 'write', '所有汉化文件写入完成！');
        invalidateActiveLanguagePackCache(options, fsApi);
        reportProgress(options, 'clean', '已清理语言包运行时缓存。');
        options.verifyWrittenFiles?.();
        manifestWritten = true;
        writeAtomic(fsApi, manifestFile, jsonBuffer(manifest), options.beforeAtomicReplace, options.replaceAtomic);
        options.afterManifestWrite?.({ manifest, candidates });
        return { ok: true, changed: true, manifestPath: manifestFile, ruleResults: candidates.ruleResults };
    } catch (error) {
        // The CLI's complete app/signature journal is the sole rollback owner.
        if (options.deferManagedRollback === true) return { ok: false, partial: true, rollbackDeferred: true,
            reason: `patch failed; rollback deferred to managed journal: ${error.message}` };
        const rollbackErrors = [];
        if (options.managedRuntime) {
            for (const [target, original] of originals) {
                if (!sameBytes(fsApi, target, original) && !sameBytes(fsApi, target, entries.find(entry => entry.target === target).content)) {
                    rollbackErrors.push(`${target}: third-party change; refusing rollback`);
                }
            }
            if (manifestWritten && !sameBytes(fsApi, manifestFile, jsonBuffer(manifest)) &&
                !(originalManifest && sameBytes(fsApi, manifestFile, originalManifest))) rollbackErrors.push('backup manifest: third-party change; refusing rollback');
            if (rollbackErrors.length) return { ok: false, partial: true,
                reason: `patch failed and rollback was refused: ${error.message}; ${rollbackErrors.join('; ')}` };
        }
        for (const [target, original] of originals) {
            try {
                if (!sameBytes(fsApi, target, original)) writeAtomic(fsApi, target, original, options.beforeAtomicReplace, options.replaceAtomic);
            } catch (rollbackError) {
                rollbackErrors.push(`${target}: ${rollbackError.message}`);
            }
        }
        if (options.managedRuntime && manifestWritten) {
            try {
                if (originalManifest) writeAtomic(fsApi, manifestFile, originalManifest, options.beforeAtomicReplace, options.replaceAtomic);
                else fsApi.rmSync(manifestFile, { force: true });
            } catch (rollbackError) { rollbackErrors.push(`backup manifest: ${rollbackError.message}`); }
        }
        return {
            ok: false,
            reason: rollbackErrors.length
                ? `patch failed and rollback was partial: ${error.message}; ${rollbackErrors.join('; ')}`
                : `patch failed and was rolled back: ${error.message}`,
            partial: rollbackErrors.length > 0,
        };
    }
}

function prepareRestore(options = {}) {
    const fsApi = io(options);
    if (processIsRunning(options)) return { ok: false, reason: 'Antigravity IDE is running' };
    const inspection = inspectInstallation(options);
    if (!inspection.ok) return inspection;
    if (!inspection.patched) {
        return inspection.partiallyPatched
            ? { ok: false, reason: 'patch marker is incomplete' }
            : { ok: true, changed: false, reason: 'current patch marker is absent' };
    }
    const manifestFile = manifestPath(options);
    if (!fsApi.existsSync(manifestFile)) return { ok: false, reason: 'backup manifest not found' };
    let manifest;
    try {
        manifest = readJson(fsApi, manifestFile);
    } catch (error) {
        return { ok: false, reason: `invalid backup manifest: ${error.message}` };
    }
    if (manifest.schemaVersion !== 1 || manifest.ideVersion !== TARGET_IDE_VERSION || manifest.commit !== TARGET_COMMIT || manifest.patchVersion !== PATCH_VERSION) {
        return { ok: false, reason: 'backup manifest version does not match the current patch' };
    }

    reportProgress(options, 'verify', '正在校验备份清单与文件完整性...');
    const isCoreKey = key => key !== '@active-language-pack';
    const restoreEntries = [];
    const allowedTargets = allowedRestoreTargets(options, fsApi, inspection.installDir);
    const manifestCoreKeys = Object.keys(manifest.files || {}).filter(isCoreKey).sort();
    const allowedCoreKeys = [...allowedTargets.keys()].filter(isCoreKey).sort();
    if (manifestCoreKeys.length !== allowedCoreKeys.length || manifestCoreKeys.some((key, index) => key !== allowedCoreKeys[index])) {
        return { ok: false, reason: 'backup manifest file set does not match the current installation' };
    }
    for (const [key, record] of Object.entries(manifest.files || {})) {
        const isExternal = key === '@active-language-pack';
        const target = allowedTargets.get(key)
            || (isExternal && typeof record?.target === 'string' ? path.resolve(record.target) : null);
        if (!target || !matchesRestoreTarget(options, key, record?.target, target)) {
            return { ok: false, reason: `invalid restore target for ${key}` };
        }
        if (typeof record.backup !== 'string' || record.backup !== safeBackupName(key)) {
            return { ok: false, reason: `invalid backup path for ${key}` };
        }
        const backup = path.resolve(versionBackupDir(options), record.backup);
        if (!backup.startsWith(`${path.resolve(versionBackupDir(options))}${path.sep}`) || !fsApi.existsSync(backup)) {
            return { ok: false, reason: `invalid or missing backup for ${key}` };
        }
        const original = fsApi.readFileSync(backup);
        if (sha256(original) !== record.originalSha256) return { ok: false, reason: `backup hash does not match manifest for ${key}` };
        if (isExternal) {
            if (!fsApi.existsSync(target) || sha256(fsApi.readFileSync(target)) !== record.patchedSha256) {
                continue;
            }
            restoreEntries.push({ key, target, content: original });
            continue;
        }
        if (!fsApi.existsSync(target) || sha256(fsApi.readFileSync(target)) !== record.patchedSha256) {
            return { ok: false, reason: `current hash does not match manifest for ${key}` };
        }
        restoreEntries.push({ key, target, content: original });
    }
    return { ok: true, changed: true, manifestPath: manifestFile, restoreEntries };
}

function revertPatch(options = {}) {
    const restoration = prepareRestore(options);
    if (!restoration.ok || !restoration.changed) return restoration;
    const { manifestPath: manifestFile, restoreEntries } = restoration;
    const fsApi = io(options);
    const patched = new Map(restoreEntries.map(entry => [entry.target, fsApi.readFileSync(entry.target)]));
    try {
        options.beforeWrite?.();
        if (options.managedRuntime) {
            for (const [target, content] of patched) if (!sameBytes(fsApi, target, content)) throw Error('third-party change before restore');
        }
        for (const entry of restoreEntries) {
            reportProgress(options, 'restore', `正在还原 ${entry.key}...`, { file: entry.key });
            writeAtomic(fsApi, entry.target, entry.content, options.beforeAtomicReplace, options.replaceAtomic);
            reportProgress(options, 'restore', `${entry.key} 还原成功！`, { file: entry.key });
        }
        invalidateActiveLanguagePackCache(options, fsApi);
        reportProgress(options, 'clean', '已清理语言包运行时缓存。');
        options.verifyWrittenFiles?.();
        return { ok: true, changed: true, manifestPath: manifestFile };
    } catch (error) {
        if (options.deferManagedRollback === true) return { ok: false, partial: true, rollbackDeferred: true,
            reason: `revert failed; rollback deferred to managed journal: ${error.message}` };
        const rollbackErrors = [];
        if (options.managedRuntime) {
            for (const [target, content] of patched) {
                if (!sameBytes(fsApi, target, content) && !sameBytes(fsApi, target, restoreEntries.find(entry => entry.target === target).content)) {
                    rollbackErrors.push(`${target}: third-party change; refusing rollback`);
                }
            }
            if (rollbackErrors.length) return { ok: false, partial: true,
                reason: `revert failed and rollback was refused: ${error.message}; ${rollbackErrors.join('; ')}` };
        }
        for (const [target, content] of patched) {
            try {
                if (!sameBytes(fsApi, target, content)) writeAtomic(fsApi, target, content, options.beforeAtomicReplace, options.replaceAtomic);
            } catch (rollbackError) {
                rollbackErrors.push(`${target}: ${rollbackError.message}`);
            }
        }
        return {
            ok: false,
            reason: rollbackErrors.length
                ? `revert failed and rollback was partial: ${error.message}; ${rollbackErrors.join('; ')}`
                : `revert failed and was rolled back: ${error.message}`,
            partial: rollbackErrors.length > 0,
        };
    }
}

module.exports = {
    literalPattern,
    normalizeExactRules,
    replaceExact,
    backupRoot,
    writeAtomic,
    injectHubLoader,
    HUB_IDENTITY,
    BUNDLE_PATHS,
    PATCH_MARKER,
    PATCH_VERSION,
    TARGET_COMMIT,
    TARGET_IDE_VERSION,
    applyPatch,
    buildCandidates,
    inspectInstallation,
    managedRecoveryTargets,
    prepareRestore,
    verifyCurrentPatch,
    revertPatch,
};
