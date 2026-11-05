'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { loadRuleSet } = require('../rules_loader');
const { replaceExact, literalPattern, PATCH_MARKER } = require('../patch_core');

const modules = loadRuleSet(path.resolve(__dirname, '..')).rules;
const rules = modules.agy_hub_web_macos150;
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/hub-macos150.json'), 'utf8'));
const sourceHash = 'b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f';
const element = (tag, props, ...children) => ({ tag, props: props || {}, children });
const B = { createElement: element, Fragment: 'fragment', useState: value => [value, () => {}], useCallback: fn => fn };

function patch(source) {
    const selected = rules.filter(([before]) => source.includes(before));
    const result = replaceExact(source, selected);
    assert.equal(result.missing.length, 0);
    return result.content;
}

function functionCode(name, translated, start = 'function ' + name + '(') {
    const record = fixture.functions[name];
    const body = translated ? patch(record.context) : record.context;
    const a = body.indexOf(start), b = body.indexOf(record.endAnchor, a + start.length);
    assert.ok(a >= 0 && b > a, name + ' must retain its frozen function boundary');
    return body.slice(a, b);
}

function usageHelper() {
    const body = patch(fixture.usageContext);
    return body.slice(body.indexOf('function _agZhHubUsageLabel('), body.indexOf(';var L_='));
}

function toolRuntime(translated) {
    const incoming = [];
    const code = [fixture.protocolState, functionCode('PZ', translated),
        functionCode('NZ', translated, translated ? 'function _agZhHubWorked(' : 'function NZ('),
        functionCode('E$b', translated)].join(';\n') + ';({render:E$b,state:I.CortexStepStatus})';
    const runtime = vm.runInNewContext(code, {
        B, I: {}, dk: () => ({ get: () => false }),
        wT: value => value === 2,
        ho: ({ completedInteractions }) => completedInteractions?.[0]?.rejected === true,
        Ysa: () => undefined, 'D$b': () => undefined,
        MZ: () => undefined, 'x$b': () => false,
        'd$b': args => { incoming.push(args); return null; },
        pZ: 'step', uZ: 'title', 'y$b': 'part', br: 'icon',
    });
    return { ...runtime, incoming };
}

function find(node, tag) {
    if (Array.isArray(node)) return node.map(child => find(child, tag)).find(Boolean);
    if (!node || typeof node !== 'object') return undefined;
    return node.tag === tag ? node : find(node.children, tag) || find(node.props?.title, tag);
}

test('macOS 1.5.0 rules remain separate from the original Windows frontend', () => {
    assert.equal(fixture.provenance.sourceSha256, sourceHash);
    assert.equal(modules.agy_hub_web.length, 826);
    assert.equal(rules.length, 864);
    assert.equal(new Set(rules.map(([before]) => before)).size, rules.length);
    for (const [before, after] of rules) {
        assert.ok(before.length > 30, 'each replacement has precise surrounding source');
        assert.notEqual(before, after);
    }
});

test('macOS usage labels preserve unknown durations, model names and arbitrary payloads', () => {
    const translate = vm.runInNewContext(usageHelper() + ';_agZhHubUsageLabel');
    assert.equal(translate('Weekly Limit Remaining'), '每周剩余额度');
    assert.equal(translate('You have used some of your 5-hour limit, it will fully refresh in 3 hours, 5 minutes.'),
        '您已使用部分 5 小时额度，将在 3 小时 5 分钟后完全恢复。');
    assert.equal(translate('GPT-OSS will be removed from Antigravity on November 18, 2026.'),
        'GPT-OSS 将于 2026 年 11 月 18 日从 Antigravity 移除。');
    for (const value of [undefined, null, { text: 'Main Agent' }, 'Gemini 4 Argon', '/tmp/Main Agent',
        'You have used some of your 5-hour limit, it will fully refresh in unknown.',
        'GPT-OSS will be removed from Antigravity on constructor 18, 2026.']) assert.equal(translate(value), value);
});

test('actual macOS tool title consumer localizes trusted states and keeps tool payloads unchanged', () => {
    const runtime = toolRuntime(true), S = runtime.state;
    for (const [tool, prefix, status, expected, parts] of [
        ['run_command', 'Running', S.RUNNING, '正在运行', [{ part: { case: 'text', value: 'echo "Created"' } }]],
        ['run_command', 'Ran', S.DONE, '已运行', [{ part: { case: 'text', value: 'echo "Created"' } }, { part: { case: 'text', value: '· Exited with code 01' } }]],
        ['read_file', 'Analyzed', S.DONE, '已分析', [{ part: { case: 'file', value: { uri: 'file:///redacted/Created.md' } } }]],
        ['edit_file', 'Edited', S.DONE, '已编辑', [{ part: { case: 'file', value: { uri: 'file:///redacted/Created.md' } } }, { part: { case: 'fileDiff', value: { uri: 'file:///redacted/Created.md' } } }]],
    ]) {
        const args = { status, step: { args: {}, result: { stepRenderInfo: { titlePrefix: prefix, titleParts: parts } } },
            metadata: { toolCall: { name: tool } } };
        const snapshot = JSON.stringify(args), title = find(runtime.render(args), 'title');
        assert.equal(title.props.prefix, expected);
        assert.equal(JSON.stringify(args), snapshot);
        if (tool === 'run_command' && status === S.DONE) assert.equal(title.props.content, 'echo "Created" · 退出代码 01');
        for (const unknown of [{ toolNameOverride: 'third_party' }, { status: 99 }]) {
            assert.equal(find(runtime.render({ ...args, ...unknown }), 'title').props.prefix, prefix);
        }
    }
    const args = { status: S.DONE, step: { args: {}, result: { stepRenderInfo: { title: 'plugin accounts', titlePrefix: 'Listed', titleParts: [] } } }, metadata: { toolCall: { name: 'list_plugin_accounts' } } };
    const title = find(runtime.render(args), 'title');
    assert.equal(title.props.prefix, '已列出');
    assert.equal(title.props.content, '插件账号');
    assert.equal(args.step.result.stepRenderInfo.title, 'plugin accounts');
});

test('actual 1.5.0 model badge renders the November 18 notice without changing model metadata', () => {
    const [source, target] = rules.find(([, text]) => text.includes('function _agZhHubUsageLabel'));
    const context = { DB: () => 'tooltip', br: 'icon', cz: 'tooltip',
        B: { createElement: (_tag, _props, ...children) => children.flat(Infinity) } };
    const original = vm.runInNewContext(source.slice(source.indexOf('var L_='), source.indexOf(';var Yfc=')) + ';L_', context);
    const translated = vm.runInNewContext(target.slice(target.indexOf('function _agZhHubUsageLabel'), target.indexOf(';var Yfc=')) + ';L_', context);
    for (const model of ['Opus', 'Sonnet']) {
        const text = `${model} 5.5 is now available on paid Pro and Ultra plans. Third-party model access will no longer be available on your current plan starting on November 18, 2026.`;
        const option = { tagTitle: 'Notice', tagDescription: text, modelId: 'claude-opus-4.6-thinking' };
        const before = JSON.stringify(option);
        assert.deepEqual([...original({ option })], ['Notice', text]);
        assert.deepEqual([...translated({ option })], ['提示', `${model} 5.5 现已向付费 Pro 和 Ultra 方案开放。自 2026 年 11 月 18 日起，您当前的方案将不再提供第三方模型访问。`]);
        assert.equal(JSON.stringify(option), before);
        for (const unknown of [text + ' Updated terms.', text.replace('November 18', 'November 19'), text.replace('5.5', '5.6')]) {
            assert.deepEqual([...translated({ option: { tagTitle: 'Notice', tagDescription: unknown } })], ['提示', unknown]);
        }
    }
});

test('the new macOS rawTarget assignment still forwards the original message recipient', () => {
    for (const translated of [false, true]) {
        const runtime = toolRuntime(translated);
        for (const title of ['Created', 'Message from Parent Agent', 'plugin accounts']) {
            runtime.render({ status: runtime.state.DONE,
                step: { args: {}, result: { stepRenderInfo: { title, titlePrefix: 'Sent' }, metadata: { recipient_name: 'fallback-recipient' } } },
                metadata: { toolCall: { name: 'send_message' } } });
            assert.equal(runtime.incoming.at(-1).rawTarget, title);
        }
    }
});

test('permission preset translations preserve all execution, sandbox and permission values', () => {
    const C = new Proxy({}, { get: (_object, group) => new Proxy({}, { get: (_child, key) => group + '.' + key }) });
    const read = body => vm.runInNewContext(body.slice(body.indexOf('var KB='), body.indexOf(';', body.indexOf('var KB='))) + ';KB', { C });
    const before = read(fixture.presetContext), after = read(patch(fixture.presetContext));
    assert.equal(after.auto.label, '自动');
    assert.equal(after.turbo.label, '极速');
    for (const key of Object.keys(before)) assert.equal(JSON.stringify(after[key].prefValues), JSON.stringify(before[key].prefValues));
});

test('rewritten Agent submenu preserves supplied agent labels and its open callback', () => {
    const body = patch(fixture.agentContext), start = body.indexOf('const OOc='), end = body.indexOf(',$4=', start);
    const callback = () => {};
    const render = vm.runInNewContext(body.slice(start, end) + ';OOc', { B, jS: 'menu', kS: 'trigger', br: 'icon', bS: 'contents' });
    for (const label of ['My Agent', 'Created', 'Parent Agent']) {
        const node = render({ onOpenChange: callback, label, children: 'payload' });
        assert.equal(node.props.title, '智能体');
        assert.equal(node.props.onOpenChange, callback);
        assert.equal(find(node, 'span').children[0], label);
        assert.equal(find(node, 'contents').children[0], 'payload');
    }
});

test('conversation hover translates outside-project display without reusing the new status variable', () => {
    const body = patch(fixture.conversationHoverContext), start = body.indexOf('var tyc='), end = body.indexOf(',uyc=', start);
    const status = { UNSPECIFIED: 0, CANCELING: 9 };
    for (const project of ['outside-of-project', 'custom-project']) {
        for (const state of Object.values(status)) {
            const context = { B: { ...B, useMemo: fn => fn() }, I: { CascadeRunStatus: status },
                t_: () => 'User title', BE: () => ({ status: state }), i0: () => '',
                xEb: () => 'User project display', Lhc: () => false, Hab: () => undefined,
                dk: () => ({ get: () => undefined }), Jab: () => false, Kab: () => undefined,
                Vhc: () => false, uE: () => undefined, nl: () => false, Whc: () => false,
                Ol: () => ({ isBackgroundWorking: false, isSubagentOnlyWorking: false, isWorking: false }),
                uR: () => project, K3: 'row', Ihc: 'project-icon', br: 'icon', FZ: 'activity-icon' };
            const render = vm.runInNewContext(body.slice(start, end) + ';tyc', context);
            const node = render({ cascadeId: 'fixture-id', sections: [] });
            assert.equal(find(node, 'row').children[0], project === 'outside-of-project' ? '项目外' : 'User project display');
            const iconRow = node.children[0].children[1].children.find(row => row?.props?.icon?.tag === 'activity-icon');
            if (state === status.CANCELING) assert.equal(iconRow.props.icon.props.isLoading, true);
        }
    }
});

test('macOS marketplace disclaimer keeps the privacy URL and callback', () => {
    const code = functionCode('Wsc', true, 'const _agZhHubMarketLabels=');
    const callback = () => {};
    const render = vm.runInNewContext(code + ';Wsc', { B, z0a: () => callback, eB: 'link', mj: (...args) => args.filter(Boolean).join(' ') });
    const statement = 'Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Antigravity instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here:';
    const node = render({ text: statement + ' {privacyPolicyLink}' });
    assert.ok(node.children[0].startsWith('Google 不控制第三方开发者工具'));
    const link = find(node, 'a');
    assert.equal(link.props.href, 'https://policies.google.com/privacy');
    assert.equal(link.props.onClick, callback);
    const original = vm.runInNewContext(functionCode('Wsc', false) + ';Wsc', { B, z0a: () => callback, eB: 'link', mj: (...args) => args.filter(Boolean).join(' ') });
    assert.equal(JSON.stringify(render({ text: 'Unknown third party statement' })), JSON.stringify(original({ text: 'Unknown third party statement' })));
});

test('Browser content heading changes only its display title and keeps supplied children', () => {
    const source = fixture.followup.browserContext;
    const expression = body => body.slice(body.indexOf('return B.createElement(cP,') + 'return '.length, -1);
    const t = { text: 'User settings payload' }, m = { text: 'Third party browser details' };
    const render = body => vm.runInNewContext(expression(body), { B, cP: 'page', t, m });
    const before = render(source), after = render(patch(source));
    assert.equal(before.props.title, 'Browser');
    assert.equal(after.props.title, '浏览器');
    assert.equal(JSON.stringify(after.children), JSON.stringify(before.children));
    assert.equal(after.children[0].children[0], t);
    assert.equal(after.children[0].children[1], m);
});

test('all home greeting variants preserve names, selection order and the stored greeting counter', () => {
    const named = ['你好，', '您好，', '欢迎回来，', '很高兴见到您，'];
    const unnamed = ['您好。', '您好。', '欢迎回来。', '很高兴见到您。'];
    function runtime(translated, name, counter, signedIn = true) {
        const writes = [], body = translated ? patch(fixture.followup.greetingContext) : fixture.followup.greetingContext;
        const code = body.slice(body.indexOf('const Y4='));
        const result = vm.runInNewContext(code + ';({label:tOc,render:uOc,variants:Y4})', {
            B: { ...B, useState: init => [typeof init === 'function' ? init() : init], useEffect: fn => fn() },
            Y7a: () => signedIn, X7a: () => name,
            zd: () => ({ core: { storageService: { get: () => counter, store: (...args) => writes.push(args) } } }),
            er: 'mark',
        });
        return { ...result, writes };
    }
    for (const name of ['', '  Alice Example  ', 'Created', '用户名字', 'Welcome back, User']) {
        for (const counter of ['0', '1', '2', '3', '5', '-1', 'invalid', '1.5']) {
            const before = runtime(false, name, counter), after = runtime(true, name, counter);
            const oldNode = before.render(), node = after.render();
            const selected = Number.isInteger(Number(counter)) ? Number(counter) : 0;
            const index = (selected % 4 + 4) % 4, token = name.trim().split(/\s+/)[0];
            assert.equal(find(node, 'h1').children[0], token ? named[index] + token + '。' : unnamed[index]);
            assert.equal(after.variants.length, before.variants.length);
            assert.deepEqual(after.writes, before.writes);
            assert.equal(node.props['data-testid'], oldNode.props['data-testid']);
            for (let slot = 0; slot < 4; slot++) {
                const payload = 'Created / Welcome back, <user>';
                assert.equal(after.variants[slot].named(payload), named[slot] + payload + '。');
            }
        }
    }
    assert.equal(runtime(true, 'User name', '2', false).render(), null);
});

test('project editing and resource removal labels keep callbacks and dynamic entity values', () => {
    let calls = 0;
    const callback = () => { calls++; };
    for (const entity of ['project', 'workspace', 'Custom entity', 'constructor']) {
        const A = { lowercase: entity }, snapshot = JSON.stringify(A);
        const context = { B, A, O: callback, br: 'icon' };
        const before = vm.runInNewContext(fixture.followup.projectEditContext, context);
        const after = vm.runInNewContext(patch(fixture.followup.projectEditContext), context);
        const label = entity === 'project' ? '项目' : entity === 'workspace' ? '工作区' : entity;
        assert.equal(after.props['aria-label'], '编辑' + label + '名称');
        assert.equal(after.props.onClick, before.props.onClick);
        assert.equal(after.props.className, before.props.className);
        before.props.onClick(); after.props.onClick();
        assert.equal(JSON.stringify(A), snapshot);
    }
    const context = { B, ez: 'button', br: 'icon', c: callback };
    const before = vm.runInNewContext(fixture.followup.resourceRemoveContext, context);
    const after = vm.runInNewContext(patch(fixture.followup.resourceRemoveContext), context);
    assert.equal(after.props['aria-label'], '移除资源');
    assert.equal(after.props.onClick, before.props.onClick);
    before.props.onClick(); after.props.onClick();
    assert.equal(calls, 10);
});

test('shared MCP permission row labels preserve edit/remove callbacks and raw rule values', () => {
    const all = (node, tag) => !node || typeof node !== 'object' ? [] : Array.isArray(node)
        ? node.flatMap(child => all(child, tag)) : [...(node.tag === tag ? [node] : []), ...all(node.children, tag)];
    for (const editing of [false, true]) {
        for (const value of ['third_party_server/tool_name', 'Edit Remove', 'Created']) {
            const item = { value, mode: 'ask' }, snapshot = JSON.stringify(item);
            function render(translated) {
                const states = [], changes = [], removals = []; let hook = 0;
                const code = translated ? patch(fixture.followup.permissionRowContext) : fixture.followup.permissionRowContext;
                const component = vm.runInNewContext(code + ';eBb', {
                    B: { ...B, useState: init => { const index = hook++; return [index === 0 ? editing : init, next => states.push([index, next])]; } },
                    cQ: { allow: 'Allow', ask: 'Ask', deny: 'Deny' }, QP: 'policy', br: 'icon',
                });
                const node = component({ item, index: 4, onUpdate: (...args) => changes.push(args), onRemove: index => removals.push(index), placeholder: 'Raw server name' });
                return { node, states, changes, removals };
            }
            const before = render(false), after = render(true);
            assert.equal(all(after.node, 'button').map(button => button.props['aria-label']).join(','), editing ? '移除' : '编辑,移除');
            for (const result of [before, after]) {
                find(result.node, 'policy').props.onSelect('deny');
                for (const button of all(result.node, 'button')) button.props.onClick();
            }
            assert.deepEqual(after.states, before.states);
            assert.deepEqual(after.changes, before.changes);
            assert.deepEqual(after.removals, before.removals);
            assert.equal(JSON.stringify(item), snapshot);
            if (!editing) assert.equal(find(after.node, 'span').children[0], value);
            else assert.equal(find(after.node, 'input').props.value, value);
        }
    }
});

test('clean macOS 1.5.0 sample consumes every rule and parses as complete classic JavaScript', t => {
    const sample = process.env.ANTIGRAVITY_HUB_MACOS150_SAMPLE;
    if (!sample) return t.skip('explicit clean macOS 1.5.0 HTTP frontend path required');
    const source = fs.readFileSync(sample, 'utf8');
    assert.equal(crypto.createHash('sha256').update(source).digest('hex'), sourceHash);
    const spans = [];
    for (const [index, [before]] of rules.entries()) {
        let offset = -1, count = 0;
        while ((offset = source.indexOf(before, offset + 1)) >= 0) { spans.push({ start: offset, end: offset + before.length, index }); count++; }
        assert.equal(count, 1, 'rule ' + index + ' must match its current source once');
    }
    spans.sort((a, b) => a.start - b.start || b.end - a.end);
    for (let index = 1; index < spans.length; index++) assert.ok(spans[index].start >= spans[index - 1].end, 'no rule may hide another rule');
    const result = replaceExact(source, rules);
    assert.equal(result.missing.length, 0);
    assert.equal(result.matched, rules.length);
    const candidate = result.content.slice(PATCH_MARKER.length + 1);
    const replacements = new Map(rules), consumed = new Map();
    const traced = source.replace(literalPattern(replacements.keys()), match => {
        consumed.set(match, (consumed.get(match) || 0) + 1);
        return replacements.get(match);
    });
    assert.equal(traced, candidate);
    for (const [before] of rules) assert.equal(consumed.get(before), 1, 'each production matcher alternative is consumed once');
    new vm.Script(candidate);
    t.diagnostic(JSON.stringify({ rules: rules.length, consumed: spans.length, sourceBytes: Buffer.byteLength(source),
        candidateBytes: Buffer.byteLength(candidate), candidateSha256: crypto.createHash('sha256').update(candidate).digest('hex') }));
});
