// Serialized into both renderer and main-process injection; keep this function self-contained.
function createRuntimeLabelTranslator(dictionary) {
    const nounGroups = [
        ['scratch file|scratch files', '个临时文件', '临时文件'], ['artifact|artifacts', '个交付件', '交付件'],
        ['file|files', '个文件', '文件'], ['folder|folders', '个文件夹', '文件夹'],
        ['directory|directories', '个目录', '目录'], ['result|results', '个结果', '结果'],
        ['search|searches', '次搜索', '搜索'], ['command|commands', '个命令', '命令'],
        ['action|actions', '个操作', '操作'], ['subagent/task|subagent/tasks|subagents/task|subagents/tasks|task/subagent|task/subagents|tasks/subagent|tasks/subagents', '个子智能体/任务', '子智能体/任务'],
        ['background task|background tasks', '个后台任务', '后台任务'], ['task|tasks', '个任务', '任务'],
        ['subagent|subagents', '个子智能体', '子智能体'], ['agent|agents', '个智能体', '智能体'],
        ['package|packages', '个软件包', '软件包'], ['dependency|dependencies', '个依赖', '依赖'],
        ['plugin|plugins', '个插件', '插件'], ['script|scripts', '个脚本', '脚本'],
        ['test|tests', '次测试', '测试'], ['build|builds', '次构建', '构建'], ['check|checks', '次检查', '检查'],
        ['tool|tools', '个工具', '工具'], ['breakdown|breakdowns', '个分解项', '分解项'],
        ['message|messages', '条消息', '消息'], ['detail|details', '个详情', '详情'],
        ['option|options', '个选项', '选项'], ['warning|warnings', '个警告', '警告'],
        ['error|errors', '个错误', '错误'], ['change|changes', '处更改', '更改'],
        ['checkpoint|checkpoints', '个检查点', '检查点'], ['item|items', '项', '项'],
        ['log|logs', '条日志', '日志'], ['skill|skills', '个技能', '技能'], ['snippet|snippets', '个代码片段', '代码片段'],
    ];
    const nouns = Object.create(null);
    for (const [forms, counted, bare] of nounGroups) for (const form of forms.split('|')) nouns[form] = { counted, bare };
    const nounPattern = Object.keys(nouns).sort((a, b) => b.length - a.length).join('|');
    const actions = {
        running: '正在运行', searching: '正在搜索', reading: '正在读取', writing: '正在写入', editing: '正在编辑',
        viewing: '正在查看', checking: '正在检查', listing: '正在列出', analyzing: '正在分析', testing: '正在测试',
        building: '正在构建', fetching: '正在获取', syncing: '正在同步', installing: '正在安装', creating: '正在创建',
        saving: '正在保存', deleting: '正在删除', exploring: '正在探索',
        ran: '已运行', searched: '已搜索', read: '已读取', wrote: '已写入', edited: '已编辑', viewed: '已查看',
        checked: '已检查', listed: '已列出', analyzed: '已分析', tested: '已测试', built: '已构建', fetched: '已获取',
        synced: '已同步', installed: '已安装', created: '已创建', saved: '已保存', deleted: '已删除',
        modified: '已修改', explored: '已探索', found: '已找到', canceled: '已取消', cancelled: '已取消',
    };
    const verbPattern = Object.keys(actions).join('|');
    const knownWords = new RegExp('\\b(?:' + nounPattern + '|' + verbPattern + '|and)\\b', 'gi');
    const counts = new RegExp('(?<![.\\w])(\\d+)\\s+(' + nounPattern + ')\\b', 'gi');
    const bareNouns = new RegExp('\\b(' + nounPattern + ')\\b', 'gi');
    function isPureCountDetails(value) {
        return !!value && /[A-Za-z]/.test(value) && value.replace(knownWords, '').replace(/\d+|[,，\s]+/g, '') === '';
    }
    function translateCountDetails(value) {
        if (!isPureCountDetails(value)) return value;
        return value.replace(counts, (_, number, noun) => number + ' ' + nouns[noun.toLowerCase()].counted)
            .replace(bareNouns, noun => dictionary[noun] || nouns[noun.toLowerCase()].bare)
            .replace(new RegExp('\\b(' + verbPattern + ')\\b', 'gi'), verb => actions[verb.toLowerCase()])
            .replace(/\band\b/gi, '并');
    }
    function translateLabel(value) {
        if (typeof value !== 'string') return null;
        const parts = value.match(/^(.*?)(\s*[>›˅∨^▼])?$/s);
        const label = parts[1], suffix = parts[2] || '';
        let m;
        const activityLabels = { 'invoked subagent': '已调用子智能体', 'read url': '已读取 URL', 'opened browser': '已打开浏览器', 'searched web': '已搜索网页', 'searched for files': '已搜索文件', 'code search': '代码搜索', 'internal search': '内部搜索', 'browser task': '浏览器任务' };
        if ((m = label.match(/^(Invoked subagent|Read URL|Opened browser|Searched web|Searched for files|Code search|Internal search|Browser task):\s*(.+)$/i))) return activityLabels[m[1].toLowerCase()] + '：' + m[2] + suffix;
        if ((m = label.match(/^Listed directory (.+)$/i))) return '已列出目录 ' + m[1] + suffix;
        if ((m = label.match(/^(Defining|Defined) ([A-Za-z0-9_.-]+) subagent$/i))) return (/^Defining$/i.test(m[1]) ? '正在定义子智能体 ' : '已定义子智能体 ') + m[2] + suffix;
        if ((m = label.match(/^(Asking|Asked) (\d+) questions?$/i))) return (/^Asking$/i.test(m[1]) ? '正在询问 ' : '已询问 ') + m[2] + ' 个问题' + suffix;
        if ((m = label.match(/^(\d+) tools? (enabled|disabled)$/i))) return m[1] + ' 个工具已' + (m[2].toLowerCase() === 'enabled' ? '启用' : '禁用') + suffix;
        if ((m = label.match(/^(\d+) (files?|lines?) changed$/i))) return m[1] + (/^file/i.test(m[2]) ? ' 个文件' : ' 行') + '已更改' + suffix;
        if ((m = label.match(/^Worked for (\d+(?:\.\d+)?) (seconds?|minutes?|hours?|days?)$/i))) {
            const units = { second: '秒', seconds: '秒', minute: '分钟', minutes: '分钟', hour: '小时', hours: '小时', day: '天', days: '天' };
            return '已工作 ' + m[1] + ' ' + units[m[2].toLowerCase()] + suffix;
        }
        const activity = label.match(new RegExp('^(' + verbPattern + ')\\s+(.+)$', 'i'));
        if (activity && isPureCountDetails(activity[2])) return actions[activity[1].toLowerCase()] + ' ' + translateCountDetails(activity[2]) + suffix;
        if (activity && /^\d+\s+/.test(activity[2])) return value;
        if (isPureCountDetails(label)) {
            const hasVerbs = new RegExp('\\b(?:' + verbPattern + ')\\b', 'i').test(label);
            if (!hasVerbs || /[,，]|\\band\\b/i.test(label)) return translateCountDetails(label) + suffix;
        }
        return null;
    }
    return { isPureCountDetails, translateCountDetails, translateLabel };
}

module.exports = { createRuntimeLabelTranslator };
