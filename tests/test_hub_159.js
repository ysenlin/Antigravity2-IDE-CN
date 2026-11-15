'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { loadRuleSet } = require('../rules_loader');
const fixture = require('./fixtures/hub-159.json');

const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_159;
const { sourceSha256 } = fixture.provenance;
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const D = { createElement: (tag, props, ...children) => ({ tag, props, children }), Fragment: 'fragment' };

function localized(context) {
    const selected = rules.filter(([source]) => context.includes(source));
    assert.ok(selected.length, 'the official context exercises production rules');
    return compileHubSource(Buffer.from(context), selected, sha(context)).toString();
}

test('settings translates the rendered section without changing its original key or settings IDs', () => {
    const sections = [{ title: 'General', settings: ['workerMode', 'third.party-setting'] }];
    const { render, label } = vm.runInNewContext(localized(fixture.settingsMap) + '\n' +
        localized(fixture.settingsSection) + ';({ render: nNb, label: YS })', {
        D, BIb: [], aT: 'section', cU: 'setting', VS: () => () => true,
        WS: () => new Map([['Account', { sections }]]),
    });
    const value = render({ screen: 'Account', sectionTitle: 'General' });
    assert.equal(value.props.title, '通用');
    assert.deepEqual(Array.from(value.children[0].children[0], node => node.props.settingKey), sections[0].settings);
    assert.equal(render({ screen: 'Account', sectionTitle: '通用' }), null);
    assert.equal(label('Environments'), '环境');
    assert.equal(label('third-party settings name'), 'third-party settings name');
});

test('interface layout localizes the observed remote copy while retaining option IDs and callbacks', () => {
    const observed = Object.freeze({
        project4k: Object.freeze({ title: 'Knowledge Work', description: 'Simplified interface for research, writing, and everyday tasks.' }),
        default: Object.freeze({ title: 'Software Engineering', description: 'Full interface for coding, developer tools, and managing agents.' }),
    });
    function render(code, copy) {
        const actions = [];
        const scope = {
            D: { ...D, useId: () => 'layout' }, BSb: () => copy, Vk: () => 2, JQb: 'group', PQb: 'option', Mq: 'icon',
            aD: () => ({ isSettingDisabled: () => false, getEffectiveSettingValue: (_key, value) => value }),
            Sk: () => ({ setPrefValue: (...args) => actions.push(args) }),
            nC: () => ({ logEvent: (...args) => actions.push(args) }),
        };
        const group = vm.runInNewContext(code + ';CSb()', scope);
        assert.equal(group.props.value, 2);
        group.props.onValueChange(2);
        assert.equal(actions.length, 0);
        group.props.onValueChange(1);
        return { actions: JSON.stringify(actions), options: Array.from(group.children[0], option => ({
            id: option.props['data-testid'], value: option.props.value, label: option.props['aria-label'],
            title: option.children[1].children[0].children[0], description: option.children[2].children[0],
        })) };
    }
    const source = fixture.interfaceLayout, patched = localized(source);
    const before = render(source, observed), after = render(patched, observed);
    assert.equal(after.actions, before.actions);
    assert.deepEqual(after.options, [
        { id: 'mode-option-non-technical', value: 2, label: '知识工作', title: '知识工作', description: '适用于研究、写作和日常任务的简洁界面。' },
        { id: 'mode-option-developer', value: 1, label: '软件工程', title: '软件工程', description: '适用于编程、使用开发工具和管理智能体的完整界面。' },
    ]);
    const unknown = { project4k: { title: 'Knowledge Work preview', description: 'Remote research copy' },
        default: { title: 'Custom mode', description: 'An unrecognized option' } };
    assert.deepEqual(render(patched, unknown), render(source, unknown));
    const missing = { project4k: { title: undefined, description: null }, default: { title: null, description: undefined } };
    assert.deepEqual(render(patched, missing), render(source, missing));
});

test('model badge localizes known display notices and preserves unknown text, IDs and data', () => {
    const original = vm.runInNewContext(fixture.modelBadge + ';a3', { D, NC: () => 'id', Mq: 'icon', Oz: 'tooltip' });
    const render = vm.runInNewContext(localized(fixture.modelBadge) + ';a3', { D, NC: () => 'id', Mq: 'icon', Oz: 'tooltip' });
    const option = Object.freeze({ modelId: 'model/provider-notice', tagTitle: 'Notice', tagDescription: 'Third-party notice / Created' });
    const before = original({ option }), after = render({ option });
    assert.equal(before.children[0].children[0].children[0], 'Notice');
    assert.equal(after.children[0].children[0].children[0], '提示');
    assert.equal(after.children[1].children[0].children[0], option.tagDescription);
    assert.equal(render({ option: { tagTitle: 'unknown / provider' } }).children[0], 'unknown / provider');
    assert.equal(render({ option: { tagTitle: 'Notice' } }).children[0], '提示');
});

test('MCP manual authorization keeps the provider ID, raw code and request callback', () => {
    function run(source, initial) {
        const provider = 'third-party / Labs';
        let state = { [provider]: initial };
        const calls = [];
        const { children: [input, button] } = vm.runInNewContext(source, {
            D, x: provider, n: state, p: update => { state = update(state); },
            u: id => calls.push([id, state[id]]),
        });
        assert.equal(input.props.value, initial);
        input.props.onChange({ target: { value: ' raw / authorization-code ' } });
        input.props.onKeyDown({ key: 'Escape' });
        input.props.onKeyDown({ key: 'Enter' });
        button.props.onClick();
        assert.deepEqual(calls, [[provider, ' raw / authorization-code '], [provider, ' raw / authorization-code ']]);
        return { input, button };
    }
    const source = localized(fixture.mcpAuthCode);
    const { input, button } = run(source, 'shown raw code');
    assert.equal(input.props['aria-label'], 'third-party / Labs 的授权码');
    assert.equal(input.props.placeholder, '粘贴授权码');
    assert.equal(button.children[0], '提交');
    assert.equal(button.props.disabled, false);
    assert.equal(run(source, '  ').button.props.disabled, true);
    run(fixture.mcpAuthCode, 'shown raw code');
});

test('download detail rendering preserves the input protocol and exact URL, path and MIME values', () => {
    assert.ok(rules.every(([source]) => !fixture.downloadParser.includes(source)));
    const parse = vm.runInNewContext(fixture.downloadParser + ';x$c');
    const details = parse('File: Created.csv\nFrom: https://raw.invalid/Model?q=Created\nRedirected from: https://example.invalid/\nType: text/csv\nSave to: /tmp/Created.csv\nUnknown: ignore');
    const render = source => vm.runInNewContext(source, { D, aa: details });
    const before = render(fixture.downloadDetails), after = render(localized(fixture.downloadDetails));
    assert.deepEqual(Array.from(after, node => node.children[0].children[0]), ['文件', '来源', '重定向来源', '类型', '保存到']);
    assert.deepEqual(Array.from(after, node => node.props.key), Array.from(before, node => node.props.key));
    assert.deepEqual(Array.from(after, node => node.children[1].children[0]), Array.from(details, item => item.value));
});

test('1.5.9 tool card updates trusted prefixes and preserves third-party titles and raw recipients', () => {
    const state = { RUNNING: 1, DONE: 2, CANCELED: 3, INTERRUPTED: 4, ERROR: 5, WAITING: 6 };
    function run(translate) {
        const requests = [];
        const source = translate(fixture.toolTitleHelper) + '\n' + translate(fixture.toolCard) + ';erc';
        const render = vm.runInNewContext(source, {
            D: { ...D, useState: value => [value, () => {}], useCallback: fn => fn },
            J: { CortexStepStatus: state }, bY: status => status === state.RUNNING,
            Qn: ({ completedInteractions }) => completedInteractions?.[0]?.rejected === true,
            xj: () => ({ get: key => key === 'browserSubagentWebview' }),
            tnc: () => null, i_: () => [], m1: value => value, drc: () => undefined,
            Mua: () => undefined, v2: () => undefined, Aqc: args => { requests.push(args); return null; },
            d2: 'step', g2: 'title', Yqc: 'title-part', Mq: 'icon',
        });
        const title = args => render(args).props.title.children[0].props;
        const command = 'echo "Created / Never translate"';
        const finish = { case: 'text', value: '· Exited with code 01' };
        const args = { status: state.DONE, metadata: { toolCall: { name: 'run_command' } },
            step: { args: {}, result: { stepRenderInfo: { titlePrefix: 'Ran', titleParts: [{ part: { case: 'text', value: command } }, { part: finish }] } } } };
        const snapshot = JSON.stringify(args), done = title(args);
        const unknown = title({ ...args, toolNameOverride: 'third_party' });
        const recipient = 'Created / Pass this raw recipient';
        render({ status: state.DONE, metadata: { toolCall: { name: 'send_message' } },
            step: { result: { stepRenderInfo: { title: recipient, titlePrefix: 'Sent' } } } });
        assert.equal(requests.at(-1).rawTarget, recipient);
        assert.equal(requests.at(-1).enabled, true);
        assert.equal(JSON.stringify(args), snapshot);
        return { command, done, unknown };
    }
    const before = run(value => value), after = run(localized);
    assert.equal(before.done.prefix, 'Ran');
    assert.equal(after.done.prefix, '已运行');
    assert.equal(after.done.content, after.command + ' · 退出代码 01');
    assert.deepEqual({ ...after.unknown }, { ...before.unknown });
});

test('task summary translates product prefixes while retaining tool metadata and paths', () => {
    const sandbox = {
        Gf: value => value, hY: value => value.kind, fY: value => value.kind === 'edit',
        qg: () => false, gea: value => value, eY: value => value.files, rg: value => value,
        eea: value => value === '/tmp/setup.sh', v2: () => undefined, iY: () => false,
    };
    const render = code => vm.runInNewContext(code + ';({ step: hMc, summary: iMc, activity: gMc })', sandbox);
    const before = render(fixture.taskSummaries), after = render(localized(fixture.taskSummaries));
    assert.equal(after.step({ kind: 'terminal', metadata: { toolAction: 'Created / raw third-party action' } }), 'Created / raw third-party action');
    assert.equal(after.step({ kind: 'terminal', metadata: { toolSummary: 'make /tmp/Created.sh' } }), '正在运行 make /tmp/Created.sh');
    assert.equal(after.step({ kind: 'edit', files: ['/tmp/Created.sh'] }), '正在编辑 /tmp/Created.sh');
    assert.equal(after.activity({ kind: 'edit' }, { files: ['/tmp/setup.sh'] }), '正在保存初始化例程');
    const done = { steps: [{ kind: 'terminal' }], isRunning: false };
    assert.equal(before.summary(done), 'Ran command');
    assert.equal(after.summary(done), '已运行 1 个命令');
});

test('plugin cards read the current item and retain third-party descriptions', async t => {
    const official = Object.freeze({
        id: 'antigravity-plugins-official/plugin/data-agent-kit-plugin',
        marketplace: 'antigravity-plugins-official',
        name: 'data-agent-kit-plugin', displayName: 'Data Agent Kit',
        description: "This plugin provides a specialized suite of skills for data engineers and database practitioners working on Google Cloud. It acts as an expert assistant, allowing you to use natural language prompts in your preferred coding agent to architect complex data pipelines, transform data with dbt, write Spark and BigQuery SQL notebooks, and orchestrate end-to-end workflows across GCP's data ecosystem.",
    });
    const thirdParty = Object.freeze({ ...official, id: 'third-party/plugin/example', marketplace: 'third-party' });
    const changed = Object.freeze({ ...official, id: 'third-party/plugin/current', description: 'Provider description / Created' });
    const plugins = [official, thirdParty, changed], expected = plugins.map(plugin => plugin.description);
    const catalog = localized(fixture.catalogContext);
    const helper = catalog.slice(catalog.indexOf('const _agZhHubCatalogDescriptions='), catalog.indexOf('function y5('));
    const scope = {
        D: { ...D, useId: () => 'carousel', useEffect: () => {}, useState: value => [value, () => {}] },
        dm: () => false, PV: () => false, OV: value => value.id, ZV: () => undefined,
        f5c: value => value, X_: () => undefined, h5c: [], RV: () => false,
        YV: value => value.id, XW: () => undefined, y5: 'plugin', G5: 'actions',
    };
    function featured(code) {
        const render = vm.runInNewContext(code + ';return B};r5c', { ...scope });
        return Array.from(render({ items: plugins, processingIds: new Set() }), item => item.description);
    }
    function installed(code) {
        const render = vm.runInNewContext(code + ';b5c', { ...scope });
        const calls = [];
        const args = { plugins, pluginsRequiringSetup: new Set(), pluginsNeedingSignIn: new Set(), processingIds: new Set(),
            onToggle: (...values) => calls.push(values), onUninstall: value => calls.push([value]) };
        const cards = render(args).children[0].children[0];
        assert.deepEqual(Array.from(cards, card => card.props.params.pluginId), plugins.map(plugin => plugin.id));
        cards[1].props.action.props.onToggle(true);
        cards[1].props.action.props.onUninstall();
        assert.deepEqual(calls, [[thirdParty, true], [thirdParty]]);
        return Array.from(cards, card => card.props.description);
    }
    await t.test('featured cards', () => {
        assert.deepEqual(featured(fixture.featuredCards), expected);
        const actual = featured(helper + localized(fixture.featuredCards));
        assert.match(actual[0], /^此插件为在 Google Cloud 上工作的数据工程师/);
        assert.deepEqual(actual.slice(1), expected.slice(1));
    });
    await t.test('installed cards', () => {
        assert.deepEqual(installed(fixture.installedCards), expected);
        const actual = installed(helper + localized(fixture.installedCards));
        assert.match(actual[0], /^此插件为在 Google Cloud 上工作的数据工程师/);
        assert.deepEqual(actual.slice(1), expected.slice(1));
    });
});

test('official Google Workspace shelf translates its exact description and retains third-party shelves', () => {
    const description = 'Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.';
    const shelf = Object.freeze({ id: 'google-workspace', displayName: 'Google Workspace', description });
    const code = localized(fixture.marketplaceLabels);
    const helpers = code.slice(code.indexOf('const _agZhHubMarketLabels='), code.indexOf('function nPc('));
    const render = Da => vm.runInNewContext(helpers + ';D' + localized(fixture.marketplaceShelfHeader) + ')', { D, Da });
    const readDescription = rendered => rendered.children[0].children[1]?.children?.[0];
    const official = render(shelf);
    assert.equal(official.props.key, shelf.id);
    assert.equal(official.props['aria-label'], shelf.displayName);
    assert.equal(readDescription(official), '连接 Google Workspace 中的文档、表格、幻灯片、云端硬盘、日历和 Gmail。');
    for (const input of [{ ...shelf, id: 'third-party-workspace' }, { ...shelf, displayName: 'Custom workspace' },
        { ...shelf, description: description + ' Additional detail.' }]) {
        assert.equal(readDescription(render(input)), input.description);
    }
    assert.equal(render({ ...shelf, description: undefined }).children[0].children[1], undefined);
});

test('/help keeps the built-in defaults, command ID and routes for typed and selected commands', async () => {
    const context = fixture.helpDispatcher;
    const model = { modelId: 'model/test-preserved' };
    const text = value => ({ chunk: { case: 'text', value } });
    const scopeItem = { case: 'slashCommand', value: { info: { name: 'help', type: 1, icon: 'help' }, argumentValues: {} } };
    const command = { chunk: { case: 'item', value: { scopeItem } } };
    const render = code => vm.runInNewContext(code + ';tZc', {
        e: () => {}, sZc: () => 0, bc: (_type, value) => value, F: { SlashCommandType: { SYSTEM: 1 } },
    });
    const before = render(context), after = render(localized(context));
    for (const items of [[text('/help')], [text('/help troubleshoot my raw path')], [command], [command, text(' my raw path')]]) {
        const base = { items, media: [], enableHelpCommand: true, projectId: 'local-project',
            parentTrajectoryLength: 12, currentModelConfig: model };
        const existing = { ...base, conversationId: 'existing-conversation' };
        const [oldExisting, newExisting, oldNew, newNew] = await Promise.all([before(existing), after(existing), before(base), after(base)]);
        assert.equal(newExisting.mode, 'help');
        assert.equal(newExisting.type, 4);
        assert.equal(newExisting.cascadeId, 'existing-conversation');
        assert.equal(newExisting.modelConfig, model);
        assert.equal(newExisting.startStepIndex, 12);
        assert.equal(newNew.type, 0);
        assert.equal(newNew.projectId, 'local-project');
        assert.equal(newNew.items[0].chunk.value.scopeItem.value.info.name, 'help');
        if (items[0] === command) assert.equal(newNew.items[0], command);
        if (items.some(item => item.chunk.case === 'text' && item.chunk.value.includes('raw path'))) {
            assert.equal(newExisting.question, 'my raw path');
        } else {
            assert.match(newExisting.question, /^Help me self-troubleshoot an issue/);
            assert.match(newNew.items.at(-1).chunk.value, /^ Help me self-troubleshoot an issue/);
        }
        assert.equal(JSON.stringify(newExisting), JSON.stringify(oldExisting));
        assert.equal(JSON.stringify(newNew), JSON.stringify(oldNew));
    }
});

test('macOS permission row translates visible prompts and calls the original host with its permission ID', async () => {
    const code = localized(fixture.macPermissionRow);
    const render = vm.runInNewContext(code + ';fnc', {
        D, Qz: 'button', Ru: () => assert.fail,
    });
    const seen = [];
    const host = { async openPermissionSettings(value) { assert.equal(this, host); seen.push(value); } };
    for (const [pane, badge, label, prompt] of [
        ['accessibility', 'missing', '未授权', '打开辅助功能设置'],
        ['screenRecording', 'relaunch', '需要重新启动', '屏幕录制设置'],
    ]) {
        const row = render({ pane, badge, label: 'macOS', host });
        const status = row.children[0].children[1], button = row.children[1];
        assert.equal(status.props['data-state'], badge);
        assert.equal(status.children[0], label);
        assert.equal(button.props['aria-label'], prompt);
        assert.match(button.children[0], /打开|设置/);
        button.props.onClick();
    }
    assert.deepEqual(seen, ['accessibility', 'screenRecording']);
});

test('notification region translates only its accessible name and retains historical cache admission', () => {
    const source = 'role:"region","aria-live":"polite","aria-atomic":!1,"aria-relevant":"additions text","aria-label":"Notifications"';
    const value = vm.runInNewContext('({' + localized(source) + '})');
    assert.equal(value['aria-label'], '通知');
    assert.equal(value.role, 'region');
    assert.equal(value['aria-live'], 'polite');
    assert.equal(value['aria-atomic'], false);
    assert.equal(value['aria-relevant'], 'additions text');
    const profiles = require('../managed_agy_profiles').FRONTEND_PROFILES;
    assert.ok(profiles.some(p => p.rulesSha256 === '28ea825fe8d931b21af3e6b8cf61c4d8a3dd614cb9eee17121bd30f1bef9c252'
        && p.cacheSha256 === '2fb6dddb9d83ff0ef3d789baa112155f80192f62aa6380b5a7bb7be7635931e5'));
});

test('clean 1.5.9 sample consumes every production rule and compiles to the pinned cache', t => {
    const sample = process.env.ANTIGRAVITY_HUB_159_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.9 HTTP frontend path required');
    const bytes = fs.readFileSync(sample), source = bytes.toString();
    const rulesSha256 = '3e772758bfb82f6f9e262c120fe94664b69cd8a2159c50519b0fc9800c03d6fb';
    const cacheSha256 = 'eb8349a8b6f329b870c4280b263d4bffe47f78e35c7f126ffabc89b4828c9387';
    assert.equal(sha(bytes), sourceSha256);
    assert.equal(sha(JSON.stringify(rules)), rulesSha256);
    for (const [name, context] of Object.entries(fixture)) {
        if (typeof context === 'string') assert.ok(source.includes(context), name + ' comes from the exact sample');
    }
    for (const [before] of rules) {
        const first = source.indexOf(before);
        assert.ok(first >= 0, 'missing exact source ' + before.slice(0, 70));
        assert.equal(source.indexOf(before, first + 1), -1);
    }
    const cache = compileHubSource(bytes, rules, sourceSha256);
    assert.equal(sha(cache), cacheSha256);
    assert.ok(cache.toString().includes(fixture.downloadParser));
    new vm.Script(cache.toString());
    assert.throws(() => compileHubSource(bytes.subarray(1), rules, sourceSha256), /source identity/);
    t.diagnostic(JSON.stringify({ rules: rules.length, sourceSha256, rulesSha256, cacheSha256, sourceBytes: bytes.length, cacheBytes: cache.length }));
});
