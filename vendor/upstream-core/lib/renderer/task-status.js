    function translateTaskCompletion(value) {
        const match = value.trim().match(/^Wait (?:for\s+)?(.+?):\s*Task (?:has )?(?:finished|completed)(?:\s*([>›˅∨^]))?$/i);
        if (!match) return null;
        const target = match[1];
        const translated = /^subagents?$/i.test(target) ? '子智能体' : /^tasks?$/i.test(target) ? '任务' : target;
        return '等待' + (/^[a-zA-Z0-9]/.test(translated) ? ' ' : '') + translated
            + '：任务已完成' + (match[2] ? ' ' + match[2] : '');
    }

    function mapExecutionVerb(v) {
        if (!v) return v;
        const vl = v.toLowerCase();
        if (vl === 'working') return '正在工作';
        if (vl === 'active') return '处于活跃状态';
        if (vl === 'idle') return '处于空闲状态';
        if (vl === 'running') return '正在运行';
        if (vl === 'in progress') return '处理中';
        if (vl === 'completed' || vl === 'finished') return '已完成';
        if (vl === 'pending') return '等待中';
        if (vl === 'failed') return '失败';
        if (vl === 'queued') return '已排队';
        if (vl === 'blocked') return '已受阻';
        if (vl === 'cancelled' || vl === 'canceled') return '已取消';
        if (vl === 'interrupted') return '已中断';
        return v;
    }

    function translateSubagentRunningDetails(t) {
        if (!t) return t;
        if (/^(?:(\d+)\s+)?(?:background\s+)?(?:subagents?\/tasks?|tasks?\/subagents?)\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i.test(t)) {
            return t.replace(/^(?:(\d+)\s+)?(background\s+)?(?:subagents?\/tasks?|tasks?\/subagents?)\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i, (match, num, bg, verb, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const bgPrefix = bg ? "后台" : "";
                const action = mapExecutionVerb(verb);
                if (num) return num + " 个" + bgPrefix + "子智能体/任务" + action + suffix;
                return bgPrefix + "子智能体/任务" + action + suffix;
            });
        }
        if (/^(?:(\d+)\s+)?(?:background\s+)?subagents?\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i.test(t)) {
            return t.replace(/^(?:(\d+)\s+)?(background\s+)?subagents?\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i, (match, num, bg, verb, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const bgPrefix = bg ? "后台" : "";
                const action = mapExecutionVerb(verb);
                if (num) return num + " 个" + bgPrefix + "子智能体" + action + suffix;
                return bgPrefix + "子智能体" + action + suffix;
            });
        }
        if (/^(?:(\d+)\s+)?(?:background\s+)?agents?\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i.test(t)) {
            return t.replace(/^(?:(\d+)\s+)?(background\s+)?agents?\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i, (match, num, bg, verb, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const bgPrefix = bg ? "后台" : "";
                const action = mapExecutionVerb(verb);
                if (num) return num + " 个" + bgPrefix + "智能体" + action + suffix;
                return bgPrefix + "智能体" + action + suffix;
            });
        }
        if (/^(?:(\d+)\s+)?(?:background\s+)?tasks?\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i.test(t)) {
            return t.replace(/^(?:(\d+)\s+)?(background\s+)?tasks?\s+(running|working|active|idle|in progress|completed|finished|pending|failed|queued|blocked|cancelled|canceled|interrupted)(?:\s*([>›˅∨^v]))?$/i, (match, num, bg, verb, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                const bgPrefix = bg ? "后台" : "";
                const action = mapExecutionVerb(verb);
                if (num) return num + " 个" + bgPrefix + "任务" + action + suffix;
                return bgPrefix + "任务" + action + suffix;
            });
        }
        return t;
    }

    const statusValueMap = {
        'pending': '等待中',
        'in progress': '处理中',
        'queued': '已排队',
        'blocked': '已受阻',
        'completed': '已完成',
        'running': '运行中',
        'active': '活跃',
        'idle': '空闲',
        'failed': '失败',
        'failure': '失败',
        'succeeded': '已成功',
        'success': '成功',
        'cancelled': '已取消',
        'canceled': '已取消',
        'skipped': '已跳过',
        'timed out': '已超时',
        'timeout': '已超时',
        'timed_out': '已超时',
        'waiting': '等待中',
        'paused': '已暂停',
        'resumed': '已恢复',
        'ready': '就绪',
        'error': '错误',
        'warning': '警告',
        'finished': '已结束',
        'done': '完成',
        'not started': '未开始',
        'unknown': '未知'
    };

    function translateStatusKeyValue(t) {
        if (!t) return t;
        if (/^(?:Status|State|状态)([:：])\s*(.+)$/i.test(t)) {
            return t.replace(/^(?:Status|State|状态)([:：])\s*(.+)$/i, (match, colon, val) => {
                const valTrim = val.trim();
                const vLower = valTrim.toLowerCase();
                const translatedVal = statusValueMap[vLower] || (map.has(valTrim) ? map.get(valTrim) : (lowerMap.has(vLower) ? lowerMap.get(vLower) : null));
                if (translatedVal) {
                    const outColon = colon === '：' ? '：' : ': ';
                    return '状态' + outColon + translatedVal;
                }
                return match;
            });
        }
        if (/^(?:Priority|优先级)([:：])\s*(High|Medium|Low)$/i.test(t)) {
            return t.replace(/^(?:Priority|优先级)([:：])\s*(High|Medium|Low)$/i, (match, colon, level) => {
                const pMap = { high: '高', medium: '中', low: '低' };
                const outColon = colon === '：' ? '：' : ': ';
                return '优先级' + outColon + (pMap[level.toLowerCase()] || level);
            });
        }
        if (/^(?:Mode|模式)([:：])\s*(Fast|Planning)$/i.test(t)) {
            return t.replace(/^(?:Mode|模式)([:：])\s*(Fast|Planning)$/i, (match, colon, m) => {
                const mMap = { fast: '快速', planning: '规划' };
                const outColon = colon === '：' ? '：' : ': ';
                return '模式' + outColon + (mMap[m.toLowerCase()] || m);
            });
        }
        return t;
    }

    function translateTaskProgressRatio(t) {
        if (!t) return t;
        if (/^(\d+)\s+of\s+(\d+)(?:\s+(subagents?\/?tasks?|tasks?\/?subagents?|background\s+tasks?|subagents?|agents?|tasks?))?\s+(completed|finished|running|working|in progress|pending|failed|queued|blocked)(?:\s*([>›˅∨^v]))?$/i.test(t)) {
            return t.replace(/^(\d+)\s+of\s+(\d+)(?:\s+(subagents?\/?tasks?|tasks?\/?subagents?|background\s+tasks?|subagents?|agents?|tasks?))?\s+(completed|finished|running|working|in progress|pending|failed|queued|blocked)(?:\s*([>›˅∨^v]))?$/i, (match, current, total, noun, verb, arrow) => {
                const suffix = arrow ? (" " + arrow) : "";
                let nounStr = '';
                if (noun) {
                    const nLower = noun.toLowerCase();
                    if (/subagents?\/?tasks?|tasks?\/?subagents?/i.test(nLower)) nounStr = ' 个子智能体/任务';
                    else if (/background\s+tasks?/i.test(nLower)) nounStr = ' 个后台任务';
                    else if (/subagents?/i.test(nLower)) nounStr = ' 个子智能体';
                    else if (/agents?/i.test(nLower)) nounStr = ' 个智能体';
                    else if (/tasks?/i.test(nLower)) nounStr = ' 个任务';
                }
                const action = mapExecutionVerb(verb);
                return current + "/" + total + (nounStr ? (nounStr + action) : (" " + action)) + suffix;
            });
        }
        return t;
    }
