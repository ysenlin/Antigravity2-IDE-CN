    // Exact announcement copy lives in common.12-transitional-notices.json;
    // keep variable-bearing templates here and DOM fragments in text-context.js.
    function translateAnnouncementDate(value) {
        const match = value.match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
        if (!match) return null;
        const months = ['january', 'february', 'march', 'april', 'may', 'june',
            'july', 'august', 'september', 'october', 'november', 'december'];
        const month = months.indexOf(match[1].toLowerCase());
        const day = Number(match[2]);
        const year = Number(match[3]);
        const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
        const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        if (month < 0 || year < 1 || day < 1 || day > days[month]) return null;
        return year + ' 年 ' + (month + 1) + ' 月 ' + day + ' 日';
    }

    // Translate separators only after every item is a recognized identifier.
    // Unknown names (including names with "and") must keep the entire notice intact.
    function translateAnnouncementList(value, itemPattern) {
        const items = value.split(/,\s*(?:and\s+)?|\s+(?:and|&)\s+/i).map(item => item.trim());
        if (!items.every(item => itemPattern.test(item))) return null;
        if (items.length === 1) return items[0];
        return items.slice(0, -1).join('、') + ' 和 ' + items[items.length - 1];
    }

    function translateAnnouncementModels(value) {
        return translateAnnouncementList(value,
            /^(?:Gemini \d+(?:\.\d+)*(?: (?:Flash(?:-Lite)?|Pro|Ultra))?|(?:Claude )?(?:Opus|Sonnet|Haiku) \d+(?:\.\d+)*|Claude \d+(?:\.\d+)* (?:Opus|Sonnet|Haiku)|GPT-OSS(?:-\d+[bB])?|Model [A-Za-z0-9][A-Za-z0-9._-]*)$/i);
    }

    function translateAnnouncementSubject(value) {
        if (/^Google3 projects$/i.test(value)) return 'Google3 项目';
        if (/^Third-party model access$/i.test(value)) return '访问第三方模型';
        return translateAnnouncementModels(value);
    }

    // null means no rule matched; unchanged means a recognized family with an
    // unsupported value. It is terminal so later rules cannot translate half a sentence.
    function translateAnnouncementRules(valNorm) {
        const recommendation = valNorm.match(/^Start using (Gemini \d+(?:\.\d+)* Flash), our best Flash model\.$/);
        if (recommendation) return '开始使用 ' + recommendation[1] + '，我们最出色的 Flash 模型。';

        let match = valNorm.match(/^(.+?)\s+Deprecation$/i);
        if (match) {
            const subject = translateAnnouncementSubject(match[1]);
            return subject ? subject + ' 版本弃用通知' : valNorm;
        }

        match = valNorm.match(/^Make sure you are using\s+(.+?)!\s*We will be turning down\s+(.+?)\s+shortly\.?$/i);
        if (match) {
            const target = translateAnnouncementModels(match[1]);
            const retiring = translateAnnouncementModels(match[2]);
            return target && retiring ? '请确保您正在使用 ' + target + '！我们即将停用 ' + retiring + '。' : valNorm;
        }

        // Translate both complete sentences or retain the complete original.
        match = valNorm.match(/^(.+?\s+is now available\b.*?)\.\s+(.+?\s+will no longer be available.*?starting on\s+.+?\.?)$/i);
        if (match) {
            const first = translateAnnouncementRules(match[1]);
            const second = translateAnnouncementRules(match[2]);
            if (!first || !second || first === match[1] || second === match[2]) return valNorm;
            return first + (first.endsWith('。') ? '' : '。') + second;
        }

        match = valNorm.match(/^(.+?)\s+will be removed from Antigravity on\s+(.+?)\.?$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            const date = translateAnnouncementDate(match[2]);
            return subject && date ? subject + ' 将于 ' + date + '从 Antigravity 中移除。' : valNorm;
        }

        match = valNorm.match(/^(.+?)\s+will no longer be available on your current plan starting on\s+(.+?)\.?$/i);
        if (match) {
            const subject = translateAnnouncementSubject(match[1]);
            const date = translateAnnouncementDate(match[2]);
            return subject && date ? '自 ' + date + '起，您当前的计划将不再支持' + (/^[A-Za-z0-9]/.test(subject) ? ' ' : '') + subject + '。' : valNorm;
        }

        match = valNorm.match(/^(.+?)\s+will no longer be available starting on\s+(.+?)\.?$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            const date = translateAnnouncementDate(match[2]);
            return subject && date ? subject + ' 将自 ' + date + '起不再可用。' : valNorm;
        }

        if (/^New Models?\s+Available$/i.test(valNorm)) return '新模型现已可用';
        match = valNorm.match(/^(.+?)\s+(?:now available|is now available|are now available)\s+in your plan([!.]?)$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            return subject ? subject + ' 现已加入您的订阅计划' + (match[2] === '!' ? '！' : '。') : valNorm;
        }

        match = valNorm.match(/^(.+?)\s+is now available on paid (.+?)\s+plans\.?$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            const plans = translateAnnouncementList(match[2], /^(?:Pro|Ultra|Enterprise)$/i);
            return subject && plans ? subject + ' 现已向付费 ' + plans + ' 计划开放。' : valNorm;
        }

        match = valNorm.match(/^(.+?)\s+is now available\.?$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            return subject ? subject + ' 现已可用' : valNorm;
        }

        match = valNorm.match(/^The same fast (.+?) experience,\s*now more efficient and higher quality\.?$/i);
        if (match) {
            return /^(?:Flash|Pro|Ultra)$/i.test(match[1])
                ? '保持相同的快速 ' + match[1] + ' 体验，现在效率更高、质量更好。' : valNorm;
        }

        match = valNorm.match(/^(.+?)\s+(?:are|is) being deprecated(?:\.\s*(.+?))?\.?$/i);
        if (match) {
            const subject = translateAnnouncementSubject(match[1]);
            if (!subject) return valNorm;
            const prefix = subject + (/[A-Za-z0-9]$/.test(subject) ? ' ' : '') + '正在弃用。';
            if (!match[2]) return prefix;
            const action = match[2].match(/^(Select|Use)\s+(.+?)\s+instead\.?$/i);
            if (!action) return valNorm;
            const target = /^a CitC workspace$/i.test(action[2]) ? 'CitC 工作区' : translateAnnouncementModels(action[2]);
            if (!target) return valNorm;
            return prefix + '请' + (action[1].toLowerCase() === 'select' ? '选择 ' : '改用 ') + target + '。';
        }

        match = valNorm.match(/^(.+?)\s+(?:have|has) been deprecated\.?$/i);
        if (match) {
            const subject = translateAnnouncementSubject(match[1]);
            return subject ? subject + (/[A-Za-z0-9]$/.test(subject) ? ' ' : '') + '已被弃用。' : valNorm;
        }

        match = valNorm.match(/^Support for\s+(.+?)\s+will end on\s+(.+?)\.?$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            const date = translateAnnouncementDate(match[2]);
            return subject && date ? '对 ' + subject + ' 的支持将于 ' + date + '终止。' : valNorm;
        }

        match = valNorm.match(/^(.+?)\s+will be (?:shut down|sunset) on\s+(.+?)\.?$/i);
        if (match) {
            const subject = translateAnnouncementModels(match[1]);
            const date = translateAnnouncementDate(match[2]);
            return subject && date ? subject + ' 将于 ' + date + '停止服务。' : valNorm;
        }

        match = valNorm.match(/^(?:Use ([A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+){0,3}) for better quality with lower quota usage|The original Gemini 4 model for advanced workflows)\. Leaving on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\.?$/i);
        if (match) {
            const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
            const monthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
            const monthIndex = monthNames.indexOf(match[2].toLowerCase());
            const day = Number(match[3]);
            if (monthIndex < 0 || day < 1 || day > monthDays[monthIndex]) return valNorm;
            const description = match[1]
                ? '改用 ' + match[1] + ' 可获得更佳质量且配额消耗更低'
                : map.get('The original Gemini 4 model for advanced workflows');
            return description + '。将于 ' + (monthIndex + 1) + ' 月 ' + day + ' 日下线。';
        }
        return null;
    }
