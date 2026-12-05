    function translateModelRetryStatus(text) {
        const match = text.match(/^Model unavailable, retrying(?: in (\d+(?:\.\d+)?)s)?(?:\s*\(attempt (\d+)\/(\d+)\))?(\.{0,3}|…)$/i);
        if (match && (match[1] !== undefined || match[2] !== undefined)) {
            const sec = match[1];
            const cur = match[2];
            const max = match[3];
            const dots = match[4] || '';
            const attemptPart = (cur && max) ? '（第 ' + cur + '/' + max + ' 次）' : '';
            if (sec !== undefined) {
                return '模型暂不可用，' + sec + ' 秒后重试' + attemptPart + dots;
            }
            return '模型暂不可用，正在重试' + attemptPart + dots;
        }
        // Unknown retry formats must not fall through to dictionary substring replacement.
        return /^Model unavailable, retrying\b/i.test(text) ? text : null;
    }

    function shouldKeepOriginalActivityDetails(details, action = 'Running') {
        if (!details) return false;
        const dNorm = norm(details);
        if (map.has(dNorm) || lowerMap.has(dNorm.toLowerCase())) return false;
        const counted = translateCountDetails(details);
        if ((counted !== details && /[一-鿿]/.test(counted)) || /[一-鿿]/.test(details)) return false;
        // Word count and lowercase spelling cannot distinguish prose from commands.
        return translateToolActivityTarget(action, details) === null;
    }

    function translateHomeGreeting(text) {
        if (text === 'Hey there, what should we build today?') return '你好，今天我们来构建什么？';
        if (text === 'Welcome back. Where should we pick up?') return '欢迎回来。我们要从哪里继续？';
        if (text === "Good to see you. What's next?") return '很高兴见到你。接下来做什么？';
        let m;
        if ((m = text.match(/^Hey (.+?), what should we build today\?$/i))) return '嗨 ' + m[1] + '，今天我们来构建什么？';
        if ((m = text.match(/^Welcome back, (.+?)\. Where should we pick up\?$/i))) return '欢迎回来，' + m[1] + '。我们要从哪里继续？';
        if ((m = text.match(/^Good to see you, (.+?)\. What's next\?$/i))) return '很高兴见到你，' + m[1] + '。接下来做什么？';
        return null;
    }

    function translatePersonaGreeting(text) {
        if (typeof text !== 'string') return null;
        const greeting = text.match(/^Hey (\S+)!$/);
        if (!greeting) return null;
        return greeting[1] === 'there' ? '你好！' : '你好，' + greeting[1] + '！';
    }

    function translateApplicationStatus(text) {
        let match;
        if ((match = text.match(/^Maximum (\d+) attachments reached$/))) return '已达到 ' + match[1] + ' 个附件的上限';
        if ((match = text.match(/^Retry uploading (.+)$/s))) return '重新上传 ' + match[1];
        if ((match = text.match(/^Upload failed for (.+)$/s))) return match[1] + ' 上传失败';
        if ((match = text.match(/^Environment variable "([A-Za-z_][A-Za-z_0-9]*)" is reserved by the system and cannot be used\. Choose a different (key|name)\.$/))) {
            return '环境变量 “' + match[1] + '” 已被系统保留，无法使用。请选择其他' + (match[2] === 'key' ? '键' : '名称') + '。';
        }
        if ((match = text.match(/^Environment variable "([A-Za-z_][A-Za-z_0-9]*)" is already used by (.+) in this scope\. Choose a different (key|name) or (delete|replace|update) the existing credential\.$/s))) {
            const owner = match[2] === 'another credential' ? '另一项凭据' : match[2];
            const field = match[3] === 'key' ? '键' : '名称';
            const action = { delete: '删除', replace: '替换', update: '更新' }[match[4]];
            return '环境变量 “' + match[1] + '” 在此范围内已被' + owner + '使用。请选择其他' + field + '，或' + action + '现有凭据。';
        }
        if ((match = text.match(/^Enter a valid public https:\/\/ URL for (.+) with only a hostname \(no path, port, query, or IP address\)\.$/s))) {
            return '请为 ' + match[1] + ' 输入有效的公开 https:// URL，仅包含主机名（不含路径、端口、查询参数或 IP 地址）。';
        }
        if ((match = text.match(/^Couldn't load plugin configuration: (.+)$/s))) return '无法加载插件配置：' + match[1];
        if ((match = text.match(/^Retry loading (.+) configuration$/s))) return '重试加载 ' + match[1] + ' 的配置';
        if ((match = text.match(/^(\d+) (?:reply|replies)$/))) return match[1] + ' 条回复';
        if ((match = text.match(/^Reply in thread to (.+)$/s))) return '在讨论串中回复 ' + match[1];
        if ((match = text.match(/^(Copy|Copied) link to (.+)$/s))) return (match[1] === 'Copy' ? '复制' : '已复制') + ' ' + match[2] + ' 的链接';
        if ((match = text.match(/^(\d+) agents? (?:is|are) working quietly in the background\. Anything that needs your input will show up here\.$/))) {
            return match[1] + ' 个智能体正在后台运行。需要您处理的事项会显示在此处。';
        }
        if ((match = text.match(/^(\d+) needing your input$/))) return match[1] + ' 项需要您处理';
        if ((match = text.match(/^Your quota for (.+) has been reached\.$/s))) {
            return '您已达到' + (match[1] === 'this model' ? '此模型' : ' ' + match[1] + ' ') + '的配额上限。';
        }
        if ((match = text.match(/^Your quota for (.+) resets (?:at|on) (.+)\.$/s))) {
            return (match[1] === 'this model' ? '此模型' : match[1]) + ' 的配额将在 ' + match[2] + ' 重置。';
        }
        if ((match = text.match(/^You have exhausted your capacity on this model\. (?:Your quota will reset after|Resets in) ((?:\d+(?:\.\d+)?(?:ns|us|µs|μs|ms|s|m|h))+)\.$/))) {
            const units = { ns: '纳秒', us: '微秒', 'µs': '微秒', 'μs': '微秒', ms: '毫秒', s: '秒', m: '分', h: '小时' };
            const duration = match[1].replace(/(\d+(?:\.\d+)?)(ns|us|µs|μs|ms|s|m|h)/g, (_, value, unit) => value + ' ' + units[unit]);
            return '您已用完此模型的容量。配额将在 ' + duration + '后重置。';
        }
        return null;
    }

    function translateActivityErrorRules(valNorm, originalVal) {
        const applicationStatus = translateApplicationStatus(originalVal);
        if (applicationStatus !== null) return applicationStatus;
        const greeting = translateHomeGreeting(valNorm);
        if (greeting !== null) {
            const leading = (originalVal.match(/^\s*/) || [''])[0];
            const trailing = (originalVal.match(/\s*$/) || [''])[0];
            return leading + greeting + trailing;
        }
        const description = translateToolActivityDescription(originalVal);
        if (description !== originalVal) return description;
        const shortcut = originalVal.match(/^(Remove shortcut|Shortcut) (.+?) for (.+)$/);
        if (shortcut && /^(?:(?:(?:Ctrl|Control|Alt|Shift|Win|Meta|Cmd|Command)\+|[⌃⌥⇧⌘]).+|F\d{1,2}|Escape|Enter|Tab|Backspace|Delete|Space|[↑↓←→]|\S)$/.test(shortcut[2])) {
            const label = norm(shortcut[3]);
            const action = map.get(label) || lowerMap.get(label.toLowerCase()) || shortcut[3];
            const remove = shortcut[1] === 'Remove shortcut' ? '移除 ' : '';
            const suffix = remove ? ' 的快捷键：' : '的快捷键：';
            return remove + action + suffix + shortcut[2];
        }
        if (/^Open Subagent: .+ \([A-Za-z0-9_.-]+\)$/.test(valNorm)) {
            return originalVal.replace(/^(\s*)Open Subagent: /, '$1打开子智能体：');
        }
        const retry = translateModelRetryStatus(valNorm);
        if (retry !== null) return retry;
        // A number followed by an unknown noun is not a known counted UI label.
        if (/^(?:Explored|Exploring|Found|Edited|Read|Checked|Installed)\s+\d+\s+/i.test(valNorm)) {
            const details = valNorm.replace(/^\S+\s+/, '').replace(/\s*[>›˅∨^▼]$/, '');
            if (!isPureCountDetails(details)) return valNorm;
        }
        if (/^(Searching|Analyzing|Reading|Writing|Editing|Viewing|Running|Creating|Saving|Deleting|Listing|Checking|Testing|Building|Fetching|Syncing|Installing)(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            const activityMatch = valNorm.match(/^(Searching|Analyzing|Reading|Writing|Editing|Viewing|Running|Creating|Saving|Deleting|Listing|Checking|Testing|Building|Fetching|Syncing|Installing)(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i);
            const action = activityMatch && activityMatch[1];
            const details = activityMatch && activityMatch[2];
            if (shouldKeepOriginalActivityDetails(details, action)) {
                return valNorm;
            }
            return originalVal.replace(/^(Searching|Analyzing|Reading|Writing|Editing|Viewing|Running|Creating|Saving|Deleting|Listing|Checking|Testing|Building|Fetching|Syncing|Installing)(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, action, rawDetails, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const actionMap = {
                    searching: '正在搜索',
                    analyzing: '正在分析',
                    reading: '正在读取',
                    writing: '正在写入',
                    editing: '正在编辑',
                    viewing: '正在查看',
                    running: '正在运行',
                    creating: '正在创建',
                    saving: '正在保存',
                    deleting: '正在删除',
                    listing: '正在列出',
                    checking: '正在检查',
                    testing: '正在测试',
                    building: '正在构建',
                    fetching: '正在获取',
                    syncing: '正在同步',
                    installing: '正在安装'
                };
                const prefix = actionMap[action.toLowerCase()] || action;
                if (!rawDetails) return prefix + suffix;
                let targetDetails = rawDetails;
                if ((action.toLowerCase() === 'searching' || action.toLowerCase() === 'checking') && /^for\s+/i.test(targetDetails)) {
                    targetDetails = targetDetails.replace(/^for\s+/i, '').trim();
                }
                let transDetails = targetDetails;
                const dNorm = norm(targetDetails);
                if (map.has(dNorm)) transDetails = map.get(dNorm);
                else if (lowerMap.has(dNorm.toLowerCase())) transDetails = lowerMap.get(dNorm.toLowerCase());
                else transDetails = translateCountDetails(transDetails);
                if (transDetails === targetDetails && !/[一-鿿]/.test(transDetails) && translateToolActivityTarget(action, transDetails) === null) {
                    return match;
                }
                return prefix + " " + transDetails + suffix;
            });
        } else if (/^Exploring(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            const exploringMatch = valNorm.match(/^Exploring(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i);
            if (shouldKeepOriginalActivityDetails(exploringMatch && exploringMatch[1])) return valNorm;
            return originalVal.replace(/^Exploring(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!details) return "正在探索" + suffix;
                return "正在探索 " + translateCountDetails(details) + suffix;
            });
        } else if (/^Explored(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            const exploredMatch = valNorm.match(/^Explored(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i);
            if (shouldKeepOriginalActivityDetails(exploredMatch && exploredMatch[1])) return valNorm;
            return originalVal.replace(/^Explored(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!details) return "已探索" + suffix;
                return "已探索 " + translateCountDetails(details) + suffix;
            });
        } else if (/^Searched(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            const searchedMatch = valNorm.match(/^Searched(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i);
            if (shouldKeepOriginalActivityDetails(searchedMatch && searchedMatch[1], 'Searched')) return valNorm;
            return originalVal.replace(/^Searched(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, rawQuery, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!rawQuery) return "已搜索" + suffix;
                let targetQuery = rawQuery;
                if (/^for\s+/i.test(targetQuery)) {
                    targetQuery = targetQuery.replace(/^for\s+/i, '').trim();
                }
                let transQuery = targetQuery;
                const qNorm = norm(targetQuery);
                if (map.has(qNorm)) transQuery = map.get(qNorm);
                else if (lowerMap.has(qNorm.toLowerCase())) transQuery = lowerMap.get(qNorm.toLowerCase());
                else transQuery = translateCountDetails(transQuery);
                if (transQuery === targetQuery && !/[一-鿿]/.test(transQuery) && translateToolActivityTarget('Searched', targetQuery) === null) {
                    return match;
                }
                return "已搜索 " + transQuery + suffix;
            });
        } else if (/^Analyzed(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            const analyzedMatch = valNorm.match(/^Analyzed(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i);
            if (shouldKeepOriginalActivityDetails(analyzedMatch && analyzedMatch[1], 'Analyzed')) return valNorm;
            return originalVal.replace(/^Analyzed(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!target) return "已分析" + suffix;
                return "已分析 " + translateCountDetails(target) + suffix;
            });
        } else if (/^Ran(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return originalVal.replace(/^Ran(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, cmd, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!cmd) return "已运行" + suffix;
                let finalCmd = isPureCountDetails(cmd) ? translateCountDetails(cmd) : cmd;
                if (/exited with code/i.test(finalCmd)) {
                    finalCmd = finalCmd.replace(/([·•])\s*Exited with code\s+(-?\d+)/gi, '· 退出代码 $2')
                                       .replace(/\bExited with code\s+(-?\d+)/gi, '退出代码 $1');
                }
                return "已运行 " + finalCmd + suffix;
            });
        } else if (/^(?:([·•])\s*)?Exited with code\s+(-?\d+)(?:\s*([>›˅∨^]))?$/i.test(valNorm)) {
            return originalVal.replace(/^(?:([·•])\s*)?Exited with code\s+(-?\d+)(?:\s*([>›˅∨^]))?$/i, (match, dot, code, arrow) => {
                const prefix = dot ? '· ' : '';
                const suffix = arrow ? (' ' + arrow) : '';
                return prefix + '退出代码 ' + code + suffix;
            });
        } else if (/^Cancel(?:ed|led)(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return originalVal.replace(/^Cancel(?:ed|led)(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, cmd, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!cmd) return "已取消" + suffix;
                return "已取消 " + (isPureCountDetails(cmd) ? translateCountDetails(cmd) : cmd) + suffix;
            });
        } else if (/^Found(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            const foundMatch = valNorm.match(/^Found(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i);
            if (shouldKeepOriginalActivityDetails(foundMatch && foundMatch[1])) return valNorm;
            return originalVal.replace(/^Found(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!details) return "已找到" + suffix;
                let transDetails = details;
                const dNorm = norm(details);
                if (map.has(dNorm)) transDetails = map.get(dNorm);
                else if (lowerMap.has(dNorm.toLowerCase())) transDetails = lowerMap.get(dNorm.toLowerCase());
                else transDetails = translateCountDetails(transDetails);
                return "已找到 " + transDetails + suffix;
            });
        } else if (/^(Checked|Tested|Built|Fetched|Synced|Installed)(?:\s+(.+?))?(?:\s*([>›˅∨^]))$/i.test(valNorm)) {
            const checkedMatch = valNorm.match(/^(Checked|Tested|Built|Fetched|Synced|Installed)(?:\s+(.+?))?(?:\s*([>›˅∨^]))$/i);
            if (shouldKeepOriginalActivityDetails(checkedMatch && checkedMatch[2])) return valNorm;
            return originalVal.replace(/^(Checked|Tested|Built|Fetched|Synced|Installed)(?:\s+(.+?))?(?:\s*([>›˅∨^]))$/i, (match, action, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const actionMap = {
                    checked: '已检查',
                    tested: '已测试',
                    built: '已构建',
                    fetched: '已获取',
                    synced: '已同步',
                    installed: '已安装'
                };
                const prefix = actionMap[action.toLowerCase()] || action;
                if (!details) return prefix + suffix;
                let transDetails = details;
                const dNorm = norm(details);
                if (map.has(dNorm)) transDetails = map.get(dNorm);
                else if (lowerMap.has(dNorm.toLowerCase())) transDetails = lowerMap.get(dNorm.toLowerCase());
                else transDetails = translateCountDetails(transDetails);
                return prefix + " " + transDetails + suffix;
            });
        } else if (/^Edited(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return originalVal.replace(/^Edited(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                if (!target) return "已编辑" + suffix;
                return "已编辑 " + translateCountDetails(target) + suffix;
            });
        } else if (/^Created (file|directory) (.+?)$/i.test(valNorm)) {
            return originalVal.replace(/^Created (file|directory) (.+?)$/i, (match, type, target) => {
                return "已创建" + (type.toLowerCase() === "file" ? "文件 " : "目录 ") + target;
            });
        } else if (/^(Modified|Saved|Deleted|Viewed|Read|Wrote to|Listed) (file|directory) (.+?)$/i.test(valNorm)) {
            return originalVal.replace(/^(Modified|Saved|Deleted|Viewed|Read|Wrote to|Listed) (file|directory) (.+?)$/i, (match, action, type, target) => {
                const typeStr = type.toLowerCase() === 'file' ? "文件 " : "目录 ";
                const actMap = {
                    'modified': '已修改', 'saved': '已保存', 'deleted': '已删除',
                    'viewed': '已查看', 'read': '已读取', 'wrote to': '已写入', 'listed': '已列出'
                };
                const actStr = actMap[action.toLowerCase()] || action;
                return actStr + typeStr + target;
            });
        } else if (/^(Created|Modified|Saved|Deleted|Viewed|Read|Wrote|Listed)\s+(\d+\s+(?:files?|folders?|directories?|results?|searches?))(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return originalVal.replace(/^(Created|Modified|Saved|Deleted|Viewed|Read|Wrote|Listed)\s+(\d+\s+(?:files?|folders?|directories?|results?|searches?))(?:\s*([>›˅∨^]))?$/i, (match, action, details, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const actionMap = {
                    created: '已创建',
                    modified: '已修改',
                    saved: '已保存',
                    deleted: '已删除',
                    viewed: '已查看',
                    read: '已读取',
                    wrote: '已写入',
                    listed: '已列出'
                };
                const prefix = actionMap[action.toLowerCase()] || action;
                return prefix + " " + translateCountDetails(details) + suffix;
            });
        } else if (/^Failed to run (.+?)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to run (.+?)$/i, (match, cmd) => {
                return "运行 " + cmd + " 失败";
            });
        } else if (/^Finished running (.+?)$/i.test(valNorm)) {
            return originalVal.replace(/^Finished running (.+?)$/i, (match, cmd) => {
                return "运行 " + cmd + " 完成";
            });
        } else if (/^Error ID:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Error ID:\s*(.+)$/i, (match, errorId) => {
                return "错误 ID：" + errorId;
            });
        } else if (/^(?:(Error|错误)\s+)?Unknown:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^(?:(Error|错误)\s+)?Unknown:\s*(.+)$/i, (match, errPrefix, msg) => {
                const mNorm = norm(msg);
                let body = map.get(mNorm) || lowerMap.get(mNorm.toLowerCase()) || null;
                if (!body && /[一-鿿]/.test(msg)) body = msg;
                if (!body) return match;
                return (errPrefix ? "错误 " : "") + "未知: " + body;
            });
        } else if (/^Error:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Error:\s*(.+)$/i, (match, msg) => {
                const mNorm = norm(msg);
                let body = map.get(mNorm) || lowerMap.get(mNorm.toLowerCase()) || null;
                if (!body && /[一-鿿]/.test(msg)) body = msg;
                if (!body) return match;
                return "错误: " + body;
            });
        } else if (/^Message from (.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(valNorm)) {
            return originalVal.replace(/^Message from (.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, sender, arrow) => {
                const sNorm = norm(sender);
                const role = sNorm === 'Parent Agent' ? '主智能体' : sNorm === 'Subagent' ? '子智能体' : (map.get(sNorm) || lowerMap.get(sNorm.toLowerCase()) || sender);
                const base = role === '主智能体' || role === '子智能体' ? `来自${role}的消息` : `来自 ${role} 的消息`;
                return arrow ? base + ' ' + arrow : base;
            });
        } else if (/^Message to (.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i.test(valNorm)) {
            return originalVal.replace(/^Message to (.+?)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i, (match, recipient, arrow) => {
                const rNorm = norm(recipient);
                const role = rNorm === 'Parent Agent' ? '主智能体' : rNorm === 'Subagent' ? '子智能体' : (map.get(rNorm) || lowerMap.get(rNorm.toLowerCase()) || recipient);
                const base = role === '主智能体' || role === '子智能体' ? `发送给${role}的消息` : `发送给 ${role} 的消息`;
                return arrow ? base + ' ' + arrow : base;
            });
        } else if (/^Timed out(?: after (.+?))?$/i.test(valNorm)) {
            const span = valNorm.match(/^Timed out(?: after (.+?))?$/i)[1];
            if (!span) return '已超时';
            const duration = translateTimeSpan(span);
            return duration === null ? valNorm : duration + '后超时';
        } else if (/^Timed (.+?)(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return valNorm.replace(/^Timed (.+?)(?:\s*([>›˅∨^]))?$/i, (match, time, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "耗时 " + duration + suffix;
            });
        } else if (translateTimerExpiredSummary(originalVal) !== originalVal) {
            return translateTimerExpiredSummary(originalVal);
        } else if (translateCronTriggerSummary(originalVal) !== originalVal) {
            return translateCronTriggerSummary(originalVal);
        } else if (translateTaskCompletion(originalVal) !== null) {
            return translateTaskCompletion(originalVal);
        } else if (/^Wait (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i.test(valNorm)) {
            return originalVal.replace(/^Wait (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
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
        } else if (/^Waiting (?:for|on) (.+?)(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return originalVal.replace(/^Waiting (?:for|on) (.+?)(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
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
        } else if (/^Retrying(?:\s+(.+?))?(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return originalVal.replace(/^Retrying(?:\s+(.+?))?(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                return "正在重试" + (target ? " " + target : "") + suffix;
            });
        } else if (/^Timer set for (.+?)(?:\s*[>›˅∨^])?$/i.test(valNorm)) {
            return valNorm.replace(/^Timer set for (.+?)(?:\s*([>›˅∨^]))?$/i, (match, time, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "定时器已设置为 " + duration + suffix;
            });
        } else if (/^(.+?) (?:finished|completed)(?:\s*([>›˅∨^]))?$/i.test(valNorm)) {
            return originalVal.replace(/^(.+?) (?:finished|completed)(?:\s*([>›˅∨^]))?$/i, (match, task, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const translated = translateTaskLabel(task);
                const action = task.match(/^(\S+)\s/);
                if (translated === task && action && toolActivityActions[action[1].toLowerCase()]) return match;
                return translated + " 已完成" + suffix;
            });
        } else if (/^(Using|Called) tool (.+?)$/i.test(valNorm)) {
            return originalVal.replace(/^(Using|Called) tool (.+?)$/i, (match, state, tool) => {
                return (state.toLowerCase() === "using" ? "正在使用工具 " : "已调用工具 ") + tool;
            });
        } else if (/^(\d+)\s+files?\s+changed$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s+files?\s+changed$/i, (match, num) => {
                return num + " 个文件已更改";
            });
        } else if (/^(\d+)\s+lines?\s+changed$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s+lines?\s+changed$/i, (match, num) => {
                return num + " 行已更改";
            });
        } else if (/^(\d+)\s+lines?\s+added$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s+lines?\s+added$/i, (match, num) => {
                return "已添加 " + num + " 行";
            });
        } else if (/^(\d+)\s+lines?\s+(?:deleted|removed)$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s+lines?\s+(?:deleted|removed)$/i, (match, num) => {
                return "已删除 " + num + " 行";
            });
        } else if (/^Runs every (.+?)$/i.test(valNorm)) {
            return valNorm.replace(/^Runs every (.+?)$/i, (match, interval) => {
                const duration = translateTimeSpan(interval);
                return duration === null ? valNorm : "每 " + duration + " 运行一次";
            });
        } else if (/^Next run in (.+?)$/i.test(valNorm)) {
            return valNorm.replace(/^Next run in (.+?)$/i, (match, time) => {
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "下次运行将在 " + duration + " 后";
            });
        } else if (/^(\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?))\s+remaining$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?))\s+remaining$/i, (match, time) => {
                const duration = translateTimeSpan(time);
                return duration === null ? valNorm : "剩余 " + duration;
            });
        } else if (/^Applying\s+(.+?)(?:\s*([>›˅∨^]))?$/i.test(valNorm)) {
            return originalVal.replace(/^Applying\s+(.+?)(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                return "正在应用 " + target + suffix;
            });
        } else if (/^Applied\s+(.+?)(?:\s*([>›˅∨^]))?$/i.test(valNorm)) {
            return originalVal.replace(/^Applied\s+(.+?)(?:\s*([>›˅∨^]))?$/i, (match, target, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                return "已应用 " + target + suffix;
            });
        } else if (/Google Chrome to be installed\. The browser subagent can be invoked by typing \/browser in the conversation input box\.?/i.test(valNorm)) {
            return valNorm
                .replace(/^Configure the browser subagent\. It requires\s*/i, "配置浏览器子智能体。需要安装 ")
                .replace(/Google Chrome to be installed\. The browser subagent can be invoked by typing \/browser in the conversation input box\.?/i, "Google Chrome。您可以在会话输入框中输入 /browser 来调用浏览器子智能体。");
        } else if (/work with Google developer products\. You can always change your choices in Settings\.?/i.test(valNorm)) {
            return valNorm
                .replace(/^Plugins are packaged collections of skills and MCPs to help the Agent\s*/i, "插件是技能与 MCP 的打包集合，用于帮助智能体")
                .replace(/in\s+(Antigravity|反重力智能编程|反重力智能編程)\s+work with Google developer products\. You can always change your choices in Settings\.?/i, "在 Antigravity 中使用 Google 开发者产品。您随时可以在设置中更改选择。")
                .replace(/work with Google developer products\. You can always change your choices in Settings\.?/i, "与 Google 开发者产品协同工作。您随时可以在设置中更改您的选择。");
        } else if (/^Select (?:model|project), current: (.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Select (model|project), current: (.+)$/i, (match, type, target) => {
                return (/^model$/i.test(type) ? "选择模型，当前: " : "选择项目，当前: ") + target;
            });
        } else if (/^Are you sure you want to delete the project (.+)\?$/i.test(valNorm)) {
            return originalVal.replace(/^Are you sure you want to delete the project (.+)\?$/i, (match, project) => {
                return "确定要删除项目 " + project + " 吗？";
            });
        } else if (/^Permanently delete (.+?) including (\d+) active conversations? and (\d+) archived conversations?\.$/i.test(valNorm)) {
            return originalVal.replace(/^Permanently delete (.+?) including (\d+) active conversations? and (\d+) archived conversations?\.$/i, (match, project, active, archived) => {
                return "永久删除 " + project + "，包括 " + active + " 个活跃会话和 " + archived + " 个归档会话。";
            });
        } else if (/^This will permanently delete (.+?) and (\d+) active conversations? and (\d+) archived conversations? within it\. This action cannot be undone\.$/i.test(valNorm)) {
            return originalVal.replace(/^This will permanently delete (.+?) and (\d+) active conversations? and (\d+) archived conversations? within it\. This action cannot be undone\.$/i, (match, project, active, archived) => {
                return "这将永久删除 " + project + "，以及其中 " + active + " 个活跃会话和 " + archived + " 个归档会话。此操作无法撤销。";
            });
        } else if (/^Are you sure you want to mark (?:1 conversation|all (\d+) conversations) as read\? This action cannot be undone\.$/i.test(valNorm)) {
            return valNorm.replace(/^Are you sure you want to mark (?:1 conversation|all (\d+) conversations) as read\? This action cannot be undone\.$/i, (match, count) => {
                if (count) {
                    return "确定要将全部 " + count + " 个会话标记为已读吗？此操作无法撤销。";
                }
                return "确定要将 1 个会话标记为已读吗？此操作无法撤销。";
            });
        } else if (/^(?:,\s*)?(?:including\s+)?(\d+)\s+active\s+conversations?\s+and\s+(\d+)\s+archived\s+conversations?(\.?)$/i.test(valNorm)) {
            const leading = originalVal.match(/^\s*/)[0];
            const trailing = originalVal.match(/\s*$/)[0];
            return leading + valNorm.replace(/^(,\s*)?(including\s+)?(\d+)\s+active\s+conversations?\s+and\s+(\d+)\s+archived\s+conversations?(\.?)$/i, (match, comma, inc, active, archived, dot) => {
                const prefix = comma ? "，" : "";
                const incText = inc ? "包括 " : "";
                const dotText = dot ? "。" : "";
                return prefix + incText + active + " 个活跃会话和 " + archived + " 个归档会话" + dotText;
            }) + trailing;
        } else if (/^(?:,\s*)?(?:including\s+)?(\d+)\s+active\s+conversations?(\.?)$/i.test(valNorm)) {
            const leading = originalVal.match(/^\s*/)[0];
            const trailing = originalVal.match(/\s*$/)[0];
            return leading + valNorm.replace(/^(,\s*)?(including\s+)?(\d+)\s+active\s+conversations?(\.?)$/i, (match, comma, inc, active, dot) => {
                const prefix = comma ? "，" : "";
                const incText = inc ? "包括 " : "";
                const dotText = dot ? "。" : "";
                return prefix + incText + active + " 个活跃会话" + dotText;
            }) + trailing;
        } else if (/^(?:,\s*)?(?:including\s+)?(\d+)\s+archived\s+conversations?(\.?)$/i.test(valNorm)) {
            const leading = originalVal.match(/^\s*/)[0];
            const trailing = originalVal.match(/\s*$/)[0];
            return leading + valNorm.replace(/^(,\s*)?(including\s+)?(\d+)\s+archived\s+conversations?(\.?)$/i, (match, comma, inc, archived, dot) => {
                const prefix = comma ? "，" : "";
                const incText = inc ? "包括 " : "";
                const dotText = dot ? "。" : "";
                return prefix + incText + archived + " 个归档会话" + dotText;
            }) + trailing;
        } else if (/^Send feedback as\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/i.test(valNorm)) {
            return originalVal.replace(/^Send feedback as\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/i, (match, email) => {
                return "以 " + email + " 身份发送反馈";
            });
        } else if (/^Failed to fetch branches for project (.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to fetch branches for project (.+)$/i, (match, project) => {
                return "获取项目 " + project + " 的分支失败";
            });
        } else if (/^Failed to refetch project (.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to refetch project (.+)$/i, (match, project) => {
                return "重新获取项目 " + project + " 失败";
            });
        } else if (/^Failed to fetch file:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to fetch file:\s*(.+)$/i, (match, file) => {
                return "获取文件失败: " + file;
            });
        } else if (/^Failed to export file:?\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to export file:?\s*(.*)$/i, (match, file) => {
                const target = (file || '').replace(/^:\s*/, '').trim();
                return target ? "导出文件失败: " + target : "导出文件失败";
            });
        } else if (/^Failed to read file:?\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to read file:?\s*(.*)$/i, (match, file) => {
                const target = (file || '').replace(/^:\s*/, '').trim();
                return target ? "读取文件失败: " + target : "读取文件失败";
            });
        } else if (/^Failed to save project settings:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to save project settings:\s*(.+)$/i, (match, err) => {
                return "保存项目设置失败: " + err;
            });
        } else if (/^Failed to fetch available MCP servers:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to fetch available MCP servers:\s*(.+)$/i, (match, err) => {
                return "获取可用 MCP 服务器失败: " + err;
            });
        } else if (/^Failed to fetch skills paths:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to fetch skills paths:\s*(.+)$/i, (match, err) => {
                return "获取技能路径失败: " + err;
            });
        } else if (/^Failed to load skills paths:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to load skills paths:\s*(.+)$/i, (match, err) => {
                return "加载技能路径失败: " + err;
            });
        } else if (/^Failed to fetch turn diff:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to fetch turn diff:\s*(.+)$/i, (match, err) => {
                return "获取轮次差异失败: " + err;
            });
        } else if (/^Failed to read projects:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to read projects:\s*(.+)$/i, (match, err) => {
                return "读取项目列表失败: " + err;
            });
        } else if (/^Upload error:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Upload error:\s*(.+)$/i, (match, err) => {
                return "上传错误: " + err;
            });
        } else if (/^Skills Configuration Error:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Skills Configuration Error:\s*(.+)$/i, (match, err) => {
                return "技能配置错误: " + err;
            });
        } else if (/^Total media size exceeds (\d+(?:\.\d+)?)\s*MB limit$/i.test(valNorm)) {
            return valNorm.replace(/^Total media size exceeds (\d+(?:\.\d+)?)\s*MB limit$/i, (match, size) => {
                return "媒体总大小超过 " + size + " MB 限制";
            });
        } else if (/^(\d+)\s+options\.\s+Agent settings and permissions can be further customized below\.$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s+options\.\s+Agent settings and permissions can be further customized below\.$/i, (match, count) => {
                return count + " 个选项。智能体设置与权限可在下方进一步自定义。";
            });
        } else if (/^In addition to the custom skills folder,\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^In addition to the custom skills folder,\s*(.+)$/i, (match, rest) => {
                return "除自定义技能文件夹之外，" + rest;
            });
        } else if (/^Failed to stat file\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to stat file\s*(.+)$/i, (match, file) => {
                return "无法获取文件状态: " + file;
            });
        } else if (/^Failed to build code block, falling back to plaintext:\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to build code block, falling back to plaintext:\s*(.*)$/i, (match, err) => {
                return "构建代码块失败，回退为纯文本: " + err;
            });
        } else if (/^Attachment error:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Attachment error:\s*(.+)$/i, (match, err) => {
                return "附件错误: " + err;
            });
        } else if (/^Unable to load PDF:\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Unable to load PDF:\s*(.*)$/i, (match, err) => {
                const target = (err || '').trim();
                return target ? "无法加载 PDF: " + target : "无法加载 PDF";
            });
        } else if (/^Failed to fetch PDF:\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to fetch PDF:\s*(.*)$/i, (match, err) => {
                const target = (err || '').trim();
                return target ? "获取 PDF 失败: " + target : "获取 PDF 失败";
            });
        } else if (/^Failed to render Mermaid diagram:\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to render Mermaid diagram:\s*(.*)$/i, (match, err) => {
                const target = (err || '').trim();
                return target ? "渲染 Mermaid 图表失败：" + target : "渲染 Mermaid 图表失败";
            });
        } else if (/^Page\s+(\d+)\s+failed to load$/i.test(valNorm)) {
            return valNorm.replace(/^Page\s+(\d+)\s+failed to load$/i, (match, page) => {
                return "第 " + page + " 页加载失败";
            });
        } else if (/^Failed to load page\s+(\d+):\s*(.*)$/i.test(valNorm)) {
            return originalVal.replace(/^Failed to load page\s+(\d+):\s*(.*)$/i, (match, page, err) => {
                const target = (err || '').trim();
                return target ? "加载第 " + page + " 页失败: " + target : "加载第 " + page + " 页失败";
            });
        } else if (/^MCP error:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^MCP error:\s*(.+)$/i, (match, err) => {
                return "MCP 错误: " + err;
            });
        } else if (/^No MCP servers found for\s*"([^"]+)"/i.test(valNorm)) {
            return originalVal.replace(/^No MCP servers found for\s*"([^"]+)"/i, (match, name) => {
                return "未找到匹配“" + name + "”的 MCP 服务器";
            });
        } else if (/^Successfully imported project:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Successfully imported project:\s*(.+)$/i, (match, name) => {
                return "成功导入项目: " + name;
            });
        } else if (/^Error checking microphone availability:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Error checking microphone availability:\s*(.+)$/i, (match, err) => {
                return "检查麦克风可用性时出错: " + err;
            });
        } else if (/^There was an error with your authentication\.\s*To log in,\s*click\s*$/i.test(valNorm)) {
            return "您的身份验证出错。如需登录，请点击 ";
        } else if (/^Message queued\.\s*(?:(\d+)\s+messages? in queue\.)?\s*Sends after (?:agent finishes working|background work finishes)\.\s*Actions available:\s*Send Now,\s*Edit,\s*Delete\.$/i.test(valNorm)) {
            return valNorm.replace(/^Message queued\.\s*(?:(\d+)\s+messages? in queue\.)?\s*Sends after (agent finishes working|background work finishes)\.\s*Actions available:\s*Send Now,\s*Edit,\s*Delete\.$/i, (match, count, timing) => {
                const when = /background work finishes/i.test(timing) ? "将在后台任务结束后发送。" : "将在智能体完成工作后发送。";
                if (count) {
                    return "消息已排队。队列中有 " + count + " 条消息。" + when + "可用操作：立即发送、编辑、删除。";
                }
                return "消息已排队。" + when + "可用操作：立即发送、编辑、删除。";
            });
        } else if (/^Send now:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Send now:\s*(.+)$/i, (match, target) => {
                return "立即发送: " + target;
            });
        } else if (/^Edit:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Edit:\s*(.+)$/i, (match, target) => {
                return "编辑: " + target;
            });
        } else if (/^Delete:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Delete:\s*(.+)$/i, (match, target) => {
                return "删除: " + target;
            });
        } else if (/^Side question failed:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Side question failed:\s*(.+)$/i, (match, err) => {
                return "附加提问失败: " + err;
            });
        } else if (/^Move to Group:\s*(.+)$/i.test(valNorm)) {
            return originalVal.replace(/^Move to Group:\s*(.+)$/i, (match, name) => {
                return "移动到分组: " + name;
            });
        } else if (/^(\d+)(s|m|h|d|w|mo|yr)(?:\s+ago)?$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)(s|m|h|d|w|mo|yr)(?:\s+ago)?$/i, (match, num, unit) => {
                const unitLower = unit.toLowerCase();
                let unitStr = "";
                if (unitLower === "s") unitStr = "秒前";
                else if (unitLower === "m") unitStr = "分钟前";
                else if (unitLower === "h") unitStr = "小时前";
                else if (unitLower === "d") unitStr = "天前";
                else if (unitLower === "w") unitStr = "周前";
                else if (unitLower === "mo") unitStr = "个月前";
                else if (unitLower === "yr") unitStr = "年前";
                return num + unitStr;
            });
        } else if (/^(.+?): context deadline exceeded$/i.test(valNorm)) {
            return originalVal.replace(/^(.+?): context deadline exceeded$/i, (match, prefix) => {
                return prefix + ": 请求超时 (context deadline exceeded)";
            });
        } else if (/^(.+?): i\/o timeout$/i.test(valNorm)) {
            return originalVal.replace(/^(.+?): i\/o timeout$/i, (match, prefix) => {
                return prefix + ": I\/O 超时 (i\/o timeout)";
            });
        } else if (/^(.+?): invalid request$/i.test(valNorm)) {
            return originalVal.replace(/^(.+?): invalid request$/i, (match, prefix) => {
                return prefix + ": 无效请求";
            });
        } else {
            let result = originalVal;
            let matched = false;
            for (const [key, translated] of longEntries) {
                if (key.length <= 20) continue;
                if (!valNorm.includes(key) && !originalVal.includes(key)) continue;
                // Word-boundary replace to avoid leaving plural tails like "计划任务s".
                const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const re = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z])`, 'gi');
                if (/[A-Za-z]{2,}/.test(result.replace(re, ''))) continue;
                if (!re.test(result)) {
                    continue;
                }
                matched = true;
                result = result.replace(re, translated);
            }
            if (matched && /[一-鿿]/.test(result)) {
                // Drop obvious mixed leftovers: CJK phrase + leftover English plural tail from same noun family.
                result = result.replace(/([一-鿿]+)s\b(?=\s+run as\b)/gi, '$1');
            }
            return matched ? result : null;
        }
    }
