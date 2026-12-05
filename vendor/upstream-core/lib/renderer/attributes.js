    function translateAttributeValue(value) {
        const t = norm(value);
        if (!t) return value;
        const timerWait = translateTimerWaitCount(t);
        if (timerWait !== null) return timerWait === t ? value : timerWait;
        const translatedStablePrefix = translateStablePrefix(value);
        if (translatedStablePrefix !== value) return translatedStablePrefix;
        const translatedShortcutTooltip = translateQueueShortcutTooltip(value);
        if (translatedShortcutTooltip !== value) return translatedShortcutTooltip;
        if (map.has(t)) return map.get(t);
        if (lowerMap.has(t.toLowerCase())) return lowerMap.get(t.toLowerCase());
        const description = translateToolActivityDescription(value);
        if (description !== value) return description;
        const label = runtimeLabels.translateLabel(value);
        if (label !== null) return label;
        const asked = translateAskedQuestionText(null, t);
        if (asked !== t) return asked;
        const seeMore = t.match(/^See (\d+) more$/i);
        if (seeMore) return '再显示 ' + seeMore[1] + ' 项';
        const morePlugins = t.match(/^See (\d+) more plugins$/i);
        if (morePlugins) return '再显示 ' + morePlugins[1] + ' 个插件';
        const customizationActions = value.match(/^More actions for (.+)$/i);
        if (customizationActions) return customizationActions[1] + ' 的更多操作';
        const retry = translateModelRetryStatus(t);
        if (retry !== null) return retry === t ? value : retry;
        const announcementResult = translateAnnouncementRules(t);
        if (announcementResult !== null) return announcementResult === t ? value : announcementResult;
        const translatedScheduled = translateScheduledModelSentence(t);
        if (translatedScheduled !== t) return translatedScheduled;
        const translatedCompositeError = translateCompositeErrorText(value);
        if (translatedCompositeError !== value) return translatedCompositeError;
        if (/^Show (\d+) more(\.\.\.|…)$/i.test(t)) {
            return t.replace(/^Show (\d+) more(\.\.\.|…)$/i, (match, num) => {
                return "再显示 " + num + " 项...";
            });
        }
        if (/^See all \((\d+)\)$/i.test(t)) {
            return t.replace(/^See all \((\d+)\)$/i, (match, num) => {
                return "显示全部 (" + num + ")";
            });
        }
        if (/^(\+)?\s*(\d+)\s+more\s+lines?$/i.test(t)) {
            return t.replace(/^(\+)?\s*(\d+)\s+more\s+lines?$/i, (match, plus, num) => {
                return (plus ? '+' : '') + num + (plus ? ' 行' : ' 更多行');
            });
        }
        if (/^Load older messages, showing (\d+) of (\d+)$/i.test(t)) {
            return t.replace(/^Load older messages, showing (\d+) of (\d+)$/i, (match, shown, total) => {
                return "加载更早的消息，当前显示 " + shown + " / " + total;
            });
        }
        if (/^No more older messages, showing (\d+) of (\d+)$/i.test(t)) {
            return t.replace(/^No more older messages, showing (\d+) of (\d+)$/i, (match, shown, total) => {
                return "没有更早的消息，当前显示 " + shown + " / " + total;
            });
        }
        if (/^(\d+) tools? disabled$/i.test(t)) {
            return t.replace(/^(\d+) tools? disabled$/i, (match, num) => {
                return num + " 个工具已禁用";
            });
        }
        if (/^Updated\s+(.+)$/i.test(t)) {
            const prefix = map.get('Updated') || lowerMap.get('updated') || 'Updated';
            return value.replace(/^Updated\s+/i, prefix + ' ');
        }
        const tokenBreakdownMatch = t.match(/^(Rules|Skills|Mcp Tools):\s*([\d,]+)\s+tokens?$/i);
        if (tokenBreakdownMatch) {
            const labels = { rules: '规则', skills: '技能', 'mcp tools': 'MCP 工具' };
            return labels[tokenBreakdownMatch[1].toLowerCase()] + ': ' + tokenBreakdownMatch[2] + ' Token';
        }
        const translatedModelLabel = translateModelLevelLabel(t);
        if (translatedModelLabel !== t) return translatedModelLabel;
        if (/^(Scratch Files?|Artifacts?)(?:\s+(\d+))?(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(t)) {
            return t.replace(/^(Scratch Files?|Artifacts?)(?:\s+(\d+))?(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, name, count, arrow) => {
                const label = /^scratch/i.test(name) ? '临时文件' : '交付件';
                const countPart = count ? (' ' + count) : '';
                const arrowPart = arrow ? (' ' + arrow) : '';
                return label + countPart + arrowPart;
            });
        }
        if (/^(commands|command|searches|search|files|file|folders|folder|directories|directory|results|result|tasks|task|tools|tool|breakdowns|breakdown|messages|message|details|detail|options|option|warnings|warning|errors|error|changes|change|checkpoints|checkpoint|items|item|logs|log|skills|skill|snippets|snippet)(?:\s*([>›˅∨^]))$/i.test(t)) {
            return t.replace(/^(commands|command|searches|search|files|file|folders|folder|directories|directory|results|result|tasks|task|tools|tool|breakdowns|breakdown|messages|message|details|detail|options|option|warnings|warning|errors|error|changes|change|checkpoints|checkpoint|items|item|logs|log|skills|skill|snippets|snippet)(?:\s*([>›˅∨^]))$/i, (match, word, arrow) => {
                const nouns = {
                    command: '命令', commands: '命令',
                    search: '搜索', searches: '搜索',
                    file: '文件', files: '文件',
                    folder: '文件夹', folders: '文件夹',
                    directory: '目录', directories: '目录',
                    result: '结果', results: '结果',
                    task: '任务', tasks: '任务',
                    tool: '工具', tools: '工具',
                    breakdown: '分解项', breakdowns: '分解项',
                    message: '消息', messages: '消息',
                    detail: '详情', details: '详情',
                    option: '选项', options: '选项',
                    warning: '警告', warnings: '警告',
                    error: '错误', errors: '错误',
                    change: '更改', changes: '更改',
                    checkpoint: '检查点', checkpoints: '检查点',
                    item: '项', items: '项',
                    log: '日志', logs: '日志',
                    skill: '技能', skills: '技能',
                    snippet: '代码片段', snippets: '代码片段'
                };
                const tr = nouns[word.toLowerCase()] || word;
                return tr + ' ' + arrow;
            });
        }
        const translatedTimerExpired = translateTimerExpiredSummary(value);
        if (translatedTimerExpired !== value) return translatedTimerExpired;
        const completion = translateTaskCompletion(value);
        if (completion !== null) return completion;
        if (/^(\d+)\s+lines?\s+changed$/i.test(t)) {
            return t.replace(/^(\d+)\s+lines?\s+changed$/i, (match, num) => {
                return num + " 行已更改";
            });
        }
        if (/^(\d+)\s+lines?\s+added$/i.test(t)) {
            return t.replace(/^(\d+)\s+lines?\s+added$/i, (match, num) => {
                return "已添加 " + num + " 行";
            });
        }
        if (/^(\d+)\s+lines?\s+(?:deleted|removed)$/i.test(t)) {
            return t.replace(/^(\d+)\s+lines?\s+(?:deleted|removed)$/i, (match, num) => {
                return "已删除 " + num + " 行";
            });
        }
        if (/^Waiting (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i.test(t)) {
            return value.replace(/^Waiting (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                let trTarget = target;
                const tNorm = norm(target);
                if (map.has(tNorm)) trTarget = map.get(tNorm);
                else if (lowerMap.has(tNorm.toLowerCase())) trTarget = lowerMap.get(tNorm.toLowerCase());
                else if (/^subagents?$/i.test(target)) trTarget = '子智能体';
                else if (/^tasks?$/i.test(target)) trTarget = '任务';
                else if (/^agents?$/i.test(target)) trTarget = '智能体';
                else if (/^user\s+input$/i.test(target)) trTarget = '用户输入';
                else if (/^user\s+confirmation$/i.test(target)) trTarget = '用户确认';
                else if (/^user\s+feedback$/i.test(target)) trTarget = '用户反馈';
                else if (/^user\s+response$/i.test(target)) trTarget = '用户响应';
                else if (/^user\s+approval$/i.test(target)) trTarget = '用户批准';
                else if (/^approval$/i.test(target)) trTarget = '批准';
                else if (/^confirmation$/i.test(target)) trTarget = '确认';
                const space = /^[a-zA-Z0-9]/.test(trTarget) ? ' ' : '';
                return "正在等待" + space + trTarget + suffix;
            });
        }
        if (/^Wait (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i.test(t)) {
            return value.replace(/^Wait (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                let trTarget = target;
                const tNorm = norm(target);
                if (map.has(tNorm)) trTarget = map.get(tNorm);
                else if (lowerMap.has(tNorm.toLowerCase())) trTarget = lowerMap.get(tNorm.toLowerCase());
                else if (/^subagents?$/i.test(target)) trTarget = '子智能体';
                else if (/^tasks?$/i.test(target)) trTarget = '任务';
                else if (/^agents?$/i.test(target)) trTarget = '智能体';
                else if (/^user\s+input$/i.test(target)) trTarget = '用户输入';
                else if (/^user\s+confirmation$/i.test(target)) trTarget = '用户确认';
                else if (/^user\s+feedback$/i.test(target)) trTarget = '用户反馈';
                else if (/^user\s+response$/i.test(target)) trTarget = '用户响应';
                else if (/^user\s+approval$/i.test(target)) trTarget = '用户批准';
                else if (/^approval$/i.test(target)) trTarget = '批准';
                else if (/^confirmation$/i.test(target)) trTarget = '确认';
                const space = /^[a-zA-Z0-9]/.test(trTarget) ? ' ' : '';
                return "等待" + space + trTarget + suffix;
            });
        }
        const trRunning = translateSubagentRunningDetails(t);
        if (trRunning !== t) return trRunning;
        const trRatio = translateTaskProgressRatio(t);
        if (trRatio !== t) return trRatio;
        const trStatusKV = translateStatusKeyValue(t);
        if (trStatusKV !== t) return trStatusKV;
        if (/^Found(?:\s+(.+?))?(?:\s*[>›˅∨^▾▼])?$/i.test(t)) {
            const details = t.replace(/^Found\s*/i, '').replace(/\s*[>›˅∨^▾▼]$/, '');
            if (shouldKeepOriginalActivityDetails(details)) return value;
            return value.replace(/^Found(?:\s+(.+?))?(?:\s*([>›˅∨^▾▼]))?$/i, (match, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!details) return "已找到" + suffix;
                let transDetails = details;
                const dNorm = norm(details);
                if (map.has(dNorm)) transDetails = map.get(dNorm);
                else if (lowerMap.has(dNorm.toLowerCase())) transDetails = lowerMap.get(dNorm.toLowerCase());
                else transDetails = translateCountDetails(transDetails);
                return "已找到 " + transDetails + suffix;
            });
        }
        if (/^(\d+)\s+Side Questions?$/i.test(t)) {
            return t.replace(/^(\d+)\s+Side Questions?$/i, (match, num) => {
                return num + " 个附加提问";
            });
        }
        if (/^View\s+(\d+)\s+side questions?$/i.test(t)) {
            return t.replace(/^View\s+(\d+)\s+side questions?$/i, (match, num) => {
                return "查看 " + num + " 个附加提问";
            });
        }
        if (/^Send now:\s*(.+)$/i.test(t)) {
            return value.replace(/^Send now:\s*(.+)$/i, (match, target) => {
                return "立即发送: " + target;
            });
        }
        if (/^Edit:\s*(.+)$/i.test(t)) {
            return value.replace(/^Edit:\s*(.+)$/i, (match, target) => {
                return "编辑: " + target;
            });
        }
        if (/^Delete:\s*(.+)$/i.test(t)) {
            return value.replace(/^Delete:\s*(.+)$/i, (match, target) => {
                return "删除: " + target;
            });
        }
        if (/^Move to Group:\s*(.+)$/i.test(t)) {
            return value.replace(/^Move to Group:\s*(.+)$/i, (match, name) => {
                return "移动到分组: " + name;
            });
        }
        if (/^Side question failed:\s*(.+)$/i.test(t)) {
            return value.replace(/^Side question failed:\s*(.+)$/i, (match, err) => {
                return "附加提问失败: " + err;
            });
        }
        const dynamic = translateDynamicText(t, value);
        return dynamic === null ? value : dynamic;
    }

    function isAllowedBlockedUiText(value) {
        return /^Show (\d+) more(\.\.\.|…)$/i.test(value)
            || /^(\+)?\d+\s+more\s+lines?$/i.test(value)
            || value === 'Main Agent'
            || value === 'New Agent Script';
    }

    function translateFastpickShowMoreElement(node) {
        if (!node || typeof node.getAttribute !== 'function') return false;
        const id = node.getAttribute('id') || '';
        if (id.startsWith('fastpick-show-more-')) {
            const original = norm(node.textContent);
            const translated = translateAttributeValue(original);
            if (translated !== original) node.textContent = translated;
            return true;
        }
        const text = fastpickShowMoreText(node);
        if (text !== null) {
            const translated = text.replace(/^Show (\d+) more(\.\.\.|…)$/i, (match, num) => {
                return "再显示 " + num + " 项...";
            });
            if (node.textContent !== translated) node.textContent = translated;
            return true;
        }
        return false;
    }

    const TRANSLATABLE_ATTRS = [
        'placeholder', 'title', 'aria-label',
        'aria-description', 'aria-placeholder', 'aria-roledescription',
        'alt'
    ];

    function isTranslatableAttribute(name) {
        // Tooltip IDs, positioning, event names and other metadata are not UI text.
        return TRANSLATABLE_ATTRS.includes(name)
            || /^data-tooltip(?:-(?:content|text|title|caption|message|(?:[a-z0-9]+-)*label))?$/.test(name);
    }

    function translateAttributes(node, category = 'unmatched') {
        if (!node || typeof node.getAttribute !== 'function') return;
        const names = typeof node.getAttributeNames === 'function'
            ? node.getAttributeNames() : Array.from(node.attributes || [], item => item.name).filter(Boolean);
        for (const attr of new Set([...TRANSLATABLE_ATTRS, ...names.filter(isTranslatableAttribute)])) {
            if (attr === 'title' && node.getAttribute('data-ag-tool-card-raw-title') === 'true') continue;
            if (attr === 'aria-label' && node.getAttribute('data-ag-tool-card-raw-label') === 'true') continue;
            const v = node.getAttribute(attr);
            if (!v) continue;
            if (category === 'blocked') {
                recordMissingTranslation(v, attr, category);
                continue;
            }
            const translated = translateAttributeValue(v);
            if (translated !== v) node.setAttribute(attr, translated);
            else recordMissingTranslation(v, attr);
        }

        if (node.tagName && node.tagName.toUpperCase() === 'INPUT') {
            const type = (node.getAttribute('type') || '').toLowerCase();
            if (['button', 'submit', 'reset'].includes(type)) {
                const v = node.getAttribute('value');
                if (v) {
                    if (category === 'blocked') {
                        recordMissingTranslation(v, 'value', category);
                        return;
                    }
                    const translated = translateAttributeValue(v);
                    if (translated !== v) node.setAttribute('value', translated);
                    else recordMissingTranslation(v, 'value');
                }
            }
        }
    }
