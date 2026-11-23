'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61';

function fragment(source, from, to) {
    const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start, from);
    return source.slice(start, end);
}

function renderers(source, localized, textTransitionsEnabled = false) {
    let cursor, state;
    function render(component, props, cells = []) {
        cursor = 0;
        state = cells;
        return component(props);
    }
    const E = {
        Fragment: 'fragment',
        createElement(tag, props, ...children) { return { tag, props: props || {}, children }; },
        useState(initial) {
            const index = cursor++, cells = state;
            if (!Object.hasOwn(cells, index)) cells[index] = typeof initial === 'function' ? initial() : initial;
            return [cells[index], value => { cells[index] = typeof value === 'function' ? value(cells[index]) : value; }];
        },
        useCallback: fn => fn,
        useEffect() {},
        useRef: current => ({ current }),
        useId: () => 'fixture-id',
    };
    const scope = {
        E, J: {}, jj: (...values) => values.filter(Boolean).join(' '), tx: 'icon', bY: 'shimmer',
        LJ: () => ({ overflow: {} }), GX: () => ({}), QZ: () => [], w4: () => false,
        Tj: () => new Map([['conversationView', { textTransitionsEnabled }]]), dSc: 'animated-text',
        Bo: ({ completedInteractions }) => completedInteractions?.some(value => value.rejected),
        BSc: () => null, z0: value => value, q7c: () => undefined, Hva: () => undefined, Q6c: () => null,
        KL: 'file', xK: () => ({ renderers: { markdown: 'markdown' } }),
        iY: value => value === 2, aY: value => value?.stepIndex ?? -1, S4b: () => 'text',
        oY: () => false, jY: item => item.status === 2, nY: item => item.kind, If: item => item.step.case,
        Kf: item => item, J4b: item => item.kind === 'edit', U4b: item => item.kind === 'other',
        I4b: item => item.files || [], Y4b: value => value,
        jg: value => decodeURIComponent(new URL(value).pathname), ig: path.posix,
        WK: value => ({ kind: value.endsWith('/artifact.md') ? 1 : 0 }),
        xg: item => item.step.value?.result?.stepRenderInfo, Ag: () => undefined,
        Date: { now: () => 2345000 }, HW() {},
    };
    const code = [
        source.match(/J\.CortexStepStatus=\{[^}]+\}/)?.[0],
        'const ' + fragment(source, 'zD=a=>{a=Math.max(1,', ';const N4a='),
        fragment(source, 'const eea=', 'function Ag(a)'),
        fragment(source, 'function Z4b(a,b){', 'function $4b('),
        fragment(source, 'function k5b(a){', 'function pY(a)'),
        fragment(source, 'var l4=({trigger:a,', 'var PRc='),
        fragment(source, 'var n4=({supplementaryView:a,', 'var WRc='),
        fragment(source, 'var p4=a=>', 'const fSc='),
        fragment(source, 'function gUc(a,b){', 'var lUc='),
        fragment(source, 'var qUc=({headerText:a,', 'function rUc('),
        fragment(source, 'function BUc(a){', 'function KUc('),
        fragment(source, 'function u4({toolAction:a,', 'const dTc='),
        fragment(source, 'function h7c(a,b=', localized ? 'function _agZhHubWorked(' : 'function j7c('),
        fragment(source, localized ? 'function _agZhHubWorked(' : 'function j7c(', 'function l7c('),
        fragment(source, 'function w5({renderInfo:a,', 'var s7c='),
    ].join(';\n');
    assert.ok(code.startsWith('J.CortexStepStatus='), 'official numeric status catalog required');
    const runtime = vm.runInNewContext(code + ';({ BUc, qUc, iUc, kUc, JUc, r7c, status:J.CortexStepStatus })', scope);
    return { ...runtime, render };
}

function props(node) {
    return { ...node.props, children: node.children.length === 1 ? node.children[0] : node.children };
}

function dom(node, runtime) {
    if (Array.isArray(node)) return node.map(item => dom(item, runtime));
    if (!node || typeof node !== 'object') return node;
    if (typeof node.tag === 'function') return dom(runtime.render(node.tag, props(node)), runtime);
    return { ...node, children: dom(node.children, runtime) };
}

function find(node, predicate) {
    if (Array.isArray(node)) return node.map(item => find(item, predicate)).find(Boolean);
    if (!node || typeof node !== 'object') return undefined;
    return predicate(node) ? node : find(node.children, predicate);
}

function text(node) {
    if (Array.isArray(node)) return node.map(text).filter(Boolean).join(' ');
    if (node && typeof node === 'object') return text(node.children);
    return node == null || node === false ? '' : String(node);
}

function step(kind, time, fields = {}) {
    return { kind, status: 3, step: { case: kind === 'other' ? 'viewFile' : 'generic', value: {} },
        metadata: { executionId: 'fixture-run', createdAt: { seconds: 5, nanos: 0 },
            completedAt: { seconds: 5 + time, nanos: 0 } }, ...fields };
}

test('official 1.5.14 tool cards localize labels before rendering and preserve all underlying payloads', async t => {
    const sample = process.env.ANTIGRAVITY_HUB_1514_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.14 HTTP frontend required');
    const raw = fs.readFileSync(sample);
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1514;
    const candidate = compileHubSource(raw, rules, sourceSha256).toString('utf8');
    new vm.Script(candidate, { filename: 'official-agy-1.5.14-tool-candidate.js' });
    const before = renderers(raw.toString('utf8'), false), after = renderers(candidate, true);

    await t.test('work header has Chinese accessible and visible text on expansion, collapse and replay', () => {
        for (const minutes of [39, 17]) {
            const payload = { sentinel: 'raw body' };
            const group = { steps: [step('terminal', minutes * 60)], effectiveShouldCollapse: true, content: payload };
            assert.equal(before.BUc(group).headerText, `Worked for ${minutes}m`);
            const model = after.BUc(group);
            assert.equal(model.content, payload);
            assert.equal(model.headerText, `已工作 ${minutes} 分钟`);
            const root = after.qUc({ ...model, children: 'third-party tool output' }), state = [];
            for (const expanded of [false, true, false]) {
                const rendered = dom(after.render(root.tag, props(root), state), after);
                const button = find(rendered, node => node.props['data-testid'] === 'worked-for-collapsible');
                assert.equal(button.props['aria-expanded'], expanded);
                assert.equal(button.props['aria-label'], model.headerText);
                assert.equal(text(button), model.headerText);
                assert.equal(text(rendered).includes('third-party tool output'), expanded);
                button.props.onClick({ currentTarget: {} });
            }
        }
        const steps = [step('terminal', 5)];
        const live = 'third-party live label Working / 17m';
        assert.equal(after.BUc({ steps, effectiveShouldCollapse: false, liveLabel: live }).headerText, live);
        assert.equal(text(after.render(after.kUc, { startedAtMs: 0 })), '39 分钟 5 秒');
        const updates = [step('other', 39 * 60), step('other', 40 * 60)].map((value, index) => ({
            ...value, step: { case: 'plannerResponse', value: { response: `raw update ${index}` } },
        }));
        const timeline = after.JUc(updates, false, null, false, null, 'fixture');
        assert.equal(timeline.body.content.groups[0].headerText, '已工作 39 分钟 · 1 条进展');
        assert.equal(timeline.body.content.groups[0].items[0].step, updates[0]);
    });

    await t.test('aggregate verbs and units preserve filenames, focus and third-party action labels', () => {
        const file = 'file:///fixture/Listed swarm models.ts';
        const other = step('other', 1, { files: [file], status: after.status.RUNNING });
        const mixed = [other, step('terminal', 2), step('terminal', 3), step('edit', 4, { files: ['file:///fixture/artifact.md'] })];
        const snapshot = JSON.stringify(mixed);
        assert.equal(after.iUc({ steps: mixed, isRunning: false, artifactsDir: 'fixture' }), '已探索 1 个文件，已运行 2 个命令，已编辑 1 个交付件');
        assert.equal(after.iUc({ steps: [other], isRunning: true }), '正在读取 Listed swarm models.ts');
        const focus = 'Listed swarm models / arbitrary focus';
        assert.equal(after.iUc({ steps: mixed, isRunning: true, focus }), focus);
        assert.equal(after.iUc({ steps: [], isRunning: true }), '正在工作');
        assert.equal(after.iUc({ steps: [], isRunning: false }), '已完成');
        const thirdParty = { ...other, metadata: { toolCall: { name: 'custom.mcp' }, toolAction: 'Listing swarm models' } };
        assert.equal(after.iUc({ steps: [thirdParty], isRunning: true }), 'Listing swarm models');
        assert.equal(JSON.stringify(mixed), snapshot);
    });

    await t.test('built-in swarm title changes only the verified display parts and survives disclosure toggles', () => {
        const output = 'Listed swarm models\nkeep English output and file:///fixture/Created.md:7-11';
        const titlePart = value => ({ part: { case: 'text', value } });
        const input = {
            status: after.status.DONE, metadata: { toolCall: { name: 'swarm' } },
            step: { args: { payload: 'echo "Listed swarm models"' }, result: { stepRenderInfo: {
                titlePrefix: 'Listed', titleParts: [titlePart('swarm models')], markdown: output,
            } } },
        };
        function renderTool(runtime, args, cells = []) {
            const rendered = dom(runtime.render(runtime.r7c, args, cells), runtime);
            const control = find(rendered, node => node.props.role === 'button');
            return { control, rendered, label: text(control), tooltip: find(control, node => typeof node.props.title === 'string').props.title };
        }
        assert.equal(renderTool(before, input).label, 'Listed swarm models');
        const snapshot = JSON.stringify(input), state = [];
        for (const expanded of [false, true, false]) {
            const { control, rendered, label, tooltip } = renderTool(after, input, state);
            assert.equal(label, '已列出 智能体群模型');
            assert.equal(tooltip, '智能体群模型');
            assert.equal(control.props['aria-expanded'], expanded);
            assert.equal(text(find(rendered, node => node.tag === 'markdown')), expanded ? output : '');
            control.props.onClick();
        }
        const withTitle = (titleParts, titlePrefix = 'Listed') => ({ ...input, step: { ...input.step, result: {
            stepRenderInfo: { ...input.step.result.stepRenderInfo, titleParts, titlePrefix },
        } } });
        assert.equal(renderTool(after, withTitle([titlePart('suggested swarm models')])).label, '已列出 推荐的智能体群模型');
        const unknown = withTitle([titlePart('swarm models'), titlePart('custom suffix')]);
        for (const unrecognized of [unknown, { ...input, status: after.status.RUNNING }, { ...input, error: {} },
            { ...input, completedInteractions: [{ rejected: true }] },
            { ...input, toolNameOverride: 'other' }, { ...input, metadata: { toolCall: { name: 'custom.mcp' } } }]) {
            assert.equal(renderTool(after, unrecognized).label, renderTool(before, unrecognized).label);
            assert.equal(renderTool(after, unrecognized).tooltip, renderTool(before, unrecognized).tooltip);
        }
        const fileUri = 'file:///fixture/Listed swarm models.md';
        const file = withTitle([{ part: { case: 'file', value: { uri: fileUri, startLine: 7, endLine: 11 } } }]);
        const fileNode = find(dom(after.render(after.r7c, file), after), node => node.tag === 'file');
        assert.deepEqual({ fileUri: fileNode.props.fileUri, startLine: fileNode.props.startLine, endLine: fileNode.props.endLine },
            { fileUri, startLine: 7, endLine: 11 });
        const animated = renderers(candidate, true, true);
        const animatedControl = renderTool(animated, input).control;
        for (const label of ['已列出', '智能体群模型']) {
            assert.ok(find(animatedControl, node => node.tag === 'animated-text' && node.props.text === label),
                'the upstream animation receives the localized text');
        }
        assert.equal(JSON.stringify(input), snapshot);
    });
});
