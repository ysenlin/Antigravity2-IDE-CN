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
const rules = modules.agy_hub_web_152;
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/hub-152.json'), 'utf8'));
const sourceHash = 'feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878';
const rulesHash = '3f2512d12f054449f199807849b0418ebb8afb1502917dda647402075524eabd';
const cacheHash = '63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac';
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

function textContent(node) {
    if (Array.isArray(node)) return node.map(textContent).join('');
    if (node == null || typeof node === 'boolean') return '';
    return typeof node === 'object' ? textContent(node.children) : String(node);
}

function projectSelectorElement(source, marker) {
    const markerAt = source.indexOf(marker);
    assert.notEqual(markerAt, -1, 'the real project selector branch marker must exist');
    const start = source.lastIndexOf('B.createElement("div"', markerAt);
    assert.notEqual(start, -1, 'the marker must belong to a real empty-state element');
    let depth = 0, quote, escaped = false;
    for (let index = source.indexOf('(', start); index < source.length; index++) {
        const char = source[index];
        if (quote) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = undefined;
            continue;
        }
        if (char === '"' || char === "'" || char === '`') quote = char;
        else if (char === '(') depth++;
        else if (char === ')' && --depth === 0) return source.slice(start, index + 1);
    }
    assert.fail('the actual project selector element call must be balanced');
}

function hookState() {
    const values = [];
    let cursor = 0;
    return { reset: () => { cursor = 0; }, B: { ...B,
        useState(initial) {
            const index = cursor++;
            if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
            return [values[index], value => { values[index] = typeof value === 'function' ? value(values[index]) : value; }];
        },
        useMemo: fn => fn(), useCallback: fn => fn, useEffect: () => {},
        useId: () => 'fixture-id', useRef: value => ({ current: value }),
    } };
}

test('1.5.2 owns one exact rule source while historical frontend rules remain intact', () => {
    assert.equal(fixture.provenance.sourceSha256, sourceHash);
    assert.deepEqual(fixture.provenance.platforms, ['darwin_arm64', 'windows_amd64']);
    assert.equal(modules.agy_hub_web.length, 828);
    assert.equal(modules.agy_hub_web_macos150.length, 866);
    assert.equal(modules.agy_hub_web_151.length, 835);
    assert.equal(rules.length, 868);
    assert.equal(sha(JSON.stringify(rules)), rulesHash);
    assert.equal(new Set(rules.map(([before]) => before)).size, rules.length);
    for (const [before, after] of rules) {
        assert.ok(before.length > 30, 'each replacement retains precise source context');
        assert.notEqual(before, after);
    }
});

test('1.5.2 Account telemetry and marketing consumers preserve product names and settings objects', () => {
    for (const translated of [false, true]) {
        const context = translated ? patch(fixture.accountContext) : fixture.accountContext;
        const telemetryStart = context.indexOf('B.createElement(YBb,');
        const telemetryEnd = context.indexOf('}),L&&', telemetryStart) + 2;
        const marketingStart = context.indexOf('B.createElement(ZBb,');
        const marketingEnd = context.indexOf('userSettings:k})', marketingStart) + 'userSettings:k})'.length;
        assert.ok(telemetryStart >= 0 && telemetryEnd > telemetryStart);
        assert.ok(marketingStart >= 0 && marketingEnd > marketingStart);
        const settings = { email: 'Created / Account', unknown: { value: 'Main Agent' } };
        const snapshot = JSON.stringify(settings);
        const scope = { B, YBb: 'telemetry', ZBb: 'marketing', b: { product: { nameShort: 'Product <user value>' } }, k: settings, g: true };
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
    const expression = context => context.slice(0, context.indexOf(',C&&'));
    for (const tier of ['Google AI Ultra', 'Created / Your Plan: <custom>', '', undefined]) {
        const original = vm.runInNewContext(expression(fixture.planContext), { F: tier });
        const actual = vm.runInNewContext(expression(translated), { F: tier });
        assert.equal(original, tier ? 'Your Plan: ' + tier : 'Your Plan');
        assert.equal(actual, tier ? '您的套餐：' + tier : '您的套餐');
    }
});

test('Settings display mapping keeps new Environments navigation ID and unknown labels unchanged', () => {
    function render(context) {
        const code = context.slice(0, context.indexOf('var CP='));
        return vm.runInNewContext(code + ';BP', {});
    }
    const original = render(fixture.sidebarContext), translated = render(patch(fixture.sidebarContext));
    for (const [id, label] of [['Settings', '设置'], ['General', '通用'], ['Account', '账户'], ['Models', '模型'], ['Browser', '浏览器'], ['Environments', '环境']]) {
        assert.equal(original(id), id);
        assert.equal(translated(id), label);
    }
    for (const value of ['Created / Settings', 'model-id-123', 'https://provider.invalid', 'constructor']) assert.equal(translated(value), value);
    assert.equal(translated('third_party'), original('third_party'));
});

test('new Browser description branches keep Chrome URL and the edit action', () => {
    function render(translated, builtIn) {
        const calls = [], context = translated ? patch(fixture.browserContext) : fixture.browserContext;
        const end = context.indexOf(')));return B.createElement(AP');
        assert.ok(end > 0);
        const node = vm.runInNewContext(context.slice(0, end + 1), { B, DP: 'row', Ly: 'button', k: builtIn, J: value => calls.push(value) });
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

test('1.5.2 project selector empty states follow the real rename mode and keep search selections', () => {
    const screenshotRules = JSON.parse(fs.readFileSync(path.join(__dirname, '../translations/rules/agy_hub_web_152/08-screenshot-followup.json'), 'utf8'));
    const localRule = screenshotRules[78], remoteRule = screenshotRules[82];
    const localSource = fixture.projectSelectorSearchContext;
    const remoteSource = fixture.projectSelectorRemoteContext;
    assert.ok(localSource.includes(localRule[0]), 'local search branch is copied from the actual YFc source');
    assert.ok(remoteSource.includes(remoteRule[0]), 'remote and no-project branches are copied from the actual YFc source');
    const localCandidate = compileHubSource(Buffer.from(localSource), [localRule], sha(localSource)).toString();
    const remoteCandidate = compileHubSource(Buffer.from(remoteSource), [remoteRule], sha(remoteSource)).toString();
    new vm.Script('(' + localCandidate + ')');

    function mode(renameProjectsToWorkspaces) {
        const settings = JSON.stringify({ renameProjectsToWorkspaces });
        return vm.runInNewContext(`(()=>{const A=${settings};let ${fixture.projectSelectorModeContext};return {E,C}})()`);
    }

    function renderLocal(source, selectorMode, query, matches, projectIds = ['alpha']) {
        const selected = [];
        const rendered = vm.runInNewContext('(' + source + ')', {
            B, C: selectorMode.C, ea: projectIds, k: false, ab: false,
            ta: matches, v: query, d: matches, SFc: 'project-selector-item', na: undefined,
            Ja: id => selected.push(id), a: { projectManagementService: 'fixture-service' }, h: () => {},
            Ga: [], Ya: false,
        });
        return { rendered, selected };
    }

    function renderText(source, selectorMode, extra = {}) {
        return textContent(vm.runInNewContext('(' + source + ')', { B, C: selectorMode.C, ...extra }));
    }

    const sourceRemote = projectSelectorElement(remoteSource, 'No matching ${C}');
    const candidateRemote = projectSelectorElement(remoteCandidate, '没有远程');
    const sourceNoProjects = projectSelectorElement(remoteSource, '" found"');
    const candidateNoProjects = projectSelectorElement(remoteCandidate, '未找到');

    for (const renamed of [false, true]) {
        const selectorMode = mode(renamed);
        const itemLabel = renamed ? 'workspaces' : 'projects';
        const localizedItemLabel = renamed ? '工作区' : '项目';

        const sourceEmptySearch = renderLocal(localSource, selectorMode, 'missing', []);
        const candidateEmptySearch = renderLocal(localCandidate, selectorMode, 'missing', []);
        assert.equal(textContent(sourceEmptySearch.rendered), `No matching ${itemLabel}`);
        assert.equal(textContent(candidateEmptySearch.rendered), `没有匹配的${localizedItemLabel}`);

        const sourceBlankSearch = renderLocal(localSource, selectorMode, '', []);
        const candidateBlankSearch = renderLocal(localCandidate, selectorMode, '', []);
        assert.equal(textContent(sourceBlankSearch.rendered), '');
        assert.equal(textContent(candidateBlankSearch.rendered), '');

        const sourceMatches = renderLocal(localSource, selectorMode, 'alpha', ['alpha']);
        const candidateMatches = renderLocal(localCandidate, selectorMode, 'alpha', ['alpha']);
        assert.deepEqual(Array.from(sourceMatches.rendered, item => item.props.id), ['alpha']);
        assert.deepEqual(Array.from(candidateMatches.rendered, item => item.props.id), ['alpha']);
        assert.equal(typeof sourceMatches.rendered[0].props.onSelect, 'function');
        assert.equal(typeof candidateMatches.rendered[0].props.onSelect, 'function');
        sourceMatches.rendered[0].props.onSelect('alpha');
        candidateMatches.rendered[0].props.onSelect('alpha');
        assert.deepEqual(sourceMatches.selected, ['alpha']);
        assert.deepEqual(candidateMatches.selected, ['alpha']);

        assert.equal(renderText(sourceRemote, selectorMode, { Eb: 'missing' }), `No matching ${itemLabel}`);
        assert.equal(renderText(candidateRemote, selectorMode, { Eb: 'missing' }), `没有匹配的${localizedItemLabel}`);
        assert.equal(renderText(sourceRemote, selectorMode, { Eb: '' }), `No remote ${itemLabel}`);
        assert.equal(renderText(candidateRemote, selectorMode, { Eb: '' }), `没有远程${localizedItemLabel}`);

        assert.equal(renderText(sourceNoProjects, selectorMode), `No ${itemLabel} found`);
        assert.equal(renderText(candidateNoProjects, selectorMode), `未找到${localizedItemLabel}`);
    }
});

test('new task summary branches preserve tool metadata and user supplied command detail', () => {
    function runtime(translated) {
        const context = translated ? patch(fixture.taskContext) : fixture.taskContext;
        return vm.runInNewContext(context + ';xwc', {
            zf: step => step, vU: step => step.type, gg: () => false, dea: value => value,
            fg: step => step.info, Zca: () => ({ commandLine: 'raw-command' }),
            L_: () => undefined, wwc: () => undefined, qU: () => false, CPb: () => '/tmp/Created model-id',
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

test('1.5.2 model badge translates trusted notices while retaining model IDs and unknown payloads', () => {
    const context = patch(fixture.modelContext);
    const start = context.indexOf('function _agZhHubUsageLabel('), end = context.indexOf(';var alc=', start);
    assert.ok(start >= 0 && end > start);
    const runtime = vm.runInNewContext(context.slice(start, end) + ';({label:_agZhHubUsageLabel,render:I0})', { B, dB: () => 'tooltip-id', $p: 'icon', Jy: 'tooltip' });
    assert.equal(runtime.label('Weekly Limit Remaining'), '每周剩余额度');
    assert.equal(runtime.label('You have used some of your 5-hour limit, it will fully refresh in 3 hours, 5 minutes.'), '您已使用部分 5 小时额度，将在 3 小时 5 分钟后完全恢复。');
    for (const value of [null, undefined, { text: 'Main Agent' }, 'Custom model-id / Main Agent', 'You have used some of your 5-hour limit, it will fully refresh in unknown.']) assert.equal(runtime.label(value), value);
    const option = { modelId: 'claude-opus-4.6-thinking', tagTitle: 'Notice', tagDescription: 'Unknown provider payload / Model Settings' };
    const snapshot = JSON.stringify(option), node = runtime.render({ option });
    const original = vm.runInNewContext(fixture.modelContext.slice(fixture.modelContext.indexOf('var I0='), fixture.modelContext.indexOf(';var alc=')) + ';I0', { B, dB: () => 'tooltip-id', $p: 'icon', Jy: 'tooltip' });
    assert.equal(find(original({ option }), 'span').children[0], 'Notice');
    assert.equal(find(original({ option }), 'tooltip').children[0].children[0], option.tagDescription);
    assert.equal(find(node, 'span').children[0], '提示');
    assert.equal(find(node, 'tooltip').children[0].children[0], option.tagDescription);
    assert.equal(JSON.stringify(option), snapshot);
});

test('actual 1.5.2 tool title consumer preserves title parts, recipient payload and unknown tool states', () => {
    for (const translated of [false, true]) {
    const incoming = [];
    const helper = translated ? patch(fixture.toolHelperContext) : fixture.toolHelperContext;
    const consumer = translated ? patch(fixture.toolConsumerContext) : fixture.toolConsumerContext;
    const code = fixture.protocolState + ';' + helper + ';' + consumer + ';({render:Cec,state:I.CortexStepStatus})';
    const runtime = vm.runInNewContext(code, {
        B: { ...B, useState: value => [value, () => {}], useCallback: fn => fn }, I: {},
        ej: () => ({ get: () => false }), pU: value => value === 2,
        hn: ({ completedInteractions }) => completedInteractions?.[0]?.rejected === true,
        Dua: () => undefined, Bec: () => undefined, I_: () => undefined, vec: () => false,
        bec: args => { incoming.push(args); return null; },
        l_: 'step', q_: 'title', wec: 'part', Dec: 'part', $p: 'icon',
    });
    const S = runtime.state;
    for (const [tool, prefix, status, expected, parts] of [
        ['run_command', 'Running', S.RUNNING, '正在运行', [{ part: { case: 'text', value: 'echo "Created"' } }]],
        ['run_command', 'Ran', S.DONE, '已运行', [{ part: { case: 'text', value: 'echo "Created"' } }, { part: { case: 'text', value: '· Exited with code 01' } }]],
        ['read_file', 'Analyzed', S.DONE, '已分析', [{ part: { case: 'file', value: { uri: 'file:///redacted/Created.md' } } }]],
    ]) {
        const args = { status, step: { args: {}, result: { stepRenderInfo: { titlePrefix: prefix, titleParts: parts } } }, metadata: { toolCall: { name: tool } } };
        const snapshot = JSON.stringify(args), title = find(runtime.render(args), 'title');
        assert.equal(title.props.prefix, translated ? expected : prefix);
        assert.equal(JSON.stringify(args), snapshot);
        if (tool === 'run_command' && status === S.DONE) assert.equal(title.props.content, translated ? 'echo "Created" · 退出代码 01' : 'echo "Created" · Exited with code 01');
        for (const override of [{ toolNameOverride: 'third_party' }, { status: 99 }]) assert.equal(find(runtime.render({ ...args, ...override }), 'title').props.prefix, prefix);
    }
    for (const title of ['Created', 'Message from Parent Agent', 'plugin accounts']) {
        runtime.render({ status: S.DONE, step: { args: {}, result: { stepRenderInfo: { title, titlePrefix: 'Sent' }, metadata: { recipient_name: 'fallback-recipient' } } }, metadata: { toolCall: { name: 'send_message' } } });
        assert.equal(incoming.at(-1).rawTarget, title);
    }
    }
});

test('browser subagent parsing retains backend protocol keys and both skipped input channels', () => {
    const source = fixture.browserSubagentParser;
    const selected = rules.filter(([before]) => source.includes(before));
    const candidate = selected.length ? compileHubSource(Buffer.from(source), selected, sha(source)).toString() : source;
    const runtime = code => vm.runInNewContext(code + ';Vca', {
        vf: () => undefined, wf: (object, key) => object?.[key],
        I: { CortexStepBrowserSubagentSchema: {} }, Yb: (_schema, value) => value,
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
                const oa = vm.runInNewContext('var ' + fixture.permissionMetadataCallback + ';oa', { B: { useCallback: fn => fn }, na: (...args) => calls.push(args) });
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

test('download permission component keeps option scopes, protocol payloads and dynamic details', async () => {
    const scope = { ONCE: 1, CONVERSATION: 2, GLOBAL: 3, PROJECT: 4, WORKSPACE: 5 };
    async function run(translated, filter, optionId) {
        const hooks = hookState(), sent = [], telemetry = [];
        const code = 'var ' + (translated ? patch(fixture.permissionQuestionContext) : fixture.permissionQuestionContext)
            + ';' + fixture.permissionDetailsParser + ';'
            + (translated ? patch(fixture.permissionComponent) : fixture.permissionComponent) + ';iUc';
        const runtime = vm.runInNewContext(code, {
            B: hooks.B, e: value => value, Yb: (_schema, value) => value,
            I: { PermissionScope: scope, PermissionInteractionSpec_PersistSuggestionType: { BLOCKED: 0, SUGGESTED: 1 },
                PermissionInteractionSpec_TriggerSource_Type: { EFFECTIVE_GRANT: 1, FORCE_ASK_HOOK: 2 } },
            D: {}, x_: () => ({ sendInteraction: (...args) => { sent.push(args); return Promise.resolve(); } }),
            TB: () => ({ logEvent: (...args) => telemetry.push(args) }), Wz: () => ({}),
            ej: () => ({ get: () => ({ isEnabled: true }) }), fUc: () => undefined,
            C_: 'questions', eUc: 'app', H_: 'command', vl: () => {},
        });
        const args = { permissionSpec: { resource: { action: 'download_url', target: 'https://Created.example/path/Model?id=1' },
            reason: 'File: Created Model.csv\nFrom: https://Created.example/raw?q=Model\nRedirected from: https://raw.invalid/Created\nType: text/csv\nSave to: /tmp/Created Model.csv',
            approvalScopeFilter: filter }, trajectoryId: 'raw-trajectory', cascadeId: 'raw-cascade', stepIndex: 17, toolName: 'browser' };
        const snapshot = JSON.stringify(args);
        const render = () => { hooks.reset(); return runtime(args); };
        let node = render();
        const options = node.props.questions[0].options.map(option => ({ id: option.id, text: option.text }));
        assert.equal(node.props.permissionAction, 'download_url');
        assert.equal(node.props.questions[0].question, 'download_url(https://Created.example/path/Model?id=1)');
        const details = textContent(node.props.headerInputSlot);
        for (const value of ['Created Model.csv', 'https://Created.example/raw?q=Model', 'https://raw.invalid/Created', 'text/csv', '/tmp/Created Model.csv']) assert.ok(details.includes(value));
        assert.ok(details.includes(translated ? '重定向来源' : 'Redirected from'));
        assert.ok(textContent(node.props.questionNodes).includes(translated ? '允许浏览器智能体下载文件吗？' : 'Allow the browser agent to download a file?'));
        node.props.onToggle(optionId);
        node = render();
        await node.props.handleSubmit();
        assert.equal(sent.length, 1);
        assert.equal(JSON.stringify(args), snapshot);
        return { options, sent: JSON.stringify(sent), telemetry: JSON.stringify(telemetry) };
    }
    for (const [filter, selected, expectedScope] of [[[], '1', scope.ONCE], [[], '2', scope.CONVERSATION], [[], '3', scope.GLOBAL], [[scope.ONCE], '1', scope.ONCE]]) {
        const before = await run(false, filter, selected), after = await run(true, filter, selected);
        assert.equal(JSON.stringify(after.options.map(value => value.id)), JSON.stringify(before.options.map(value => value.id)));
        assert.equal(after.sent, before.sent);
        assert.equal(after.telemetry, before.telemetry);
        assert.equal(JSON.parse(after.sent)[0][3].value.scope, expectedScope);
        assert.ok(after.options.every(option => /[\u4e00-\u9fff]/.test(option.text)));
        if (!filter.length) assert.ok(after.options.every(option => option.text.includes('https://Created.example/path/Model?id=1')));
        else assert.equal(after.options[0].text, '是，允许此次下载');
    }
});

test('permission display wrappers preserve verbatim commands and unknown resource values', () => {
    const runtime = translated => vm.runInNewContext('var ' + (translated ? patch(fixture.permissionQuestionContext) : fixture.permissionQuestionContext) + ';cUc');
    const before = runtime(false), after = runtime(true);
    for (const action of ['read_file', 'write_file', 'read_url', 'execute_url', 'download_url', 'command', 'unsandboxed', 'mcp', 'escalate_admin']) {
        assert.ok(/[\u4e00-\u9fff]/.test(after(action, true, '')), action);
    }
    for (const value of ['Created /tmp/Model --flag', 'https://unknown.invalid/Path', 'Third-party instruction']) {
        assert.equal(after('command', false, value, { verbatim: true }), before('command', false, value, { verbatim: true }));
    }
    const parser = code => vm.runInNewContext(code + ';hUc');
    const original = parser(fixture.permissionDetailsParser), candidate = parser(fixture.permissionDetailsParser);
    const input = 'File: raw.csv\nFrom: https://raw.invalid/Created\nSave to: /tmp/Created.csv\nUnknown: should remain ignored';
    assert.equal(JSON.stringify(candidate(input)), JSON.stringify(original(input)));
    assert.equal(candidate(input)[2].value, '/tmp/Created.csv');
});

test('MCP authorization fallback preserves provider names, input, submission and navigation callbacks', () => {
    function render(translated, codeMode, input) {
        const calls = [];
        const context = translated ? patch(fixture.mcpContext) : fixture.mcpContext;
        const node = vm.runInNewContext('[' + context + ']', { B, Ly: 'button', q: true, M: true, h: codeMode,
            G: 'Created / third-party provider', k: input,
            t: () => calls.push('switch'), n: () => calls.push('cancel'),
            l: value => calls.push(['input', value]), m: () => calls.push(['submit', input]),
        });
        return { node, calls };
    }
    for (const codeMode of [false, true]) {
        const before = render(false, codeMode, 'raw-code / Created'), after = render(true, codeMode, 'raw-code / Created');
        if (codeMode) {
            const originalInput = find(before.node, 'input'), candidateInput = find(after.node, 'input');
            assert.equal(candidateInput.props.value, originalInput.props.value);
            assert.equal(candidateInput.props.placeholder, '输入授权码...');
            assert.equal(candidateInput.props['aria-label'], 'Created / third-party provider 的授权码');
            for (const entry of [before, after]) {
                const field = find(entry.node, 'input');
                field.props.onChange({ target: { value: 'unknown-authorization-code' } });
                field.props.onKeyDown({ key: 'Enter', preventDefault: () => entry.calls.push('prevent') });
            }
            assert.equal(find(after.node, 'button').props.disabled, false);
            assert.equal(find(render(true, true, '  ').node, 'button').props.disabled, true);
        } else {
            assert.ok(textContent(after.node).includes('Created / third-party provider'));
            assert.equal(textContent(find(after.node, 'button')), '改为粘贴验证码');
            find(before.node, 'button').props.onClick();
            find(after.node, 'button').props.onClick();
        }
        assert.deepEqual(after.calls, before.calls);
    }
});

test('new authorization code form translates controls while preserving submitted codes and external errors', async () => {
    async function run(translated, retryError) {
        const hooks = hookState(), calls = [], announcements = [];
        const context = translated ? patch(fixture.authCodeContext) : fixture.authCodeContext;
        const runtime = vm.runInNewContext(context + ';QMc', { B: hooks.B, Ly: 'button', $t: 'spinner', e: value => value,
            vl: value => announcements.push(value) });
        const render = () => { hooks.reset(); return runtime({ onSubmitCode: async value => { calls.push(value); return { accepted: false, retryError }; } }); };
        let node = render();
        const field = find(node, 'input');
        assert.equal(field.props.type, 'password');
        assert.equal(field.props.placeholder, translated ? '粘贴授权码' : 'Paste authorization code');
        assert.equal(field.props.id, 'onboarding-auth-code-input');
        field.props.onChange({ target: { value: '  raw-authorization-code/Created  ' } });
        node = render();
        const button = find(node, 'button');
        assert.equal(textContent(button), translated ? '提交授权码' : 'Submit code');
        await button.props.onClick();
        await new Promise(resolve => setImmediate(resolve));
        node = render();
        assert.equal(calls[0], 'raw-authorization-code/Created');
        assert.equal(find(node, 'input').props['aria-invalid'], true);
        return { calls, announcements, text: textContent(node) };
    }
    for (const detail of ['Unknown provider / Created raw detail', undefined]) {
        const before = await run(false, detail), after = await run(true, detail);
        assert.deepEqual(after.calls, before.calls);
        if (detail) { assert.deepEqual(after.announcements, before.announcements); assert.ok(after.text.includes(detail)); }
        else assert.equal(after.announcements[0], '授权码已被拒绝。请粘贴新的授权码后重试。');
    }
});

test('new persona and home greeting displays retain dynamic identities and selection callbacks', () => {
    function render(translated, userName) {
        const hooks = hookState(), selected = [];
        const runtime = vm.runInNewContext((translated ? patch(fixture.personaContext) : fixture.personaContext) + ';dNc', {
            B: hooks.B, G5: value => value, yi: (...values) => values.join(' '), m1: 'back', $p: 'icon',
        });
        const persona = { id: 'raw-persona-id', name: 'Unknown persona / Created', description: 'Third-party description' };
        const args = { personas: [persona], customPersona: { description: 'External custom description' }, userName,
            onPersonaSelected: value => selected.push(value) };
        const snapshot = JSON.stringify(args), node = runtime(args);
        find(node, 'button').props.onClick();
        assert.equal(JSON.stringify(args), snapshot);
        return { node, selected };
    }
    for (const name of ['Created Model Name', '', undefined]) {
        const before = render(false, name), after = render(true, name);
        assert.deepEqual(JSON.parse(JSON.stringify(after.selected)), JSON.parse(JSON.stringify(before.selected)));
        assert.ok(textContent(after.node).includes('Unknown persona / Created'));
        assert.ok(textContent(after.node).includes('让我们为您定制体验。哪一项最符合您的工作？'));
    }
    for (const translated of [false, true]) {
        const context = translated ? patch(fixture.greetingContext) : fixture.greetingContext;
        const greet = vm.runInNewContext(context + ';XUc');
        for (const index of [-1, 0, 1, 2, 3]) assert.ok(greet('Created Model', index).includes('Created'));
    }
});

test('voice sign-in matching retains the protocol error and changes only the known display branch', () => {
    const runtime = translated => vm.runInNewContext((translated ? patch(fixture.voiceSigninContext) : fixture.voiceSigninContext) + ';AFb', { zQ: false });
    const before = runtime(false), after = runtime(true), callback = () => 'login';
    const known = 'Your sign-in needs an update. Sign in again to use Voice.';
    assert.equal(after(5, known, callback).settingsLink.open, callback);
    assert.equal(after(5, known, callback).message, '您的登录状态需要更新。请重新登录以使用语音。');
    for (const detail of ['Unknown provider detail', 'Created / Model error', known + '!']) assert.equal(after(5, detail, callback).message, before(5, detail, callback).message);
    assert.equal(after(7, known, callback).message, known);
});

test('element inspection button preserves toggle actions, disabled branches and pressed state', () => {
    for (const active of [false, true]) for (const enabled of [false, true]) {
        const calls = [];
        const render = translated => vm.runInNewContext(translated ? patch(fixture.inspectButton) : fixture.inspectButton, {
            B, E: enabled, w: true, v: active, u: () => calls.push(active), $p: 'icon',
        });
        const before = render(false), after = render(true);
        assert.equal(after.props.disabled, before.props.disabled);
        assert.equal(after.props['aria-pressed'], before.props['aria-pressed']);
        assert.equal(after.props.title, active ? '退出元素检查模式 (Esc)' : '检查元素以添加评论');
        before.props.onClick(); after.props.onClick();
        assert.deepEqual(calls, [active, active]);
    }
});

test('1.5.2 puts its current frontend tuple first and preserves the older cache tuple', () => {
    const { FRONTEND_PROFILES, MANAGED_PROFILES } = require('../managed_agy_profiles');
    assert.deepEqual(FRONTEND_PROFILES.filter(profile => profile.sourceSha256 === sourceHash), [
        { sourceSha256: sourceHash, rulesModule: 'agy_hub_web_152', rulesSha256: rulesHash, cacheSha256: cacheHash },
        { sourceSha256: sourceHash, rulesModule: 'agy_hub_web_152',
            rulesSha256: 'c72a33f3e6e7f98a06e15ee8e6c7e18a6f0ecdd68fff19172d485a5accf7eeeb', cacheSha256: cacheHash },
        { sourceSha256: sourceHash, rulesModule: 'agy_hub_web_152',
            rulesSha256: '64ae2f22fd6666aeb2d353273608b2c87be81a4aab1ff9671bf467096ffe7e7b',
            cacheSha256: 'ac60559f852f951f88eef4ac348a2e615d1bb068f663a338eb7e61b145d0e51a' },
    ]);
    assert.equal(MANAGED_PROFILES.some(profile => profile.version === '1.5.2'), false);
});

test('explicit official 1.5.2 platform binaries extract byte-identical frontend sources', t => {
    const mac = process.env.ANTIGRAVITY_AGY152_DARWIN_RAW, windows = process.env.ANTIGRAVITY_AGY152_WINDOWS_RAW;
    if (!mac || !windows) return t.skip('explicit official darwin_arm64 and windows_amd64 raw binary paths required');
    const darwinSource = extractMainJS(fs.readFileSync(mac), sourceHash);
    const windowsSource = extractMainJS(fs.readFileSync(windows), sourceHash);
    assert.ok(darwinSource.equals(windowsSource));
    t.diagnostic(JSON.stringify({ bytes: darwinSource.length, sourceSha256: sha(darwinSource), identicalPlatforms: true }));
});

test('clean 1.5.2 source consumes every production rule and produces the pinned parseable cache', t => {
    const sample = process.env.ANTIGRAVITY_HUB_152_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.2 HTTP frontend path required');
    const source = fs.readFileSync(sample), original = Buffer.from(source), text = source.toString();
    assert.equal(sha(source), sourceHash);
    assert.ok(text.includes(fixture.browserSubagentParser), 'protocol regression fixture is frozen from this real source');
    for (const [name, context] of Object.entries(fixture)) {
        if (typeof context === 'string') assert.ok(text.includes(context), name + ' is frozen from this exact real source');
    }
    for (const { name, source: context } of fixture.newUI) assert.ok(text.includes(context), name + ' is frozen from this exact real source');
    for (const [index, [before]] of rules.entries()) {
        const start = text.indexOf(before);
        assert.ok(start >= 0, 'rule ' + index + ' matches its actual original context');
        assert.equal(text.indexOf(before, start + 1), -1, 'rule ' + index + ' occurs exactly once');
    }
    const cache = compileHubSource(source, rules, sourceHash);
    assert.equal(sha(cache), cacheHash);
    assert.ok(cache.toString().includes(fixture.browserSubagentParser), 'the complete protocol parser remains byte-for-byte original in the production cache');
    assert.ok(cache.toString().includes(fixture.permissionDetailsParser), 'download protocol labels and parser remain byte-for-byte original');
    new vm.Script(cache.toString());
    assert.throws(() => compileHubSource(Buffer.concat([source, Buffer.from(' ')]), rules, sourceHash), /source identity/);
    assert.throws(() => compileHubSource(source, [...rules, ['missing 1.5.2 exact source context', '缺失上下文']], sourceHash), /rules count/);
    assert.ok(source.equals(original), 'failed compilation leaves the original bytes unchanged');
    t.diagnostic(JSON.stringify({ rules: rules.length, consumed: rules.length, sourceBytes: source.length,
        rulesSha256: rulesHash, cacheBytes: cache.length, cacheSha256: sha(cache) }));
});
