    function translateTimeSpan(str) {
        // Parse the whole span. null means callers must retain the whole sentence.
        let rest = String(str || '').trim();
        if (!rest) return null;
        const units = { day: '天', d: '天', hour: '小时', hr: '小时', h: '小时',
            minute: '分钟', min: '分钟', m: '分钟', second: '秒', sec: '秒', s: '秒',
            millisecond: '毫秒', ms: '毫秒', week: '周', w: '周' };
        const phrases = { 'a few seconds': '几秒', 'a few second': '几秒', 'a moment': '片刻',
            'less than a second': '不到 1 秒', 'less than a minute': '不到 1 分钟', 'less than an hour': '不到 1 小时',
            'a second': '1 秒', 'a minute': '1 分钟', 'an hour': '1 小时', 'a day': '1 天' };
        let result = '';
        while (rest) {
            const part = rest.match(/^(?:(less\s+than\s+(?:a\s+second|a\s+minute|an\s+hour)|a\s+few\s+seconds?|a\s+moment|a\s+second|a\s+minute|an\s+hour|a\s+day)|(<\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(milliseconds?|minutes?|seconds?|hours?|weeks?|days?|hrs?|mins?|secs?|ms|[dhmsw]))(?=$|[\s,\d])/i);
            if (!part) return null;
            if (part[1]) result += phrases[part[1].toLowerCase().replace(/\s+/g, ' ')];
            else {
                const unit = part[4].toLowerCase();
                const translated = units[unit] || units[unit.replace(/s$/, '')];
                if (part[2] && (part[3] !== '1' || translated !== '分钟')) return null;
                result += (part[2] ? '< ' : '') + part[3] + ' ' + translated;
            }
            rest = rest.slice(part[0].length);
            if (!rest) return result;
            const separator = rest.match(/^(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s+|(?=\d))/i);
            if (!separator) return null;
            result += /and/i.test(separator[0]) ? ' 和 ' : ' ';
            rest = rest.slice(separator[0].length);
            if (!rest) return null;
        }
        return null;
    }

    function translateTimerScheduleDescription(description) {
        const value = description.trim();
        if (/^Schedule wake-up timer$/i.test(value)) return '设置唤醒定时器';

        const simpleDurationTimerMatch = value.match(/^(.+?)\s+timer$/i);
        if (simpleDurationTimerMatch) {
            const duration = translateTimeSpan(simpleDurationTimerMatch[1]);
            if (duration !== null) {
                return duration + '定时器';
            }
        }
        const setForMatch = value.match(/^Timer set for (.+)$/i);
        if (setForMatch) {
            let target = setForMatch[1].trim();
            if (/^subagents?$/i.test(target)) target = '子智能体';
            else if (/^tasks?$/i.test(target)) target = '任务';
            else if (/^agents?$/i.test(target)) target = '智能体';
            const leadingSpace = /^[a-zA-Z0-9]/.test(target) ? ' ' : '';
            const trailingSpace = /[a-zA-Z0-9]$/.test(target) ? ' ' : '';
            return '为' + leadingSpace + target + trailingSpace + '设置的定时器';
        }

        const standaloneMatch = value.match(/^Schedule(?:\s+(?:a\s+)?(.+?))?\s+timer$/i);
        if (standaloneMatch) {
            const duration = standaloneMatch[1] ? translateTimeSpan(standaloneMatch[1]) : '';
            if (duration === null) return description;
            return '设置' + (duration ? ' ' + duration : '') + '定时器';
        }

        const match = value.match(/^Schedule(?:\s+(?:a\s+)?(.+?))?\s+timer\s+for\s+(.+)$/i);
        if (!match) return description;

        const duration = match[1] ? translateTimeSpan(match[1]) : '';
        if (duration === null) return description;
        const target = match[2];
        const knownTargets = {
            'tests': '测试',
            'python tests': 'Python 测试',
            'full python tests': '完整 Python 测试',
            'final tests': '最终测试'
        };
        const translatedTarget = knownTargets[target.toLowerCase()] || target;
        const leadingSpace = /^[a-z0-9]/i.test(translatedTarget) ? ' ' : '';
        const trailingSpace = /[a-z0-9]$/i.test(translatedTarget) ? ' ' : '';
        return '为' + leadingSpace + translatedTarget + trailingSpace + '设置'
            + (duration ? ' ' + duration : '') + '定时器';
    }

    function translateTimerExpiredSummary(value) {
        const match = value.match(/^(.+?):\s*Timer (?:has )?(expired|Cancelled)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i);
        if (!match) return value;

        let description = match[1];
        const waitMatch = description.match(/^Wait (?:for\s+)?(.+)$/i);
        if (waitMatch) {
            let target = waitMatch[1].trim();
            if (/^subagents?$/i.test(target)) target = '子智能体';
            else if (/^tasks?$/i.test(target)) target = '任务';
            else if (/^agents?$/i.test(target)) target = '智能体';
            const space = /^[a-zA-Z0-9]/.test(target) ? ' ' : '';
            description = '等待' + space + target;
        } else {
            description = translateTimerScheduleDescription(description);
            if (/^Schedule\b/i.test(match[1]) && description === match[1]) return value;
        }
        const statusText = /expired/i.test(match[2]) ? '定时器已到期' : '定时器已取消';
        return description + '：' + statusText + (match[3] ? ' ' + match[3] : '');
    }

    function translateCronTriggerSummary(value) {
        const match = value.match(/^cron \((.+?)\):\s*Cron trigger #?(\d+)(?:\s*([>›˅∨\^▼▶▸▾⌄]))?$/i);
        if (!match) return value;
        const schedule = match[1].trim();
        let trSched = schedule;
        const everyMatch = schedule.match(/^every (.+)$/i);
        if (everyMatch) {
            const span = translateTimeSpan(everyMatch[1]) || everyMatch[1];
            trSched = '每 ' + span;
        }
        const arrow = match[3] ? (' ' + match[3]) : '';
        return '定时任务（' + trSched + '）：定时触发 #' + match[2] + arrow;
    }
