    // V12.0 终极隔离版：基于容器回溯的物理隔离引擎
    // 逻辑：不再仅仅检查当前标签，而是向上回溯父级，识别“代码/编辑器”禁区
    const map = new Map(Object.entries(DICT_PLACEHOLDER));
    for (const [k, v] of [
        ['Search Repositories…', '搜索仓库…'],
        ['Search Repositories...', '搜索仓库...'],
        ['Create a project on this computer or remotely.', '在此计算机或远程创建项目。'],
        ['Create a new project from one or more folders.', '从一个或多个文件夹创建新项目。'],
        ['Enter a URL (e.g. http://localhost:8080)', '输入网址（例如 http://localhost:8080）'],
        ['Address bar', '地址栏'],
        ['Search file contents...', '搜索文件内容...'],
        ['Filter files...', '筛选文件...'],
        ['Filter files', '筛选文件'],
        ['Filter rows...', '筛选行...'],
        ['Filter rows', '筛选行'],
        ['Filter resources...', '筛选资源...'],
        ['Search filters…', '搜索筛选条件…'],
        ['Search filters...', '搜索筛选条件...'],
        ['Search branches', '搜索分支'],
        ['Search connectors', '搜索连接器'],
        ['Paste code', '粘贴授权码'],
        ['Switch To', '切换到'],
        ['Remote Control Instances', '远程控制实例'],
        ["This chat's environment is paused", '此会话的环境已暂停'],
        ['Your Remote setting', '您的远程设置'],
        ['Your This Computer setting', '您的此计算机设置'],
        ['People', '人员'],
        ['Thinking…', '正在思考…'],
        ['Quoted message', '引用的消息'],
        ['Copy thread link', '复制话题链接'],
        ['Thread link copied', '已复制话题链接'],
        ['Copied thread link', '已复制话题链接'],
        ['Remove your reaction', '移除您的回应'],
        ['Sign-in is currently unavailable.', '当前无法登录。'],
        ['Apply', '应用'],
        ['Adding...', '正在添加...'],
        ['Add & apply', '添加并应用'],
        ['Enable & apply', '启用并应用'],
        ['From settings', '来自设置'],
        ['Edit in chat', '在聊天中编辑'],
        ['Set up remote automation in chat', '在聊天中设置远程自动化'],
        ['Set up or change a remote automation in chat', '在聊天中设置或修改远程自动化'],
        ['Set up in chat', '在聊天中设置'],
        ['Starter Quota', '初始配额'],
        ['Higher limits on AI Pro', '升级 AI Pro 获取更高限额'],
        ['Start paid Pro for Argon & Neon', '开通付费版 Pro 解锁 Argon 与 Neon'],
        ['Higher limits on AI Ultra', '升级 AI Ultra 获取更高限额'],
        ['Upgrade to AI Ultra', '升级到 AI Ultra'],
        ['Upgrade for highest rate limits', '升级获取最高速率限额'],
    ]) {
        if (!map.has(k)) map.set(k, v);
    }
    function translateDomFallback2370(valNorm) {
        let m;
        if ((m = valNorm.match(/^(Starting|Started) (\d+) subagents?$/))) {
            return (m[1] === 'Starting' ? '正在启动 ' : '已启动 ') + m[2] + ' 个子智能体';
        }
        if ((m = valNorm.match(/^Thinking for (\d+)s(?:\u2026|\.\.\.)$/))) {
            return '正在思考 ' + m[1] + ' 秒…';
        }
        if ((m = valNorm.match(/^React with (\S+)$/))) {
            return '用 ' + m[1] + ' 回应';
        }
        return null;
    }
    const lowerMap = new Map();
    for (const [k, v] of map.entries()) {
        if (k.length > 3) lowerMap.set(k.toLowerCase(), v);
    }

    const longEntries = REPLACEMENT_ENTRIES_PLACEHOLDER;
    const translatedValues = new WeakMap();
    COMPOSITE_ERROR_TRANSLATOR_PLACEHOLDER
    RUNTIME_AUDIT_PLACEHOLDER
    const missingTranslationAudit = createMissingTranslationAudit();

    function translateNotificationText(text, source) {
        if (typeof text !== 'string') return text;
        const tNorm = norm(text);
        if (!tNorm) return text;
        if (map.has(tNorm)) return map.get(tNorm);
        const tLower = tNorm.toLowerCase();
        if (lowerMap.has(tLower)) return lowerMap.get(tLower);
        const comp = translateCompositeErrorText(text);
        if (comp !== text) return comp;
        if (typeof translateDynamicText === 'function') {
            const dynamic = translateDynamicText(tNorm, text);
            if (dynamic !== null && dynamic !== tNorm) return dynamic;
            if (dynamic === tNorm) {
                recordMissingTranslation(text, source);
                return text;
            }
        }
        if (typeof translateAttributeValue === 'function') {
            const attr = translateAttributeValue(text);
            if (attr !== text) return attr;
        }
        const domFallback = translateDomFallback2370(tNorm);
        if (domFallback !== null) return domFallback;
        recordMissingTranslation(text, source);
        return text;
    }

    // 劫持 Notification API，汉化系统通知弹窗
    if (typeof window !== 'undefined' && window.Notification) {
        const OrigNotification = window.Notification;
        class PatchedNotification extends OrigNotification {
            constructor(title, options) {
                const translatedTitle = translateNotificationText(title, 'notification.title');
                let patchedOptions = options;

                if (options && typeof options === 'object') {
                    patchedOptions = Object.assign({}, options);
                    if (options.body) {
                        patchedOptions.body = translateNotificationText(options.body, 'notification.body');
                    }
                }

                super(translatedTitle, patchedOptions);
            }
        }
        window.Notification = PatchedNotification;
    }

    // 禁区类名/属性特征
    const BLOCKED_CLASSES = ['monaco-editor', 'editor-container', 'terminal', 'output-view', 'debug-console', 'code-view', 'artifact-container', 'suggest-widget'];
    const BLOCKED_TAGS = ['SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'INPUT', 'TEXTAREA', 'SVG', 'CANVAS', 'SYMBOL', 'PATH'];

    function recordMissingTranslation(rawText, source = 'text', category = 'unmatched') {
        missingTranslationAudit.record(rawText, source, category);
    }

    if (typeof window !== 'undefined') {
        window.__setLocalizationAuditEnabled = (enabled, options) => missingTranslationAudit.setEnabled(enabled, options);
        window.__dumpMissingTranslations = function(asJson = true) {
            const report = missingTranslationAudit.dump();
            return asJson ? JSON.stringify(report, null, 2) : report;
        };
    }

    function norm(s) {
        if (!s) return '';
        return s.replace(/\s+/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim();
    }
