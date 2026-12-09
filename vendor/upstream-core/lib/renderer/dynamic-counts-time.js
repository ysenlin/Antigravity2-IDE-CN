    function translateSplitRuntimeFragment(node, value) {
        const disclosure = translateSplitDisclosureCount(node);
        if (disclosure !== null) return disclosure;
        let scope = node && (node.parentElement || node.parentNode);
        if (/^\s*New\s*$/i.test(value)) {
            for (let depth = 0, cur = scope; cur && depth < 4; depth++, cur = cur.parentElement || cur.parentNode) {
                const testId = cur.getAttribute?.('data-testid') || '';
                if (testId === 'sidecar-new-button') break;
                const cls = String(cur.getAttribute?.('class') || cur.className || '');
                if ((cur.tagName !== 'BUTTON' && /\bbg-secondary\b/.test(cls) && /\btext-xs\b/.test(cls) && /\brounded(?:-[a-z0-9]+)?\b/.test(cls))
                    || testId === 'model-selector-item'
                    || testId === 'model-selector-effort-group'
                    || cur.getAttribute?.('data-model-base')
                    || cur.getAttribute?.('data-model-label')) {
                    return value.replace(/New/i, modelBadgeLabels.New);
                }
            }
        }
        const historyPrefix = /^(Load older messages, showing|No more older messages, showing)\s*$/i;
        if (!historyPrefix.test(value)
            && !/^(?:Child Subagents\s*\(|Add All\s*|\s*\d+\s*|(?:Defining|Defined)\s*|[A-Za-z0-9_.-]+ subagent|\s+of\s+|[,，]\s*(?:ran|read|searched|checked|listed|running|reading|searching|checking|listing)\s*)$/i.test(value)) {
            return null;
        }
        for (let depth = 0; scope && depth < 3; depth++, scope = scope.parentElement || scope.parentNode) {
            const whole = norm(getNodeText(scope));
            if (/^(?:Child Subagents|子智能体) \(\d+\)$/i.test(whole) && /^Child Subagents\s*\($/i.test(value)) {
                return value.replace(/Child Subagents/i, '子智能体');
            }
            if ((scope.tagName === 'BUTTON' || scope.getAttribute?.('role') === 'button')
                && /^(?:Add All|全部添加) \d+$/i.test(whole)) {
                if (/^Add All\s*$/i.test(value)) return value.replace(/Add All/i, '全部添加');
                // A late count insertion may be the only observed mutation.
                for (const child of scope.childNodes || []) {
                    if (child !== node && child.nodeType === 3 && /^Add All\s*$/i.test(child.nodeValue)) translateNode(child);
                }
            }
            // Definition rows split the verb and identifier with a CSS gap.
            if (/^(?:Defining|Defined|正在定义子智能体|已定义子智能体)\s*[A-Za-z0-9_.-]+ subagent(?:\s*[>›˅∨^▼])?$/i.test(whole)) {
                if (/^(Defining|Defined)\s*$/i.test(value)) return /^Defining/i.test(value) ? '正在定义子智能体 ' : '已定义子智能体 ';
                if (/^[A-Za-z0-9_.-]+ subagent$/i.test(value)) return value.replace(/ subagent$/i, '');
            }
            if (/^\d+\s+(?:of|\/)\s+\d+$/.test(whole) && /^\s+of\s+$/i.test(value)) return value.replace(/of/i, '/');
            if (/^(?:Load older messages, showing|No more older messages, showing|加载更早的消息，当前显示|没有更早的消息，当前显示)\s+\d+\s+(?:of|\/)\s+\d+$/i.test(whole)) {
                if (historyPrefix.test(value)) return value.replace(/Load older messages, showing|No more older messages, showing/i, word => /^Load/i.test(word) ? '加载更早的消息，当前显示' : '没有更早的消息，当前显示');
                if (/^\s+of\s+$/i.test(value)) return value.replace(/of/i, '/');
            }
            if (/^(?:(?:Explored|Exploring)\s+|已探索|正在探索)/i.test(whole) && /^[,，]\s*(?:ran|read|searched|checked|listed|running|reading|searching|checking|listing)\s*$/i.test(value)) {
                const remaining = whole.replace(/已探索|正在探索|已运行|正在运行|已读取|正在读取|个文件|文件|个命令|命令|个工具|工具|次搜索|搜索|个目录|目录/g, '');
                if (isPureCountDetails(remaining)) return translateCountDetails(value);
            }
        }
        // Recognized history prefixes with unknown counters must remain untouched.
        return historyPrefix.test(value) ? value : null;
    }

    function translateSplitDisclosureCount(node) {
        const siblings = node?.parentNode?.childNodes || node?.parentElement?.childNodes;
        if (!siblings || siblings.length !== 3 || Array.from(siblings).some(child => child.nodeType !== 3)) return null;
        const prefix = getToolActivityFragment(siblings[0]);
        if (!prefix || !/^(?:Show submitted|Show more|Generation Steps) \($/.test(prefix.source)) return null;
        const count = siblings[1].nodeValue;
        const translated = /^\d+$/.test(count) && siblings[2].nodeValue === ')' ? translateCountTimeRules(prefix.source + count + ')') : null;
        const rendered = translated === null ? prefix.source : translated.slice(0, -count.length - 1);
        // A count-only React update must also restore the original prefix for unknown input.
        prefix.rendered = rendered;
        if (prefix.node.nodeValue !== rendered) prefix.node.nodeValue = rendered;
        if (rendered !== prefix.source) translatedValues.set(prefix.node, rendered);
        else translatedValues.delete(prefix.node);
        return node === prefix.node ? rendered : node.nodeValue;
    }

    function translateSplitCountSuffix(element) {
        const nodes = [];
        const collect = (parent, depth) => {
            if (depth > 3 || nodes.length > 6 || isInLocalizationSkipZone(parent) || isInBlockedZone(parent)) return;
            for (const child of parent.childNodes || []) {
                if (nodes.length > 6) return;
                if (child.nodeType === 3) nodes.push(child);
                else collect(child, depth + 1);
            }
        };
        collect(element, 0);
        if (nodes.length < 3 || !/^(?:s|es|ies)$/.test(nodes[nodes.length - 1].nodeValue)) return;
        const whole = nodes.map(node => node.nodeValue).join('');
        const match = whole.match(/^(\d+\s+)([a-z]+)$/i);
        if (!match || !isPureCountDetails(whole)) return;
        const translatedNoun = translateCountDetails(whole).slice(match[1].length);
        let offset = 0, inserted = false;
        for (const node of nodes) {
            const end = offset + node.nodeValue.length;
            if (end > match[1].length) {
                const prefix = offset < match[1].length ? node.nodeValue.slice(0, match[1].length - offset) : '';
                node.nodeValue = prefix + (inserted ? '' : translatedNoun);
                inserted = true;
            }
            offset = end;
        }
    }

    function translateAskedQuestionText(node, value) {
        // Full labels use runtimeLabels; the UI also separates the prefix and
        // "1 question" with a CSS gap, so textContent has no space between them.
        if (!/^(?:Asking|Asked|(?:\d+\s+)?questions?|s)$/i.test(norm(value))) return value;
        let scope = node && (node.parentElement || node.parentNode);
        for (let depth = 0; scope && depth < 3; depth++, scope = scope.parentElement || scope.parentNode) {
            if (/^(?:Asking|Asked|正在询问|已询问)\s*\d+\s+(?:questions?|个问题)$/i.test(norm(getNodeText(scope)))) {
                return value.replace(/Asking|Asked|questions?/i, word => /^Asking$/i.test(word) ? '正在询问' : /^Asked$/i.test(word) ? '已询问' : '个问题');
            }
            // Completed cards omit Asked and split the count, noun and plural suffix.
            const headerClasses = typeof scope.parentElement?.className === 'string' ? scope.parentElement.className.split(/\s+/) : [];
            if (scope.tagName === 'SPAN'
                && ['border-b', 'text-secondary-foreground'].every(name => headerClasses.includes(name))
                && (headerClasses.includes('text-xs') || headerClasses.includes('text-sm'))
                && /^\d+\s+(?:questions?|个问题s?)$/i.test(norm(getNodeText(scope)))) {
                return /^s$/i.test(norm(value)) ? value.replace(/s/i, '') : value.replace(/questions?/i, '个问题');
            }
        }
        return value;
    }

    function translateSplitSendAllFragment(node, value) {
        if (!/^Send all\s*\($/i.test(norm(value))) return null;
        let scope = node && (node.parentElement || node.parentNode);
        for (let depth = 0; scope && depth < 4; depth++, scope = scope.parentElement || scope.parentNode) {
            if (/^(?:Send all|全部发送) \(\d+\)$/i.test(norm(getNodeText(scope)))) {
                return value.replace(/Send all/i, '全部发送');
            }
        }
        return null;
    }

    function translateSplitSeeAllFragment(node, value) {
        if (!value) return value;
        const normalized = norm(value);
        // Only the complete short label establishes context for split See/N/more.
        if (/^(?:See|more)$/i.test(normalized)) {
            let scope = node && (node.parentElement || node.parentNode);
            for (let depth = 0; scope && depth < 4; depth++, scope = scope.parentElement || scope.parentNode) {
                if (/^(?:See|再显示) \d+ (?:more|项)$/i.test(norm(getNodeText(scope)))) {
                    return value.replace(/See|more/i, word => /^See$/i.test(word) ? '再显示' : '项');
                }
            }
        }
        // 整串 See all (N) 交给 translateCountTimeRules。
        if (/^See all \(\d+\)$/i.test(normalized)) return value;

        const fragmentMatch = value.match(/^(\s*)See all(\s*\(?)(\s*)$/i);
        if (!fragmentMatch) return value;

        let context = node && (node.parentElement || node.parentNode);
        let combined = '';
        for (let depth = 0; context && depth < 4; depth++) {
            combined = norm(getNodeText(context));
            if (/See all \(\d+\)/i.test(combined)) break;
            context = context.parentElement || context.parentNode;
        }
        if (!/See all \(\d+\)/i.test(combined)) return value;

        return fragmentMatch[1] + '显示全部' + fragmentMatch[2] + fragmentMatch[3];
    }

    // 设置里 "Type / and select plan to ..." 被拆成英文碎句 + / 、 plan 两个 pill。
    // 返回 null 表示不处理；返回字符串表示采用该结果（可等于原文以保留命令名）。
    function translateSplitPlanHintFragment(node, value) {
        if (!value) return null;
        const normalized = norm(value);
        const isSlashPill = normalized === '/' || /^\/$/.test(normalized);
        const isPlanCommand = /^plan$/i.test(normalized);
        const typeFragment = value.match(/^(\s*)Type(\s*)$/i);
        const selectFragment = value.match(/^(\s*)and select(\s*)$/i);
        const tailFragment = value.match(/^(\s*)to have the agent generate a plan(\.?)$/i);
        if (!isSlashPill && !isPlanCommand && !typeFragment && !selectFragment && !tailFragment) {
            return null;
        }

        let context = node && (node.parentElement || node.parentNode);
        let combined = '';
        const planHintContext = /(?:Type|输入)\s*\/\s*(?:and select|并选择)\s*plan\s*(?:to have the agent generate a plan\.?|，让智能体生成计划。?)/i;
        for (let depth = 0; context && depth < 4; depth++) {
            combined = norm(getNodeText(context));
            if (planHintContext.test(combined)) break;
            context = context.parentElement || context.parentNode;
        }
        if (!planHintContext.test(combined)) {
            return null;
        }

        if (isSlashPill || isPlanCommand) return value;
        // React 常把空格做在 pill 的 margin 里，文本节点本身无空格；输出时补回可读空格。
        if (typeFragment) return typeFragment[1] + '输入 ';
        if (selectFragment) return selectFragment[1].replace(/\s+$/, '') + ' 并选择 ';
        return '，让智能体生成计划。';
    }

    function translateSplitMoreLinesFragment(node, value) {
        if (!value) return null;
        const trimmed = value.trim();
        if (trimmed !== 'more' && trimmed !== 'lines' && trimmed !== 'line' && trimmed !== 'more lines' && trimmed !== 'more line') {
            return null;
        }

        const parent = node && (node.parentElement || node.parentNode);
        if (!parent) return null;
        const parentText = norm(getNodeText(parent));
        // Must be the collapsed diff lines fold widget whose text strictly starts with '+' and count
        if (!/^\+\s*\d+\s*(?:more\s+)?(?:lines?|行)(?:\s*\+\d+)*$/i.test(parentText) &&
            !/^\+\s*\d+\s*(?:more\s+)?(?:lines?|行)/i.test(parentText)) {
            return null;
        }

        if (trimmed === 'more') return '';
        if (trimmed === 'lines' || trimmed === 'line' || trimmed === 'more lines' || trimmed === 'more line') return '行';
        return null;
    }

    function translateRelativeTime(valNorm) {
        if (!valNorm || typeof valNorm !== 'string') return null;
        const trimmed = valNorm.trim();
        if (/^(?:just now|now)$/i.test(trimmed)) return '刚刚';
        if (/^a moment ago$/i.test(trimmed)) return '刚刚';
        if (/^a few seconds? ago$/i.test(trimmed)) return '几秒前';
        if (/^a second ago$/i.test(trimmed)) return '1秒前';
        if (/^a minute ago$/i.test(trimmed)) return '1分钟前';
        if (/^an hour ago$/i.test(trimmed)) return '1小时前';
        if (/^a day ago$/i.test(trimmed)) return '1天前';
        if (/^a week ago$/i.test(trimmed)) return '1周前';
        if (/^a month ago$/i.test(trimmed)) return '1个月前';
        if (/^a year ago$/i.test(trimmed)) return '1年前';

        const shortMatch = trimmed.match(/^(\d+)\s*(s|m|h|d|w|mo|yr?)\s+ago$/i);
        if (shortMatch) {
            const units = { s: '秒前', m: '分钟前', h: '小时前', d: '天前', w: '周前', mo: '个月前', y: '年前', yr: '年前' };
            const u = units[shortMatch[2].toLowerCase()];
            if (u) return shortMatch[1] + u;
        }

        const longMatch = trimmed.match(/^(\d+)\s+(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\s+ago$/i);
        if (longMatch) {
            const u = longMatch[2].toLowerCase();
            let uZh = '';
            if (/^s/i.test(u)) uZh = '秒前';
            else if (/^min/i.test(u)) uZh = '分钟前';
            else if (/^h/i.test(u)) uZh = '小时前';
            else if (/^d/i.test(u)) uZh = '天前';
            else if (/^w/i.test(u)) uZh = '周前';
            else if (/^month/i.test(u)) uZh = '个月前';
            else if (/^year/i.test(u)) uZh = '年前';
            if (uZh) return longMatch[1] + uZh;
        }

        const bareShortMatch = trimmed.match(/^(\d+)(s|m|h|d|w|mo|yr?)$/i);
        if (bareShortMatch) {
            const units = { s: '秒前', m: '分钟前', h: '小时前', d: '天前', w: '周前', mo: '个月前', y: '年前', yr: '年前' };
            const u = units[bareShortMatch[2].toLowerCase()];
            if (u) return bareShortMatch[1] + u;
        }
        return null;
    }

    function translateTimerWaitCount(value) {
        const count = /^Waiting for ([2-9]|[1-9]\d+) timers$/.exec(value);
        if (count) return '正在等待 ' + count[1] + ' 个定时器';
        if (/^Waiting for \d+ timers?\b/i.test(value)) return value;
        return null;
    }

    function translateCountTimeRules(valNorm) {
        const timerWait = translateTimerWaitCount(valNorm);
        if (timerWait !== null) return timerWait;
        const relTime = translateRelativeTime(valNorm);
        if (relTime !== null) return relTime;
        if (/^Started voice chat\s*[\u00b7·]\s*(.+)$/i.test(valNorm)) {
            return valNorm.replace(/^Started voice chat\s*[\u00b7·]\s*(.+)$/i, (match, time) => {
                return '已开始语音通话 · ' + time;
            });
        }
        if (/^Stopped voice chat\s*[\u00b7·]\s*(.+)$/i.test(valNorm)) {
            return valNorm.replace(/^Stopped voice chat\s*[\u00b7·]\s*(.+)$/i, (match, duration) => {
                const translated = translateTimeSpan(duration);
                return '已结束语音通话 · ' + (translated !== null ? translated : duration);
            });
        }
        if (/^Voice chat\s*[\u00b7·]\s*(.+?)\s*[\u00b7·]\s*(.+)$/i.test(valNorm)) {
            return valNorm.replace(/^Voice chat\s*[\u00b7·]\s*(.+?)\s*[\u00b7·]\s*(.+)$/i, (match, time, duration) => {
                const translated = translateTimeSpan(duration);
                return '语音通话 · ' + time + ' · ' + (translated !== null ? translated : duration);
            });
        }
        const disclosure = valNorm.match(/^(Show submitted|Show more|Generation Steps) \((\d+)\)$/);
        if (disclosure) return { 'Show submitted': '显示已提交', 'Show more': '显示更多', 'Generation Steps': '生成步骤' }[disclosure[1]] + ' (' + disclosure[2] + ')';
        const earlierSteps = valNorm.match(/^Show (\d+) earlier steps?$/);
        if (earlierSteps) return '显示 ' + earlierSteps[1] + ' 个更早的步骤';
        const olderMessages = valNorm.match(/^No messages in last (\d+) steps(?: — load older|, load older| · (Load more))$/);
        if (olderMessages) {
            const action = olderMessages[2] ? ' · 加载更多' : '，加载更早的消息';
            return '最近 ' + olderMessages[1] + ' 步中没有消息' + action;
        }
        const olderMessageNotice = valNorm.match(/^No visible messages in last (\d+) steps\. Activate Load older messages to continue\.$/);
        if (olderMessageNotice) {
            return '最近 ' + olderMessageNotice[1] + ' 步中没有可见消息。选择“加载更早的消息”以继续。';
        }
        const filters = valNorm.match(/^Sort and filter conversations \((\d+) active\)$/);
        if (filters) return '排序和筛选会话（' + filters[1] + ' 项已启用）';
        const addAll = valNorm.match(/^Add All (\d+)$/i);
        if (addAll) return '全部添加 ' + addAll[1];
        const comments = valNorm.match(/^(\d+) Comments?$/);
        if (comments) return comments[1] + ' 条评论';
        const version = valNorm.match(/^Version (\d+(?:\.\d+){2,3}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/i);
        if (version) return '版本 ' + version[1];
        const seeMore = valNorm.match(/^See (\d+) more$/i);
        if (seeMore) return '再显示 ' + seeMore[1] + ' 项';
        if (/^(\d+) tools? enabled$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+) tools? enabled$/i, (match, num) => {
                return num + " 个工具已启用";
            });
        } else if (/^(\d+) tools? disabled$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+) tools? disabled$/i, (match, num) => {
                return num + " 个工具已禁用";
            });
        } else if (/^Show (\d+) breakdowns?$/i.test(valNorm)) {
            return valNorm.replace(/^Show (\d+) breakdowns?$/i, (match, num) => {
                return "显示 " + num + " 个分解项";
            });
        } else if (/^(\d+) tools?$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+) tools?$/i, (match, num) => {
                return num + " 个工具";
            });
        } else if (/^Rules \((\d+)\)$/i.test(valNorm)) {
            return valNorm.replace(/^Rules \((\d+)\)$/i, (match, num) => {
                return "规则 (" + num + ")";
            });
        } else if (/^Show (\d+) more(\.\.\.|…)?$/i.test(valNorm)) {
            return valNorm.replace(/^Show (\d+) more(\.\.\.|…)?$/i, (match, num, dots) => {
                return "再显示 " + num + " 项" + (dots ? "..." : "");
            });
        } else if (/^(\+)?\s*(\d+)\s+more\s+lines?$/i.test(valNorm)) {
            return valNorm.replace(/^(\+)?\s*(\d+)\s+more\s+lines?$/i, (match, plus, num) => {
                return (plus ? '+' : '') + num + (plus ? ' 行' : ' 更多行');
            });
        } else if (/^Load older messages, showing (\d+) of (\d+)$/i.test(valNorm)) {
            return valNorm.replace(/^Load older messages, showing (\d+) of (\d+)$/i, (match, shown, total) => {
                return "加载更早的消息，当前显示 " + shown + " / " + total;
            });
        } else if (/^No more older messages, showing (\d+) of (\d+)$/i.test(valNorm)) {
            return valNorm.replace(/^No more older messages, showing (\d+) of (\d+)$/i, (match, shown, total) => {
                return "没有更早的消息，当前显示 " + shown + " / " + total;
            });
        } else if (/^See all \((\d+)\)$/i.test(valNorm)) {
            return valNorm.replace(/^See all \((\d+)\)$/i, (match, num) => {
                return "显示全部 (" + num + ")";
            });
        } else if (/^Available AI Credits: (\d+)$/i.test(valNorm)) {
            return valNorm.replace(/^Available AI Credits: (\d+)$/i, (match, num) => {
                return "可用 AI 额度: " + num;
            });
        } else if (/^(\d+)\s+Side Questions?$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s+Side Questions?$/i, (match, num) => {
                return num + " 个附加提问";
            });
        } else if (/^Side Questions?\s*\((\d+)\)$/i.test(valNorm)) {
            return valNorm.replace(/^Side Questions?\s*\((\d+)\)$/i, (match, num) => {
                return "附加提问 (" + num + ")";
            });
        } else if (/^View\s+(\d+)\s+side questions?$/i.test(valNorm)) {
            return valNorm.replace(/^View\s+(\d+)\s+side questions?$/i, (match, num) => {
                return "查看 " + num + " 个附加提问";
            });
        } else if (/^Thought for (.+?)(?:[\s.…]*[>›˅∨^])?$/i.test(valNorm)) {
            return valNorm.replace(/^Thought for (.+?)(?:[\s.…]*([>›˅∨^]))?$/i, (match, time, arrow) => {
                let dots = '';
                if (time.endsWith('...') || time.endsWith('…')) {
                    dots = time.endsWith('...') ? '...' : '…';
                    time = time.replace(/[.…]+$/, '').trim();
                }
                const suffix = arrow ? (" " + arrow) : "";
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "已思考 " + duration + dots + suffix;
            });
        } else if (/^Thinking for (.+?)(?:[\s.…]*[>›˅∨^])?$/i.test(valNorm)) {
            return valNorm.replace(/^Thinking for (.+?)(?:[\s.…]*([>›˅∨^]))?$/i, (match, time, arrow) => {
                let dots = '';
                if (time.endsWith('...') || time.endsWith('…')) {
                    dots = time.endsWith('...') ? '...' : '…';
                    time = time.replace(/[.…]+$/, '').trim();
                }
                const suffix = arrow ? (" " + arrow) : "";
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "正在思考 " + duration + dots + suffix;
            });
        } else if (/^Working for (.+?)(?:[\s.…]*[>›˅∨^])?$/i.test(valNorm)) {
            return valNorm.replace(/^Working for (.+?)(?:[\s.…]*([>›˅∨^]))?$/i, (match, time, arrow) => {
                let dots = '';
                if (time.endsWith('...') || time.endsWith('…')) {
                    dots = time.endsWith('...') ? '...' : '…';
                    time = time.replace(/[.…]+$/, '').trim();
                }
                const suffix = arrow ? (" " + arrow) : "";
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "正在工作 " + duration + dots + suffix;
            });
        } else if (translateSubagentRunningDetails(valNorm) !== valNorm) {
            return translateSubagentRunningDetails(valNorm);
        } else if (translateTaskProgressRatio(valNorm) !== valNorm) {
            return translateTaskProgressRatio(valNorm);
        } else if (translateStatusKeyValue(valNorm) !== valNorm) {
            return translateStatusKeyValue(valNorm);
        } else if (/^(?:Found\s+)?(\d+)\s+(subagents?|agents?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(valNorm)) {
            return valNorm.replace(/^(Found\s+)?(\d+)\s+(subagents?|agents?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, found, num, noun, arrow) => {
                const nounZh = /^subagent/i.test(noun) ? '个子智能体' : '个智能体';
                const prefix = found ? '已找到 ' : '';
                const suffix = arrow ? (' ' + arrow) : '';
                return prefix + num + ' ' + nounZh + suffix;
            });
        } else if (/^Skills Used(?:\s+(\d+))?(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(valNorm)) {
            return valNorm.replace(/^Skills Used(?:\s+(\d+))?(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, count, arrow) => {
                const countPart = count ? (' ' + count) : '';
                const arrowPart = arrow ? (' ' + arrow) : '';
                return '已使用技能' + countPart + arrowPart;
            });
        } else if (/^(Scratch Files?|Artifacts?)(?:\s+(\d+))?(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(valNorm)) {
            return valNorm.replace(/^(Scratch Files?|Artifacts?)(?:\s+(\d+))?(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, name, count, arrow) => {
                const label = /^scratch/i.test(name) ? '临时文件' : '交付件';
                const countPart = count ? (' ' + count) : '';
                const arrowPart = arrow ? (' ' + arrow) : '';
                return label + countPart + arrowPart;
            });
        } else if (/^(commands|command|searches|search|files|file|folders|folder|directories|directory|results|result|tasks|task|subagents|subagent|agents|agent|tools|tool|breakdowns|breakdown|messages|message|details|detail|options|option|warnings|warning|errors|error|changes|change|checkpoints|checkpoint|items|item|logs|log|skills|skill|snippets|snippet)(?:\s*([>›˅∨\^▼▶▸▾⌄]))$/i.test(valNorm)) {
            return valNorm.replace(/^(commands|command|searches|search|files|file|folders|folder|directories|directory|results|result|tasks|task|subagents|subagent|agents|agent|tools|tool|breakdowns|breakdown|messages|message|details|detail|options|option|warnings|warning|errors|error|changes|change|checkpoints|checkpoint|items|item|logs|log|skills|skill|snippets|snippet)(?:\s*([>›˅∨\^▼▶▸▾⌄]))$/i, (match, word, arrow) => {
                const nouns = {
                    command: '命令', commands: '命令',
                    search: '搜索', searches: '搜索',
                    file: '文件', files: '文件',
                    folder: '文件夹', folders: '文件夹',
                    directory: '目录', directories: '目录',
                    result: '结果', results: '结果',
                    task: '任务', tasks: '任务',
                    subagent: '子智能体', subagents: '子智能体',
                    agent: '智能体', agents: '智能体',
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
        } else if (/^(\d+\s+(?:scratch\s+files?|artifacts?|files?|folders?|directories|directory|results?|searches|search|commands?|actions?|tasks?|subagents?|agents?|tools?|breakdowns?|messages?|details?|options?|warnings?|errors?|changes?|checkpoints?|items?|logs?|skills?|snippets?)(?:(?:,\s*|\s+and\s+|\s+)\d+\s+(?:scratch\s+files?|artifacts?|files?|folders?|directories|directory|results?|searches|search|commands?|actions?|tasks?|subagents?|agents?|tools?|breakdowns?|messages?|details?|options?|warnings?|errors?|changes?|checkpoints?|items?|logs?|skills?|snippets?))*)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+\s+(?:scratch\s+files?|artifacts?|files?|folders?|directories|directory|results?|searches|search|commands?|actions?|tasks?|subagents?|agents?|tools?|breakdowns?|messages?|details?|options?|warnings?|errors?|changes?|checkpoints?|items?|logs?|skills?|snippets?)(?:(?:,\s*|\s+and\s+|\s+)\d+\s+(?:scratch\s+files?|artifacts?|files?|folders?|directories|directory|results?|searches|search|commands?|actions?|tasks?|subagents?|agents?|tools?|breakdowns?|messages?|details?|options?|warnings?|errors?|changes?|checkpoints?|items?|logs?|skills?|snippets?))*)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                return translateCountDetails(details) + suffix;
            });
        } else if (/^((?:\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)(?:\s+\d+\s*(?:hours?|hrs?|minutes?|mins?|seconds?|secs?))*(?:\s+\d+\s*(?:seconds?|secs?))*|\d+m\s*\d+s|\d+(?:s|m|h|d)))(?:\s*([>›˅∨\^▼▶▸▾⌄]))$/i.test(valNorm) || /^(\d+\s+(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)(?:\s+\d+\s+(?:hours?|hrs?|minutes?|mins?|seconds?|secs?))*)$/i.test(valNorm)) {
            return valNorm.replace(/^(.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, time, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : duration + suffix;
            });
        } else if (/^Worked for (.+?)(?:[\s.…]*[>›˅∨\^▼▶▸▾⌄])?$/i.test(valNorm)) {
            return valNorm.replace(/^Worked for (.+?)(?:[\s.…]*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, time, arrow) => {
                let dots = '';
                if (time.endsWith('...') || time.endsWith('…')) {
                    dots = time.endsWith('...') ? '...' : '…';
                    time = time.replace(/[.…]+$/, '').trim();
                }
                const suffix = arrow ? (" " + arrow) : "";
                // The Native duration formatter can already supply Chinese units.
                const localized = /^(?:\d+(?:\.\d+)?\s*(?:毫秒|秒|分钟|小时|天)(?:\s+|$))+$/.test(time);
                const duration = localized ? time : translateTimeSpan(time);
                return duration === null ? valNorm : "已工作 " + duration + dots + suffix;
            });
        } else if (/^Upload all local \((\d+)\)$/.test(valNorm)) {
            return valNorm.replace(/^Upload all local \((\d+)\)$/, '上传全部本地项 ($1)');
        } else if (/^Updated (?:(?:\d{1,2}月\d{1,2}日|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+\d{1,2}|\d{1,2}\/\d{1,2}),\s+)?\d{1,2}:\d{2}(?:\s*[AP]M)?$/i.test(valNorm)) {
            return valNorm.replace(/^Updated /i, '更新于 ');
        } else if (/^(?:Last|Past)\s+(\d+(?:\.\d+)?)\s+(days?|hours?|hrs?|weeks?|months?|minutes?|mins?)$/i.test(valNorm)) {
            return valNorm.replace(/^(Last|Past)\s+(\d+(?:\.\d+)?)\s+(days?|hours?|hrs?|weeks?|months?|minutes?|mins?)$/i, (match, prefix, num, unit) => {
                const pTr = prefix.toLowerCase() === 'last' ? '最近 ' : '过去 ';
                const u = unit.toLowerCase();
                let uTr = unit;
                if (/^days?$/i.test(u)) uTr = '天';
                else if (/^(?:hours?|hrs?)$/i.test(u)) uTr = '小时';
                else if (/^weeks?$/i.test(u)) uTr = '周';
                else if (/^months?$/i.test(u)) uTr = '个月';
                else if (/^(?:minutes?|mins?)$/i.test(u)) uTr = '分钟';
                return pTr + num + ' ' + uTr;
            });
        }
        return null;
    }
