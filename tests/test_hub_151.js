'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { loadRuleSet } = require('../rules_loader');
const { compileHubSource } = require('../hub_loader');
const { extractMainJS } = require('../managed_agy');

const modules = loadRuleSet(path.resolve(__dirname, '..')).rules;
const rules = modules.agy_hub_web_151;
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/hub-151.json'), 'utf8'));
const sourceHash = 'aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706';
const rulesHash = 'b1b32f52a047521b893cff19f1bde731af0cc4adbe0bb2a38d3a3228013f6e18';
const cacheHash = '545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389';
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const element = (tag, props, ...children) => ({ tag, props: props || {}, children });
const B = { createElement: element, Fragment: 'fragment' };

function patch(context) {
    const selected = rules.filter(([before]) => context.includes(before));
    assert.ok(selected.length, 'the frozen original context must exercise production rules');
    return compileHubSource(Buffer.from(context), selected, sha(context)).toString();
}

function find(node, tag) {
    if (Array.isArray(node)) return node.map(child => find(child, tag)).find(Boolean);
    if (!node || typeof node !== 'object') return undefined;
    return node.tag === tag ? node : find(node.children, tag) || find(node.props?.title, tag);
}

test('1.5.1 owns one exact rule source while historical frontend rules remain intact', () => {
    assert.equal(fixture.provenance.sourceSha256, sourceHash);
    assert.deepEqual(fixture.provenance.platforms, ['darwin_arm64', 'windows_amd64']);
    assert.equal(modules.agy_hub_web.length, 828);
    assert.equal(modules.agy_hub_web_macos150.length, 866);
    assert.equal(rules.length, 835);
    assert.equal(sha(JSON.stringify(rules)), rulesHash);
    const { FRONTEND_PROFILES } = require('../managed_agy_profiles');
    assert.deepEqual(FRONTEND_PROFILES.filter(profile => profile.sourceSha256 === sourceHash).map(profile => profile.rulesSha256),
        [rulesHash, '46db2e8d902d8b19883c0d07f05a1857a6ba84559f60856738a074b316cb2af7']);
    assert.equal(new Set(rules.map(([before]) => before)).size, rules.length);
    for (const [before, after] of rules) {
        assert.ok(before.length > 30, 'each replacement retains precise source context');
        assert.notEqual(before, after);
    }
});

test('1.5.1 Account telemetry and marketing consumers preserve product names and settings objects', () => {
    for (const translated of [false, true]) {
        const context = translated ? patch(fixture.accountContext) : fixture.accountContext;
        const telemetryStart = context.indexOf('B.createElement(dAb,');
        const telemetryEnd = context.indexOf('}),L&&', telemetryStart) + 2;
        const marketingStart = context.indexOf('B.createElement(eAb,');
        const marketingEnd = context.indexOf('userSettings:k})', marketingStart) + 'userSettings:k})'.length;
        assert.ok(telemetryStart >= 0 && telemetryEnd > telemetryStart);
        assert.ok(marketingStart >= 0 && marketingEnd > marketingStart);
        const settings = { email: 'Created / Account', unknown: { value: 'Main Agent' } };
        const snapshot = JSON.stringify(settings);
        const scope = { B, dAb: 'telemetry', eAb: 'marketing', b: { product: { nameShort: 'Product <user value>' } }, k: settings, g: true };
        const telemetry = vm.runInNewContext(context.slice(telemetryStart, telemetryEnd), scope);
        const marketing = vm.runInNewContext(context.slice(marketingStart, marketingEnd), scope);
        assert.equal(telemetry.props.label, translated ? '启用遥测' : 'Enable Telemetry');
        assert.equal(marketing.props.label, translated ? '营销邮件' : 'Marketing Emails');
        assert.equal(telemetry.props.userSettings, settings);
        assert.equal(marketing.props.userSettings, settings);
        assert.equal(telemetry.props.disabled, true);
        assert.ok(telemetry.props.description.includes(scope.b.product.nameShort));
        assert.ok(marketing.props.description.includes(scope.b.product.nameShort));
        assert.equal(JSON.stringify(settings), snapshot);
    }
});

test('new Account plan template retains arbitrary dynamic tiers and the empty-tier branch', () => {
    const translated = patch(fixture.planContext);
    const expression = context => context.slice(0, context.indexOf(',D&&'));
    for (const tier of ['Google AI Ultra', 'Created / Your Plan: <custom>', '', undefined]) {
        const original = vm.runInNewContext(expression(fixture.planContext), { F: tier });
        const actual = vm.runInNewContext(expression(translated), { F: tier });
        assert.equal(original, tier ? 'Your Plan: ' + tier : 'Your Plan');
        assert.equal(actual, tier ? '您的套餐：' + tier : '您的套餐');
    }
});

test('Settings display mapping keeps navigation IDs and unknown provider labels unchanged', () => {
    function render(context) {
        const code = context.slice(0, context.indexOf('var FO='));
        return vm.runInNewContext(code + ';EO', { Wzb: [{ screen: 'third_party', label: 'Custom provider label' }] });
    }
    const original = render(fixture.sidebarContext), translated = render(patch(fixture.sidebarContext));
    for (const [id, label] of [['Settings', '设置'], ['General', '通用'], ['Account', '账户'], ['Models', '模型'], ['Browser', '浏览器']]) {
        assert.equal(original(id), id);
        assert.equal(translated(id), label);
    }
    for (const value of ['Created / Settings', 'model-id-123', 'https://provider.invalid', 'constructor']) assert.equal(translated(value), value);
    assert.equal(translated('third_party'), original('third_party'));
});

test('new Browser description branches keep Chrome URL and the edit action', () => {
    function render(translated, builtIn) {
        const calls = [], context = translated ? patch(fixture.browserContext) : fixture.browserContext;
        const end = context.indexOf(')));return B.createElement(DO');
        assert.ok(end > 0);
        const node = vm.runInNewContext(context.slice(0, end + 1), { B, GO: 'row', ry: 'button', k: builtIn, J: value => calls.push(value) });
        node.props.rightElement.props.onClick();
        return { node, calls };
    }
    for (const builtIn of [false, true]) {
        const before = render(false, builtIn), after = render(true, builtIn);
        assert.equal(after.node.props.label, '浏览器操作规则');
        assert.deepEqual(after.calls, before.calls);
        assert.deepEqual(after.calls, [true]);
        if (builtIn) assert.equal(after.node.props.description, '配置浏览器子智能体允许和拒绝访问的网址。它在内置浏览器中运行，无需另行安装浏览器。');
        else assert.equal(find(after.node.props.description, 'a').props.href, 'https://www.google.com/chrome/');
    }
});

test('new task summary branches preserve tool metadata and user supplied command detail', () => {
    function runtime(translated) {
        const context = translated ? patch(fixture.taskContext) : fixture.taskContext;
        return vm.runInNewContext(context + ';Wtc', {
            sf: step => step, fT: step => step.type, bg: () => false, Qda: value => value,
            ag: step => step.info, Mca: () => ({ commandLine: 'raw-command' }),
            vZ: () => undefined, Vtc: () => undefined, bT: () => false, rNb: () => '/tmp/Created model-id',
        });
    }
    const original = runtime(false), translated = runtime(true);
    for (const [metadata, before, after] of [
        [{ toolAction: 'Created / raw third-party title' }, 'Created / raw third-party title', 'Created / raw third-party title'],
        [{ toolSummary: 'Created --flag /tmp/model-id' }, 'Running Created --flag /tmp/model-id', '正在运行 Created --flag /tmp/model-id'],
        [{ toolSummary: 'running /tmp/Running-user-value' }, 'Running /tmp/Running-user-value', '正在运行 /tmp/Running-user-value'],
        [{}, 'Running command', '正在运行命令'],
    ]) {
        const step = { type: 'terminal', metadata, taskDetails: { id: '42', title: 'Task "42"' } };
        const snapshot = JSON.stringify(step);
        assert.equal(original(step), before);
        assert.equal(translated(step), after);
        assert.equal(JSON.stringify(step), snapshot);
    }
    assert.equal(translated({ type: 'edit', metadata: {} }), '正在编辑 /tmp/Created model-id');
});

test('1.5.1 model badge translates trusted notices while retaining model IDs and unknown payloads', () => {
    const context = patch(fixture.modelContext);
    const start = context.indexOf('function _agZhHubUsageLabel('), end = context.indexOf(';var Eic=', start);
    assert.ok(start >= 0 && end > start);
    const runtime = vm.runInNewContext(context.slice(start, end) + ';({label:_agZhHubUsageLabel,render:r_})', { B, NA: () => 'tooltip-id', Kp: 'icon', py: 'tooltip' });
    assert.equal(runtime.label('Weekly Limit Remaining'), '每周剩余额度');
    assert.equal(runtime.label('You have used some of your 5-hour limit, it will fully refresh in 3 hours, 5 minutes.'), '您已使用部分 5 小时额度，将在 3 小时 5 分钟后完全恢复。');
    for (const value of [null, undefined, { text: 'Main Agent' }, 'Custom model-id / Main Agent', 'You have used some of your 5-hour limit, it will fully refresh in unknown.']) assert.equal(runtime.label(value), value);
    const option = { modelId: 'claude-opus-4.6-thinking', tagTitle: 'Notice', tagDescription: 'Unknown provider payload / Model Settings' };
    const snapshot = JSON.stringify(option), node = runtime.render({ option });
    assert.equal(find(node, 'span').children[0], '提示');
    assert.equal(find(node, 'tooltip').children[0].children[0], option.tagDescription);
    assert.equal(JSON.stringify(option), snapshot);
});

test('actual 1.5.1 tool title consumer preserves title parts, recipient payload and unknown tool states', () => {
    const incoming = [];
    const helper = patch(fixture.toolHelperContext), consumer = patch(fixture.toolConsumerContext);
    const code = fixture.protocolState + ';' + helper + ';' + consumer + ';({render:icc,state:I.CortexStepStatus})';
    const runtime = vm.runInNewContext(code, {
        B: { ...B, useState: value => [value, () => {}], useCallback: fn => fn }, I: {},
        Ni: () => ({ get: () => false }), aT: value => value === 2,
        Sm: ({ completedInteractions }) => completedInteractions?.[0]?.rejected === true,
        pua: () => undefined, hcc: () => undefined, sZ: () => undefined, bcc: () => false,
        Ibc: args => { incoming.push(args); return null; },
        WY: 'step', aZ: 'title', ccc: 'part', lcc: 'part', Kp: 'icon',
    });
    const S = runtime.state;
    for (const [tool, prefix, status, expected, parts] of [
        ['run_command', 'Running', S.RUNNING, '正在运行', [{ part: { case: 'text', value: 'echo "Created"' } }]],
        ['run_command', 'Ran', S.DONE, '已运行', [{ part: { case: 'text', value: 'echo "Created"' } }, { part: { case: 'text', value: '· Exited with code 01' } }]],
        ['read_file', 'Analyzed', S.DONE, '已分析', [{ part: { case: 'file', value: { uri: 'file:///redacted/Created.md' } } }]],
    ]) {
        const args = { status, step: { args: {}, result: { stepRenderInfo: { titlePrefix: prefix, titleParts: parts } } }, metadata: { toolCall: { name: tool } } };
        const snapshot = JSON.stringify(args), title = find(runtime.render(args), 'title');
        assert.equal(title.props.prefix, expected);
        assert.equal(JSON.stringify(args), snapshot);
        if (tool === 'run_command' && status === S.DONE) assert.equal(title.props.content, 'echo "Created" · 退出代码 01');
        for (const override of [{ toolNameOverride: 'third_party' }, { status: 99 }]) assert.equal(find(runtime.render({ ...args, ...override }), 'title').props.prefix, prefix);
    }
    for (const title of ['Created', 'Message from Parent Agent', 'plugin accounts']) {
        runtime.render({ status: S.DONE, step: { args: {}, result: { stepRenderInfo: { title, titlePrefix: 'Sent' }, metadata: { recipient_name: 'fallback-recipient' } } }, metadata: { toolCall: { name: 'send_message' } } });
        assert.equal(incoming.at(-1).rawTarget, title);
    }
});

test('browser subagent parsing retains backend protocol keys and both skipped input channels', () => {
    const source = fixture.browserSubagentParser;
    const selected = rules.filter(([before]) => source.includes(before));
    const candidate = selected.length ? compileHubSource(Buffer.from(source), selected, sha(source)).toString() : source;
    const runtime = code => vm.runInNewContext(code + ';Ica', {
        of: () => undefined, pf: (object, key) => object?.[key],
        I: { CortexStepBrowserSubagentSchema: {} }, sc: (_schema, value) => value,
    });
    const original = runtime(source), translated = runtime(candidate);
    for (const [args, data, expected] of [
        [{}, { Skipped: 'true' }, true], [{}, { Skipped: true }, true],
        [{ Skipped: 'true' }, {}, true], [{ Skipped: 'true' }, { Skipped: 'false' }, true],
        [{}, { Skipped: 'false' }, false], [{}, { 已跳过: 'true' }, false], [{}, {}, false],
    ]) {
        const input = { case: 'generic', value: { args, result: { data } } };
        const snapshot = JSON.stringify(input);
        assert.equal(original(input).skipped, expected);
        assert.equal(translated(input).skipped, expected);
        assert.equal(JSON.stringify(input), snapshot);
    }
    const input = { case: 'generic', value: { args: { Task: 'raw-task', ReusedSubagentID: 'raw-id', RecordingName: 'raw-name', TaskName: 'raw-title', TaskSummary: 'raw-summary' }, result: { data: { RecordingPath: '/tmp/Created', RecordingGenerationStatus: 7, SubagentId: 'raw-subagent-id' } } } };
    assert.equal(JSON.stringify(translated(input)), JSON.stringify(original(input)));
    const direct = { task: 'raw direct object', skipped: true };
    assert.equal(translated({ case: 'browserSubagent', value: direct }), direct);
});

test('permission labels translate while telemetry setting, tab and field values remain unchanged', () => {
    const readCalls = context => [...context.matchAll(/onItemChange:(oa\(\s*"[^"]*"\s*,\s*"[^"]*"\s*\))/g)].map(match => match[1]);
    let count = 0;
    for (const source of fixture.permissionMetadataRows) {
        const candidate = patch(source), originalCalls = readCalls(source), candidateCalls = readCalls(candidate);
        assert.equal(candidateCalls.length, originalCalls.length);
        assert.ok(/[\u4e00-\u9fff]/.test(candidate), 'visible row labels remain translated');
        for (let index = 0; index < originalCalls.length; index++) {
            const invoke = expression => {
                const calls = [];
                const oa = vm.runInNewContext('var ' + fixture.permissionMetadataCallback + ';oa', { B: { useCallback: fn => fn }, qa: (...args) => calls.push(args) });
                const handler = vm.runInNewContext(expression, { oa });
                handler('added', null, '/tmp/Created/server/tool');
                handler('removed', null, 'raw-third-party-value');
                return JSON.stringify(calls);
            };
            assert.equal(invoke(candidateCalls[index]), invoke(originalCalls[index]));
            count++;
        }
    }
    assert.equal(count, 6, 'all permission grant telemetry consumers are covered');
});

test('explicit official 1.5.1 platform binaries extract byte-identical frontend sources', t => {
    const mac = process.env.ANTIGRAVITY_AGY151_DARWIN_RAW, windows = process.env.ANTIGRAVITY_AGY151_WINDOWS_RAW;
    if (!mac || !windows) return t.skip('explicit official darwin_arm64 and windows_amd64 raw binary paths required');
    const darwinSource = extractMainJS(fs.readFileSync(mac), sourceHash);
    const windowsSource = extractMainJS(fs.readFileSync(windows), sourceHash);
    assert.ok(darwinSource.equals(windowsSource));
    t.diagnostic(JSON.stringify({ bytes: darwinSource.length, sourceSha256: sha(darwinSource), identicalPlatforms: true }));
});

test('clean 1.5.1 source consumes every production rule and produces the pinned parseable cache', t => {
    const sample = process.env.ANTIGRAVITY_HUB_151_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.1 HTTP frontend path required');
    const source = fs.readFileSync(sample), original = Buffer.from(source), text = source.toString();
    assert.equal(sha(source), sourceHash);
    assert.ok(text.includes(fixture.browserSubagentParser), 'protocol regression fixture is frozen from this real source');
    for (const [index, [before]] of rules.entries()) {
        const start = text.indexOf(before);
        assert.ok(start >= 0, 'rule ' + index + ' matches its actual original context');
        assert.equal(text.indexOf(before, start + 1), -1, 'rule ' + index + ' occurs exactly once');
    }
    const cache = compileHubSource(source, rules, sourceHash);
    assert.equal(sha(cache), cacheHash);
    assert.ok(cache.toString().includes(fixture.browserSubagentParser), 'the complete protocol parser remains byte-for-byte original in the production cache');
    new vm.Script(cache.toString());
    assert.throws(() => compileHubSource(Buffer.concat([source, Buffer.from(' ')]), rules, sourceHash), /source identity/);
    assert.throws(() => compileHubSource(source, [...rules, ['missing 1.5.1 exact source context', '缺失上下文']], sourceHash), /rules count/);
    assert.ok(source.equals(original), 'failed compilation leaves the original bytes unchanged');
    t.diagnostic(JSON.stringify({ rules: rules.length, consumed: rules.length, sourceBytes: source.length,
        rulesSha256: rulesHash, cacheBytes: cache.length, cacheSha256: sha(cache) }));
});
