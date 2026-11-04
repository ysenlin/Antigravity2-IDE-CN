'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function (body) {
    const between = (start, end) => {
        const offset = body.indexOf(start);
        assert.ok(offset >= 0, start);
        const limit = body.indexOf(end, offset + start.length);
        assert.ok(limit > offset, end);
        return body.slice(offset, limit);
    };
    const run = (code, context = {}) => vm.runInNewContext(code, context);
    const createElement = (tag, props, ...children) => ({ tag, props, children });
    const state = { RUNNING: 2, DONE: 3, WAITING: 9, CANCELED: 6, INTERRUPTED: 12, ERROR: 7 };
    const info = prefix => ({ titlePrefix: prefix, titleParts: [{ part: { case: 'file', value: {
        uri: 'file:///redacted/Working.md', startLine: 16, endLine: 30,
    } } }] });
    const step = (kind, name = '', renderInfo) => ({ step: { case: kind, value: { result: { stepRenderInfo: renderInfo } } },
        metadata: { toolCall: { name } }, status: state.RUNNING });
    const context = {
        qg: value => value?.split('/').at(-1) || '', KZ: value => [value.file || 'file:///redacted/Working.md'],
        LZ: value => value.edit === true, og: value => value.step.value.result?.stepRenderInfo,
        zf: value => value, IZ: value => value.status === state.RUNNING, u0: value => value.kind || 'other',
        J_: ({ toolAction, toolSummary }) => toolAction || toolSummary || '', pg: value => !value || value === 'Running command',
        Q4b: () => 'Working.md', K: { CortexStepStatus: state },
    };
    const readHelper = between('function _agZhHubReadInfo(', 'function xfc(');
    const xfc = between('function xfc(', '\nfunction yfc(');
    const yfc = between('function yfc(', '\nfunction zfc(');
    const ggc = between('function ggc(', '\nfunction hgc(');
    context.rg = value => value ? [value.titlePrefix, ...(value.titleParts || []).map(part =>
        part.part.case === 'file' ? context.qg(part.part.value.uri) : part.part.value)].filter(Boolean).join(' ') : '';
    const display = run(readHelper + xfc + yfc + ggc + ';({xfc,yfc,ggc})', context);
    for (const [value, expected] of [[step('viewFile'), '正在读取 Working.md'],
        [step('generic', 'read_file'), '正在读取 Working.md'],
        [Object.assign(step('generic'), { edit: true }), '正在编辑 Working.md']]) {
        assert.equal(display.xfc(value, value), expected);
        assert.equal(display.yfc(value), expected, 'the priority path is translated before fallback');
    }
    const listing = step('listDirectory');
    listing.step.value.directoryPathUri = 'file:///redacted/Created';
    assert.equal(display.yfc(listing), '正在列出 Created');
    for (const kind of ['codeSearch', 'grepSearch', 'find']) {
        const searching = step(kind);
        searching.step.value.query = searching.step.value.pattern = 'Working | Created';
        assert.equal(display.yfc(searching), '正在搜索 Working | Created');
    }
    const searchTool = step('generic', 'custom_grep');
    searchTool.step.value.args = { Query: 'user query' };
    assert.equal(display.yfc(searchTool), '正在搜索 user query');
    for (const [kind, expected] of [['terminal', '正在运行命令'], ['edit', '正在编辑 Working.md'], ['other', '正在探索']]) {
        const value = step('unknown'); value.kind = kind;
        assert.equal(display.yfc(value), expected);
    }
    for (const prefix of ['Analyzing', 'Analyzed']) {
        const renderInfo = info(prefix), value = step('generic', 'read_file', renderInfo);
        const original = JSON.stringify(value);
        assert.equal(display.ggc(value), (prefix === 'Analyzing' ? '正在分析' : '已分析') + ' Working.md');
        assert.equal(JSON.stringify(value), original, 'structured filenames, line numbers and original prefix stay intact');
        value.metadata.toolCall.name = 'third_party';
        assert.equal(display.ggc(value), prefix + ' Working.md');
    }
    const nonFile = info('Analyzed'); nonFile.titleParts[0].part = { case: 'text', value: 'user text' };
    assert.equal(display.ggc(step('generic', 'read_file', nonFile)), 'Analyzed user text');
    for (const text of ['Working', 'Analyzed Working.md', 'Reading Created.md', 'user command']) {
        const value = step('generic', 'read_file', info('Analyzed'));
        value.metadata.toolAction = text;
        assert.equal(display.yfc(value), text);
        assert.equal(display.ggc(value), text);
        delete value.metadata.toolAction; value.metadata.toolSummary = text;
        assert.equal(display.ggc(value), text);
    }
    assert.equal(display.ggc(step('unknown')), '正在工作');
    const finished = step('unknown'); finished.status = state.DONE;
    assert.equal(display.ggc(finished), '');
    const permission = step('unknown');
    permission.completedInteractions = [{ request: { interaction: { case: 'permission', value: { actionDescription: 'Working' } } },
        response: { interaction: { case: 'permission', value: { allow: true } } } }];
    assert.equal(display.ggc(permission), 'Working');

    // Execute the actual final generic renderer, including its higher priority title prefix.
    const t_b = between('function t_b(', ';var u_b=');
    const prefixHelper = between('function _agZhHubActivityPrefix(', 'function _agZhHubRunInfo(');
    const runHelper = between('function _agZhHubRunInfo(', 'function H_(');
    const generic = run(prefixHelper + runHelper + t_b + ';t_b', {
        B: { createElement, useState: value => [value, () => {}], useCallback: value => value },
        HZ: value => value === state.RUNNING, K: { CortexStepStatus: state }, Sj: () => new Map(),
        np: ({ completedInteractions }) => completedInteractions?.[0]?.rejected === true, mra: () => '',
        mW: () => '', G_: () => false, m_b: () => false, s_b: () => undefined,
        J_: () => 'fallback', H_: value => value?.titleParts, q_: 'title', l_: 'row',
    });
    const find = (node, tag) => node?.tag === tag ? node :
        [...(node?.children || []), node?.props?.title, node?.props?.content].map(child => child && find(child, tag)).find(Boolean);
    for (const [tool, prefix, expected] of [['read_file', 'Analyzed', '已分析'], ['read_file', 'Analyzing', '正在分析'],
        ['third_party', 'Analyzed', 'Analyzed'], ['read_file', 'User title', 'User title'], ['run_command', 'Errored', '出错']]) {
        const renderInfo = info(prefix);
        const node = generic({ step: { args: {}, result: { stepRenderInfo: renderInfo } },
            metadata: { toolCall: { name: tool } }, status: prefix === 'Analyzing' ? state.RUNNING : prefix === 'Errored' ? state.ERROR : state.DONE });
        const title = find(node, 'title');
        assert.equal(title.props.prefix, expected);
        assert.equal(title.props.content, renderInfo.titleParts);
        assert.equal(renderInfo.titlePrefix, prefix);
    }
    for (const tool of ['read_file', 'write_file']) {
        const renderInfo = info(tool === 'read_file' ? 'Analyzed' : 'Created');
        if (tool === 'write_file') renderInfo.titleParts.push({ part: { case: 'fileDiff', value: { uri: renderInfo.titleParts[0].part.value.uri } } });
        for (const [status, rejected, expected, original] of [[state.CANCELED, false, '已取消', 'Canceled'],
            [state.INTERRUPTED, false, '已中断', 'Interrupted'], [state.DONE, true, '已拒绝', 'Rejected']]) {
            const render = (metadataTool, override = tool, parts = renderInfo.titleParts) => {
                const n = { ...renderInfo, titleParts: parts };
                const before = JSON.stringify(n);
                const node = generic({ toolNameOverride: override, step: { args: {}, result: { stepRenderInfo: n } },
                    metadata: { toolCall: { name: metadataTool } }, status,
                    completedInteractions: rejected ? [{ rejected: true }] : [] });
                assert.equal(JSON.stringify(n), before, 'host state translation leaves original file metadata intact');
                return find(node, 'title').props.prefix;
            };
            assert.equal(render(tool), expected);
            assert.equal(render('third_party'), original, 'same override does not establish a trusted tool');
            assert.equal(render(tool, 'third_party'), original);
            assert.equal(render(tool, tool, [{ part: { case: 'text', value: 'user payload' } }]), original);
        }
        for (const prefix of ['Canceled', 'Interrupted', 'Rejected', 'User title']) {
            const n = { ...renderInfo, titlePrefix: prefix };
            const node = generic({ step: { args: {}, result: { stepRenderInfo: n } },
                metadata: { toolCall: { name: tool } }, status: state.DONE });
            assert.equal(find(node, 'title').props.prefix, prefix, 'arbitrary matching strings are not host status provenance');
        }
    }

    const native = between('viewFile:{isRendered:', ',runCommand:{isRendered:');
    const viewFile = run('({' + native + '}).viewFile.renderer', {
        B: { createElement }, SZ: () => true, Us: 'icon', q_: 'title', kE: 'file', aE: 'skill', l_: 'row',
        HD: value => value, VC: () => ({ artifactsDir: '' }), DD: uri => ({ kind: uri.includes('/task-log') ? 8 : 0 }), o_: () => true,
        HZ: value => value === state.RUNNING, K: { CortexStepStatus: state },
    });
    for (const [status, prefix] of [[state.RUNNING, '正在分析'], [state.DONE, '已分析']]) {
        const node = viewFile({ step: { absolutePathUri: 'file:///redacted/Working.md', startLine: 16, endLine: 30 }, status });
        assert.equal(node.props.title.props.prefix, prefix);
        assert.equal(node.props.title.props.content.props.fileUri, 'file:///redacted/Working.md');
        assert.equal(node.props.title.props.content.props.startLine, 16);
        assert.equal(node.props.title.props.content.props.endLine, 30);
        const log = viewFile({ step: { absolutePathUri: 'file:///redacted/task-log' }, status });
        assert.equal(log.props.title.props.content, status === state.RUNNING ? '正在分析任务日志' : '已分析任务日志');
        const custom = viewFile({ step: { absolutePathUri: 'file:///redacted/task-log' }, metadata: { toolSummary: 'Analyzed' }, status });
        assert.equal(custom.props.title.props.content, 'Analyzed');
    }

    const loading = body.match(/g\?\?h\?\?\(b\?[^)]+\)/)[0];
    assert.equal(run(loading, { g: undefined, h: undefined, b: false }), '正在工作');
    assert.equal(run(loading, { g: 'Working', h: undefined, b: false }), 'Working');
    assert.equal(run(loading, { g: undefined, h: undefined, b: true }), '正在压缩');
    const idle = body.match(/f=k\?m:l\?g\?[^;]+;m=\[\];/)[0].split(';')[0];
    assert.equal(run(idle, { k: false, l: true, g: false, b: 'custom' }), '正在工作');
    assert.equal(run(idle, { k: false, l: true, g: true, b: 'custom' }), '等待您批准');
    assert.equal(run(idle, { k: false, l: false, g: false, b: 'Working' }), 'Working');
    const ephemeral = body.match(/a=\(f=f&&!b\)\?[^;]+;return B.createElement\("div",\{"data-testid":"ephemeral-tool-status"/)[0].split(';')[0];
    assert.equal(run(ephemeral, { a: { isSubagent: true }, f: false, b: false, c: '', zfc: () => 'dynamic' }), '正在工作');
    assert.equal(run(ephemeral, { a: {}, f: true, b: false, c: '', zfc: () => 'dynamic' }), '等待您批准');
    const fallback = body.match(/E=g\|\|"[^"]+"/)[0];
    assert.equal(run(fallback, { g: '' }), '正在工作');
    assert.equal(run(fallback, { g: 'Working' }), 'Working');
    const subtitle = body.match(/subtitle:(N\?"[^"]+":O\?void 0:M\?"[^"]+":l\?\.createdAtMs&&l\?\.lastModifiedAtMs\?_agZhHubWorked\(xw\(l\.lastModifiedAtMs-l\.createdAtMs\)\):"")/)[1];
    assert.equal(run(subtitle, { N: false, O: false, M: true }), '正在工作…');
    assert.equal(run(subtitle, { N: true }), '已终止');
    assert.equal(run(subtitle, { N: false, O: true }), undefined);
    const nativeContext = { B: { createElement, useState: value => [value, () => {}], useMemo: callback => callback(),
        useCallback: callback => callback }, SZ: () => true, Us: 'icon', dt: 'terminal', q_: 'title', kE: 'file', l_: 'row',
        HZ: value => value === state.RUNNING, K: { CortexStepStatus: state } };
    const notebookRead = run('({' + between('readNotebook:{isRendered:', ',invokeSubagent:{isRendered:') + '}).readNotebook.renderer', nativeContext);
    const notebookEdit = run('({' + between('editNotebook:{isRendered:', ',generic:{isRendered:') + '}).editNotebook.renderer', nativeContext);
    for (const [status, prefix] of [[state.RUNNING, '正在读取'], [state.DONE, '已读取'], [state.ERROR, '读取失败']]) {
        const node = notebookRead({ status, step: { args: { absolutePathUri: 'file:///redacted/Read.ipynb' } } });
        assert.equal(node.props.title.props.prefix, prefix);
        assert.equal(node.props.title.props.content.props.fileUri, 'file:///redacted/Read.ipynb');
    }
    for (const [status, error, prefix] of [[state.RUNNING, undefined, '正在编辑'], [state.DONE, undefined, '已编辑'],
        [state.ERROR, { userErrorMessage: 'Failed to edit user payload' }, '编辑失败']]) {
        const node = notebookEdit({ status, error, step: { args: { absolutePathUri: 'file:///redacted/Edited.ipynb' } } });
        assert.equal(node.props.title.props.prefix, prefix);
        assert.equal(node.props.title.props.content.props.fileUri, 'file:///redacted/Edited.ipynb');
        assert.equal(node.props.error, error);
    }
    const searches = run(between('var EZb=', ';function FZb(') + ';EZb', {
        ...nativeContext, nE: () => ({}), p_: 'text', CB: 'button',
    });
    for (const [status, expected] of [[state.RUNNING, '正在搜索'], [state.DONE, '已搜索']]) {
        const node = searches({ status, query: 'Reading | Failed to read', numResults: 2 });
        assert.equal(find(node, 'text').props.text, expected);
        assert.equal(node.props.title.children[1].children[0], 'Reading | Failed to read');
        assert.equal(find(searches({ status, query: 'query', prefixOverride: 'Searching user title' }), 'text').props.text, 'Searching user title');
        const webPrefix = body.match(/\{prefix:(HZ\(a\)\?"[^"]+":"[^"]+"),content:B.createElement\(B.Fragment,null,k,B.createElement\("span",\{className:"text-secondary-foreground mx-1"/)[1];
        assert.equal(run(webPrefix, { HZ: nativeContext.HZ, a: status }), expected);
    }
    const terminalPrefix = run(between('var q4b=', ';var r4b=') + ';q4b', nativeContext);
    for (const [status, expected] of [[state.CANCELED, '已取消'], [state.INTERRUPTED, '已中断'], [state.ERROR, '出错'], [state.DONE, undefined]]) {
        assert.equal(terminalPrefix(status, false), expected);
        assert.equal(terminalPrefix(status, true), '已拒绝');
    }
    const statusRenderer = run('({' + between('commandStatus:{isRendered:', ',sendCommandInput:{isRendered:') + '}).commandStatus.renderer', nativeContext);
    const textContent = node => typeof node === 'string' || typeof node === 'number' ? String(node) : (node?.children || []).map(textContent).join('');
    for (const [status, seconds, expected] of [[state.RUNNING, 9, '正在等待命令完成（最长 9 秒）'],
        [state.RUNNING, 0, '正在检查命令状态'], [state.DONE, 9, '已检查命令状态']]) {
        assert.equal(textContent(statusRenderer({ status, step: { waitDurationSeconds: seconds } }).props.title), expected);
    }
    const inputRenderer = run('({' + between('sendCommandInput:{isRendered:', ',viewContentChunk:{isRendered:') + '}).sendCommandInput.renderer', {
        ...nativeContext, x_: () => ({}), w4b: 'interaction',
    });
    for (const terminate of [false, true]) {
        const kind = terminate ? '终止请求' : '输入';
        for (const [status, expected] of [[state.RUNNING, `正在向命令发送${kind}`], [state.DONE, `已向命令发送${kind}`],
            [state.WAITING, `建议向命令发送${kind}`], [state.ERROR, `向命令发送${kind}时出错`]]) {
            const value = { terminate, commandId: 'unchanged-id', input: 'Reading user input' };
            const error = { userErrorMessage: 'Error Details: user output' };
            const node = inputRenderer({ status, step: value, error });
            assert.equal(node.props.title.props.content, expected);
            assert.equal(node.props.status, status);
            assert.equal(textContent(node.props.errorView).includes(error.userErrorMessage), true);
            assert.equal(value.commandId, 'unchanged-id');
            assert.equal(value.input, 'Reading user input');
            assert.equal(inputRenderer({ status, step: { ...value, userRejected: true } }).props.title.props.content, `已拒绝向命令发送${kind}`);
        }
    }
    const approval = between('function yyc(', 'function zyc(');
    for (const [description, expected] of [['tool-id', '等待您批准'], ['Reading user description', 'Reading user description']]) {
        const firstWaitingStep = { metadata: { toolCall: { name: 'tool-id' } } };
        const check = run(approval + ';yyc', { hD: (_id, value) => value, cD: () => [], Bda: () => description });
        assert.equal(check({ trajectorySummaries: { summaries: { entry: { needsAttention: true, firstWaitingStep } } } }, 'entry'), expected);
        assert.equal(firstWaitingStep.metadata.toolCall.name, 'tool-id');
    }
    return { activityPaths: ['xfc', 'yfc', 'ggc', 't_b', 'viewFile', 'loading', 'idle', 'ephemeral', 'fallback', 'subtitle',
        'readNotebook', 'editNotebook', 'EZb', 'webSearchPrefix', 'q4b', 'commandStatus', 'sendCommandInput', 'yyc'] };
};
