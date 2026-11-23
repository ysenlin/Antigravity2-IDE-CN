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
        && entry.rulesSha256 === '839663e76e3d392cbf60f65fdd86c9c063b64a0c05b3c96ee9f543cce9cd4905'
        && entry.cacheSha256 === 'ed5cd1d95d5c9ecae47da267c3e84a08f3580c41ec60cf8ec75bcfdbfe43d7d9'));
    assert.ok(revisions.some(entry => entry.sourceSha256 === sourceSha256
        && entry.rulesSha256 === '439005d6ef78047149cea9bf58a3876bf58b65f36c1a9be09dbbd5dd915ac3eb'
        && entry.cacheSha256 === '1f43f957c63a1b4088f573bba769cd05396a6a8f480d40ae3735de14128bd2af'));
    assert.ok(revisions.some(entry => entry.sourceSha256 === sourceSha256
        && entry.rulesSha256 === '8f16ef7db90d7d0fa968e97e86ac202600fe6cf44e391f653e19a4be4b1a3250'
        && entry.cacheSha256 === 'e6cace0d83546764f8e79a491950849d190f8f66462802e09c8e369244a1d059'));
    assert.ok(revisions.some(entry => entry.sourceSha256 === sourceSha256
        && entry.rulesSha256 === '08c7f94c793d2cc4a0d1e8c4c557b7e31f27f0856796c2e578ad4fea38a4ba02'
        && entry.cacheSha256 === 'f10c153fcee92f895f4d54ebf6a67b1df2cbaef09254dead34d87e96ef3bbc26'));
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
    const historicalSample = process.env.ANTIGRAVITY_MANAGED_AGY_1514_SOURCE;
    const sample = historicalSample || process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE;
    if (!sample) return t.skip('explicit official agy 1.5.14 raw binary required');
    const raw = fs.readFileSync(sample);
    if (!historicalSample && sha(extractMainJS(raw)) !== sourceSha256) {
        return t.skip('current raw is a different Hub version; set ANTIGRAVITY_MANAGED_AGY_1514_SOURCE');
    }
    const original = title.inspectTitlePromptBytes(raw);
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

test('reported question cards, sidebar controls, and auxiliary tab search render localized fixed labels', async t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const localized = compileHubSource(fs.readFileSync(sample), rules, sourceSha256).toString('utf8');
    const value = argument => argument;
    const no = () => false;
    const empty = () => [];
    const actions = [];
    const markdown = 'markdown';
    let query = '', browser = false, pinned = false, project = false, sideTitle = '', hasSteps = true;
    const sideScope = { kind: 'cascadeId', cascadeId: 'raw-main' };
    const sideEffect = (...args) => actions.push(args);

    function nodes(tree) {
        if (Array.isArray(tree)) return tree.flatMap(nodes);
        return tree && typeof tree === 'object' ? [tree, ...nodes(tree.children)] : [];
    }
    const byId = (tree, id) => nodes(tree).find(node => node.props?.['data-testid'] === id);
    const strings = tree => Array.isArray(tree) ? tree.flatMap(strings).join('')
        : tree && typeof tree === 'object' ? strings(tree.children)
            : typeof tree === 'string' || typeof tree === 'number' ? String(tree) : '';
    const renderQuestion = 'const renderQuestion = ({' + fragment(localized, 'askQuestion:{isRendered:n1()', '};class U7c') + '}).askQuestion.renderer;';
    const actionResults = 'function actionResults(d,f,query){var W=[],da=query.toLowerCase();'
        + fragment(localized, 'd.filter(ja=>!ja.disabledReason?.(f)', 'var aa=O.filter') + 'return W}';
    const openTabResults = 'function openTabResults(O,query,ha){var W=[],P={},S,w,y,da=query.toLowerCase();var '
        + fragment(localized, 'fa=(ja,original)=>', ';d.filter') + ';'
        + fragment(localized, 'var aa=O.filter(ja=>!mq(', 'var ba=!1') + 'return W}';
    const sideQuestionRegistry = 'const z6={sideQuestionView:{'
        + fragment(localized, 'accessibilityLabel:"分支提问",getTabTitle:', ',backgroundTaskView:{Content:')
        + ',customView:{accessibilityLabel:"Provider",getTabTitle:()=>"Side Question",getTabIcon:()=>"tab"}};';
    let providerGroup = false;
    const js = [
        fragment(localized, 'var P5c=({entry:a})', 'var S5c='), renderQuestion,
        fragment(localized, 'function Yqd({groupBy:a', 'function Zqd('),
        fragment(localized, 'const B5=a=>', 'function T8c('),
        fragment(localized, 'function U8c(a,{onRenameClick:', 'const V8c='),
        fragment(localized, 'var Wud=[', ';const Yud=') + ';', actionResults, openTabResults, sideQuestionRegistry,
        'function hvd({cards,cardDeps,trimmedQuery}){return {results:[...actionResults(cards,cardDeps,trimmedQuery),...customGroups()]}}',
        fragment(localized, 'function lvd({panelScope:a})', 'const mvd='),
        fragment(localized, 'function nvd(a,b,c)', 'function ovd('),
        fragment(localized, 'const rvd={all:', 'function tvd('),
        fragment(localized, 'const Rud=({panelScope:', 'var Tud='),
        fragment(localized, 'var aud=({panelScope:', 'function bud('),
        '({ renderQuestion, P5c, Yqd, U8c, C5, lvd, aud, z6, Rud, svd, nvd, openTabResults })',
    ];
    const api = vm.runInNewContext(js.join('\n'), {
        E: {
            createElement: (tag, props, ...children) => ({ tag, props, children }),
            useMemo: fn => fn(), useCallback: value, useRef: current => ({ current }), useEffect() {},
            useState: initial => [initial === '' ? query : initial, value], useContext: () => true, Fragment: 'fragment',
        },
        J: { CortexStepStatus: { WAITING: 'waiting', DONE: 'done', ERROR: 'error' } }, n1: no,
        xK: () => ({ renderers: { markdown } }), q4: 'summary', n4: 'tool card', tx: 'icon',
        Tj: () => ({ get: key => key === 'customSidePanels' ? new Map([
            ['provider', { plusMenuEntry: { label: 'Side Question', icon: 'tab', serializedInputs: '{"raw":true}' } }],
        ]) : undefined }),
        cnc: () => [false, value], G0: () => project, W0: () => true, Wqd: () => ({ isAvailable: false }), Xqd: () => ({}), Uxc: empty,
        Tqd: {}, Uqd: {}, kW: 'menu', lW: 'trigger', hJ: 'button', mW: 'content', uW: 'submenu', vW: 'submenu item',
        Vqd: 'indicator', pW: 'radio group', qW: 'radio', rW: 'separator', oW: 'toggle', Rqd: 'settings',
        nW: 'menu item', dgb: value, $mc: 'scope', R8c: empty, F8c: empty, Q8c: empty, H8c: no, P8c: no, C8c: () => true,
        pS: () => pinned, YAb: () => 'raw-workspace', Zmc: () => [[]], anc: () => sideEffect, RX: () => ({ capitalized: 'Workspace' }),
        jQ: value, Pj: { 'conversationView.pinConversation': 'official-pin', 'conversationView.unpinConversation': 'official-unpin' },
        J8c: () => ({}), qS: no, Vz: 'terminal', ZR: no, mQ: no, CU: () => sideEffect, qL: () => ({ logEvent: sideEffect }),
        hM() {}, oT: no, nkd: no, oq: () => true,
        Old: () => ({ allSections: [], visibleSections: [] }), kvd: value, TJ: no, sl: () => Number(hasSteps), oea: {},
        N_: () => ({ isBrowserPaneAvailable: browser }), t5c: () => ({ extensionViews: [], mcpAppTools: [] }),
        customGroups: () => providerGroup ? [{ key: 'provider-group', group: 'Actions', label: 'Provider result' }] : [],
        jj: (...values) => values.join(' '), $X: 'icon button', I3: 'key handler', Qld: 'sections', OJ: 'scroll area', fJ: 'tooltip',
        I1: () => sideEffect, Vtd: () => ({ forkCascadeId: 'raw-child', ownerCascadeId: 'raw-main' }),
        rl: fn => fn({}), fE: () => sideTitle, QX: editValue => ({ editValue }), OX: 'title editor',
        gE: no, mq: no, KZb: () => undefined, gvd: value, iX: no, Rp: no, Slc: () => undefined, MI: 'context menu',
        ql: no, sL: no, zya: no, pl: no, Wj: no, tMc: no, ML: no, Nq: no, Hud: 'header title',
    });

    await t.test('question count keeps waiting, replayed and completed data', () => {
        const questions = Array.from({ length: 3 }, (_, index) => ({
            question: 'Case ' + (index + 1),
            options: [{ id: 'raw-option', text: 'Raw choice' }], selectedOptionIds: [], writeInResponse: '',
        }));
        for (const count of [1, 3]) {
            const step = { questions: questions.slice(0, count) };
            const actual = status => api.renderQuestion({ step, status, completedInteractions: [] });
            assert.equal(actual('waiting').props.title.props.prefix, '正在提出');
            assert.equal(actual('waiting').props.title.props.content, `${count} 个问题`);
            assert.equal(actual('waiting').props.supplementaryView, null);
            assert.equal(actual('error').props.title.props.content, `${count} 个问题`);
            assert.equal(actual('error').props.title.props.prefix, '已提出');
            const done = actual('done');
            assert.equal(strings(done.children[0]), `${count} 个问题`);
            assert.equal(done.children[1].children[0][0].props.entry, questions[0]);
        }
        assert.equal(api.renderQuestion({ step: { questions: [] }, status: 'waiting', completedInteractions: [] }), null);
    });

    await t.test('side filter and pin selections use their original IDs and callbacks', () => {
        const displayed = api.Yqd({ groupBy: 'none', filterBy: ['scheduled'], toggleFilter: sideEffect, customFilters: [] });
        const automation = byId(displayed, 'filter-option-scheduled');
        assert.equal(strings(automation), '自动化任务');
        const toggle = nodes(displayed).find(node => node.children.includes(automation));
        assert.equal(toggle.props.checked, true);
        toggle.props.onCheckedChange();
        assert.deepEqual(actions.at(-1), ['scheduled']);
        for (const state of [false, true]) {
            pinned = state;
            for (const hasProject of [false, true]) {
                project = hasProject;
                const items = api.U8c('raw-conversation', { onPinClick: sideEffect, onDeleteClick: no });
                const item = items.find(entry => entry.id === 'pin');
                const menuRow = byId(api.C5({ items }), 'conversation-pin-menu-item');
                assert.equal(strings(menuRow), (state ? '取消固定' : '固定') + (hasProject ? '此会话' : '')
                    + (state ? 'official-unpin' : 'official-pin'));
                assert.equal(item.icon.props.name, state ? 'keep_off' : 'keep');
                assert.equal(menuRow.props.onClick, sideEffect);
            }
        }
    });

    await t.test('new-tab card, query and header separate official labels from provider and user titles', () => {
        const screen = () => api.lvd({ panelScope: sideScope });
        assert.equal(byId(screen(), 'new-tab-search-input').props.placeholder, '搜索标签页、文件等');
        const card = byId(screen(), 'new-tab-card-side-question');
        assert.equal(strings(card), '分支提问');
        assert.equal(strings(byId(screen(), 'new-tab-card-custom-provider')), 'Side Question');
        card.props.onClick();
        assert.equal(actions.at(-2)[0], 'aux_new_tab_side_question_click');
        assert.equal(actions.at(-1)[0].type, 'sideQuestionView');
        assert.equal(actions.at(-1)[2].panelScope, sideScope);
        for (const term of ['side question', '分支提问']) {
            query = term;
            const tree = screen();
            const input = byId(tree, 'new-tab-search-input');
            assert.equal(input.props.value, term);
            assert.equal(input.props['aria-label'], '搜索要打开的内容');
            const result = byId(tree, 'new-tab-result-action__side-question');
            assert.equal(strings(result), '分支提问');
            const provider = byId(tree, 'new-tab-result-action__custom-provider');
            assert.equal(provider ? strings(provider) : undefined, term === 'side question' ? 'Side Question' : undefined);
        }
        browser = true;
        assert.equal(byId(screen(), 'new-tab-search-input').props.placeholder, '搜索或输入网址');
        hasSteps = false;
        assert.equal(byId(screen(), 'new-tab-result-action__side-question'), undefined);
        query = '';
        assert.equal(byId(screen(), 'new-tab-card-side-question').props['aria-disabled'], 'true');
        sideTitle = 'Side Question';
        const header = api.aud({ panelScope: sideScope, tabId: 'raw-tab' });
        assert.equal(header.props.title, '分支提问：Side Question');
        assert.equal(strings(byId(header, 'side-question-tab-header-prefix')), '分支提问：');
        assert.equal(byId(header, 'side-question-tab-header-name').children[0].props.editValue, sideTitle);
    });

    await t.test('auxiliary tabs use localized fallbacks while queries, drag payloads and section IDs remain compatible', () => {
        const content = { type: 'sideQuestionView', sideQuestionView: { cascadeId: 'raw-child' } };
        const sideTab = { id: 'raw-tab', content };
        const providerTab = { id: 'provider-tab', content: { type: 'customView' } };
        assert.equal(api.z6.sideQuestionView.accessibilityLabel, '分支提问');
        assert.equal(api.z6.sideQuestionView.getTabTitle({ type: 'sideQuestionView', sideQuestionView: {} }), '新建分支提问');
        assert.equal(api.Rud({ panelScope: sideScope, content }).props['aria-label'], '分支提问标题栏');
        assert.equal(api.Rud({ panelScope: sideScope, content: providerTab.content }).props['aria-label'], 'Provider header');
        sideTitle = undefined;
        const stripTitle = () => nodes(api.svd({ tab: sideTab, panelScope: sideScope })).find(node => node.props?.['data-tab-id'] === sideTab.id).props.title;
        assert.equal(stripTitle(), '分支提问');
        const rawPayload = api.nvd(sideTab, {}, sideScope);
        assert.equal(rawPayload.conversationId, 'raw-child');
        assert.equal(rawPayload.title, 'Side Question');
        const tabs = [sideTab, providerTab];
        const search = (term, titles = new Map()) => Array.from(api.openTabResults(tabs, term, titles), row => [row.key, row.label]);
        assert.deepEqual(search('side question'), [['tab__raw-tab', '分支提问'], ['tab__provider-tab', 'Side Question']]);
        assert.deepEqual(search('分支提问'), [['tab__raw-tab', '分支提问']]);
        const rawTitles = new Map([[sideTab.id, 'Custom user title']]);
        assert.deepEqual(search('分支提问', rawTitles), []);
        assert.deepEqual(search('custom user title', rawTitles), [['tab__raw-tab', 'Custom user title']]);
        sideTitle = 'Side Question';
        assert.equal(stripTitle(), sideTitle);
        assert.equal(api.nvd(sideTab, {}, sideScope).title, sideTitle);
        hasSteps = true;
        query = '分支提问';
        providerGroup = true;
        const sections = nodes(api.lvd({ panelScope: sideScope })).filter(node => node.props?.['data-testid'] === 'new-tab-group-Actions');
        assert.deepEqual(sections.map(strings), ['操作', 'Actions']);
    });
});

test('plugin marketplace translates the More Plugins shelf and exact catalog descriptions while menu actions retain their data', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const bytes = fs.readFileSync(sample);
    const original = bytes.toString('utf8');
    const localized = compileHubSource(bytes, rules, sourceSha256).toString('utf8');
    const rows = [
        ['antigravity-plugins-official', 'looker', 'Looker',
            'Connect to your managed Looker MCP server to explore data, run saved Looks, build dashboards, and validate LookML.',
            '连接到您托管的 Looker MCP 服务器，探索数据、运行已保存的 Look、构建信息中心并验证 LookML。'],
        ['antigravity-plugins-partners', 'n8n-skills', 'n8n',
            'Build, test, and manage n8n workflows and Agents through your instance MCP server. Use official skills for node setup, credentials, and debugging.',
            '通过您的 n8n 实例的 MCP 服务器构建、测试和管理工作流及智能体。使用官方技能配置节点和凭据，并排查问题。'],
        ['antigravity-plugins-partners', 'descrybe-legal-engine', 'Descrybe Legal Engine',
            'Research U.S. case law, statutes, regulations, and court rules. Find authorities, check quotations against opinions, and see how later courts cite a case.',
            '研究美国判例法、成文法、法规及法院规则。查找法律依据，核对引文与裁判意见原文，并查看后续法院如何引用该案。'],
        ['antigravity-plugins-partners', 'midpage', 'Midpage Legal Research',
            'Research US case law, statutes, and regulations, plus live dockets from federal and state courts. A Midpage account is required.',
            '研究美国判例法、成文法和法规，并查询联邦及州法院的实时案卷。需要 Midpage 账号。'],
    ];
    const entries = rows.map(([marketplace, name, displayName, description]) => ({
        id: marketplace + '/plugin/' + name, marketplace, displayName, description, kind: { case: 'plugin' },
    }));
    entries.push({ ...entries[0], id: 'custom-catalog/plugin/looker', marketplace: 'custom-catalog' },
        { ...entries[0], description: entries[0].description + ' Updated.' });
    const shelf = { id: 'more', displayName: 'More Plugins', description: 'Explore other marketplace customizations',
        items: entries, nextPageToken: 'cursor', isLoadingMore: false };
    const originalShelf = JSON.stringify(shelf);
    const localizedTitle = '更多插件';
    const localizedDescription = '探索插件市场中的其他自定义项';
    const no = () => false;
    const nothing = () => {};
    const id = entry => entry.id;
    const E = {
        createElement: (tag, props, ...children) => ({ tag, props, children }),
        Fragment: 'fragment', useCallback: callback => callback, useEffect: nothing, useId: () => 'test-id',
        useState: value => [value, nothing],
    };
    function nodes(node) {
        if (Array.isArray(node)) return node.flatMap(nodes);
        return typeof node === 'object' && node !== null ? [node, ...nodes(node.children)] : [];
    }
    function renderMarket(source, patched, shelves, featuredCards = [], unmatched = []) {
        const selected = [];
        const helpers = patched ? fragment(source, 'const _agZhHubMarketLabels=', 'function r_c(')
            + '\n' + fragment(source, 'const _agZhHubCatalogDescriptions=', 'function T4({name:') : '';
        const api = vm.runInNewContext([
            helpers, fragment(source, 'const Cjd=', 'function Ejd('),
            fragment(source, 'function T4({name:', ';const $Yc='),
            fragment(source, 'function UYc(', 'function Q4('), '({Djd,T4,UYc})',
        ].join('\n'), {
            E, nL: () => ({ product: { isGoogleInternal: false } }), X5: () => '  ',
            $id: () => ({ shelves, catalogEntries: entries, featuredCards, rankedMarketplace: true,
                selectCategory: item => selected.push(item) }),
            R5: () => ({ installedPlugins: [], processingIds: new Set() }), Y4: () => ({}), Bjd: nothing,
            Tj: () => new Map(), V4: () => ({}), pX: () => ({}), hjd: nothing, fjd: () => ({ unmatched }),
            p_c: no, q_c: nothing, W4: () => ({ logShowMore: nothing }), OW: id, WW: id, PW: no,
            XW: nothing, zZc: no, y_: entry => ({ to: '/customizations/marketplaces/$marketplace/plugins/$pluginId',
                params: { pluginId: entry.id.split('/').at(-1) }, search: { id: entry.id, marketplace: entry.marketplace } }),
            Vhd: nothing, Ajd: 'featured', U4: 'flow', b6: 'show-more', hJ: 'button', LE: 'spinner',
            P4: no, N3: 'logo', NR: 'link', S4: 'highlight', WYc: 'new', ZYc: 'count', tx: 'icon', jj: () => '',
        });
        return { ...api, selected, tree: nodes(api.Djd({})) };
    }
    function assertHeader(market, title, description, key) {
        const section = market.tree.find(node => node.tag === 'section' && (key === undefined || node.props.key === key));
        assert.equal(section.props['aria-label'], title);
        assert.equal(nodes(section).find(node => node.tag === 'h2').children[0], title);
        assert.equal(nodes(section).find(node => node.tag === 'p').children[0], description);
    }
    const before = renderMarket(original, false, [shelf]);
    const after = renderMarket(localized, true, [shelf]);
    assertHeader(before, shelf.displayName, shelf.description);
    assertHeader(after, localizedTitle, localizedDescription);
    const originalCards = before.tree.filter(node => node.tag === before.T4);
    assert.deepEqual(originalCards.map(card => card.props.description), entries.map(entry => entry.description));
    const cards = after.tree.filter(node => node.tag === after.T4);
    assert.equal(cards.length, entries.length);
    cards.forEach((card, index) => {
        const entry = entries[index];
        const description = rows[index]?.[4] ?? entry.description;
        const cardNodes = nodes(after.T4(card.props));
        const highlights = cardNodes.filter(node => node.tag === 'highlight');
        assert.deepEqual(highlights.map(node => node.props.text), [entry.displayName, description]);
        assert.ok(highlights.every(node => node.props.query === '  '));
        const link = cardNodes.find(node => node.tag === 'link');
        assert.equal(link.props.search, card.props.search);
        assert.equal(link.props.search.id, entry.id);
        assert.equal(link.props.search.marketplace, entry.marketplace);
        for (const processing of [false, true]) {
            const action = card.props.action;
            const button = after.UYc({ ...action.props, processing });
            assert.equal(button.props['aria-label'], '安装 ' + entry.displayName);
            assert.equal(button.props.tooltip, processing ? '正在添加...' : '添加');
            assert.equal(button.props.disabled, processing);
            assert.equal(button.props.onClick, action.props.onInstall);
        }
    });
    const expand = after.tree.find(node => node.tag === 'show-more');
    assert.equal(expand.props.label, '在 更多插件 中查看更多');
    expand.props.onClick();
    assert.equal(after.selected[0].id, shelf.id);
    assert.equal(after.selected[0].label, shelf.displayName);
    assert.equal(JSON.stringify(shelf), originalShelf);

    const category = after.selected[0], sameTitle = { id: 'custom', label: category.label };
    const renamed = { id: category.id, label: 'Updated catalog label' };
    const categoryActions = [];
    const marketHelpers = fragment(localized, 'const _agZhHubMarketLabels=', 'function r_c(');
    const filters = vm.runInNewContext(marketHelpers + fragment(localized, 'function Jjd(', ';const Kjd=') + ';Jjd', {
        E, $id: () => ({ categories: [category, sameTitle, renamed] }), W4: () => ({
            logCategoryFilter: (...args) => categoryActions.push(args),
        }),
        kW: 'menu', lW: 'trigger', hJ: 'button', mW: 'content', sW: 'group', tW: 'label',
        oW: 'option', tx: 'icon', jj: () => '',
    });
    const options = nodes(filters({ category, onCategoryChange: value => categoryActions.push(value) }))
        .filter(node => node.tag === 'option');
    assert.deepEqual(options.map(node => node.children[0]), [localizedTitle, sameTitle.label, renamed.label]);
    options[0].props.onCheckedChange(true);
    assert.deepEqual(categoryActions[0], [category.id, true]);
    assert.equal(categoryActions[1], category);
    const chip = fragment(localized, 'chips:w&&q?', '}),{logTabToggle');
    for (const [q, expected] of [[category, localizedTitle], [sameTitle, sameTitle.label], [renamed, renamed.label]]) {
        const result = vm.runInNewContext(marketHelpers + ';({' + chip + '}).chips[0]', {
            w: true, q, v: value => categoryActions.push(value),
        });
        assert.equal(result.label, expected);
        result.onRemove();
        assert.equal(categoryActions.at(-1), null);
    }
    for (const other of [{ ...shelf, id: 'third-party' }, { ...shelf, description: shelf.description + ' Updated.' }]) {
        assertHeader(renderMarket(localized, true, [other]), other.displayName, other.description);
    }
    const synthetic = renderMarket(localized, true, [{ ...shelf, id: 'another-shelf' }], [], [{}]);
    assertHeader(synthetic, localizedTitle, localizedDescription, 'more');
    const featured = [{ id: 'featured', items: [entries[0]] }];
    assertHeader(renderMarket(localized, true, [], featured), localizedTitle, localizedDescription);

    const plugin = { name: 'custom-remove', displayName: 'Remove 用户插件', description: 'Raw custom description',
        path: '/test/Remove', disabled: false };
    for (const [source, expected] of [[original, 'Remove'], [localized, '移除']]) {
        const removed = [];
        const helpers = source === localized ? fragment(source, 'const _agZhHubCatalogDescriptions=', 'function T4({name:') : '';
        const { jjd, a5 } = vm.runInNewContext([
            helpers, fragment(source, 'function jjd(', 'function kjd('),
            fragment(source, 'function a5(', ';function c_c('), '({jjd,a5})',
        ].join('\n'), {
            E, RW: no, WW: entry => entry.path, i0b: nothing, yZc: value => value,
            kW: 'menu', lW: 'trigger', hJ: 'button', mW: 'content', nW: 'item', tx: 'icon',
            T4: 'card', b6: 'show-more', LE: 'spinner',
        });
        const card = nodes(jjd({ plugins: [plugin], pluginsRequiringSetup: new Set(), pluginsNeedingSignIn: new Set(),
            processingIds: new Set(), searchQuery: 'Remove', onUninstall: item => removed.push(item) }))
            .find(node => node.tag === 'card');
        assert.equal(card.props.name, plugin.displayName);
        assert.equal(card.props.description, plugin.description);
        const menu = a5(card.props.action.props);
        const remove = nodes(menu).find(node => node.tag === 'item');
        assert.equal(remove.children[0].children[1], expected);
        remove.props.onClick();
        assert.equal(removed[0], plugin);
        const override = a5({ ...card.props.action.props, uninstallLabel: '自定义显示', disabled: true });
        const overridden = nodes(override).find(node => node.tag === 'item');
        assert.equal(overridden.children[0].children[1], '自定义显示');
        assert.equal(overridden.props.disabled, true);
    }
});
