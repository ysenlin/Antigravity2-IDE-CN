    RUNTIME_LABELS_PLACEHOLDER

    const toolActivityActions = {
        run: '运行', running: '运行', search: '搜索', searching: '搜索',
        check: '检查', checking: '检查', get: '获取', build: '构建', building: '构建',
        test: '测试', testing: '测试', verify: '验证', verifying: '验证',
        install: '安装', installing: '安装', update: '更新', updating: '更新',
        compile: '编译', compiling: '编译', deploy: '部署', deploying: '部署',
        fetch: '获取', fetching: '获取', sync: '同步', syncing: '同步',
        view: '查看', viewing: '查看', create: '创建', creating: '创建',
        decompress: '解压', decompressing: '解压', list: '列出', listing: '列出',
        analyze: '分析', analyzing: '分析', reading: '读取',
        write: '写入', writing: '写入', edit: '编辑', editing: '编辑',
        save: '保存', saving: '保存', delete: '删除', deleting: '删除'
    };

    function translatePluginBundleText(value, originalValue) {
        let match;
        if ((match = value.match(/^(\d+) (plugin|plugins), all already installed\. Adding the bundle installs plugins it gains later\.$/))) {
            if ((Number(match[1]) === 1) !== (match[2] === 'plugin')) return null;
            return `${match[1]} 个插件，均已安装。添加插件包时，今后新加入的插件也会自动安装。`;
        }
        if ((match = value.match(/^(\d+) (plugin|plugins)\. Adding the bundle installs plugins it gains later\.$/))) {
            if ((Number(match[1]) === 1) !== (match[2] === 'plugin')) return null;
            return `${match[1]} 个插件。添加插件包时，今后新加入的插件也会自动安装。`;
        }
        if ((match = value.match(/^(\d+) (plugin|plugins)\. Add bundle installs it\.$/))) {
            return Number(match[1]) === 1 && match[2] === 'plugin' ? '1 个插件。添加插件包即可安装。' : null;
        }
        if ((match = value.match(/^(\d+) (plugin|plugins)\. Add bundle installs all of them\.$/))) {
            return Number(match[1]) > 1 && match[2] === 'plugins' ? `${match[1]} 个插件。添加插件包即可全部安装。` : null;
        }
        if ((match = value.match(/^(\d+) (plugin|plugins)\. Add bundle installs (\d+); the ones you already have stay as they are\.$/))) {
            const total = Number(match[1]), remaining = Number(match[3]);
            return total > 1 && match[2] === 'plugins' && remaining > 0 && remaining < total
                ? `${total} 个插件。添加插件包会安装其中 ${remaining} 个，已安装的插件保持不变。` : null;
        }
        if ((match = value.match(/^(\d+) (plugin|plugins)\. Disabling or removing the bundle applies only to the ones it installed\.$/))) {
            if ((Number(match[1]) === 1) !== (match[2] === 'plugin')) return null;
            return `${match[1]} 个插件。停用或移除此插件包只会影响由它安装的插件。`;
        }
        if ((match = value.match(/^This plugin in (.+) may have looser code review\. Review its contents before adding the bundle\.$/))) {
            const raw = originalValue.trim();
            const name = raw.slice('This plugin in '.length, -' may have looser code review. Review its contents before adding the bundle.'.length);
            return `此插件包中的插件（${name}）可能未经过严格的代码审查。添加前请检查其内容。`;
        }
        if ((match = value.match(/^These plugins in (.+) may have looser code review\. Review their contents before adding the bundle\.$/))) {
            const raw = originalValue.trim();
            const name = raw.slice('These plugins in '.length, -' may have looser code review. Review their contents before adding the bundle.'.length);
            return `此插件包中的这些插件（${name}）可能未经过严格的代码审查。添加前请检查其内容。`;
        }
        return null;
    }

    function translateToolActivityTarget(action, details) {
        let target = norm(details);
        let actualDetails = details;
        let hadFor = false;
        if (/^search/i.test(action) && /^for\s+/i.test(target)) {
            hadFor = true;
            target = target.replace(/^for\s+/i, '').trim();
            actualDetails = details.replace(/^\s*for\s+/i, '');
        }
        if (/ing$/i.test(action) && isPureCountDetails(target)) return null;
        const exact = map.get(target) || lowerMap.get(target.toLowerCase());
        if (exact) return exact;
        if (/[一-鿿]/.test(target)) return actualDetails;
        if (isPureCountDetails(target) && !/ing$/i.test(action)) return translateCountDetails(actualDetails);
        // Explicit commands and query identifiers are payload, not English prose.
        // A fold arrow or a short sentence alone cannot establish that boundary.
        if (/^(?:node|npm|npx|pnpm|yarn|bun|deno|git|go|python[23]?|pip[23]?|cargo|rustc|pwsh|powershell|bash|zsh|sh)\s/i.test(target)
            || /^(?:[$@]|\.{1,2}\/|\/|[A-Za-z]:[\\/])/.test(target)
            || /^(?:\S+[\\/])+\S+$/.test(target)
            || /^[A-Z0-9]{2,5}$/.test(target)
            || /^[A-Za-z0-9]+(?:[-_.:][A-Za-z0-9]+)+$/.test(target)
            || (/^search/i.test(action) && (
                hadFor
                || /^(?:env$|GB\/T\s+\d+(?:-\d+)?(?:\s|$))/i.test(target)
                || /[A-Z]{2,}/.test(target)
                || /^[A-Z][A-Za-z0-9_.-]*(?:\s+[A-Za-z0-9_.:-]+)+$/.test(target)
            ))) return actualDetails;
        return null;
    }

    function translateToolActivityDescription(value) {
        if (!value) return value;
        const parts = value.trim().match(/^(.*?)(\s*[>›˅∨\^▼▶▸▾⌄])?$/s);
        const label = parts[1];
        const suffix = parts[2] || '';
        const streamMatch = label.match(/^(Started|Starting)\s*::\s*(.+)$/i);
        if (streamMatch) {
            const prefix = /^Started/i.test(streamMatch[1]) ? '已启动' : '正在启动';
            return prefix + ' :: ' + streamMatch[2] + suffix;
        }
        // Keep duration-setting and completion summaries on their existing paths.
        const timer = /^(?:Schedule\b|\d)/i.test(label) && !/:\s*Timer\b/i.test(label)
            ? translateTimerScheduleDescription(label) : label;
        if (timer !== label) return timer + suffix;
        const wait = label.match(/^(Wait|Waiting) (?:for|on) (.+)$/i);
        if (wait) {
            const duration = translateTimeSpan(wait[2]);
            if (duration !== null) return (/^Waiting$/i.test(wait[1]) ? '正在等待 ' : '等待 ') + duration + suffix;
        }
        const exitMatch = label.match(/^(.*?)(?:\s*([·•])\s*Exited with code\s+(-?\d+))$/i);
        if (exitMatch) {
            const translatedMain = translateToolActivityDescription(exitMatch[1]);
            return translatedMain + ' · 退出代码 ' + exitMatch[3] + suffix;
        }
        const singleExit = label.match(/^(?:([·•])\s*)?Exited with code\s+(-?\d+)$/i);
        if (singleExit) {
            return (singleExit[1] ? '· ' : '') + '退出代码 ' + singleExit[2] + suffix;
        }
        if (/^(?:Timed|Waiting)\s+(.+)$/i.test(label)) {
            const timedMatch = label.match(/^(Timed|Waiting)\s+(.+)$/i);
            const duration = translateTimeSpan(timedMatch[2]);
            if (duration !== null) {
                const prefix = timedMatch[1].toLowerCase() === 'waiting' ? '正在等待 ' : '耗时 ';
                return prefix + duration + suffix;
            }
        }
        const tense = label.match(/^(Listed|Listing|Checked|Checking|Located|Locating|Started|Starting|Printed|Printing|Verified|Verifying|Merged|Merging|Viewed|Viewing|Created|Creating|Ran|Running)\s+(.+)$/i);
        if (tense && !/\s(?:finished|completed)$/i.test(label)) {
            const baseVerbs = { listed: 'List', listing: 'List', checked: 'Check', checking: 'Check', located: 'Locate', locating: 'Locate', started: 'Start', starting: 'Start', printed: 'Print', printing: 'Print', verified: 'Verify', verifying: 'Verify', merged: 'Merge', merging: 'Merge', viewed: 'View', viewing: 'View', created: 'Create', creating: 'Create', ran: 'Run', running: 'Run' };
            const base = (baseVerbs[tense[1].toLowerCase()] || tense[1]) + ' ' + tense[2];
            const translated = translateToolActivityDescription(base);
            if (translated !== base) {
                if (translated.startsWith('正在')) return translated + suffix;
                const prefix = /ing$/i.test(tense[1]) ? '正在' : '已';
                return (prefix === '正在' && translated.startsWith('在') ? '正' : prefix) + translated + suffix;
            }
        }
        const knownSummary = /^(?:List|Find|Inspect|Check|Checked|Checking|Kill|Killed|Killing|Print|Atomic push|Verify|Get|Shallow|Run|Search|View|Create|Send|Sending|Sent|Decompress(?:ing|ed)?|Message from|Message to|Messaged|Messaging)\b/i.test(label)
            || /^(?:(?:Building|Testing) frontend|Test frontend build)$/i.test(label);
        const normalizedLabel = norm(label);
        let result = knownSummary ? (map.get(normalizedLabel) || lowerMap.get(normalizedLabel.toLowerCase()) || label) : label;
        let match;
        if (result === label) {
            if ((match = label.match(/^Message from (.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i))) {
                const roleStr = match[1];
                const innerArrow = match[2];
                const from = map.get(roleStr) || lowerMap.get(roleStr.toLowerCase()) || roleStr;
                const base = from === '主智能体' || from === '子智能体' ? `来自${from}的消息` : `来自 ${from} 的消息`;
                result = innerArrow ? `${base} ${innerArrow}` : base;
            } else if ((match = label.match(/^Message to (.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i))) {
                const roleStr = match[1];
                const innerArrow = match[2];
                const to = map.get(roleStr) || lowerMap.get(roleStr.toLowerCase()) || roleStr;
                const base = to === '主智能体' || to === '子智能体' ? `发送给${to}的消息` : `发送给 ${to} 的消息`;
                result = innerArrow ? `${base} ${innerArrow}` : base;
            } else if ((match = label.match(/^Messaged (.+)$/i))) {
                const target = map.get(match[1]) || lowerMap.get(match[1].toLowerCase()) || match[1];
                result = target === '主智能体' || target === '子智能体' ? `已向${target}发送消息` : `已向此目标发送消息：${target}`;
            } else if ((match = label.match(/^Messaging (.+)$/i))) {
                const target = map.get(match[1]) || lowerMap.get(match[1].toLowerCase()) || match[1];
                result = target === '主智能体' || target === '子智能体' ? `正在向${target}发送消息` : `正在向此目标发送消息：${target}`;
            } else if ((match = label.match(/^(Checked task|Check task|Checking task|Killed task|Kill task|Killing task|Sent input to task|Send input to task|Sending input to task)(?:\s+(.+))?$/i))) {
                const taskActionMap = {
                    'check task': '检查任务',
                    'checked task': '已检查任务',
                    'checking task': '正在检查任务',
                    'kill task': '终止任务',
                    'killed task': '已终止任务',
                    'killing task': '正在终止任务',
                    'send input to task': '向任务发送输入',
                    'sent input to task': '已向任务发送输入',
                    'sending input to task': '正在向任务发送输入',
                };
                const prefixZh = taskActionMap[match[1].toLowerCase()];
                if (prefixZh) {
                    if (!match[2]) {
                        result = prefixZh;
                    } else {
                        const target = translateToolActivityDescription(match[2]);
                        result = prefixZh + ' ' + target;
                    }
                }
            } else if ((match = label.match(/^(.+?) (?:finished|completed|was canceled)$/i))) {
                const isCanceled = /was canceled$/i.test(match[0]);
                const statusZh = isCanceled ? ' 已取消' : ' 已完成';
                const target = translateTaskLabel(match[1]);
                const activity = match[1].match(/^(\S+)\s+(.+)$/s);
                if (target !== match[1] || /[一-鿿]/.test(match[1])) result = (/ing$/i.test(activity && activity[1]) ? target.replace(/^正在/, '') : target) + statusZh;
                else if (activity && toolActivityActions[activity[1].toLowerCase()] && isPureCountDetails(activity[2])) {
                    result = toolActivityActions[activity[1].toLowerCase()] + ' ' + translateCountDetails(activity[2]) + statusZh;
                } else if (isCanceled) {
                    result = match[1] + statusZh;
                }
            } else if ((match = label.match(/^(.+?):\s*Command may require input$/i))) {
                result = translateToolActivityDescription(match[1]) + '：命令可能需要输入';
            } else if ((match = label.match(/^List scripts in (.+)$/i))) {
                result = '列出 ' + match[1] + ' 中的脚本';
            } else if ((match = label.match(/^List ([A-Za-z0-9_.-]+) (?:dirs|directories)$/i))) {
                result = '列出 ' + match[1] + ' 目录';
            } else if ((match = label.match(/^Check (\S+) CLI$/i))) {
                result = '检查 ' + match[1] + ' 命令行工具';
            } else if ((match = label.match(/^Locate (\S+) executable$/i))) {
                result = '定位 ' + match[1] + ' 可执行文件';
            } else if ((match = label.match(/^Start (\S+) device login$/i))) {
                result = '启动 ' + match[1] + ' 设备登录';
            } else if ((match = label.match(/^Checkout (\S+) branch$/i))) {
                result = '切换到 ' + match[1] + ' 分支';
            } else if ((match = label.match(/^Merge (\S+) to (\S+) with (--no-ff|no-ff)$/i))) {
                result = '使用 ' + match[3] + ' 将 ' + match[1] + ' 合并到 ' + match[2];
            } else if ((match = label.match(/^Force-create tag (\S+) on new (\S+) commit$/i))) {
                result = '在新的 ' + match[2] + ' 提交上强制创建标签 ' + match[1];
            } else if ((match = label.match(/^Check git graph on (\S+)$/i))) {
                result = '检查 ' + match[1] + ' 分支的 Git 提交图';
            } else if ((match = label.match(/^Atomic push with lease (\S+(?:\s+\S+)*)$/i))) {
                result = '使用租约保护原子推送 ' + match[1];
            } else if ((match = label.match(/^Check (\S+) does not contain (\S+) release commit$/i))) {
                result = '检查 ' + match[1] + ' 未包含 ' + match[2] + ' 的发布提交';
            } else if ((match = label.match(/^Check git status on (\S+)$/i))) {
                result = '检查 ' + match[1] + ' 分支的 Git 状态';
            } else if ((match = label.match(/^Fast-forward (\S+)$/i))) {
                result = '快进 ' + match[1] + ' 分支';
            } else if ((match = label.match(/^Fast-forwarding (\S+)$/i))) {
                result = '正在快进 ' + match[1] + ' 分支';
            } else if ((match = label.match(/^Update (\S+) and switch back$/i))) {
                result = '更新 ' + match[1] + ' 并切回';
            } else if ((match = label.match(/^Updating (\S+) and switching back$/i))) {
                result = '正在更新 ' + match[1] + ' 并切回';
            } else if ((match = label.match(/^Check (?:syntax|code) diff and dicts$/i))) {
                result = '检查语法、差异与词典';
            } else if ((match = label.match(/^Checking (?:syntax|code) diff and dicts$/i))) {
                result = '正在检查语法、差异与词典';
            } else if ((match = label.match(/^Test translation of the (\d+) phrases$/i))) {
                result = '测试这 ' + match[1] + ' 条短语的翻译';
            } else if ((match = label.match(/^Testing translation of the (\d+) phrases$/i))) {
                result = '正在测试这 ' + match[1] + ' 条短语的翻译';
            } else if ((match = label.match(/^(Searching|Search)\s+(.+?)\s+in\s+dicts?$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '在') + '词典中搜索 ' + match[2];
            } else if ((match = label.match(/^(Searching|Search)\s+(\S+)\s+dicts?$/i))) {
                const dictType = match[2].toLowerCase() === 'attachment' ? '附件词典' : match[2] + ' 词典';
                result = (/ing$/i.test(match[1]) ? '正在搜索' : '搜索') + dictType;
            } else if ((match = label.match(/^(Locating|Locate)\s+(.+?)\s+in\s+dict\s+(\d+)$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在词典 ' : '在词典 ') + match[3] + ' 中定位 ' + match[2];
            } else if ((match = label.match(/^(Viewing|View)\s+(?:the\s+)?dict\s+(\d+)\s+context$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '查看词典 ' + match[2] + ' 上下文';
            } else if ((match = label.match(/^(Viewing|View)\s+tool\s+activity\s+rules$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '查看工具活动规则';
            } else if ((match = label.match(/^(Viewing|View)\s+dynamic\s+errors?\s+rules$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '查看动态错误规则';
            } else if ((match = label.match(/^(Viewing|View)\s+(\S+)\s+(details|rules|context)$/i))) {
                const nouns = { details: '详情', rules: '规则', context: '上下文' };
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '查看 ' + match[2] + ' ' + nouns[match[3].toLowerCase()];
            } else if ((match = label.match(/^(Testing|Test)\s+fixtures\s+on\s+(\d+)\s+cases$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '针对 ' + match[2] + ' 个用例测试夹具';
            } else if ((match = label.match(/^(Testing|Test)\s+(\S+)\s+text\s+nodes?$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '测试 ' + match[2] + ' 文本节点';
            } else if ((match = label.match(/^(Debugging|Debug)\s+(\S+)$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '调试 ' + match[2];
            } else if ((match = label.match(/^(Securing|Secure)\s+(\S+)\s+against\s+(.+)$/i))) {
                const againstTarget = match[3].toLowerCase() === 'mixed prose' ? '混排文本' : match[3];
                result = (/ing$/i.test(match[1]) ? '正在针对' : '针对') + againstTarget + '加固 ' + match[2];
            } else if ((match = label.match(/^(Checking|Check)\s+(\S+)\s+(?:diff|difference)\s+and\s+dicts$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '检查 ' + match[2] + ' 差异与词典';
            } else if ((match = label.match(/^(Checking|Check)\s+(\S+)\s+(syntax|status|diff)$/i))) {
                const checkNouns = { syntax: '语法', status: '状态', diff: '差异' };
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '检查 ' + match[2] + ' ' + checkNouns[match[3].toLowerCase()];
            } else if ((match = label.match(/^(Switching|Switch)\s+to\s+(\S+)\s+branch$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '切换到 ' + match[2] + ' 分支';
            } else if ((match = label.match(/^(Pulling|Pull)\s+latest\s+changes$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '拉取最新更改';
            } else if ((match = label.match(/^(Pushing|Push)\s+changes\s+to\s+(\S+)$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '将更改推送到 ' + match[2];
            } else if ((match = label.match(/^(Fixing|Fix)\s+(\S+)\s+(?:issues?|bugs?|errors?)$/i))) {
                result = (/ing$/i.test(match[1]) ? '正在' : '') + '修复 ' + match[2] + ' 问题';
            } else if ((match = label.match(/^(\S+)\s+(.+)$/s)) && toolActivityActions[match[1].toLowerCase()]
                && !/^(?:Check|Checking|Get)$/i.test(match[1])) {
                // Slice from the original label so command spacing and quotes survive.
                const target = translateToolActivityTarget(match[1], match[2]);
                if (target !== null) result = (/ing$/i.test(match[1]) ? '正在' : '') + toolActivityActions[match[1].toLowerCase()] + ' ' + target;
            }
        }
        return result === label ? value : result + suffix;
    }

    function translateTaskLabel(str) {
        const label = str.trim();
        const exact = map.get(label) || lowerMap.get(label.toLowerCase());
        if (exact) return exact;
        return translateToolActivityDescription(str);
    }

    function translateModelLevelLabel(str, scope) {
        if (typeof str !== 'string') return str;
        const effortOnly = scope === true;
        const thinking = !effortOnly && str.match(/^((?:Claude )?(?:Opus|Sonnet|Haiku) \d+(?:\.\d+)*) \(Thinking\)$/);
        if (thinking) return thinking[1] + ' (思考)';
        // Prefer a whole standalone effort before trying a model-name prefix.
        const match = str.match(/^(?:(.*?\S)(\s+))??(?:\((Low|Medium|Extra High|XHigh|High|Extra|Max)\)|(Low|Medium|Extra High|XHigh|High|Extra|Max))$/i);
        if (!match) return str;
        const [, name = '', gap = '', parentheses, plain] = match;
        if ((effortOnly && name) || /[:：]$/.test(name)) return str;
        const level = parentheses || plain;
        // The new suffixes can also end ordinary prose. Require a verified model consumer when a name precedes them.
        if (name && scope !== 'model' && /^(?:Extra|Max)/i.test(level)) return str;
        const translated = map.get(level) || lowerMap.get(level.toLowerCase());
        if (!translated) return str;
        return name + gap + (parentheses ? '(' + translated + ')' : translated);
    }

    // Shared by action suffixes and queue-hint prefixes. Parse a complete key
    // chord, never arbitrary parenthesized prose; keep the original rendering.
    function isKeyboardShortcut(value) {
        let shortcut = value.trim();
        if (shortcut.startsWith('(') && shortcut.endsWith(')')) shortcut = shortcut.slice(1, -1).trim();
        const modifiers = shortcut.match(/^(?:(?:Ctrl|Alt|Shift|Cmd|Meta|Control|Option|Command)\s*\+\s*|[⌘⌥⇧⌃]\s*\+?\s*)+/i);
        const key = modifiers ? shortcut.slice(modifiers[0].length) : shortcut;
        return /^(?:[↵↩⏎⮐]|Enter|Return|Escape|Esc|Tab|Space|F(?:[1-9]|1\d|2[0-4]))$/i.test(key)
            || (!!modifiers && /^[A-Z0-9`]$/i.test(key));
    }

    function translateQueueShortcutTooltip(str) {
        const match = str.match(/^(.*?)(Sends immediately|Queues after the turn|On empty prompt, sends next in queue)(\s*)$/i);
        if (!match || (match[1].trim() && (!/\s$/.test(match[1]) || !isKeyboardShortcut(match[1])))) return str;
        const translated = map.get(match[2]) || lowerMap.get(match[2].toLowerCase());
        return translated ? match[1] + translated + match[3] : str;
    }

    function translateStablePrefix(str) {
        if (map.has(str) || lowerMap.has(str.toLowerCase())) return str;
        const scrollUnread = str.match(/^Scroll to Bottom \((\d+) unread\)$/i);
        if (scrollUnread) return '滚动到底部（' + scrollUnread[1] + ' 条未读）';
        const sendAll = str.match(/^Send all \((\d+)\)$/i);
        if (sendAll) return '全部发送 (' + sendAll[1] + ')';
        const childSubagents = str.match(/^(\s*)Child Subagents \((\d+)\)(\s*)$/i);
        if (childSubagents) return childSubagents[1] + '子智能体 (' + childSubagents[2] + ')' + childSubagents[3];
        const selectModelWith = str.match(/^(\s*)Select model with\s+(.+?)(\s*)$/i);
        if (selectModelWith && isKeyboardShortcut(selectModelWith[2])) {
            return selectModelWith[1] + '使用 ' + selectModelWith[2].trim() + ' 选择模型' + selectModelWith[3];
        }
        if (/^\d+ (?:image|video|audio) attachments?(?:(?:, |,? and )\d+ (?:image|video|audio) attachments?)*$/i.test(str)) {
            const mediaNames = { image: '图片', video: '视频', audio: '音频' };
            return str.replace(/(\d+) (image|video|audio) attachments?/gi, (_, count, media) => count + ' 个' + mediaNames[media.toLowerCase()] + '附件')
                .replace(/,? and /g, '和').replace(/, /g, '、');
        }
        const match = str.match(/^(\s*)(Send message|Skills Used|Cancel|Comment|Quote|Add Terminal|Continue|Queue message|New Tab|Delete|Confirm|Rename)\b/i);
        if (!match) return str;
        const suffix = str.slice(match[0].length).trim();
        if (suffix && (/^Skills Used$/i.test(match[2])
            ? !/^(?:\d+|\(\d+\))(?:\s*[>›˅∨\^▼▶▸▾⌄])?$/.test(suffix) : !isKeyboardShortcut(suffix))) return str;
        const translated = map.get(match[2]) || lowerMap.get(match[2].toLowerCase());
        return translated ? match[1] + translated + str.slice(match[0].length) : str;
    }
