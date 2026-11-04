'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function verifyToolCards(body) {
    const between = (start, end) => {
        const a = body.indexOf(start), b = body.indexOf(end, a + start.length);
        assert.ok(a >= 0 && b > a, start);
        return body.slice(a, b);
    };
    const createElement = (tag, props, ...children) => ({ tag, props: props || {}, children });
    const B = { createElement, Fragment: 'fragment', useState: value => [value, () => {}], useCallback: fn => fn };
    const rawFile = props => createElement('file', { ...props, title: props.fileUri }, props.fileUri);
    const helperStart = body.includes('function _agZhFormatStepContent(')
        ? 'function _agZhFormatStepContent(' : 'function _agZhHubActivityPrefix(';
    const code = [
        body.match(/K\.CortexStepStatus=\{[^}]+\}/)[0],
        between('var p_=a=>o_()', ';function pXb('),
        between(helperStart, '\nfunction o_b('),
        between('function t_b(', ';var u_b='),
        between('const x4b=', ';const t0='),
        between('function zfc(', '\nvar Afc='),
        between('function Q4b(', ';const S4b='),
    ].join(';\n') + ';({q_,t_b,x4b,zfc,state:K.CortexStepStatus})';
    const runtime = vm.runInNewContext(code, {
        B, K: {}, Sj: () => new Map(), Qi: (...values) => values.join(' '),
        HZ: value => value === 2, np: ({ completedInteractions }) => completedInteractions?.[0]?.rejected === true,
        G_: () => false, m_b: () => false, s_b: () => undefined, J_: () => 'user summary',
        mra: () => '', mW: () => '', l_: 'row', I_: 'details', Us: 'icon',
        kE: rawFile, o_b: props => createElement('diff', props),
        k_b: props => createElement('agent', props, props.title),
        Ts: ['terminal'], v0: () => false, IZ: value => value.status === 2,
        vf: value => value.step.case, u0: value => value.kind,
        zf: value => value, KZ: value => value.uri ? [value.uri] : [],
        P4b: value => value, L4b: value => value.kind === 'other', DD: () => ({ kind: 0 }),
        yfc: value => value.metadata?.toolAction || '正在探索',
    });
    assert.deepEqual(JSON.parse(JSON.stringify(runtime.state)), {
        UNSPECIFIED: 0, GENERATING: 8, QUEUED: 11, PENDING: 1, RUNNING: 2, WAITING: 9,
        DONE: 3, INVALID: 4, CLEARED: 5, CANCELED: 6, ERROR: 7, INTERRUPTED: 12,
    });
    const leaf = node => {
        if (Array.isArray(node)) return node.map(leaf);
        if (!node || typeof node !== 'object') return node;
        if (typeof node.tag === 'function') return leaf(node.tag({ ...node.props, children: node.children }));
        return { ...node, children: node.children.map(leaf) };
    };
    const text = node => Array.isArray(node) ? node.map(text).join('') :
        node && typeof node === 'object' ? text(node.children || []) : node == null || node === false ? '' : String(node);
    const find = (node, predicate) => Array.isArray(node) ? node.map(value => find(value, predicate)).find(Boolean) :
        node && typeof node === 'object' ? predicate(node) ? node : node.children.map(value => find(value, predicate)).find(Boolean) : undefined;
    const textPart = value => ({ part: { case: 'text', value } });
    const parts = tool => tool === 'run_command' ? [textPart('echo "Read finished"')] : [
        { part: { case: 'file', value: { uri: 'file:///redacted/Created.md', startLine: 2, endLine: 4 } } },
        ...(tool === 'read_file' ? [] : [{ part: { case: 'fileDiff', value: { uri: 'file:///redacted/Created.md', diffStats: { added: 1, removed: 0 } } } }]),
    ];
    const generic = (tool, prefix, status, options = {}) => {
        const info = options.info || { titlePrefix: prefix, titleParts: parts(tool) };
        const args = { status, step: { args: { toolAction: 'command payload' }, result: { stepRenderInfo: info } },
            metadata: { toolCall: { name: tool, arguments: 'Read finished' } }, ...options };
        const snapshot = JSON.stringify(args), result = runtime.t_b(args);
        assert.equal(JSON.stringify(args), snapshot, 'the original protocol, metadata and renderInfo remain unchanged');
        const title = find(result.props.title, node => node.tag === runtime.q_);
        assert.ok(title);
        return { title, rendered: leaf(title) };
    };

    // Exercise the actual title and text leaf, including the old global-conversion regression.
    for (const value of ['Created', 'Running', 'Analyzed', 'Read finished', 'Message from Parent Agent', 'Checked task user']) {
        const node = leaf(runtime.q_({ prefix: value, content: value, progressMessage: value, tooltipText: value }));
        assert.equal(text(node), value + value + '—' + value);
        assert.equal(node.children[1].props.title, value);
        assert.equal(text(leaf(runtime.q_({ customTitle: value }))), value);
    }
    const click = () => {};
    const rich = createElement('button', { title: 'Read finished', 'aria-label': 'Created', onClick: click }, 'Message from Parent Agent');
    const richTitle = runtime.q_({ prefix: rich, content: rich, customTitle: rich });
    assert.equal(richTitle.children[0], rich);
    assert.equal(leaf(richTitle).children[0].props.onClick, click);
    assert.equal(leaf(richTitle).children[0].props['aria-label'], 'Created');

    const S = runtime.state;
    for (const [tool, running, done, runningZh, doneZh] of [
        ['run_command', 'Running', 'Ran', '正在运行', '已运行'],
        ['read_file', 'Analyzing', 'Analyzed', '正在分析', '已分析'],
        ['edit_file', 'Editing', 'Edited', '正在编辑', '已编辑'],
        ['write_file', 'Writing', 'Created', '正在写入', '已创建'],
    ]) {
        for (const [status, prefix, expected] of [[S.RUNNING, running, runningZh], [S.DONE, done, doneZh]]) {
            const result = generic(tool, prefix, status);
            assert.equal(result.title.props.prefix, expected);
            assert.ok(text(result.rendered).startsWith(expected), 'the final leaf is already Chinese');
            assert.ok(text(result.rendered).includes(tool === 'run_command' ? 'Read finished' : 'Created.md'));
            for (const metadataName of ['third_party', tool]) {
                const metadata = { toolCall: { name: metadataName } };
                if (metadataName !== tool) assert.equal(generic(tool, prefix, status, { metadata, toolNameOverride: tool }).title.props.prefix, prefix);
            }
            assert.equal(generic(tool, prefix, status, { toolNameOverride: 'custom' }).title.props.prefix, prefix);
            assert.equal(generic(tool, prefix, 99).title.props.prefix, prefix);
        }
        for (const [status, rejected, expected] of [[S.CANCELED, false, '已取消'], [S.INTERRUPTED, false, '已中断'],
            [S.CANCELED, true, '已拒绝'], [S.INTERRUPTED, true, '已拒绝']]) {
            assert.equal(generic(tool, done, status, { completedInteractions: [{ rejected }] }).title.props.prefix, expected);
        }
        for (const raw of ['Rejected', 'Canceled', 'Interrupted', 'Errored']) {
            assert.equal(generic(tool, raw, S.DONE).title.props.prefix, raw, 'a matching string is not a host status');
        }
        for (const unknown of [99, 'DONE', null]) {
            assert.equal(generic(tool, done, unknown, { completedInteractions: [{ rejected: true }] }).title.props.prefix,
                'Rejected', 'an explicit rejection does not establish an unknown protocol status');
        }
        for (const known of [S.PENDING, S.GENERATING, S.WAITING, S.ERROR]) {
            assert.equal(generic(tool, done, known, { completedInteractions: [{ rejected: true }] }).title.props.prefix, '已拒绝');
        }
    }
    assert.equal(generic('write_file', 'Edited', S.DONE).title.props.prefix, '已编辑');
    assert.equal(generic('run_command', 'Running', S.RUNNING, { taskDetails: {} }).title.props.prefix, '已运行');
    assert.equal(generic('run_command', 'Created', S.DONE).title.props.prefix, 'Created');
    assert.equal(generic('third_party', 'Created', S.DONE).title.props.prefix, 'Created');

    for (const code of ['0', '001', '-001', '12345678901234567890']) {
        const command = 'echo "· Exited with code 1" Created';
        const info = { titlePrefix: 'Ran', titleParts: [textPart(command), textPart('· Exited with code ' + code)] };
        const result = generic('run_command', 'Ran', S.DONE, { info });
        assert.equal(result.title.props.content, command + ' · 退出代码 ' + code);
        assert.ok(text(result.rendered).includes(command + ' · 退出代码 ' + code));
    }
    const exit = '· Exited with code 01';
    for (const [tool, prefix, status, titleParts, extra] of [
        ['run_command', 'Running', S.RUNNING, [textPart('command'), textPart(exit)]],
        ['run_command', 'Running', S.DONE, [textPart('command'), textPart(exit)]],
        ['run_command', 'Ran', S.RUNNING, [textPart('command'), textPart(exit)]],
        ['run_command', 'Ran', S.DONE, [textPart(exit)]],
        ['run_command', 'Ran', S.DONE, [textPart('command'), textPart(exit + ' extra')]],
        ['run_command', 'Ran', S.DONE, [textPart('command'), textPart(exit)], { completedInteractions: [{ rejected: true }] }],
        ['run_command', 'Ran', S.DONE, [textPart('command'), textPart(exit)], { error: { userErrorMessage: exit } }],
        ['third_party', 'Ran', S.DONE, [textPart('command'), textPart(exit)]],
    ]) {
        const info = { titlePrefix: prefix, titleParts }, expected = titleParts.map(value => value.part.value).join(' ');
        assert.equal(generic(tool, prefix, status, { info, ...extra }).title.props.content, expected);
    }
    const notice = (eventType, renderInfo) => leaf(runtime.q_({ content: runtime.x4b({ eventType, renderInfo }) }));
    for (const name of ['Read', 'Read finished', 'Message from Parent Agent']) {
        const info = { title: name + ' finished' }, snapshot = JSON.stringify(info);
        assert.equal(text(notice('task_notification', info)), name + ' 已完成');
        assert.equal(JSON.stringify(info), snapshot);
        assert.equal(text(notice('unknown_event', info)), info.title);
    }
    for (const info of [{ title: 'Read finished', titlePrefix: 'Created' },
        { title: 'Read finished', titleParts: [textPart('Read finished')] }, { title: ' finished' }, { title: 'Read Finished' }]) {
        const result = notice('task_notification', info);
        assert.ok(text(result).includes('finished') || text(result).includes('Finished'));
        assert.equal(text(result).includes('已完成'), false);
    }
    const badge = { titleParts: [{ part: { case: 'badge', value: { label: 'Read finished', tooltip: 'Created' } } }] };
    const badgeLeaf = notice('task_notification', badge);
    assert.equal(text(badgeLeaf), 'Read finished');
    assert.equal(find(badgeLeaf, node => node.props.title === 'Created').props.title, 'Created');

    const step = (kind, index) => ({ kind, uri: 'file:///redacted/' + index, status: S.DONE,
        step: { case: 'viewFile', value: {} }, metadata: {} });
    const steps = [step('other', 1), step('other', 2), step('terminal', 3), step('terminal', 4), step('edit', 5)];
    assert.equal(runtime.zfc({ steps, isRunning: false }), '已探索 2 个文件，已运行 2 个命令，已编辑 1 个文件');
    assert.equal(runtime.zfc({ steps: [], isRunning: true }), '正在工作');
    assert.equal(runtime.zfc({ steps: [], isRunning: false }), '已完成');
    assert.equal(runtime.zfc({ steps: [{ ...step('other', 1), status: S.RUNNING, metadata: { toolAction: 'Working' } }], isRunning: true }), 'Working');
    assert.equal(runtime.zfc({ steps: [{ ...step('other', 1), step: { case: 'plannerResponse' } }], isRunning: true }), '正在思考');
    return { genericTools: 4, officialNumericStates: true, finalTextLeaves: true, sourcePayloadsUnchanged: true };
};
