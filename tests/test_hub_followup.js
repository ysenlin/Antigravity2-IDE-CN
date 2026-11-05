'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { loadRuleSet } = require('../rules_loader');

const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;

test('project overflow actions keep their callbacks, conditions and supplied archive labels', () => {
    const [original, translated] = rules.find(([s]) => s.startsWith('c={copyLabel:`Copy ${w.capitalized} Name`'));
    const action = () => {};
    for (const [entity, label] of [['Project', '项目'], ['Workspace', '工作区'], ['External', 'External']]) {
        for (const enabled of [true, false]) {
            const context = { w: { capitalized: entity }, F: action, N: action, G: action, P: action, O: action,
                Q: enabled, S: enabled, R: !enabled, m: { label: 'Reveal here', reveal: action } };
            const menu = (code, custom) => vm.runInNewContext(code + ';c', { ...context, c: custom });
            const before = menu(original), after = menu(translated);
            assert.equal(after.copyLabel, '复制' + label + '名称');
            assert.equal(after.settingsLabel, enabled ? label + '设置' : undefined);
            assert.equal(after.deleteLabel, enabled ? '删除' + label : undefined);
            assert.equal(after.archiveLabel, enabled ? '归档' + label : undefined);
            assert.equal(menu(translated, { label: 'My archive action' }).archiveLabel, enabled ? 'My archive action' : undefined);
            assert.equal(after.revealLabel, before.revealLabel);
            for (const key of Object.keys(before).filter(key => key.endsWith('Click'))) assert.equal(after[key], before[key]);
        }
    }
});

test('titlebar settings and idle send tooltip preserve action and platform shortcut', () => {
    const settings = rules.find(([s]) => s.startsWith('p&&r.push({iconName:"settings"'));
    let opened = false;
    const [item] = vm.runInNewContext(settings[1] + ';r', { r: [], p: () => { opened = true; } });
    assert.equal(item.tooltip, '设置');
    item.onClick();
    assert.equal(opened, true);
    const send = rules.find(([s]) => s.includes('if(!a)return`Send Message ${H}`'))[1];
    const simple = send.slice(send.indexOf('if(p==='), send.indexOf(';var J='));
    for (const H of ['Enter', '⏎']) {
        assert.equal(vm.runInNewContext('(()=>{' + simple + '})()', { a: false, p: 'idle', H }), '发送消息 ' + H);
    }
});

test('screenshot display mappings preserve unknown payloads and non-string children', () => {
    const target = rules.find(rule => rule[1].includes('function _agZhHubUsageLabel'))[1];
    const helper = target.slice(target.indexOf('function _agZhHubUsageLabel'), target.indexOf(';var E0='));
    const translate = vm.runInNewContext('(' + helper + ')');
    assert.equal(translate('Gemini Models'), 'Gemini 模型');
    assert.equal(translate('Claude and GPT models'), 'Claude 和 GPT 模型');
    assert.equal(translate('Weekly Limit Remaining'), '每周剩余额度');
    assert.equal(translate('Five Hour Limit Remaining'), '5 小时剩余额度');
    assert.equal(translate('Gemini 4 Argon Weekly Limit'), 'Gemini 4 Argon 每周额度');
    assert.equal(translate('You have used some of your weekly limit,it will fully refresh in 1 day,16 hours'), '您已使用部分每周额度，将在 1 天 16 小时后完全恢复。');
    assert.equal(translate('You have used some of your weekly limit, it will fully refresh in 1 day, 16 hours.'), '您已使用部分每周额度，将在 1 天 16 小时后完全恢复。');
    assert.equal(translate('You have used some of your weekly limit, it will fully refresh in 5 days, 16 hours.'), '您已使用部分每周额度，将在 5 天 16 小时后完全恢复。');
    assert.equal(translate('You can upgrade to a Google AI Ultra plan to receive higher rate limits.'), '您可以升级至 Google AI Ultra 套餐，获得更高的使用额度。');
    assert.equal(translate('You have used some of your 5-hour limit, it will fully refresh in 3 minutes.'), '您已使用部分 5 小时额度，将在 3 分钟后完全恢复。');
    for (const [duration, expected] of [['3 hours, 5 minutes', '3 小时 5 分钟'], ['1 hour, 1 minute', '1 小时 1 分钟']]) {
        assert.equal(translate(`You have used some of your 5-hour limit, it will fully refresh in ${duration}.`),
            `您已使用部分 5 小时额度，将在 ${expected}后完全恢复。`);
    }
    assert.equal(translate('You have hit your weekly limit, it refreshes in 2 days, 15 hours. If on a supported paid plan, you can use AI credits in the interim or upgrade to a higher tier.'),
        '您已达到每周额度上限，将在 2 天 15 小时后恢复。若为支持的付费计划，您可以在此期间使用 AI 额度或升级至更高套餐。');
    assert.equal(translate('You have hit your weekly limit, the 5-hour limit does not currently apply. Your weekly limit will fully refresh in 2 days, 15 hours.'),
        '您已达到每周额度上限，5 小时额度目前不适用。您的每周额度将在 2 天 15 小时后完全恢复。');
    assert.equal(translate('GPT-OSS will be removed from Antigravity on November 18, 2026.'),
        'GPT-OSS 将于 2026 年 11 月 18 日从 Antigravity 移除。');
    for (const duration of ['unknown', '/tmp/3days, a,b', '2 days, unknown', '3 minutes, 5 hours']) {
        for (const message of [
            `You have hit your weekly limit, it refreshes in ${duration}. If on a supported paid plan, you can use AI credits in the interim or upgrade to a higher tier.`,
            `You have hit your weekly limit, the 5-hour limit does not currently apply. Your weekly limit will fully refresh in ${duration}.`,
        ]) assert.equal(translate(message), message);
    }
    for (const month of ['constructor', 'toString', 'hasOwnProperty']) {
        const message = `GPT-OSS will be removed from Antigravity on ${month} 18, 2026.`;
        assert.equal(translate(message), message);
    }
    const unknownDuration = 'You have used some of your 5-hour limit, it will fully refresh in 3 minutes, 5 hours.';
    assert.equal(translate(unknownDuration), unknownDuration);
    assert.equal(translate('For paid Pro plans, Argon quota is separate. Higher Argon quota (included as part of the larger Gemini quota bucket) is available on Ultra plans.'), '对于付费 Pro 计划，Argon 配额是独立的。更高额度的 Argon 配额（包含在更大的 Gemini 总体配额中）仅在 Ultra 计划中提供。');
    assert.equal(translate('Settings for conversations outside of projects.'), '项目之外会话的设置。');
    assert.equal(translate('Delete plugin'), '删除插件');
    for (const value of [undefined, null, { type: 'span' }, 'Gemini 4 Argon', '/tmp/Low', 'Weekly Limit Remaining unknown', 'You have used some of your weekly limit,it will fully refresh in unknown']) {
        assert.equal(translate(value), value);
    }
});


test('real HTTP sample consumes every rule without overlap and parses as classic JS', t => {
    const sample = process.env.ANTIGRAVITY_HUB_SAMPLE;
    if (!sample) return t.skip('explicit original HTTP frontend path required');
    const source = fs.readFileSync(sample, 'utf8');
    assert.equal(crypto.createHash('sha256').update(source).digest('hex'), 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913');
    const matches = [];
    for (const [index, rule] of rules.entries()) {
        let offset = -1, count = 0;
        while ((offset = source.indexOf(rule[0], offset + 1)) >= 0) {
            matches.push({ start: offset, end: offset + rule[0].length, index });
            count++;
        }
        assert.ok(count, `rule ${index} must match original source`);
    }
    matches.sort((a, b) => a.start - b.start || b.end - a.end);
    let output = '', end = 0;
    for (const match of matches) {
        assert.ok(match.start >= end, `rule ${match.index} must not overlap`);
        output += source.slice(end, match.start) + rules[match.index][1];
        end = match.end;
    }
    output += source.slice(end);
    new vm.Script(output);
    assert.ok(output.includes('M4={low:"低",medium:"中",high:"高"'));
    assert.ok(!output.includes('本地检出'));
    const compound = rules.find(([source]) => source.startsWith('B.createElement("span",null,"Type"," "'));
    const render = expression => vm.runInNewContext(expression + ')', {
        B: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
    });
    const before = render(compound[0]), after = render(compound[1]);
    assert.deepEqual(after.children.filter(child => child?.tag === 'code').map(child => JSON.stringify(child)),
        before.children.filter(child => child?.tag === 'code').map(child => JSON.stringify(child)));
    assert.equal(after.children.map(child => typeof child === 'string' ? child : child.children.join('')).join(''),
        '输入 / 并选择 plan ，让智能体生成计划。');
    const deleteLabel = rules.find(([source]) => source.startsWith('kQ,{label:`Delete ${A.capitalized}`'));
    const deleteButton = rules.find(([source]) => source.startsWith('rightElement:B.createElement("button",{"data-testid":"delete-project-button"'));
    for (const entity of ['Project', 'Workspace', 'Unknown entity', '__proto__', 'constructor']) {
        const expected = '删除' + (entity === 'Project' ? '项目' : entity === 'Workspace' ? '工作区' : entity);
        const label = deleteLabel[1].match(/label:(.*),description:/s)[1];
        assert.equal(vm.runInNewContext(label, { A: { capitalized: entity } }), expected);
        for (const disabled of [false, true]) {
            const calls = [];
            const context = { A: { capitalized: entity }, p: disabled, x: value => calls.push(value),
                B: { createElement: (tag, props, ...children) => ({ tag, props, children }) } };
            const buttonBefore = vm.runInNewContext('({' + deleteButton[0] + '}).rightElement', context);
            const buttonAfter = vm.runInNewContext('({' + deleteButton[1] + '}).rightElement', context);
            assert.equal(buttonAfter.children.join(''), expected);
            assert.equal(JSON.stringify(buttonAfter.props), JSON.stringify(buttonBefore.props));
            buttonBefore.props.onClick(); buttonAfter.props.onClick();
            assert.deepEqual(calls, [true, true], 'only the displayed labels change');
        }
    }
    const prefix = rules.find(([source]) => source.includes('"data-testid":"fastpick-prefix-trigger"'))[1];
    const prefixLabel = prefix.match(/whitespace-nowrap"\},(.*?)\),B\.createElement/s)[1];
    const choices = { Conversations: { title: 'Conversations' } };
    assert.equal(vm.runInNewContext(prefixLabel, { c: choices.Conversations, fX: choices }), '会话');
    assert.equal(vm.runInNewContext(prefixLabel, { c: { title: 'Conversations' }, fX: choices }), 'Conversations');
    const option = rules.find(([source]) => source.startsWith('n.map(v=>B.createElement(VQ,{key:v.title'))[1];
    const optionLabel = option.slice(option.indexOf('v===fX.Conversations'), -2);
    assert.equal(vm.runInNewContext(optionLabel, { v: choices.Conversations, fX: choices }), '会话');
    assert.equal(vm.runInNewContext(optionLabel, { v: { title: '用户项目名' }, fX: choices }), '用户项目名');
    t.diagnostic(JSON.stringify({ rules: rules.length, consumed: matches.length, sourceBytes: Buffer.byteLength(source), candidateBytes: Buffer.byteLength(output) }));
});

test('activity prefixes translate only at trusted callers and keep third-party display values', () => {
    const rule = rules.find(([source]) => source.startsWith('function H_(a,b){'));
    const helper = rule[1].slice(0, rule[1].indexOf('function H_('));
    const translate = vm.runInNewContext(helper + ';_agZhHubActivityPrefix');
    const officialPrefixRule = rules.find(([source]) => source.startsWith('l=(u?"Rejected":D?"Canceled"'));
    const prefixExpression = officialPrefixRule[1].slice(0, officialPrefixRule[1].indexOf(';E=f?.interaction?.case'));
    for (const [tool, metadataTool, expected] of [['run_command', 'run_command', '已运行'],
        ['mcp_tool', 'mcp_tool', 'Ran'], ['run_command', 'mcp_tool', 'Ran']]) {
        assert.equal(vm.runInNewContext(helper + ';' + prefixExpression + ';l', { a: tool, d: { toolCall: { name: metadataTool } },
            c: 2, n: {}, K: { CortexStepStatus: { RUNNING: 2, DONE: 3, CANCELED: 6, INTERRUPTED: 12, ERROR: 7 } },
            u: false, D: false, E: false, l: true, F: 'Running' }), expected);
    }
    for (const [source, expected] of Object.entries({ Running: '正在运行', Ran: '已运行', Editing: '正在编辑', Edited: '已编辑',
        Creating: '正在创建', Created: '已创建', Deleting: '正在删除', Deleted: '已删除', Bookmarking: '正在添加书签',
        Bookmarked: '已添加书签', 'Removing bookmark': '正在移除书签', 'Removed bookmark': '已移除书签',
        'Canceled bookmark of': '已取消添加书签', 'Canceled removal of bookmark': '已取消移除书签',
        'Canceled edit to': '已取消编辑', 'Canceled creation of': '已取消创建', 'Canceled deletion of': '已取消删除',
        Rejected: '已拒绝', Canceled: '已取消', Interrupted: '已中断' })) assert.equal(translate(source), expected);
    for (const value of [undefined, null, {}, 'Created file.js', '__proto__', 'constructor', '用户前缀']) assert.equal(translate(value), value);
    const sample = process.env.ANTIGRAVITY_HUB_SAMPLE;
    if (!sample) return;
    const original = fs.readFileSync(sample, 'utf8');
    const start = original.indexOf('function q_({prefix:a,content:b');
    const renderer = original.slice(start, original.indexOf(';function pXb', start));
    const render = vm.runInNewContext(helper + ';' + renderer + ';q_', {
        B: { createElement: (tag, props, ...children) => ({ tag, props, children }), Fragment: 'fragment' },
        Qi: (...parts) => parts.join(' '), p_: 'text',
    });
    for (const content of ['Created', 'Edited', '· Exited with code 1', 'search "Created"', { fileUri: '/Created/Edited.js' }]) {
        const result = render({ prefix: translate('Created'), content });
        assert.equal(result.children[0].children[0].props.text, '已创建');
        const shown = result.children[1];
        assert.equal(shown.props.title, typeof content === 'string' ? content : undefined);
        assert.equal(typeof content === 'string' ? shown.children[0].props.text : shown.children[0], content);
        assert.equal(render({ prefix: 'Created', content }).children[0].children[0].props.text, 'Created', 'third-party prefix is not a global display mapping');
    }
});

test('run_command exit status translates only the structured final title part and keeps original metadata', () => {
    const rule = rules.find(([source]) => source.startsWith('function H_(a,b){'));
    const translate = vm.runInNewContext(rule[1].slice(0, rule[1].indexOf('function H_(')) + ';_agZhHubRunInfo');
    const text = value => ({ part: { case: 'text', value } });
    for (const code of ['1', '-1', '001', '-001', '255', '12345678901234567890']) {
        const command = text('search "· Exited with code 1" Created Edited');
        const exit = text('· Exited with code ' + code);
        const original = { titlePrefix: 'Ran', title: 'Created', titleParts: [command, exit], markdown: '· Exited with code 1' };
        const output = translate(original);
        assert.equal(output.titleParts[0], command);
        assert.equal(output.titleParts[1].part.value, '· 退出代码 ' + code);
        assert.equal(output.markdown, original.markdown);
        assert.equal(output.title, original.title);
        assert.equal(output.titlePrefix, 'Ran', 'control comparisons keep the official value');
        assert.equal(original.titleParts[1], exit);
        assert.equal(exit.part.value, '· Exited with code ' + code);
    }
    for (const input of [undefined, {}, { titlePrefix: 'Running', title: '· Exited with code 1' },
        { titlePrefix: 'Running', titleParts: [text('· Exited with code 1')] },
        { titlePrefix: 'Created', titleParts: [text('search'), text('· Exited with code 1')] },
        ...['Exited with code 1', '· Exited with code x', '· Exited with code 1 extra', '· Exited with code 0.1'].map(value =>
            ({ titlePrefix: 'Running', titleParts: [text('search'), text(value)] })),
        { titlePrefix: 'Running', titleParts: [text('search'), { part: { case: 'file', value: { uri: '· Exited with code 1' } } }] },
    ]) assert.equal(translate(input), input);
    const call = rules.find(([source]) => source.startsWith('g=H_(n,c===K.CortexStepStatus.DONE'));
    const expression = call[1].slice(0, call[1].indexOf(';A=G_'));
    const n = { titlePrefix: 'Ran', titleParts: [text('search'), text('· Exited with code 1')] };
    for (const [tool, metadataTool] of [['run_command', 'run_command'], ['mcp_tool', 'mcp_tool'], ['run_command', 'mcp_tool'], ['execute_browser_javascript', 'run_command']]) {
        const result = vm.runInNewContext(expression, { a: tool, d: { toolCall: { name: metadataTool } }, n, c: 3, u: false, k: undefined, K: { CortexStepStatus: { DONE: 3 } }, A: 'opaque', z: 7,
            _agZhHubRunInfo: translate, H_: info => info, g: 'fallback' });
        assert.equal(result.titleParts[1].part.value, tool === 'run_command' && metadataTool === 'run_command' ? '· 退出代码 1' : '· Exited with code 1');
    }
});

test('activity neighboring notebook, terminal, copy and file edit branches display completed states', t => {
    const notebook = rules.find(([source]) => source.startsWith('ix:`${c?"Failed to execute"'))[1];
    const notebookExpression = notebook.slice(notebook.indexOf('`'), notebook.lastIndexOf('`') + 1);
    for (const [c, b, expected] of [[true, false, '执行失败笔记本'], [false, true, '正在执行笔记本'], [false, false, '已执行笔记本']]) {
        assert.equal(vm.runInNewContext(notebookExpression, { c, b }), expected);
        const cells = rules.find(([source]) => source.startsWith('prefix:`${c?"Failed to execute"'))[1];
        const cellsExpression = cells.slice(cells.indexOf('`'), cells.lastIndexOf('`') + 1);
        assert.equal(vm.runInNewContext(cellsExpression, { c, b }), expected + '单元格');
    }
    const terminal = rules.find(([source]) => source.includes('`${c?"Reading":"Read"} terminal:'))[1];
    const terminalExpression = terminal.slice(terminal.indexOf('`'), terminal.lastIndexOf('`') + 1);
    assert.equal(vm.runInNewContext(terminalExpression, { c: true }), '正在读取终端：');
    assert.equal(vm.runInNewContext(terminalExpression, { c: false }), '已读取终端：');
    const copy = rules.find(([source]) => source.startsWith('?"Copied":"Copy error messages"'))[1];
    assert.equal(vm.runInNewContext('n' + copy.slice(0, copy.indexOf(',title:')), { n: true }), '已复制');
    assert.equal(vm.runInNewContext('n' + copy.slice(0, copy.indexOf(',title:')), { n: false }), '复制错误消息');
    if (!process.env.ANTIGRAVITY_HUB_SAMPLE) return t.skip('explicit original HTTP frontend path required for file branches');
    const source = fs.readFileSync(process.env.ANTIGRAVITY_HUB_SAMPLE, 'utf8');
    const start = source.indexOf('var gZb=(a,b,c)=>');
    let filePrefix = source.slice(start, source.indexOf(';var hZb=', start));
    for (const [before, after] of rules) filePrefix = filePrefix.split(before).join(after);
    const prefixRule = rules.find(([before]) => before.startsWith('function H_(a,b){'));
    const helper = prefixRule[1].slice(0, prefixRule[1].indexOf('function _agZhHubRunInfo('));
    const render = vm.runInNewContext(helper + ';' + filePrefix + ';(a,b,c)=>_agZhHubActivityPrefix(gZb(a,b,c))', {
        HZ: status => status === 'running', K: { CortexStepStatus: { CANCELED: 'canceled' } }, AC: () => true,
    });
    for (const [kind, overwrite, expected] of [['command', false, ['正在编辑', '已取消编辑', '已编辑']],
        ['sed', false, ['正在编辑', '已取消编辑', '已编辑']], ['createFile', true, ['正在编辑', '已取消编辑', '已编辑']],
        ['createFile', false, ['正在创建', '已取消创建', '已创建']], ['deleteFile', false, ['正在删除', '已取消删除', '已删除']]]) {
        for (const [index, status] of ['running', 'canceled', 'done'].entries()) {
            const action = { spec: { case: kind, value: { overwrite } } };
            assert.equal(render(action, status, false), expected[index]);
            assert.equal(action.spec.case, kind);
            assert.equal(render(action, status, true), (kind === 'deleteFile'
                ? ['正在移除书签', '已取消移除书签', '已移除书签'] : ['正在添加书签', '已取消添加书签', '已添加书签'])[index]);
        }
    }
});


test('model badges translate only display fields, including badges without a description', () => {
    const target = rules.find(([, text]) => text.includes('function _agZhHubUsageLabel'))[1];
    const renderBadge = vm.runInNewContext(target.slice(target.indexOf('function _agZhHubUsageLabel'), target.indexOf(';var W5b=')) + '; E0', {
        pE: () => 'tooltip', Us: 'icon', AB: 'tooltip', B: { createElement: (_tag, _props, ...children) => children.flat(Infinity) },
    });
    const option = { tagTitle: 'Unavailable', tagDescription: 'Gemini 4 Argon is currently available to Ultra and paid Pro plan subscribers.' };
    assert.deepEqual([...renderBadge({ option })], ['不可用', 'Gemini 4 Argon 目前仅供 Ultra 和付费 Pro 套餐订阅者使用。']);
    assert.deepEqual([...renderBadge({ option: { tagTitle: 'Unavailable' } })], ['不可用']);
    assert.deepEqual([...renderBadge({ option: { tagTitle: 'Partner', tagDescription: 'Provider message' } })], ['Partner', 'Provider message']);
    assert.equal(option.tagTitle, 'Unavailable');
    for (const model of ['Opus', 'Sonnet']) {
        const text = `${model} 5.5 is now available on paid Pro and Ultra plans. Third-party model access will no longer be available on your current plan starting on November 18, 2026.`;
        const notice = { tagTitle: 'Notice', tagDescription: text, modelId: 'unchanged-model-id' };
        assert.deepEqual([...renderBadge({ option: notice })], ['提示', `${model} 5.5 现已向付费 Pro 和 Ultra 方案开放。自 2026 年 11 月 18 日起，您当前的方案将不再提供第三方模型访问。`]);
        assert.equal(notice.tagDescription, text);
        assert.equal(notice.modelId, 'unchanged-model-id');
        for (const unknown of [text + ' Updated terms.', text.replace('November 18', 'November 19'), text.replace('5.5', '5.6')]) {
            assert.deepEqual([...renderBadge({ option: { tagTitle: 'Notice', tagDescription: unknown } })], ['提示', unknown]);
        }
    }
});

test('real-shape generic write_file completion prefixes require trusted name and file/diff parts', () => {
    const helperRule = rules.find(([source]) => source.startsWith('function H_(a,b){'));
    const helper = helperRule[1].slice(0, helperRule[1].indexOf('function H_('));
    const prefixRule = rules.find(([source]) => source.startsWith('l=(u?"Rejected":D?"Canceled"'));
    const expression = prefixRule[1].slice(0, prefixRule[1].indexOf(';E=f?.interaction?.case'));
    // Sanitized observed generic.result.stepRenderInfo: file reference followed by file diff.
    const titleParts = [{ part: { case: 'file', value: { uri: 'file:///redacted/Created.md' } } },
        { part: { case: 'fileDiff', value: { uri: 'file:///redacted/Created.md', diffStats: { added: 2, removed: 0 } } } }];
    const render = (prefix, parts = titleParts, tool = 'write_file', metadataTool = tool) => {
        const info = { titlePrefix: prefix, titleParts: parts };
        const before = JSON.stringify(info);
        const result = vm.runInNewContext(helper + ';' + expression + ';l', { a: tool, d: { toolCall: { name: metadataTool } },
            c: 3, K: { CortexStepStatus: { RUNNING: 2, DONE: 3, CANCELED: 6, INTERRUPTED: 12, ERROR: 7 } },
            u: false, D: false, E: false, l: false, F: info.titlePrefix, n: info });
        assert.equal(JSON.stringify(info), before, 'filename, diff and original prefix are unchanged');
        return result;
    };
    assert.equal(render('Created'), '已创建');
    assert.equal(render('Edited'), '已编辑');
    assert.equal(render('Created', titleParts, 'mcp_tool'), 'Created');
    assert.equal(render('Created', titleParts, 'write_file', 'mcp_tool'), 'Created');
    assert.equal(render('Created', titleParts, 'mcp_tool', 'write_file'), 'Created');
    for (const parts of [[], titleParts.slice(0, 1), [...titleParts].reverse(),
        [{ part: { case: 'text', value: 'Created' } }, titleParts[1]], [...titleParts, titleParts[0]]]) {
        assert.equal(render('Created', parts), 'Created');
    }
    for (const prefix of ['Created user text', 'Unknown', 'Running']) assert.equal(render(prefix), prefix);
});
