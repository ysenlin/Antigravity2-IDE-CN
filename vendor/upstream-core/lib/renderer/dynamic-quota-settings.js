    // Permission option templates carry commands, paths, and configured details verbatim.
    function translatePermissionScopeRules(value) {
        const saved = /^Yes, save rule for '([^\r\n]+)' (in this conversation|globally)$/.exec(value);
        if (saved) return saved[2] === 'globally' ? "是，为 '" + saved[1] + "' 保存全局规则"
            : "是，在此会话中为 '" + saved[1] + "' 保存规则";

        const command = /^Yes, and always allow '([^\r\n]+)' in this conversation$/.exec(value);
        if (command) return "是，且在此会话中始终允许运行 '" + command[1] + "'";

        const download = /^Yes, allow downloads from (\S+) (for this run|in this conversation)$/.exec(value);
        if (download) return (download[2] === 'for this run' ? '是，允许本次从 ' : '是，允许在此会话中从 ')
            + download[1] + ' 下载';

        const alwaysDownload = /^Yes, always allow downloads from (\S+)$/.exec(value);
        if (alwaysDownload) return '是，始终允许从 ' + alwaysDownload[1] + ' 下载';

        const url = /^Yes, (always )?allow ((?:https?:\/\/\S+|[\w*.-]+\.[a-z][a-z0-9.-]*(?::\d+)?(?:[/?#]\S*)?))( in this conversation)?$/i.exec(value);
        if (url && Boolean(url[1]) !== Boolean(url[3])) return (url[1] ? '是，始终允许访问 ' : '是，允许在此会话中访问 ') + url[2];

        const reason = /^(Conflicts with your configured Ask permission|Requires manual confirmation): ([\s\S]+)$/.exec(value);
        if (reason) return (reason[1] === 'Requires manual confirmation' ? '需要手动确认：'
            : '与已配置的“询问”权限冲突：') + reason[2];
        return null;
    }

    // Returns null only when no quota, conversation, or permission rule matches.
    function translateQuotaSettingsRules(valNorm, originalVal = valNorm) {
        if (/^(?:Added|Removed|Couldn't (?:add|remove)) \d+ plugins? from /i.test(valNorm)) {
            const match = originalVal.match(/^\s*(Added|Removed|Couldn't (?:add|remove)) (\d+) plugins? from ([^\r\n]+)\.\s*$/i);
            if (!match || /[.!?]\s/.test(match[3])) return originalVal;
            const failed = /^Couldn't/i.test(match[1]);
            const removing = /^(?:Removed|Couldn't remove)$/i.test(match[1]);
            return (failed ? '无法从 ' : '已从 ') + match[3] + (removing ? ' 移除 ' : ' 添加 ') + match[2] + ' 个插件。';
        } else if (/^(?:Add|Adding(?:\.\.\.|…)|Added|添加|正在添加(?:\.\.\.|…)|已添加)\s/i.test(valNorm)) {
            const match = originalVal.match(/^(\s*)(Add|Adding(?:\.\.\.|…)|Added|添加|正在添加(?:\.\.\.|…)|已添加)(\s+)(.+?)(\s*)$/i);
            if (!match || !map.has('Install ' + norm(match[4]))) return null;
            const actions = { add: '添加', 'adding...': '正在添加...', 'adding…': '正在添加…', added: '已添加' };
            return match[1] + (actions[match[2].toLowerCase()] || match[2]) + match[3] + match[4] + match[5];
        } else if (/^(?:已|无法)从 .+ (?:添加|移除) \d+ 个插件。$/s.test(valNorm)) {
            return originalVal;
        } else if (/^Credentials expire in /i.test(valNorm)) {
            const match = valNorm.match(/^Credentials expire in (.+?)\. Refresh credentials to keep this automation running\.?$/i);
            const duration = match ? translateTimeSpan(match[1]) : null;
            return duration === null ? originalVal : '凭据将在 ' + duration + ' 后过期。请刷新凭据以保持此自动化运行。';
        } else if (/^No cloud plugins found for /i.test(valNorm)) {
            const match = originalVal.match(/^\s*No cloud plugins found for "(.+)"\.\s*$/i);
            return match ? '未找到匹配“' + match[1] + '”的云端插件。' : originalVal;
        } else if (/^Models within this group:\s*(.+)$/i.test(valNorm)) {
            const prefix = map.get('Models within this group:') || lowerMap.get('models within this group:') || 'Models within this group:';
            return originalVal.replace(/^Models within this group:\s*/i, prefix);
        } else if (/^Your plan:\s*\S/i.test(valNorm)) {
            const match = originalVal.match(/^(\s*)Your [Pp]lan:\s*([A-Za-z0-9][A-Za-z0-9 .+/_-]{0,60}(?:\s*\([A-Za-z0-9 _-]{1,20}\))?)(\s*)$/);
            if (!match || /[.!?]\s/.test(match[2])) return originalVal;
            return match[1] + '您的计划：' + match[2] + match[3];
        } else if (/^Send feedback as\s+\S+@\S+\.\S+$/i.test(valNorm)) {
            const match = originalVal.match(/^(\s*)Send feedback as\s+([^\s@]+@[^\s@]+\.[^\s@]+)(\s*)$/i);
            return match ? match[1] + '以 ' + match[2] + ' 身份发送反馈' + match[3] : originalVal;
        } else if (/^(.+?)\s+is currently available to\s+(.+?)\s+plan subscribers\.?$/i.test(valNorm)) {
            return originalVal.replace(/^(.+?)\s+is currently available to\s+(.+?)\s+plan subscribers\.?$/i, (match, model, plan) => {
                return model + " 目前仅向 " + plan + " 计划订阅者开放。";
            });
        } else if (/^Agent permissions preset selector, current:/i.test(valNorm)) {
            const preset = valNorm.match(/^Agent permissions preset selector, current: (Request Review|Default|Turbo)$/i);
            return preset ? '智能体权限预设选择器，当前：' + (map.get(preset[1]) || lowerMap.get(preset[1].toLowerCase())) : originalVal;
        } else if (/^You have used some of your weekly limit, it will fully refresh in (.+?)\.?$/i.test(valNorm)) {
            return valNorm.replace(/^You have used some of your weekly limit, it will fully refresh in (.+?)\.?$/i, (match, span) => {
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : "您已使用部分每周限额，将在 " + duration + " 后完全刷新。";
            });
        } else if (/^You have (\d+) conversations? in progress\. Updating will cancel (?:them|it) and you'll need to manually restart (?:them|it)\.$/i.test(valNorm)) {
            return valNorm.replace(/^You have (\d+) conversations? in progress\. Updating will cancel (?:them|it) and you'll need to manually restart (?:them|it)\.$/i, (match, count) => {
                return "您有 " + count + " 个正在进行的会话。更新会将其取消，之后需要手动重新启动。";
            });
        } else if (/^You have used some of your 5-hour limit, it will fully refresh in (.+?)\.?$/i.test(valNorm)) {
            return valNorm.replace(/^You have used some of your 5-hour limit, it will fully refresh in (.+?)\.?$/i, (match, span) => {
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : "您已使用部分 5 小时限额，将在 " + duration + " 后完全刷新。";
            });
        } else if (/^You have hit your 5-hour limit, so the weekly limit does not currently apply\. Your 5-hour limit will refresh in (.+?)(?:\.)?$/i.test(valNorm)) {
            return valNorm.replace(/^You have hit your 5-hour limit, so the weekly limit does not currently apply\. Your 5-hour limit will refresh in (.+?)(?:\.)?$/i, (match, span) => {
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : "您已达到 5 小时限额，因此当前不适用每周限额。您的 5 小时限额将在 " + duration + " 后刷新。";
            });
        } else if (/^You have hit your 5-hour limit, it will refresh in (.+?)\. If on a supported paid plan, you can use AI credits in the interim\.?$/i.test(valNorm)) {
            return valNorm.replace(/^You have hit your 5-hour limit, it will refresh in (.+?)\. If on a supported paid plan, you can use AI credits in the interim\.?$/i, (match, span) => {
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : "您已达到 5 小时限额，将在 " + duration + " 后刷新。如果您使用受支持的付费方案，可在此期间使用 AI 额度。";
            });
        } else if (/^You have hit your weekly limit, (?:it refreshes|it will refresh) in (.+?)\. If on a supported paid plan, you can use AI credits in the interim or upgrade to a higher tier\.?$/i.test(valNorm)) {
            return valNorm.replace(/^You have hit your weekly limit, (?:it refreshes|it will refresh) in (.+?)\. If on a supported paid plan, you can use AI credits in the interim or upgrade to a higher tier\.?$/i, (match, span) => {
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : "您已达到每周限额，将在 " + duration + " 后刷新。如果您使用受支持的付费方案，可在此期间使用 AI 额度或升级到更高级别方案。";
            });
        } else if (/^You have hit your weekly limit, (?:it refreshes|it will refresh) in (.+?)\. If on a supported paid plan, you can use AI credits in the interim\.?$/i.test(valNorm)) {
            return valNorm.replace(/^You have hit your weekly limit, (?:it refreshes|it will refresh) in (.+?)\. If on a supported paid plan, you can use AI credits in the interim\.?$/i, (match, span) => {
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : "您已达到每周限额，将在 " + duration + " 后刷新。如果您使用受支持的付费方案，可在此期间使用 AI 额度。";
            });
        } else if (
            /Your (?:plan's )?baseline quota will refresh (?:on|in)/i.test(valNorm) ||
            /You need (?:at least \d+|more) AI Credits to send messages/i.test(valNorm) ||
            /To continue using this model now, enable AI Credit overages/i.test(valNorm)
        ) {
            // Consume complete known sentences; any unsupported remainder keeps the whole notice.
            let rest = originalVal.trim();
            let result = '';
            while (rest) {
                let match;
                if ((match = rest.match(/^You need (at least (\d+)|more) AI Credits to send messages\. To continue using (.+?) now, purchase more AI Credits\.(?=\s|$)/i))) {
                    const model = match[3];
                    const isThisModel = /^this model$/i.test(model);
                    if (!isThisModel && translateAnnouncementModels(model) === null) return valNorm;
                    const modelText = isThisModel ? '此模型' : ' ' + model;
                    result += (match[2] ? '您需要至少 ' + match[2] + ' 个 AI 额度' : '您需要更多 AI 额度')
                        + '才能发送消息。若要立即继续使用' + modelText + '，请购买更多 AI 额度。';
                } else if ((match = rest.match(/^Your (plan's )?baseline quota will refresh (on|in) (.+?)(?:\.(?=\s|$)|$)/i))) {
                    const value = match[3];
                    const duration = match[2].toLowerCase() === 'in' ? translateTimeSpan(value) : null;
                    const timestamp = /^\d{4}\/\d{1,2}\/\d{1,2} \d{1,2}:\d{2}:\d{2}$/.test(value);
                    const date = translateAnnouncementDate(value);
                    if (match[2].toLowerCase() === 'in' ? duration === null : !timestamp && date === null) return valNorm;
                    result += (match[1] ? '您的计划基准配额将在 ' : '您的基准配额将在 ')
                        + (duration !== null ? duration + ' 后刷新。' : (date || value) + ' 刷新。');
                } else if ((match = rest.match(/^To continue using this model now, enable AI Credit overages(?:\.(?=\s|$)|$)/i))) {
                    result += '若要立即继续使用此模型，请启用 AI 额度超量使用。';
                } else if ((match = rest.match(/^Upgrade to Pro for more quota(?:\.(?=\s|$)|$)/i))) {
                    result += '升级到 Pro 获取更多配额。';
                } else if ((match = rest.match(/^You can upgrade to (?:a|the) Google AI Ultra plan to receive (?:higher|the highest) rate limits(?:\.(?=\s|$)|$)/i))) {
                    result += '您可以升级到 Google AI Ultra 计划以获取更高的速率限制。';
                } else return valNorm;
                rest = rest.slice(match[0].length).trimStart();
            }
            return result;
        } else if (/^(?:Resets|Refreshes) in (.+?)$/i.test(valNorm)) {
            return valNorm.replace(/^(?:Resets|Refreshes) in (.+?)$/i, (match, span) => {
                const action = /^Resets/i.test(match) ? "重置" : "刷新";
                const duration = translateTimeSpan(span);
                return duration === null ? valNorm : duration + "后" + action;
            });
        } else if (/^Individual quota reached\.\s*Please upgrade your subscription to increase your limits\.\s*Resets in\s*(.+?)\.?$/i.test(valNorm)) {
            return originalVal.replace(/^Individual quota reached\.\s*Please upgrade your subscription to increase your limits\.\s*Resets in\s*(.+?)\.?$/i, (match, span) => {
                const duration = translateTimeSpan(span) || span;
                return '已达到个人配额上限。请升级您的订阅以提升限额。将在 ' + duration + ' 后重置。';
            });
        } else if (/^Scheduled every (.+?)(?:\s*([>›˅∨^]))?$/i.test(valNorm)) {
            return originalVal.replace(/^Scheduled every (.+?)(?:\s*([>›˅∨^]))?$/i, (match, span, arrow) => {
                const duration = translateTimeSpan(span) || span;
                const suffix = arrow ? (' ' + arrow) : '';
                return '定时计划 每 ' + duration + suffix;
            });
        } else if (/^(\d+)\s*(?:h|-hour)\s+limit$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+)\s*(?:h|-hour)\s+limit$/i, (match, hours) => {
                return hours + " 小时限额";
            });
        } else if (/^(\d+(?:\.\d+)?)\s*%\s+left\.?$/i.test(valNorm)) {
            return valNorm.replace(/^(\d+(?:\.\d+)?)\s*%\s+left\.?$/i, (match, pct) => {
                return "剩余 " + pct + "%";
            });
        } else if (/^Learn more about (.+)$/i.test(valNorm)) {
            return valNorm.replace(/^Learn more about (.+)$/i, (match, p) => {
                let translatedPreset = p;
                if (p.toLowerCase() === 'default') translatedPreset = "默认";
                else if (p.toLowerCase() === 'full machine') translatedPreset = "全机访问";
                else if (p.toLowerCase() === 'turbo mode') translatedPreset = "极速模式";
                else if (p.toLowerCase() === 'custom') translatedPreset = "自定义";
                else return valNorm;
                return "了解更多关于 " + translatedPreset + " 的信息";
            });
        } else if (/^Allow rerunning (.+?)\?$/i.test(valNorm)) {
            return originalVal.replace(/^Allow rerunning (.+?)\?$/i, (match, task) => {
                return "是否允许重新运行 " + task + "？";
            });
        } else if (/^Yes, and always allow '(.+)' in this project$/i.test(valNorm)) {
            return originalVal.replace(/^Yes, and always allow '(.+)' in this project$/i, (match, cmd) => {
                return "是，且在此项目中始终允许运行 '" + cmd + "'";
            });
        } else if (/^Yes, and always allow '(.+)' when not in a project$/i.test(valNorm)) {
            return originalVal.replace(/^Yes, and always allow '(.+)' when not in a project$/i, (match, cmd) => {
                return "是，且在非项目内时始终允许运行 '" + cmd + "'";
            });
        } else if (/^Yes, and always allow when not in a project$/i.test(valNorm)) {
            return valNorm.replace(/^Yes, and always allow when not in a project$/i, (match) => {
                return "是，且在非项目内时始终允许";
            });
        } else if (/^Yes, and always allow '(.+)'$/i.test(valNorm)) {
            return originalVal.replace(/^Yes, and always allow '(.+)'$/i, (match, cmd) => {
                return "是，且始终允许运行 '" + cmd + "'";
            });
        }
        return translatePermissionScopeRules(originalVal);
    }
