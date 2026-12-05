    function getPreviousMeaningfulSibling(node) {
        const parent = node && (node.parentNode || node.parentElement);
        if (!parent || !parent.childNodes) return null;
        const siblings = parent.childNodes;
        let index = -1;
        for (let i = 0; i < siblings.length; i++) {
            if (siblings[i] === node) {
                index = i;
                break;
            }
        }
        if (index !== -1) {
            for (let i = index - 1; i >= 0; i--) {
                if (norm(getNodeText(siblings[i]))) return siblings[i];
            }
        }
        return null;
    }

    function getAdjacentMeaningfulSibling(node, direction) {
        let current = node;
        for (let depth = 0; current && depth < 3; depth++) {
            const parent = current.parentNode || current.parentElement;
            if (!parent || !parent.childNodes) return null;
            const siblings = Array.from(parent.childNodes);
            const index = siblings.indexOf(current);
            const candidates = direction > 0 ? siblings.slice(index + 1) : siblings.slice(0, index).reverse();
            const sibling = candidates.find(sibling => norm(getNodeText(sibling)));
            if (sibling) return sibling;
            // Read fragments within a control, but never cross its boundary.
            if (/^(BUTTON|A)$/i.test(parent.tagName || '')) return null;
            current = parent;
        }
        return null;
    }

    const toolActivityFragments = new WeakMap();
    function getToolActivityFragment(node) {
        if (!node || isInBlockedZone(node) || isInLocalizationSkipZone(node)) return null;
        if (node.nodeType !== 3) {
            const meaningful = Array.from(node.childNodes || []).filter(child => norm(getNodeText(child)));
            if (meaningful.length !== 1) return null;
            return getToolActivityFragment(meaningful[0]);
        }
        let fragment = toolActivityFragments.get(node);
        if (!fragment || fragment.rendered !== node.nodeValue) {
            fragment = { node, source: node.nodeValue, rendered: node.nodeValue };
            toolActivityFragments.set(node, fragment);
        }
        return fragment;
    }

    function translateSplitTaskActivityText(node, value) {
        if (!value) return null;
        const current = getToolActivityFragment(node);
        if (!current) return null;
        const source = norm(current.source);
        const isCompletion = /^(?:finished|completed)$/i.test(source);
        let prefix = current;
        let details;
        if (toolActivityActions[source.toLowerCase()]) {
            details = getToolActivityFragment(getAdjacentMeaningfulSibling(node, 1));
        } else {
            details = isCompletion ? getToolActivityFragment(getAdjacentMeaningfulSibling(node, -1)) : current;
            prefix = details && getToolActivityFragment(getAdjacentMeaningfulSibling(details.node, -1));
        }
        if (!prefix || !details || prefix === details) return null;
        if (/^(?:Updated|Created|Started|Finished|Completed)\s+\d+[:/]/i.test(details.source.trim())) return null;
        const action = norm(prefix.source);
        const translatedAction = toolActivityActions[action.toLowerCase()];
        if (!translatedAction) return null;
        const combined = action + ' ' + details.source.trim();
        // A shortcut keycap is not the description of a tool activity.
        if (translateStablePrefix(combined) !== combined) return null;
        const translated = translateToolActivityDescription(combined);
        const displayAction = translated.startsWith('正在' + translatedAction) ? '正在' + translatedAction : translatedAction;
        const matched = translated !== combined && translated.startsWith(displayAction);
        const prefixValue = matched ? prefix.source.replace(/\S+/, displayAction) + (/\s$/.test(prefix.source) ? '' : ' ') : prefix.source;
        const detailsValue = matched ? details.source.replace(/\S(?:[\s\S]*\S)?/, translated.slice(displayAction.length).trimStart()) : details.source;
        // React can update only the description. Keep original fragments so an
        // unknown replacement restores its prefix instead of leaving mixed prose.
        for (const [fragment, rendered] of [[prefix, prefixValue], [details, detailsValue]]) {
            fragment.rendered = rendered;
            if (fragment.node.nodeValue !== rendered) fragment.node.nodeValue = rendered;
            if (rendered !== fragment.source) translatedValues.set(fragment.node, rendered);
            else translatedValues.delete(fragment.node);
        }
        if (isCompletion) return matched ? value.replace(/finished|completed/i, '已完成') : current.source;
        return current.rendered;
    }

    function translateTaskActivityText(node, value) {
        if (!value) return value;
        const description = translateToolActivityDescription(value);
        if (description !== value) return description;

        if (/^\s*(?:Checked|Check|Killed|Kill|Checking|Killing) task(?=\s|$)/i.test(value)) {
            return value.replace(/^(\s*)(Checked|Check|Killed|Kill|Checking|Killing) task(?=\s|$)/i, (match, leading, action) => {
                const map = {
                    check: '检查任务',
                    checked: '已检查任务',
                    checking: '正在检查任务',
                    kill: '终止任务',
                    killed: '已终止任务',
                    killing: '正在终止任务',
                };
                return leading + (map[action.toLowerCase()] || action);
            });
        }
        if (/^\s*(?:Sent|Sending|Send) input to task(?=\s|$)/i.test(value)) {
            return value.replace(/^(\s*)(Sent|Sending|Send) input to task(?=\s|$)/i, (match, leading, action) => {
                const map = {
                    send: '向任务发送输入',
                    sent: '已向任务发送输入',
                    sending: '正在向任务发送输入',
                };
                return leading + (map[action.toLowerCase()] || action);
            });
        }
        const browserActionMatch = value.match(/^(\s*)(Clicking in|Clicked in|Typing into|Typed into|Scrolling up in|Scrolling down in|Scrolling in|Scrolled up in|Scrolled down in|Scrolled in)\s+Browser(?=\s|$)/i);
        if (browserActionMatch) {
            const bMap = {
                'clicking in': '正在浏览器中点击',
                'clicked in': '已在浏览器中点击',
                'typing into': '正在浏览器中输入',
                'typed into': '已在浏览器中输入',
                'scrolling up in': '正在浏览器中向上滚动',
                'scrolling down in': '正在浏览器中向下滚动',
                'scrolling in': '正在浏览器中滚动',
                'scrolled up in': '已在浏览器中向上滚动',
                'scrolled down in': '已在浏览器中向下滚动',
                'scrolled in': '已在浏览器中滚动'
            };
            const act = bMap[browserActionMatch[2].toLowerCase()];
            if (act) {
                return value.replace(/^(\s*)(Clicking in|Clicked in|Typing into|Typed into|Scrolling up in|Scrolling down in|Scrolling in|Scrolled up in|Scrolled down in|Scrolled in)\s+Browser/i, '$1' + act);
            }
        }
        const clickElementMatch = value.match(/^(\s*)(Clicking|Clicked)\s+element\s+(".*?"|'.*?'|“.*?”)(?=\s|$)/i);
        if (clickElementMatch) {
            const act = clickElementMatch[2].toLowerCase() === 'clicking' ? '正在点击元素 ' : '已点击元素 ';
            return value.replace(/^(\s*)(Clicking|Clicked)\s+element\s+/i, '$1' + act);
        }
        return value;
    }

    function isThinkingDurationText(value) {
        return translateTimeSpan(value) !== null;
    }

    function translateThinkingDurationText(value) {
        const leading = (value.match(/^\s*/) || [''])[0];
        const trailing = (value.match(/\s*$/) || [''])[0];
        const content = value.slice(leading.length, value.length - trailing.length);
        return leading + translateTimeSpan(content) + trailing;
    }

    function isSplitThinkingDuration(node, value) {
        if (!isThinkingDurationText(value)) return false;
        const previous = getPreviousMeaningfulSibling(node);
        const prefix = norm(getNodeText(previous));
        return /^(?:Thinking|Thought) for$/i.test(prefix)
            || prefix === '正在思考'
            || prefix === '已思考';
    }
