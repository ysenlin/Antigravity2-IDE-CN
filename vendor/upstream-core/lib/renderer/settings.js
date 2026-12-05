    function translateScheduleClock(value) {
        const match = value.match(/^((?:[1-9]|1[0-2]):[0-5]\d) (AM|PM)$/);
        return match ? (match[2] === 'AM' ? '上午 ' : '下午 ') + match[1] : value;
    }

    // React composes the scheduled-task footer as three siblings:
    // "All " + <type label> + "s run as Flash." — translating the middle node alone
    // leaves "All 计划任务s run as Flash." Fix each fragment so concatenation is natural.
    function translateScheduledModelSplitFragment(node, value) {
        if (!value || !node) return null;
        const parent = node.parentElement || node.parentNode;
        if (!parent) return null;
        const parentText = norm(getNodeText(parent));
        if (!/run as\s+/i.test(parentText) && !/均以\s+/i.test(parentText)) return null;
        const modelMatch = parentText.match(/^(?:All\s*|所有)(?:Scheduled Tasks?|Tasks?|Automations?|计划任务s?|任务s?|自动化s?)\s*(?:run as\s+|均以\s+)(.+?)(?:\s+模型运行。|\.)?$/i);
        if (!modelMatch) return null;
        if (!isScheduledModel(modelMatch[1])) return value;

        const suffixMatch = value.match(/^(\s*)s\s+run as\s+(.+?)(\s*)$/i);
        if (suffixMatch) {
            const model = suffixMatch[2].trim().replace(/[.…]+$/, '');
            if (!model || /[一-鿿]/.test(model)) return value;
            return suffixMatch[1] + '均以 ' + model + ' 模型运行。' + suffixMatch[3];
        }

        const prefixMatch = value.match(/^(\s*)All(\s*)$/i);
        if (prefixMatch) {
            // Drop the English inter-word gap; Chinese runs together.
            return prefixMatch[1] + '所有';
        }
        return null;
    }

    function translateScheduledModelSentence(value) {
        const normalized = norm(value);
        // Recover mixed leftovers like "All 计划任务s run as Flash."
        if (/[一-鿿]/.test(normalized) && /run as\s+/i.test(normalized)) {
            const mixed = normalized.match(/^(?:All\s+)?[\s\S]*?\brun as\s+(.+?)$/i);
            if (mixed) {
                let model = mixed[1].trim().replace(/[.…]+$/, '');
                if (isScheduledModel(model)) {
                    return '所有计划任务均以 ' + model + ' 模型运行。';
                }
            }
        }
        const fullMatch = normalized.match(/^All\s+(scheduled\s+tasks?|tasks?)\s+run as\s+(.+?)$/i);
        if (fullMatch) {
            const scope = /scheduled/i.test(fullMatch[1]) ? '计划任务' : '任务';
            let model = fullMatch[2].trim().replace(/[.…]+$/, '');
            if (!isScheduledModel(model)) return value;
            const leading = value.match(/^\s*/)[0];
            return `${leading}所有${scope}均以 ${model} 模型运行。`;
        }
        const prefixMatch = normalized.match(/^All\s+(scheduled\s+tasks?|tasks?)\s+run as\s*$/i);
        if (prefixMatch) {
            const scope = /scheduled/i.test(prefixMatch[1]) ? '计划任务' : '任务';
            return value.replace(/^All\s+(scheduled\s+tasks?|tasks?)\s+run as\s*/i, `所有${scope}均以 `);
        }
        return value;
    }

    function isScheduledModel(value) {
        return /^(?:Gemini )?(?:Flash|Pro|Ultra)$/i.test(value) || translateAnnouncementModels(value) !== null;
    }

    function translateSettingsOverrideFragment(node, value) {
        const normalized = norm(value);
        const summaryMatch = normalized.match(/^(Controls the actions the agent can take\.|Whether the agent asks you to review its documents\.)\s+Modified in\s+(.+)$/i);
        if (summaryMatch) {
            const description = map.get(summaryMatch[1]) || lowerMap.get(summaryMatch[1].toLowerCase()) || summaryMatch[1];
            const countMatch = summaryMatch[2].match(/^(\d+)\s+projects?$/i);
            const scope = countMatch ? countMatch[1] + ' 个项目' : summaryMatch[2];
            return description + ' 修改于 ' + scope;
        }

        const modifiedMatch = value.match(/^(\s*)Modified in(?:\s+(.+?))?(\s*)$/i);
        if (modifiedMatch) {
            const countMatch = modifiedMatch[2] && modifiedMatch[2].match(/^(\d+)\s+projects?$/i);
            const scope = countMatch ? countMatch[1] + ' 个项目' : modifiedMatch[2];
            return modifiedMatch[1] + '修改于' + (scope ? ' ' + scope : '') + modifiedMatch[3];
        }

        const countMatch = normalized.match(/^(\d+)\s+Projects?$/i);
        const isProjectNoun = /^Projects?$/i.test(normalized);
        if (!countMatch && !isProjectNoun) return value;

        let context = node && (node.parentElement || node.parentNode);
        let contextMatched = false;
        for (let depth = 0; context && depth < 4; depth++) {
            const contextText = norm(getNodeText(context));
            if (/(?:Modified in|修改于)\s*\d+\s*Projects?\b/i.test(contextText)) {
                contextMatched = true;
                break;
            }
            context = context.parentElement || context.parentNode;
        }
        if (!contextMatched) return value;

        const leading = value.match(/^\s*/)[0];
        const trailing = value.match(/\s*$/)[0];
        if (countMatch) return leading + countMatch[1] + ' 个项目' + trailing;
        return (leading || ' ') + '个项目' + trailing;
    }

    function translateSplitDeleteMcpFragment(node, value) {
        const prefix = '确定要删除 MCP 服务器“';
        const suffix = '”吗？这会将其从 MCP 配置中移除。';
        const complete = value.trim().match(/^Are you sure you want to delete (.+)\? This will remove it from your MCP configuration\.$/);

        let context = node && (node.parentElement || node.parentNode);
        for (let depth = 0; context && depth < 4; depth++, context = context.parentElement || context.parentNode) {
            const combined = norm(getNodeText(context));
            // norm() 会将中文引号统一成 ASCII 引号；也须匹配逐节点翻译中的中间状态。
            if (!/^(?:Are you sure you want to delete |确定要删除 MCP 服务器").+(?:\? This will remove it from your MCP configuration\.|"吗？这会将其从 MCP 配置中移除。)$/.test(combined)) continue;
            if (node.parentElement && /^(STRONG|B)$/i.test(node.parentElement.tagName)) return value;
            if (complete) break;
            if (norm(value) === 'Are you sure you want to delete') return prefix;
            if (norm(value) === '? This will remove it from your MCP configuration.') return suffix;
            // 名称可能恰好命中词典（如 Plan）；已确认的句内其他节点保持原样。
            return value;
        }
        return complete ? prefix + complete[1] + suffix : null;
    }

    function translateSplitDeleteProjectFragment(node, value) {
        const normalized = norm(value);
        const isPrefix = /^Are you sure you want to delete the\b/i.test(normalized);
        const isProjectNoun = /^(?:Project|项目)$/i.test(normalized);
        const isQuestionMark = normalized === '?';
        let context = node && (node.parentElement || node.parentNode);
        let contextMatched = false;
        for (let depth = 0; context && depth < 4; depth++) {
            const contextText = norm(getNodeText(context));
            if (/^(?:Are you sure you want to delete the (?:Project|项目)|确定要删除项目).+(?:\?|吗？)$/i.test(contextText)) {
                contextMatched = true;
                break;
            }
            context = context.parentElement || context.parentNode;
        }
        if (!contextMatched) return null;
        // The emphasized value is a project identifier, even if it is a dictionary key.
        if (node.parentElement && /^(STRONG|B)$/i.test(node.parentElement.tagName)) return value;
        // A complete text node is handled by the shared dynamic sentence rule.
        if (/^Are you sure you want to delete the project .+\?$/i.test(normalized)) return null;
        if (!isPrefix && !isProjectNoun && !isQuestionMark) return value;

        const prefixMatch = value.match(/^(\s*)Are you sure you want to delete the(?:\s+(Project|项目))?\s*$/i);
        if (prefixMatch) return prefixMatch[1] + '确定要删除项目' + (prefixMatch[2] ? ' ' : '');
        if (isProjectNoun) return '';
        if (isQuestionMark) return value.replace(/\?/, '吗？');
        return value;
    }

    function translateSplitProjectExistsFragment(node, value) {
        if (!value) return null;
        const normalized = norm(value);

        const isPrefix = /^(?:Project|项目)\s*$/i.test(normalized);
        const isMiddle = /^already exists for this\b/i.test(normalized);
        const isSuffix = /^(?:\.\s*)?Would you like to continue using it or make a new one\?/i.test(normalized);
        const isFull = /^(?:Project|项目)\s+.+?\s*already exists for this\s+(?:folder|文件夹)\.\s*Would you like to continue using it or make a new one\?/i.test(normalized);

        let context = node && (node.parentElement || node.parentNode);
        let contextMatched = false;
        for (let depth = 0; context && depth < 4; depth++) {
            const contextText = norm(getNodeText(context));
            if (/^(?:Project|项目)\s+.+?\s*(?:already exists for this|已存在于此)\s*(?:folder|文件夹)?[\.。\s]*(?:Would you like to continue using it or make a new one\?|您想继续使用它还是新建一个？)$/i.test(contextText)) {
                contextMatched = true;
                break;
            }
            context = context.parentElement || context.parentNode;
        }

        if (!contextMatched && !isFull) return null;
        if (node.parentElement && /^(STRONG|B)$/i.test(node.parentElement.tagName)) return value;
        if (!isPrefix && !isMiddle && !isSuffix && !isFull) return null;

        if (isFull) {
            return value.replace(/^(Project|项目)\s+(.+?)\s+already exists for this\s+(folder|文件夹)\.\s*Would you like to continue using it or make a new one\?/i,
                (match, pPrefix, projectName, pFolder) => {
                    const trFolder = pFolder.toLowerCase() === 'folder' ? '文件夹' : pFolder;
                    return '项目 ' + projectName + ' 已存在于此 ' + trFolder + '。您想继续使用它还是新建一个？';
                }
            );
        }

        if (isPrefix) {
            const prefixMatch = value.match(/^(\s*)(?:Project|项目)(\s*)$/i);
            if (prefixMatch) {
                return prefixMatch[1] + '项目 ' + prefixMatch[2].replace(/^\s/, '');
            }
        }

        const middleWithFolderMatch = value.match(/^(\s*)already exists for this\s+(folder|文件夹)(\s*)$/i);
        if (middleWithFolderMatch) {
            return middleWithFolderMatch[1] + '已存在于此 文件夹' + middleWithFolderMatch[3];
        }

        const middleMatch = value.match(/^(\s*)already exists for this(\s*)$/i);
        if (middleMatch) {
            return middleMatch[1] + '已存在于此' + middleMatch[2];
        }

        const suffixMatch = value.match(/^(\s*)(?:\.\s*)?Would you like to continue using it or make a new one\?(\s*)$/i);
        if (suffixMatch) {
            return suffixMatch[1] + '。您想继续使用它还是新建一个？' + suffixMatch[2];
        }

        return value;
    }

    function translatePermissionsSplitFragment(node, value) {
        if (!value) return null;
        const normalized = norm(value);
        if (/^when working in this project\.?$/i.test(normalized)) {
            const leading = value.match(/^\s*/)[0];
            const trailing = value.match(/\s*$/)[0];
            const dot = normalized.endsWith('.') ? '。' : '';
            return leading + '中的权限' + dot + trailing;
        }
        return null;
    }
