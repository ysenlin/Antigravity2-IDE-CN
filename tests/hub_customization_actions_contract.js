'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function (body, original) {
    function extract(source, left, right) {
        const start = source.indexOf(left);
        const end = source.indexOf(right, start + left.length);
        assert.ok(start >= 0 && end > start, left);
        return source.slice(start + left.length, end);
    }
    function nodes(node, predicate) {
        if (Array.isArray(node)) return node.flatMap(child => nodes(child, predicate));
        if (!node || typeof node !== 'object') return [];
        return (predicate(node) ? [node] : []).concat(nodes(node.children || [], predicate));
    }
    function text(node) {
        if (Array.isArray(node)) return node.map(text).join('');
        return node && typeof node === 'object' ? text(node.children) : node ?? '';
    }
    function harness(source, left, right, state = [], copied = false, confirm = true) {
        const calls = [], timers = [];
        let hook = 0;
        const context = {
            B: { Fragment: 'fragment', createElement: (tag, props, ...children) => ({ tag, props, children }),
                useState(initial) { const i = hook++; if (state[i] === undefined) state[i] = initial;
                    return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; calls.push(['state', i, state[i]]); }]; },
                useId: () => 'test-id', useCallback: callback => callback },
            CB: 'button', AB: 'tooltip', Us: 'icon', nQ: 'toggle', ES: 'row', Cvb: 'scope', Bvb: 'plugin-badge',
            dU: () => ({ copied, copy: path => calls.push(['copy', path]) }),
            navigator: { clipboard: { writeText: path => calls.push(['clipboard', path]) } },
            setTimeout: (callback, delay) => { timers.push(callback); calls.push(['timer', delay]); },
            K: { McpServerStatus: { DISABLED_BY_ADMIN: 'blocked' } }, lxb: () => 'status',
            window: { confirm: message => { calls.push(['confirm', message]); return confirm; } },
        };
        return { render: left ? vm.runInNewContext('(' + extract(source, left, right) + ')', context) : null, calls, timers };
    }

    for (const [global, workspace] of [[true, undefined], [false, undefined], [false, 'Workspace'], [false, 'Global'], [false, '中文空格 / long workspace name']]) {
        const before = harness(original, 'Cvb=', ';\nfunction Dvb').render({ isGlobal: global, workspaceName: workspace });
        const after = harness(body, 'Cvb=', ';\nfunction Dvb').render({ isGlobal: global, workspaceName: workspace });
        assert.equal(text(after), global ? '全局' : workspace ? text(before) : '工作区');
        assert.equal(JSON.stringify(after.props), JSON.stringify(before.props));
    }
    for (const name of ['Google Calendar', 'Plugin: Global / 用户名称']) {
        const node = harness(body, 'Bvb=', ';const Cvb=').render({ pluginName: name });
        assert.equal(text(node), '插件：' + name);
    }

    const rawPath = 'D:/中文 目录/Global/agent.md';
    for (const copied of [false, true]) for (const label of [undefined, 'Copy Path', '复制路径', 'User tooltip / 自定义提示']) {
        for (const stopPropagation of [false, true]) {
            const results = [];
            for (const source of [original, body]) {
                const h = harness(source, '', '', [], copied);
                h.render = vm.runInNewContext('(' + 'function L3(' + extract(source, 'function L3(', ';function M3(') + ')', {
                    B: { createElement: (tag, props, ...children) => ({ tag, props, children }) }, CB: 'button', Us: 'icon',
                    dU: () => ({ copied, copy: value => h.calls.push(['copy', value]) }),
                });
                const node = h.render({ path: rawPath, label, stopPropagation, onCopy: value => h.calls.push(['onCopy', value]) });
                assert.equal(h.render({ path: '' }), null);
                node.props.onClick({ stopPropagation: () => h.calls.push(['stop']) });
                results.push({ node, calls: h.calls });
            }
            const expected = copied ? '已复制' : label === undefined || label === 'Copy Path' ? '复制路径' : label;
            assert.equal(results[1].node.props.tooltip, expected);
            assert.equal(results[1].node.props['aria-label'], expected);
            assert.deepEqual(results[1].calls, results[0].calls);
            assert.equal(JSON.stringify(results[1].node.children), JSON.stringify(results[0].node.children));
        }
    }

    const rowLeft = 'ES=', rowRight = ';var Bvb=';
    for (const copied of [false, true]) for (const customTooltip of [undefined, 'Dynamic tooltip / 原提示']) {
        const results = [];
        for (const source of [original, body]) {
            const h = harness(source, rowLeft, rowRight, [copied]);
            const node = h.render({ name: 'Global / 名称', path: rawPath, disabledReason: 'Raw reason', toggleTooltip: customTooltip,
                onCopyPath: value => h.calls.push(['copyPath', value]), onDelete: () => h.calls.push(['delete']),
                onToggle: value => h.calls.push(['toggle', value]), toggleChecked: true, toggleDisabled: true });
            const buttons = nodes(node, item => item.tag === 'button');
            buttons[0].props.onClick(); buttons[1].props.onClick();
            nodes(node, item => item.tag === 'toggle')[0].props.onCheckedChange(false);
            h.timers[0]();
            results.push({ node, calls: h.calls });
        }
        assert.deepEqual(results[1].calls, results[0].calls);
        const buttons = nodes(results[1].node, item => item.tag === 'button');
        assert.equal(buttons[0].props['aria-label'], '复制路径');
        assert.equal(buttons[1].props['aria-label'], '删除');
        const toggle = nodes(results[1].node, item => item.tag === 'toggle')[0];
        assert.equal(toggle.props.tooltip, customTooltip ?? 'Raw reason');
        assert.equal(toggle.props.disabled, true);
        assert.equal(toggle.props['aria-label'], '切换 Global / 名称');
        if (copied) assert.ok(text(results[1].node).includes('路径已复制！'));
    }

    for (const builtin of [false, true]) for (const available of [false, true]) {
        for (const [left, right, kind] of [['Fvb=', ',Gvb=', 'agent'], ['Gvb=', ',Hvb=', 'plugin']]) {
            const outputs = [];
            for (const source of [original, body]) {
                const h = harness(source, left, right);
                const customization = { id: 'raw-id' };
                const item = { name: 'Raw / 名称', path: builtin ? '/builtin/items/a' : rawPath, disabled: true,
                    description: 'Raw description / 保留',
                    agentCustomization: available ? customization : undefined };
                const node = h.render(kind === 'agent' ? { item, onDeleteAgent: value => h.calls.push(['delete', value]),
                    onToggleAgent: (value, checked) => h.calls.push(['toggle', value, checked]) } : {
                    plugin: item, onDeletePlugin: value => h.calls.push(['delete', value]), onTogglePlugin: (value, checked) => h.calls.push(['toggle', value, checked]),
                });
                node.props.onDelete?.(); node.props.onToggle?.(false);
                const row = harness(source, rowLeft, rowRight).render(node.props);
                const deleteButtons = nodes(row, item => item.tag === 'button' && item.props['aria-label'] === node.props.deleteTitle);
                assert.equal(deleteButtons.length, node.props.onDelete ? 1 : 0);
                if (node.props.onDelete) {
                    assert.equal(deleteButtons[0].props.onClick, node.props.onDelete);
                    const tooltip = nodes(row, item => item.tag === 'tooltip' && item.props.id === deleteButtons[0].props['data-tooltip-id'])[0];
                    assert.equal(text(tooltip), node.props.deleteTitle);
                }
                outputs.push({ node, calls: h.calls });
            }
            assert.equal(outputs[1].node.props.deleteTitle, kind === 'agent' ? '删除智能体' : '删除插件');
            assert.equal(Boolean(outputs[1].node.props.onDelete), Boolean(outputs[0].node.props.onDelete));
            assert.equal(Boolean(outputs[1].node.props.onToggle), Boolean(outputs[0].node.props.onToggle));
            assert.equal(JSON.stringify(outputs[1].calls), JSON.stringify(outputs[0].calls));
            for (const key of ['name', 'path', 'description', 'disabled', 'toggleChecked']) assert.equal(outputs[1].node.props[key], outputs[0].node.props[key]);
        }
    }

    for (const customCopy of [false, true]) for (const canDelete of [false, true]) {
        const outputs = [];
        for (const source of [original, body]) {
            const calls = [];
            const render = vm.runInNewContext('(function Kvc(' + extract(source, 'function Kvc(', ';const i5=') + ')', {
                B: { createElement: (tag, props, ...children) => ({ tag, props, children }), useCallback: callback => callback },
                $S: 'menu', aT: 'trigger', CB: 'button', Us: 'icon', bT: 'content', cT: 'item',
                YA: value => calls.push(['copy', value]), $m: value => calls.push(['notification', value]),
            });
            const node = render({ name: '用户技能 / Global', path: rawPath,
                onCopyPath: customCopy ? value => calls.push(['copy', value]) : undefined,
                onDelete: canDelete ? () => calls.push(['delete']) : undefined });
            const items = nodes(node, item => item.tag === 'item');
            for (const item of items) item.props.onClick();
            outputs.push({ node, calls, items });
        }
        assert.equal(nodes(outputs[1].node, item => item.tag === 'button')[0].props['aria-label'], '用户技能 / Global 的更多操作');
        assert.equal(text(outputs[1].items[0]), '复制路径');
        assert.equal(outputs[1].items.length, canDelete ? 2 : 1);
        if (canDelete) assert.equal(text(outputs[1].items[1]), '删除');
        assert.deepEqual(outputs[1].calls.filter(call => call[0] !== 'notification'), outputs[0].calls.filter(call => call[0] !== 'notification'));
        assert.equal(outputs[1].calls.find(call => call[0] === 'notification')[1], '已复制到剪贴板');
    }

    for (const allowed of [false, true]) for (const disabled of [false, true]) for (const confirm of [false, true]) {
        const outputs = [];
        for (const source of [original, body]) {
            const h = harness(source, 'mxb=', ';var nxb=', [{}, new Set()], false, confirm);
            const server = 'MCP / 用户名称';
            const node = h.render({ mcpStates: [{ spec: { serverName: server, disabled, pluginName: 'Plugin 原名' },
                status: 'ready', tools: [], authUrl: 'https://example.invalid/auth?raw=1', hasAuthToken: true }],
                expandedServers: new Set(), allowedServerNames: allowed ? [server] : [], onDelete: value => h.calls.push(['delete', value]),
                onToggle: (value, checked) => h.calls.push(['toggle', value, checked]), onAuthorize: value => h.calls.push(['authorize', value]),
                onDisconnect: value => h.calls.push(['disconnect', value]) });
            const row = nodes(node, item => item.tag === 'row')[0];
            row.props.onDelete(); row.props.onToggle();
            const buttons = nodes(row.props.badge, item => item.tag === 'button');
            for (const button of buttons) button.props.onClick({ preventDefault() {}, stopPropagation() {} });
            outputs.push({ row, buttons, calls: h.calls });
        }
        assert.equal(outputs[1].row.props.deleteTitle, '删除服务器');
        for (const key of ['name', 'disabled', 'adminDisabled', 'toggleChecked', 'toggleDisabled']) {
            assert.equal(outputs[1].row.props[key], outputs[0].row.props[key]);
        }
        assert.equal(outputs[1].buttons.length, allowed ? 2 : 0);
        if (allowed) assert.deepEqual(outputs[1].buttons.map(text), ['认证', '退出登录']);
        const behavior = calls => calls.filter(call => !['state', 'confirm'].includes(call[0]));
        assert.deepEqual(behavior(outputs[1].calls), behavior(outputs[0].calls));
        if (allowed) assert.equal(outputs[1].calls.find(call => call[0] === 'confirm')[1], '要退出此服务器的登录吗？');
    }
    for (const name of ['Google Calendar', 'Plugin: 用户 / name']) {
        const fragment = body.match(/B\.createElement\(u3,\{variant:"purple"\},"[^"]*",a\.spec\.pluginName\)/)[0];
        const node = vm.runInNewContext(fragment, { B: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
            u3: 'badge', a: { spec: { pluginName: name } } });
        assert.equal(text(node), '插件：' + name);
        assert.ok(body.includes('!z&&a.spec?.pluginName&&' + fragment), 'plugin badge visibility guard is unchanged');
    }

    const pathActions = [
        { icon: 'link_2', handler: 'S', left: 'S=(0,B.useCallback)(', right: ',[a,n])', signature: '()=>{n?.copy?.(void 0,a)}',
            bindings: (calls, raw) => ({ a: raw, n: { copy: (...args) => calls.push(args) } }), expected: raw => [undefined, raw] },
        { icon: 'content_copy', handler: 'I', left: 'I=(0,B.useCallback)(', right: ',[z,k,n])', signature: '()=>{n?.copy?.(k,z)}',
            bindings: (calls, raw) => ({ z: raw, k: 'clipboard-service', n: { copy: (...args) => calls.push(args) } }), expected: raw => ['clipboard-service', raw] },
        { icon: 'content_copy', handler: 'k', left: 'k=(0,B.useCallback)(', right: ',[h,f,g])', signature: '()=>{g?.copy?.(f,h)}',
            bindings: (calls, raw) => ({ h: raw, f: 'clipboard-service', g: { copy: (...args) => calls.push(args) } }), expected: raw => ['clipboard-service', raw] },
    ];
    for (const action of pathActions) {
        const outputs = [];
        for (const source of [original, body]) {
            const calls = [];
            const anchor = action.left + action.signature + action.right;
            assert.ok(source.includes(anchor), 'actual copy callback is retained: ' + action.handler);
            const start = source.indexOf(anchor) + action.left.length;
            const callback = source.slice(start, start + action.signature.length);
            const handler = vm.runInNewContext('(' + callback + ')', action.bindings(calls, rawPath));
            const object = source.match(new RegExp('\\{iconName:"' + action.icon + '",tooltip:"[^"]*",onClick:' + action.handler + '\\}'))[0];
            const item = vm.runInNewContext('(' + object + ')', { [action.handler]: handler });
            item.onClick();
            outputs.push({ calls, item });
        }
        assert.equal(outputs[1].item.tooltip, '复制路径');
        assert.equal(outputs[1].item.iconName, outputs[0].item.iconName);
        assert.deepEqual(outputs[1].calls, outputs[0].calls);
        assert.deepEqual(outputs[1].calls, [action.expected(rawPath)]);
    }

    for (const customCopy of [false, true]) for (const disabled of [false, true]) {
        const outputs = [];
        for (const source of [original, body]) {
            const calls = [];
            const render = vm.runInNewContext('(function K3(' + extract(source, 'function K3(', ';function phc(') + ')', {
                B: { createElement: (tag, props, ...children) => ({ tag, props, children }), useCallback: callback => callback },
                $S: 'menu', aT: 'trigger', CB: 'button', Us: 'icon', bT: 'content', cT: 'item', fx: 'spinner', $gc: values => values,
                YA: value => calls.push(['copy', value]), $m: value => calls.push(['notification', value]),
            });
            const node = render({ name: 'Use 用户插件', sources: [{ source: 'raw', label: 'Use 原始来源', path: rawPath }],
                pluginDisabled: disabled, disabled, copyablePath: rawPath,
                onCopyPath: customCopy ? value => calls.push(['copy', value]) : undefined,
                onToggle: value => calls.push(['toggle', value]), canUninstall: true, onUninstall: () => calls.push(['remove']), busyLabel: 'User busy payload' });
            const items = nodes(node, item => item.tag === 'item');
            items.forEach(item => item.props.onClick());
            outputs.push({ node, items, calls });
        }
        assert.equal(text(outputs[1].items[0]), '复制路径');
        assert.equal(nodes(outputs[1].node, item => item.tag === 'button')[0].props['aria-label'], 'Use 用户插件 的更多操作');
        assert.ok(text(outputs[1].node).includes('Use 原始来源'));
        assert.ok(text(outputs[1].node).includes('User busy payload'));
        for (let i = 0; i < outputs[1].items.length; i++) assert.equal(outputs[1].items[i].props.disabled, outputs[0].items[i].props.disabled);
        assert.deepEqual(outputs[1].calls.filter(call => call[0] !== 'notification'), outputs[0].calls.filter(call => call[0] !== 'notification'));
        assert.equal(outputs[1].calls.find(call => call[0] === 'notification')[1], '已复制到剪贴板');
    }
    return { scopeCases: 5, copyStates: 16, rowStates: 4, agentPluginCases: 8, skillMenuCases: 4, mcpCases: 8,
        pluginBadgeCases: 2, pathIconActions: 3, pluginMenuCases: 4 };
};
