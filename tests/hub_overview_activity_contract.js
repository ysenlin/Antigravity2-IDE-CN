'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function (body, original) {
    const between = (source, start, end) => {
        const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
        assert.ok(a >= 0 && b > a, start);
        return source.slice(a, b);
    };
    const run = (code, context = {}) => vm.runInNewContext(code, context);
    const createElement = (tag, props, ...children) => ({ tag, props, children });
    const B = { createElement, useMemo: callback => callback(), useCallback: callback => callback,
        useState: value => [value, () => {}] };
    const shared = { B, i3: 'empty', g3: 'section', Sec: 'skeleton', Qec: 'artifact', Rxc: 'artifact', QB: 'scope', OB: () => 'scope' };
    const renderArtifact = (source, name, end) => run('var ' + between(source, name + '=({', end) + ';' + name, shared);
    const Tec = renderArtifact(body, 'Tec', ';var j3='), q5 = renderArtifact(body, 'q5', ';function Txc(');
    const originalTec = renderArtifact(original, 'Tec', ';var j3='), originalQ5 = renderArtifact(original, 'q5', ';function Txc(');
    for (const [render, before] of [[Tec, originalTec], [q5, originalQ5]]) {
        assert.equal(before({ artifacts: [] }).children[0], 'No artifacts generated');
        assert.equal(render({ artifacts: [] }).children[0], '未生成交付件');
        assert.equal(render({ artifacts: [], emptyText: 'No artifacts generated' }).children[0], 'No artifacts generated');
        assert.equal(render({ artifacts: [], emptyText: 'user label' }).children[0], 'user label');
        assert.equal(render({}).tag, 'skeleton');
    }
    const onOpened = () => 'same callback';
    const documents = between(body, 'B.createElement(q5,{artifacts:g,reviewState:h,cascadeId:a,visibleCount:b,activeTabId:c,emptyText:', '};function Syc');
    for (const surface of ['new_tab', 'overview_panel']) {
        const row = run(documents, { B, q5, g: [], h: {}, a: 'opaque', b: 5, c: 'tab', d: onOpened, f: surface });
        assert.equal(row.props.source, surface + '_documents');
        assert.equal(row.props.onOpened, onOpened);
        assert.equal(q5(row.props).children[0], '无文档');
    }
    const artifact = { artifactAbsoluteUri: 'file:///redacted/No artifacts generated.md', title: 'No subagents' };
    const card = q5({ artifacts: [artifact], visibleCount: 'all', onOpened });
    const child = card.children[0].children[0][0];
    assert.equal(child.props.artifactSnapshot, artifact);
    assert.equal(child.props.onOpened, onOpened);
    for (const [label, expected] of [['No documents', '无文档'], ['No uploads', '暂无上传文件']]) {
        const oldCall = original.match(new RegExp('B\\.createElement\\(Tec,\\{artifacts:h,reviewState:g,visibleCount:k,emptyText:"' + label + '"\\}\\)'))[0];
        const call = body.match(new RegExp('B\\.createElement\\(Tec,\\{artifacts:h,reviewState:g,visibleCount:k,emptyText:"' + expected + '"\\}\\)'))[0];
        const context = { B, Tec: 'artifact-list', h: [], g: {}, k: 5 };
        assert.equal(run(oldCall, context).props.emptyText, label);
        assert.equal(Tec(run(call, context).props).children[0], expected);
    }
    const subagentContext = { ...shared, pG: () => '', ZE: () => () => {}, yl: () => () => {}, zG: () => () => {},
        NB: () => ({}), ffc: () => () => {}, GX: () => false, MG: () => [], f5a: () => false, NG: () => [],
        gfc: () => [], hfc: 'subagent' };
    const ifc = run(between(body, 'var ifc=', ';var jfc=') + ';ifc', subagentContext);
    const originalIfc = run(between(original, 'var ifc=', ';var jfc=') + ';ifc', subagentContext);
    for (const cascadeId of [undefined, 'opaque']) {
        const args = { cascadeId, collapsible: true, showCountBadge: true };
        const node = ifc(args), before = originalIfc(args);
        const content = typeof node.children[0] === 'function' ? node.children[0](5).children[0] : node.children[0];
        const oldContent = typeof before.children[0] === 'function' ? before.children[0](5).children[0] : before.children[0];
        assert.equal(oldContent.children[0], 'No subagents');
        assert.equal(content.children[0], '无子智能体');
        for (const key of ['count', 'collapsible', 'showCountBadge']) assert.equal(node.props[key], before.props[key]);
    }
    const terminals = run(between(body, 'var jfc=', ';var kfc=') + ';jfc', {
        ...shared, UG: () => '', BX: () => true, gub: () => [], j3: () => () => {},
    });
    assert.equal(terminals({}).children[0]().children[0].children[0], '无活动终端');
    const rowsAt = body.indexOf(':h.map(n=>{var p=b===`${Aq.backgroundTaskView}');
    const emptyAt = body.lastIndexOf('a.length===0?B.createElement(i3,null,', rowsAt);
    assert.ok(rowsAt > emptyAt && emptyAt >= 0);
    const fallback = body.slice(emptyAt, rowsAt);
    assert.equal(run(fallback + ':null', { B, i3: 'empty', a: [] }).children[0], '没有后台任务');
    const buttonId = '"data-testid":"bottom-terminal-panel-empty-new"';
    const buttonStart = body.lastIndexOf('B.createElement("span",null,', body.indexOf(buttonId));
    const buttonEnd = body.indexOf(')))', body.indexOf(buttonId));
    let opened = false;
    const [emptyLabel, createButton] = run('[' + body.slice(buttonStart, buttonEnd + 1) + ']', {
        B, CB: 'button', D: () => { opened = true; },
    });
    assert.equal(emptyLabel.children[0], '无活动终端');
    assert.equal(createButton.children[0], '新建终端');
    createButton.props.onClick();
    assert.equal(opened, true);

    // Keep vw compact for its other consumers; only sidebar N7b switches to QGa.
    let distance = '5 days';
    const time = run(between(body, 'var vw=', ';const RGa=') + ';({vw,QGa})', { EFa: () => distance });
    const originalTime = run(between(original, 'var vw=', ';const RGa=') + ';({vw,QGa})', { EFa: () => distance });
    let timestamp = '100';
    const sidebar = run(between(body, 'var N7b=', ',O7b=') + ';N7b', { B, v5a: () => timestamp, QGa: time.QGa, Date });
    for (const [input, compact, expected] of [['5 days', '5d', '5天前'], ['1 minute', '1m', '1分钟前'],
        ['2 hours', '2h', '2小时前'], ['3 weeks', '3w', '3周前'], ['4 months', '4mo', '4个月前'],
        ['2 years', '2y', '2年前'], ['less than a minute', 'less than am', '不到1分钟前'],
        ['half a minute', 'half am', '半分钟前'], ['about 1 hour', 'about 1h', '约1小时前'], ['5 seconds', 'now', '刚刚']]) {
        distance = input;
        assert.equal(time.vw(new Date()), compact);
        assert.equal(time.vw(new Date()), originalTime.vw(new Date()));
        assert.equal(time.QGa(new Date()), expected);
        assert.equal(sidebar({ cascadeId: 'opaque' }).children[0], expected);
        assert.equal(expected.includes('前前'), false);
    }
    timestamp = undefined;
    assert.equal(sidebar({}), null);
    assert.ok(body.includes('},vw(p)))'), 'the other direct compact consumer stays unchanged');
    distance = 'unknown distance';
    assert.equal(time.QGa(new Date()), originalTime.QGa(new Date()));

    const helpers = between(body, 'function _agZhHubActivityPrefix(', 'function H_(');
    const renderer = between(body, 'function t_b(', ';var u_b=');
    const state = { RUNNING: 2, DONE: 3, WAITING: 9, CANCELED: 6, INTERRUPTED: 12, ERROR: 7 };
    const generic = run(helpers + renderer + ';t_b', {
        B, HZ: value => value === state.RUNNING, K: { CortexStepStatus: state }, Sj: () => new Map(),
        np: () => false, G_: () => false, m_b: () => false, s_b: () => undefined, J_: () => 'fallback', H_: info => info?.title,
        q_: 'title', l_: 'row',
    });
    const titleOf = node => node?.tag === 'title' ? node :
        [...(node?.children || []), node?.props?.title].map(value => value && titleOf(value)).find(Boolean);
    const display = (prefix, title = 'plugin accounts', parts, metadataTool = 'list_plugin_accounts', override) => {
        const info = { titlePrefix: prefix, title, ...(parts === undefined ? {} : { titleParts: parts }) };
        const before = JSON.stringify(info), metadata = { toolCall: { name: metadataTool, arguments: 'unchanged arguments' } };
        const node = generic({ toolNameOverride: override, step: { args: {}, result: { stepRenderInfo: info } },
            metadata, status: prefix === 'Listing' ? state.RUNNING : state.DONE });
        assert.equal(JSON.stringify(info), before);
        assert.equal(metadata.toolCall.arguments, 'unchanged arguments');
        return titleOf(node).props;
    };
    for (const [prefix, expected] of [['Listing', '正在列出'], ['Listed', '已列出']]) {
        for (const parts of [undefined, []]) {
            const title = display(prefix, 'plugin accounts', parts);
            assert.equal(title.prefix, expected);
            assert.equal(title.content, '插件账号');
        }
        for (const [text, parts, tool, override] of [['plugin accounts', undefined, 'third_party'],
            ['plugin accounts', undefined, 'third_party', 'list_plugin_accounts'],
            ['plugin accounts', undefined, 'list_plugin_accounts', 'third_party'],
            ['user title', undefined, 'list_plugin_accounts'],
            ['plugin accounts', [{ part: { case: 'text', value: 'user text' } }], 'list_plugin_accounts']]) {
            const actual = display(prefix, text, parts, tool, override);
            assert.equal(actual.prefix, prefix);
            assert.equal(actual.content, text);
        }
    }
    for (const prefix of ['User prefix', 'Created']) {
        assert.equal(display(prefix).prefix, prefix);
        assert.equal(display(prefix).content, 'plugin accounts');
    }
    return { sidebarRelativeTime: true, pluginAccountsStates: ['Listing', 'Listed'] };
};
