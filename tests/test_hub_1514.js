'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, extractMainJS, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');
const title = require('../title_prompt_patch');

const rulesModule = 'agy_hub_web_1514';
const sourceSha256 = '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61';
const profile = FRONTEND_PROFILES.find(profile => profile.sourceSha256 === sourceSha256);
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules[rulesModule];

function fragment(content, first, next) {
    const start = content.indexOf(first), end = content.indexOf(next, start);
    assert.ok(start >= 0 && end > start, first);
    return content.slice(start, end);
}

test('1.5.14 source identity selects only the bound rules and preserves the prior frontend catalog', () => {
    assert.equal(profile?.rulesModule, rulesModule);
    assert.equal(sha(JSON.stringify(rules)), profile.rulesSha256);
    const revisions = FRONTEND_PROFILES.filter(entry => entry.rulesModule === rulesModule);
    assert.equal(revisions[0], profile);
    assert.ok(revisions.some(entry => entry.sourceSha256 === sourceSha256
        && entry.rulesSha256 === 'a34391b08b13bc0c78744e20b0108344708a50d98e8e6c83ac3fc9d730269786'
        && entry.cacheSha256 === 'db5a44896c2f0aabcc71ed26a6e21ff28404bbf9c4fe7c9c590f9524ac647144'));
    assert.ok(revisions.some(entry => entry.sourceSha256 === sourceSha256
        && entry.rulesSha256 === 'e4ae3ef99c6f22976b6bbf272c61a4074bb508e7f85205c8764f251b983f066c'
        && entry.cacheSha256 === '791a406d49519e4ab88d0a37ca622623fe489ef82ad905a5932d099643127799'));
    assert.ok(revisions.some(entry => entry.sourceSha256 === sourceSha256
        && entry.rulesSha256 === '207fcc14340d1abe4a68ba3163115918c6abdcc13e68a31f58122b0a1c079936'
        && entry.cacheSha256 === '442970fe2b8c1a3ca98048b5bde0b5ef8a8ba79cb3061332ba3c895d0ea1ae10'));
    const fallback = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sha(Buffer.from('unknown frontend')));
    assert.equal(fallback, undefined);
    assert.equal(FRONTEND_PROFILES.find(entry => entry.rulesModule === 'agy_hub_web_159').cacheSha256,
        'eb8349a8b6f329b870c4280b263d4bffe47f78e35c7f126ffabc89b4828c9387');
});

test('official agy 1.5.14 main.js consumes the exact rules and dictation examples match the actual picker', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample), source = bytes.toString('utf8');
    for (const [before] of rules) {
        const offset = source.indexOf(before);
        assert.ok(offset >= 0, 'missing source ' + before.slice(0, 90));
        assert.equal(source.indexOf(before, offset + 1), -1, 'duplicate source ' + before.slice(0, 90));
    }
    const cache = compileHubSource(bytes, rules, sourceSha256), localized = cache.toString('utf8');
    assert.equal(sha(cache), profile.cacheSha256);
    new vm.Script(localized);
    assert.throws(() => compileHubSource(bytes.subarray(1), rules, sourceSha256), /source identity/);

    const pickerStart = source.indexOf('const aX=(a,b,c=b,d=[])=>({code:a,name:b,nativeName:c,aliases:d});');
    const pickerEnd = source.indexOf('let JYb;', pickerStart);
    assert.ok(pickerStart >= 0 && pickerEnd > pickerStart);
    const picker = source.slice(pickerStart, pickerEnd);
    assert.ok(localized.includes(picker), 'translation keeps actual language data and lookup intact');
    const find = vm.runInNewContext(picker + '; IYb');
    const placeholder = localized.match(/placeholder:"([^"]+)","data-testid":"dictation-languages-search-input"/)?.[1];
    const examples = placeholder?.match(/（例如 (.+)）/)?.[1].split(/、|或 /);
    assert.equal(examples?.length, 4);
    for (const [input, code] of examples.map((name, index) => [name, ['en', 'es', 'zh', 'yue'][index]])) {
        assert.ok(find(input.trim()).some(language => language.code === code), 'example must resolve to ' + code);
    }
    for (const unsupported of ['英语', '西班牙语', '粤语']) assert.equal(find(unsupported).length, 0);
    t.diagnostic(JSON.stringify({ rules: rules.length, sourceBytes: bytes.length, cacheBytes: cache.length, ...profile }));
});

test('official agy 1.5.14 title templates round-trip without changing the embedded frontend', t => {
    const sample = process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE;
    if (!sample) return t.skip('explicit official agy 1.5.14 raw binary required');
    const raw = fs.readFileSync(sample), original = title.inspectTitlePromptBytes(raw);
    assert.ok(original.ok, original.reason);
    assert.equal(original.originalCount, 3);
    const patched = title.createTitlePromptCandidate(raw);
    assert.equal(patched.length, raw.length);
    assert.equal(title.inspectTitlePromptBytes(patched).isFullyPatched, true);
    assert.ok(title.restoreTitlePromptOriginal(patched).equals(raw));
    assert.equal(sha(extractMainJS(patched)), sourceSha256);
});

test('official command renderer localizes the collapsed completion suffix and preserves inputs and errors', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const raw = fs.readFileSync(sample);
    const source = raw.toString('utf8'), localized = compileHubSource(raw, rules, sourceSha256).toString('utf8');
    const status = { RUNNING: 1, DONE: 2, CANCELED: 3, INTERRUPTED: 4, ERROR: 5, WAITING: 6 };
    function render(content, patched, expanded = false) {
        const titleHelpers = fragment(content, patched ? 'function _agZhHubWorked(' : 'function j7c(', 'function k7c(');
        const toolCard = fragment(content, 'function r7c(a){', 'var s7c=');
        let states = 0;
        const renderCard = vm.runInNewContext(titleHelpers + '\n' + toolCard + ';r7c', {
            E: {
                createElement: (tag, props, ...children) => ({ tag, props, children }),
                useState: value => [(states++ % 2 === 0 && expanded) || value, () => {}],
                useCallback: fn => fn,
            },
            J: { CortexStepStatus: status },
            iY: value => value === status.RUNNING,
            Tj: () => new Map(), QZ: () => [], w4: () => false, Bo: () => false, BSc: () => null,
            z0: value => value, q7c: () => undefined, u4: () => undefined,
            h7c: () => false, i7c: () => false, Q6c: () => null, n4: 'step', q4: 'title', tx: 'icon',
        });
        return args => {
            const step = renderCard(args);
            return { title: step.props.title.children[0].props, error: step.props.error, detail: step.props.supplementaryView };
        };
    }
    const command = 'printf "%s" "Created / raw tool input"';
    const tool = { status: status.DONE, metadata: { toolCall: { name: 'run_command' } },
        step: { args: {}, result: { stepRenderInfo: { titlePrefix: 'Ran', showOnError: true,
            titleParts: [{ part: { case: 'text', value: command } }, { part: { case: 'text', value: '· Exited with code 01' } }] } } } };
    const before = render(source, false), after = render(localized, true), input = JSON.stringify(tool);
    assert.equal(before(tool).title.content, command + ' · Exited with code 01');
    assert.equal(after(tool).title.content, command + ' · 退出代码 01');
    assert.equal(render(localized, true, true)(tool).title.content, before(tool).title.content);
    const failed = { ...tool, status: status.ERROR, error: { userErrorMessage: 'third-party error: Created / path' } };
    assert.equal(after(failed).title.content, before(failed).title.content);
    assert.equal(after(failed).error, failed.error);
    assert.equal(after(failed).detail.children[3].children[1].children[0], failed.error.userErrorMessage);
    const thirdParty = { ...tool, toolNameOverride: 'third_party' };
    assert.equal(after(thirdParty).title.content, before(thirdParty).title.content);
    assert.equal(JSON.stringify(tool), input);
});

test('settings display translates official labels and options while telemetry and preference writes retain upstream values', async t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample);
    const source = bytes.toString('utf8'), localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');

    function settings(content, translated) {
        const events = [], writes = [];
        const code = [
            translated ? fragment(content, 'const _agZhSettingLabels=', 'function ATb(') : '',
            fragment(content, 'var bRb=({settingKey:', 'function cRb('),
            fragment(content, 'var $Sb=({settingKey:', 'var eTb='),
            fragment(content, 'var uTb=({settingKey:', 'var OV='),
            fragment(content, 'var wVb=({label:', 'const xVb='),
            fragment(content, 'function b_b(a){', 'function c_b(a){'),
        ].join('\n');
        const scope = {
            E: {
                createElement: (tag, props) => ({ tag, props }),
                useMemo: fn => fn(), useCallback: fn => fn, useId: () => 'id',
            },
            qL: () => ({ logEvent: (...args) => events.push(args) }),
            xl: () => ({ setPrefValue: (...args) => writes.push(args) }),
            Al: () => undefined, ML: () => 'id', e: value => value,
            aRb: () => ({ setValue() {}, save: value => writes.push(['remoteControlHostname', value]) }),
            aM: () => ({ isSettingDisabled: () => false, getSettingDisabledReason: () => undefined,
                getEffectiveSettingValue: (_key, value) => value, isSettingOptionAllowed: () => true }),
            ZQb: 'text', MV: 'dropdown', dV: 'row', gV: 'switch', tTb: 'toggle-group',
        };
        return { render: vm.runInNewContext(code + ';({ bRb, $Sb, aTb, uTb, wVb, b_b })', scope), events, writes };
    }

    async function interact({ render, events, writes }) {
        const text = render.bRb({ settingKey: 'remoteControlHostname', label: 'Nickname' }).props;
        text.onChange('unchanged nickname');
        const drop = render.$Sb({ settingKey: 'queuedMessageDeliveryStrategy', label: 'Queued messages',
            options: [1, 2], resolveOptionToString: item => item === 1 ? 'Queue' : 'Send Immediately' }).props;
        drop.onSelect(2);
        const toggle = render.uTb({ settingKey: 'conversationWidth', label: 'Conversation width',
            options: [1, 2], resolveOptionToString: item => item === 1 ? 'Default' : 'Narrow' }).props;
        toggle.onSelect(2);
        const sandbox = render.aTb({ settingKey: 'enableTerminalSandbox', label: 'Enable terminal sandbox' }).props;
        await sandbox.rightElement.props.onCheckedChange(true);
        const credits = render.wVb({ label: 'Enable AI credit overages', pushUpdate: value => writes.push(['credits', value]) }).props;
        await credits.rightElement.props.onCheckedChange(true);
        const thirdParty = render.bRb({ settingKey: 'partner', label: 'Unknown partner label' }).props;
        return { display: [text.label, drop.label, drop.value, drop.displayResolver(2), toggle.label,
            toggle.resolveOptionToLabel(2), sandbox.label, credits.label, thirdParty.label],
        events: JSON.stringify(events), writes: JSON.stringify(writes), newConversationOption: render.b_b('newWorkspace') };
    }
    const baseline = await interact(settings(source, false)), patched = await interact(settings(localized, true));
    assert.deepEqual(patched.display, ['昵称', '排队消息', '排队', '立即发送', '会话宽度', '窄', '启用终端沙箱',
        '启用 AI 额度超额使用', 'Unknown partner label']);
    assert.equal(patched.events, baseline.events);
    assert.equal(patched.writes, baseline.writes);
    assert.equal(patched.newConversationOption, baseline.newConversationOption);
    assert.match(patched.events, /"setting":"Queued messages","value":"Send Immediately"/);
    assert.match(patched.events, /"setting":"Conversation width","value":"Narrow"/);
    assert.match(patched.events, /"setting":"Enable AI credit overages","value":"true"/);
    assert.match(patched.events, /"setting":"Enable terminal sandbox","value":"true"/);
});

test('the builtin /btw display changes while the recipe payload and a same-content third-party item remain original', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample), source = bytes.toString('utf8');
    const localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const originalItem = fragment(source, '{$typeName:"exa.cortex_pb.WorkflowSpec",name:"btw"', ');return pa}');
    const seams = fragment(localized, 'const _agZhHubBtw=', 'function QJb(');
    const recent = fragment(localized, 'C&&c&&F.sideQuestion&&pa.unshift(', ';return pa}');
    const recipeSchema = {};
    const scope = {
        jc: (_item, schema) => schema === recipeSchema, ri: {},
        G: {}, J: { WorkflowSpecSchema: recipeSchema }, pc: (_schema, value) => value,
        mU: class { constructor(payload, _unused, description) { this.payload = payload; this.description = description; } },
        E: { createElement: (_tag, props) => props }, tx: 'icon', Yf: value => new URL('file:///' + value),
        C: true, c: true, F: { sideQuestion: true }, pa: [],
    };
    const items = vm.runInNewContext(seams + '\n' + recent + '; PJb([pa[0], (' + originalItem + ')])', scope);
    assert.equal(items[0].description, '提出一个简短问题，不打断主对话。');
    assert.equal(items[1].description, 'Ask a quick question without interrupting the main conversation.');
    assert.deepEqual(items[0].payload, items[1].payload);
    assert.equal(items[0].payload.scopeItem.value.recipeId, 'btw');
    assert.equal(items[0].payload.scopeItem.value.systemPrompt, '');
});

test('model selection translates bounded effort and status displays without changing names, identifiers or selections', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample), source = bytes.toString('utf8');
    const localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const neon = { label: 'Gemini 4 Neon (XHigh)', value: 1, modelId: 'gemini-4-neon-xhigh' };
    const high = { label: 'Gemini 4 Neon (High)', value: 2, modelId: 'gemini-4-neon-high' };
    const provider = { label: 'Provider Prime (Medium)', value: 3, isCustom: true, modelId: 'provider' };
    const unregistered = { label: 'Unregistered (High)', value: 7 };
    const future = { label: 'Remote Preview (High)', modelId: 'vendor-future', value: 8 };
    const gpt = { label: 'GPT-OSS 120B (Medium)', value: 342 };
    const mimicsGPT = { ...gpt, value: 9, modelId: 'vendor-gpt' };
    const orchestrator = { label: 'Orchestrator', value: 4, modelId: 'gemini-pro-coordinator' };
    const unavailable = { label: 'Gemini 4 Carbon', value: 5, modelId: 'gemini-4-carbon', disabled: true, tagTitle: 'Unavailable' };
    const modelCatalog = {
        'gemini-4-neon': { displayName: 'Gemini 4 Neon', defaultThinkingSuffix: 'xhigh', supportedThinkingLevels: [
            { thinkingSuffix: 'xhigh', thinkingDisplayName: 'Extra High' },
            { thinkingSuffix: 'high', thinkingDisplayName: 'Provider tuned' },
        ] },
    };

    function run(content, patched) {
        let state;
        const selections = [];
        const snippets = [
            fragment(content, 'const GUb=["low"', 'function cW(a,b'),
            fragment(content, 'var Lqa=', ',Mqa=') + ';',
            fragment(content, 'var ddd=E.forwardRef(', 'ddd.displayName='),
            fragment(content, 'const jdd={tagTitle:', 'var ldd='),
            fragment(content, 'var sVb=({rows:', 'var tVb='),
            fragment(content, patched ? 'function _agZhHubUsageLabel(' : 'var G5=({option:a', 'const z$c='),
        ];
        const api = vm.runInNewContext(snippets.join('\n') + ';({ OUb, Lqa, ddd, kdd, sVb, G5, WUb, YV })', {
            E: {
                forwardRef: component => component, useMemo: run => run(), useId: () => 'id', useCallback: fn => fn,
                createElement: (tag, props, ...children) => ({ tag, props, children }),
            },
            G: { Model: { UNSPECIFIED: 0, OPENAI_GPT_OSS_120B_MEDIUM: 342, PLACEHOLDER_M670: 1670 } },
            N5: () => state, Ycd: () => ({ planner: neon.value, isServerDefault: false }),
            xK: () => ({}), jQ: () => 'key', jj: (...classes) => classes.join(' '), tK: () => undefined,
            Bgc: () => undefined, NXb: () => undefined, ML: () => 'id', rVb: () => () => {},
            fJ: 'tooltip', tx: 'icon', nW: 'model', rW: 'separator', uW: 'submenu', vW: 'menu',
            mW: 'pane', pW: 'option-group', qW: 'option',
        });
        const index = api.OUb([neon, high], modelCatalog);
        state = { selectedModel: orchestrator, orchestratorPlanners: [neon, high],
            orchestratorExecutors: [], orchestratorPlannerIndex: index, effortIndex: index };
        const trigger = api.ddd({});
        assert.equal(api.YV('xhigh', index, neon), 'Extra High', 'raw grouped API data remains usable by the model parser');
        assert.equal(api.WUb(high, index, true), 'Gemini 4 Neon Provider tuned', 'unrecognized provider copy stays exact');
        if (patched) assert.equal(api.WUb(neon, index, true), 'Gemini 4 Neon 极高');
        assert.equal(api.WUb(neon, index), 'Gemini 4 Neon Extra High');

        const options = [gpt, provider, unregistered, future, mimicsGPT, neon];
        const rowData = options.map(option => ({ kind: 'model', option }));
        const picker = api.sVb({ rows: rowData, index, selected: gpt, onPick: option => selections.push(option) });
        const rows = picker.children[1];
        assert.deepEqual(Array.from(rows, row => row.props['data-model-label']), options.map(option => option.label));
        for (const row of rows) row.props.onClick();
        assert.deepEqual(selections, options);
        assert.deepEqual(Array.from(rows.slice(1, -1), row => row.children[0].children[0]),
            options.slice(1, -1).map(option => option.label));
        assert.equal(rows.at(-1).children[0].children[0], patched ? 'Gemini 4 Neon（极高）' : neon.label);
        for (const option of [provider, unregistered, future, mimicsGPT]) {
            state = { ...state, selectedModel: option };
            assert.equal(api.ddd({}).children[0].children[0], option.label);
        }
        state = { ...state, bestOfNConfig: { isBestOfNEnabled: true, selectedBestOfNModels: [gpt, future] } };
        const bestOfN = api.ddd({});
        assert.equal(bestOfN.props['data-model-label'], gpt.label + ', ' + future.label);
        assert.equal(bestOfN.children[1].children[0], patched ? 'GPT-OSS 120B（中）、' + future.label
            : gpt.label + ', ' + future.label);
        assert.equal(api.G5({ option: { ...unavailable, isCustom: true } }).children[0], 'Unavailable');
        assert.equal(api.G5({ option: { ...unavailable, label: future.label } }).children[0], 'Unavailable');
        assert.equal(api.G5({ option: { ...unavailable, modelId: 'test-carbon' } }).children[0], 'Unavailable');
        assert.equal(api.G5({ option: { ...unavailable, modelId: undefined } }).children[0], 'Unavailable');
        assert.equal(api.G5({ option: { ...unavailable, tagTitle: 'Policy disabled by provider' } }).children[0],
            'Policy disabled by provider');

        state = { ...state, selectedModel: neon, bestOfNConfig: undefined };
        const family = api.kdd({ model: neon });
        const [heading, choices] = family.children[1].children;
        assert.equal(heading.children[0].children[0], patched ? '思考强度' : 'Thinking effort');
        assert.match(heading.children[1].props['aria-label'], patched ? /控制模型回答前用于推理的时间和配额/ : /Controls how much time and quota/);
        assert.deepEqual(Array.from(choices.children[0], row => row.props.value), ['xhigh', 'high']);
        assert.deepEqual(Array.from(choices.children[0], row => row.children[0].children[0]),
            patched ? ['极高', 'Provider tuned'] : ['Extra High', 'Provider tuned']);

        const tooltip = option => api.G5({ option: { tagTitle: 'Info', ...option } }).children[1].children[0].children[0];
        for (const [option, description, translation] of [
            [neon, 'For most deep reasoning and complex problems', '适合需要深入推理和解决复杂问题的多数任务。'],
            [{ label: 'Gemini 4 Argon (Medium)', modelId: 'gemini-4-argon-medium' },
                'The original Gemini 4 model for advanced workflows', '初代 Gemini 4 模型，适用于高级工作流。'],
            [{ label: 'Gemini 4 Hydrogen (Medium)', modelId: 'gemini-4-hydrogen-medium' },
                'For speed and efficiency in execution tasks', '适合注重速度和效率的执行任务。'],
            [unavailable, 'Gemini 4 Carbon is currently available to Ultra plan subscribers.',
                'Gemini 4 Carbon 目前向 Ultra 套餐订阅用户开放。'],
            [orchestrator, 'Offloads routine steps to a faster executor. Same quality, fewer tokens used.',
                '将常规步骤交给更快的执行模型，在保持质量的同时减少词元消耗。'],
        ]) {
            assert.equal(tooltip({ ...option, tagDescription: description }), patched ? translation : description);
            assert.equal(tooltip({ ...option, modelId: 'vendor-same-label', tagDescription: description }), description);
            assert.equal(tooltip({ ...option, isCustom: true, tagDescription: description }), description);
            assert.equal(tooltip({ ...option, tagDescription: description + ' preview' }), description + ' preview');
        }
        assert.equal(tooltip({ ...neon, label: high.label, tagDescription: 'For most deep reasoning and complex problems' }),
            'For most deep reasoning and complex problems');

        const carbonDescription = 'Gemini 4 Carbon is currently available to Ultra plan subscribers.';
        const serverCarbon = {
            label: 'Gemini 4 Carbon', modelOrAlias: { choice: { case: 'model', value: 1670 } },
            modelId: 'gemini-4-carbon-disabled', disabled: true, tagTitle: 'Unavailable', tagDescription: carbonDescription,
            supportedMimeTypes: {}, contextWindowOptions: [],
        };
        const carbon = api.Lqa(serverCarbon);
        assert.equal(carbon.value, 1670);
        assert.equal(carbon.modelId, serverCarbon.modelId);
        const badge = option => api.G5({ option }).children[0].children[0].children[0];
        assert.equal(badge(carbon), patched ? '不可用' : 'Unavailable');
        assert.equal(tooltip(carbon), patched ? 'Gemini 4 Carbon 目前向 Ultra 套餐订阅用户开放。' : carbonDescription);
        assert.equal(carbon.tagTitle, 'Unavailable');
        assert.equal(carbon.tagDescription, carbonDescription);
        for (const extra of [
            { value: 1669 }, { modelId: 'vendor-carbon-disabled' }, { disabled: false },
            { tagTitle: 'Restricted' }, { tagDescription: carbonDescription + ' Preview' }, { isCustom: true },
        ]) {
            const other = { ...carbon, ...extra };
            assert.equal(badge(other), other.tagTitle);
            assert.equal(tooltip(other), other.tagDescription);
        }
        return { trigger, display: rows[0].children[0].children[0], status: api.G5({ option: unavailable }).children[0] };
    }
    const original = run(source, false), patched = run(localized, true);
    assert.equal(patched.trigger.props['data-model-label'], original.trigger.props['data-model-label']);
    assert.equal(patched.trigger.props['aria-label'], '选择模型，当前：编排器 Gemini 4 Neon 极高');
    assert.equal(patched.display, 'GPT-OSS 120B（中）');
    assert.equal(patched.status, '不可用');
});

test('new conversation labels preserve navigation and the composer passes through custom placeholder text', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample), source = bytes.toString('utf8');
    const localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const button = fragment(localized, 'E.createElement(r6,{icon:E.createElement(tx,{name:"add"}),variant:g?', ',B&&E.createElement(r6,');
    const calls = [];
    const scope = {
        E: { createElement: (tag, props) => ({ tag, props }) }, r6: 'nav', tx: 'icon',
        g: false, S: () => 'shortcut', H: 'shortcut', A: value => value, y: '/actual/new-conversation-route',
        v: () => calls.push('activate'), O: true, w: () => calls.push('close-sidebar'), k: true, F: { keybindings: 'key' },
    };
    const display = vm.runInNewContext(button, scope).props;
    assert.equal(display.text, '新建会话');
    assert.equal(display.tooltipText, '新建会话');
    assert.equal(display.href, '/actual/new-conversation-route');
    assert.equal(display.tooltipKeybinding, 'key');
    display.onActivate();
    assert.deepEqual(calls, ['activate', 'close-sidebar']);
    assert.equal(vm.runInNewContext(button, { ...scope, g: true }).props.tooltipText, undefined);

    const placeholder = vm.runInNewContext(fragment(localized, 'function lgd(', 'function mgd(') + ';lgd');
    assert.equal(placeholder({ supportsWorkflows: true }), '随时提问，使用 @ 提及，使用 / 执行操作');
    assert.equal(placeholder({ supportsWorkflows: false }), '随时提问，使用 @ 提及');
    assert.equal(placeholder({ activeAgentScript: { inputPlaceholder: 'Custom provider input / example' } }), 'Custom provider input / example');

    const untitled = fragment(localized, 'function q5(a,', 'var U3c=');
    let storedTitle;
    const title = vm.runInNewContext(untitled + ';q5', { rl: select => select({}), WD: () => storedTitle });
    assert.equal(title('existing-conversation', '未命名会话'), '未命名会话');
    for (const value of ['New Conversation', 'Untitled Conversation', 'User supplied title']) {
        storedTitle = value;
        assert.equal(title('existing-conversation', '未命名会话'), value);
    }
});

test('Input Box uses its upstream registry key and translates only the visible heading', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample), localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const registry = localized.match(/\{title:"Input Box",settings:\["queuedMessageDeliveryStrategy","sendMessageShortcut","enterToSendOnMobile"\]\}/)?.[0];
    assert.ok(registry, 'use the actual registry declaration');
    const sections = [vm.runInNewContext('(' + registry + ')')];
    const render = vm.runInNewContext([
        fragment(localized, 'const BOb=new Map(', 'var cV='),
        fragment(localized, 'function BTb(', 'function PV('),
        ';BTb',
    ].join('\n'), {
        zOb: [], vOb: () => new Map([['General', { sections }]]), $U: () => () => true,
        E: { createElement: (tag, props, ...children) => ({ tag, props, children }) }, eV: 'section', cV: 'list', PV: 'setting',
    });
    const content = render({ screen: 'General', sectionTitle: 'Input Box' });
    assert.equal(content.props.title, '输入框');
    assert.deepEqual(Array.from(content.children[0].children[0], item => item.props.settingKey), Array.from(sections[0].settings));
    assert.equal(render({ screen: 'General', sectionTitle: '输入框' }), null);
});

test('project chooser labels use the active mode and preserve workspace names and status details', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample), localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const choose = fragment(localized, 'var Wa=B?', ',gb=na==="none"');
    const label = fragment(localized, '"data-testid":"project-selector-trigger",', ',className:jj("py-1 text-base');
    const scope = { Na: 'same-tooltip-id', hb: { project: { name: 'West Lab / 客户自定义' } }, m: undefined };
    function description(B, na, nb) {
        return vm.runInNewContext(choose + ';({' + label + '})', { ...scope, B, na, nb });
    }
    const project = description(false, 'standalone');
    assert.equal(project['aria-label'], '选择项目，当前：无项目');
    assert.equal(project['data-tooltip-id'], 'same-tooltip-id');
    assert.equal(description(true, 'project', { tooltip: 'Remote Alpha / raw status' })['aria-label'],
        '选择工作区，当前：West Lab / 客户自定义（Remote Alpha / raw status）');

    const tooltip = fragment(localized, 'E.createElement(fJ,{id:Na,place:"top"},Mb?', ')};function G$c(');
    const renderTooltip = scope => vm.runInNewContext(tooltip, scope);
    const render = {
        E: { createElement: (name, props, ...children) => ({ name, props, children }) }, fJ: 'tooltip',
        Na: 'same-tooltip-id', Mb: false, na: 'project', Sa: 'Ctrl+Shift+P', d$c: value => value, ha: 'Git',
        nb: { tooltip: 'Provider raw status' }, Wa: '选择工作区',
    };
    const rendered = renderTooltip(render).children[0].children;
    assert.deepEqual(Array.from(rendered, element => element.children[0]), ['选择工作区', 'Ctrl+Shift+P', 'Provider raw status']);
    assert.deepEqual(Array.from(renderTooltip({ ...render, na: 'magicWorkspace' }).children[0].children, element =>
        typeof element === 'string' ? element : element.children[0]), ['Git', '可在通用设置的高级选项中切换版本控制系统。']);
});

test('FastPick translates rendered search scopes and keeps all four query routes, results and actions intact', async t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample);
    const localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const snippets = [
        fragment(localized, 'var S_={Commands:', 'function pic('),
        fragment(localized, 'const hjc=({placeholder:', 'var ijc='),
        fragment(localized, 'var gjc=({emptyMessage:', 'const hjc='),
        fragment(localized, 'var djc=({item:', 'const cjc='),
        fragment(localized, 'var gyc=(a,b,c)', 'function hyc('),
        fragment(localized, 'var uic=class', ';var vic=') + ';',
        fragment(localized, 'function wAc(', 'function xAc('),
        fragment(localized, 'const NAc=[', 'var QAc='),
        fragment(localized, 'const AAc=({isSearchPopulated:', 'function HAc('),
        fragment(localized, 'function HAc(', ';var N1=') + ';',
        fragment(localized, 'const PAc=({query:', 'var RAc='),
        'function makeCategories(f) {' + fragment(localized, 'var N=(0,E.useMemo)(()=>[{id:"default_group"', ',O=(0,E.useCallback)') + ';return N}',
        fragment(localized, 'function $ic(', 'const ajc='),
        fragment(localized, 'function kjc(', 'const Z_='),
    ];
    const actions = [];
    const history = { title: 'Commands', workspaces: [] };
    const command = { id: 'command-id', label: 'Actual command title', onSelect: () => actions.push('command-id') };
    const file = { id: 'file:///tmp/Files', label: 'Files', description: 'raw/path', icon: null };
    const project = { id: 'project-id', label: 'Projects' };
    const groupNames = {
        Commands: ['命令', '搜索命令…', 'commands:'],
        Files: ['文件', '在项目中搜索文件…', 'files:'],
        Conversations: ['会话', '搜索会话…', 'conversations:'],
        Projects: ['项目', '搜索项目…', 'projects:'],
    };
    let files = [], codeSearch = false;
    const value = argument => argument;
    const api = vm.runInNewContext(snippets.join('\n')
        + ';({ S_, hjc, gjc, djc, uic, wAc, OAc, AAc, BAc, GAc, PAc, makeCategories, $ic, Y_, _agZhFastPickText })', {
        E: {
            createElement: (tag, props, ...children) => ({ tag, props, children }),
            useMemo: fn => fn(), useRef: current => ({ current }), useEffect: () => {},
            useCallback: value, useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
        },
        performance, e: value, wQ: () => false, LJ: () => ({ overflow: {}, onScroll() {} }),
        Tj: () => ({ get: key => key === 'codeSearchFeature' ? {} : { enabled: codeSearch && key === 'codeSearchPalette' } }),
        W_: () => ({ state: { currentInput: '', renderedGroups: [] }, events: { select: (...args) => actions.push(args) } }),
        lyc: (prefix, query) => {
            actions.push([Array.from(prefix), query]);
            return { sections: prefix.includes('files:') ? files : [{ title: 'Commands', items: [command] }], isLoading: false };
        },
        myc: value, sic: class {},
        H_: () => true, MAc: () => ({ items: [{ id: 'projects', items: [{ item: project }] }],
            handleSelectAndClose: id => actions.push(id) }),
        CU: () => () => {}, xAc: () => [], jyc: () => ({ results: [], isLoading: false }), qic: new Set(),
        pAc: () => entry => actions.push(entry.cascadeId), oAc: () => false, ZR: () => undefined,
        syc: () => ({ summaries: { summaries: { 'history-id': history } } }),
        Xj: () => ['last_updated', () => {}], ymc: value, Dmc: value, zAc: () => ({ archivedAtOpen: new Map() }), rl: () => undefined,
        sAc: (_enabled, query) => { actions.push(['conversations', query]); return { searchResultsFromLS: [] }; },
        vAc: (_summaries, ids) => ids, SD: record => record.title, uAc: () => true, pyc: () => '',
        nAc: () => undefined, qL: () => ({ logEvent() {} }), Yl: () => true, oyc: {},
        Lg: {}, kAc: 'chat', rAc: 'subtitle', jAc: 'history controls',
        HV: 'scope menu', IV: 'scope trigger', hJ: 'button', tx: 'icon', JV: 'options', KV: 'option', KPb: 'input wrapper',
        pQb: 'input', X_: 'palette', NPb: 'result', KJ: 'highlighted text', jj: (...values) => values.join(' '),
        qQb: 'result list', iQb: 'empty', LE: 'spinner', kW: 'sort menu', lW: 'sort trigger',
        mW: 'sort options', sW: 'option group', tW: 'option title', pW: 'radio group', qW: 'radio', rW: 'divider', oW: 'switch',
        q: prefix => actions.push(prefix), B: 'conversation key', A: 'file key', C: 'project key', D: 'code key', z: 'command key', f: false,
    });

    const shownText = row => api.djc({ item: row }).children[0].children[1].children[0].children[0].children[0].children[0].props.text;
    const recentFiles = await new api.uic({ getConversationItems: () => [file], openUri: id => actions.push(id) }).getSections('files:');
    files = [...recentFiles, { title: 'Recent Files', items: [{ ...file, onSelect() {} }] }];
    const selectResult = { Commands: command.id, Files: file.id, Conversations: 'history-id', Projects: project.id };
    for (const [name, [label, placeholder, prefix]] of Object.entries(groupNames)) {
        const category = api.S_[name], route = api.OAc(name);
        assert.equal(category.title, name);
        assert.equal(category.prefix[0], prefix);
        assert.equal(route.prefix, category);
        const props = route.Component({
            setActivePrefix: value => actions.push(value), query: 'a raw Query', setQuery: value => actions.push(value), handleClose() {},
        }).props;
        assert.equal(props.inputBoxProps.prefix, category);
        assert.equal(props.initialInput, 'a raw Query');
        assert.equal(props.inputBoxProps.placeholder, placeholder);
        const widget = api.hjc(props.inputBoxProps);
        const menu = widget.children[0];
        assert.equal(menu.props.value, name);
        assert.equal(menu.children[0].children[0].children[0].children[0], label);
        assert.deepEqual(Array.from(menu.children[1].children[0], option => [
            option.props.value, option.props['data-testid'], option.children[0],
        ]), Object.entries(groupNames).map(([key, [text]]) => [key, 'fastpick-prefix-option-' + key, text]));
        menu.props.onValueChange(name);
        assert.equal(actions.at(-1), category);
        props.onInputChange(prefix.toUpperCase() + '  Same Query  ');
        assert.equal(actions.at(-1), 'Same Query');
        props.onInputChange('projects: unchanged');
        assert.equal(actions.at(-1), name === 'Projects' ? 'unchanged' : api.S_.Projects);
        props.selectOrClose({ id: selectResult[name] });
        assert.equal(actions.at(-1), selectResult[name]);
        if (name === 'Files') {
            assert.equal(props.items[0].barrier.label, '最近文件');
            assert.equal(props.items[1].barrier.label, 'Recent Files');
            assert.equal(props.items[0].id, recentFiles[0].title);
        }
        if (name === 'Conversations') assert.equal(shownText(props.items[0].items[0].item), history.title);
    }

    assert.equal(api.hjc({ prefix: api.S_.Files }).children[0].children[1].children[0].length, 4);
    codeSearch = true;
    const optional = api.hjc({ prefix: api.S_.Files }).children[0].children[1].children[0].at(-1);
    assert.equal(optional.props.value, 'Code Search');
    assert.equal(optional.children[0], '代码搜索');
    const categories = api.makeCategories(false), categoriesWithCode = api.makeCategories(true);
    const categoryPicker = (query, enabled = false, groups = categories) => api.PAc({
        query, categories: groups, showUnifiedSearch: enabled, onOpenCategory: scope => actions.push(scope),
        onClose() {}, openedAt: performance.now(),
    }).props;
    const matching = props => api.$ic(props.items[0].items.map(({ item }) => item), props.scorer, props.initialInput);
    for (const [name, [label]] of Object.entries({ ...groupNames, 'Code Search': ['代码搜索'] })) {
        const groups = name === 'Code Search' ? categoriesWithCode : categories;
        const english = categoryPicker(name.toLowerCase(), false, groups);
        const localizedName = categoryPicker(label, false, groups);
        const original = groups[0].items.find(({ item }) => item.id === name).item;
        assert.equal(english.scorer.score(english.initialInput, original).score, api.Y_.score(english.initialInput, original).score);
        const results = matching(localizedName);
        assert.deepEqual(Array.from(results, item => item.id), [name]);
        const [matched] = results;
        assert.equal(matched.label, name);
        assert.equal(shownText(matched), label);
        assert.equal(matched.score, api.Y_.score(label, { label }).score);
        localizedName.selectOrClose(matched);
        assert.equal(actions.at(-1), api.S_[name]);
    }
    for (const query of ['', 'o', 'Files', '不是类别', '代码搜索']) {
        const props = categoryPicker(query);
        const original = api.$ic(categories[0].items.map(({ item }) => item), api.Y_, query);
        assert.deepEqual(matching(props), original);
    }
    const providers = [file, { ...file, [api._agZhFastPickText]: '文件' }, { ...file, label: '文件' }];
    const scorer = categoryPicker('文件').scorer;
    for (const query of ['', 'Files', '文件']) {
        assert.deepEqual(api.$ic(providers, scorer, query), api.$ic(providers, api.Y_, query));
    }
    assert.equal(shownText(file), 'Files');
    api.djc({ item: file }).props.onClick({ ctrlKey: true });
    assert.deepEqual(actions.at(-1), [true, file.id]);
    const [untitled] = api.wAc({ summaries: { empty: { workspaces: [] } } }, undefined, undefined, ['empty'], false)[0].items;
    assert.equal(untitled.item.label, 'Untitled Conversation');
    assert.equal(shownText(untitled.item), '未命名会话');
    assert.equal(categoryPicker('').inputBoxProps.placeholder, '选择搜索类别…');
    const unifiedPicker = categoryPicker('needle', true);
    assert.equal(unifiedPicker.inputBoxProps.placeholder, '搜索会话、命令和代码…');
    assert.equal(unifiedPicker.scorer, api.Y_);
    assert.equal(api.gjc({}).children[0].children[0].children[0], '未找到结果。');
    assert.equal(api.gjc({ emptyMessage: 'Provider custom empty state' }).children[0].children[0].children[0], 'Provider custom empty state');
    const recent = api.BAc([], [{ item: history }], [{ item: command }]);
    assert.deepEqual(Array.from(recent, group => [group.id, group.barrier.label]), [['Recent Conversations', '最近会话'], ['Commands', '命令']]);
    const unified = api.GAc([['Conversations', [{ item: { label: history.title } }]]], 'Commands');
    assert.equal(unified[0].id, 'Conversations');
    assert.equal(unified[0].barrier.label, '会话');
    const sortFilter = api.AAc({ sortBy: 'last_updated', filterBy: ['unread'], inputRef: {}, setSortBy: value => actions.push(value),
        toggleFilter: value => actions.push(value) });
    assert.equal(sortFilter.children[0].children[0].props['aria-label'], '排序与筛选会话（已启用 1 项）');
    sortFilter.children[1].children[0].children[0].children[1].props.onValueChange('last_user_prompt');
    assert.equal(actions.at(-1), 'last_user_prompt');
    sortFilter.children[1].children[1].children[1].props.onCheckedChange();
    assert.equal(actions.at(-1), 'unread');
});
