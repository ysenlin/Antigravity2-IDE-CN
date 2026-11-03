'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function checkHubFeedbackAndNavigation(body, original) {
    function nodes(value, predicate) {
        if (Array.isArray(value)) return value.flatMap(child => nodes(child, predicate));
        if (!value || typeof value !== 'object') return [];
        return (predicate(value) ? [value] : []).concat(nodes(value.children, predicate));
    }
    const createElement = (type, props, ...children) => ({ type, props: props || {}, children });

    const callbackStart = body.indexOf('onClick:async()=>{var U=e,W=e;try');
    const submitStart = body.lastIndexOf('B.createElement(CB,{variant:"primary",size:"sm",onClick:async()=>', callbackStart);
    const submitEndMarker = '),!x&&B.createElement("p",{className:"text-sm italic opacity-70"}';
    const submitEnd = body.indexOf(submitEndMarker, submitStart);
    assert.ok(submitStart >= 0 && submitEnd > submitStart, 'feedback submit button exists in production candidate');
    const submitExpression = body.slice(submitStart, submitEnd + 1);
    const submitState = body.indexOf('v?B.createElement("div",\n{className:"flex items-center gap-2"},B.createElement(fx,{size:16}),', submitStart);
    assert.ok(submitState > submitStart && submitState < submitEnd);
    for (const [state, expected, disabled] of [[false, '提交', false], [true, '正在提交…', true]]) {
        const button = vm.runInNewContext('(' + submitExpression + ')', {
            B: { createElement }, CB: 'button', fx: 'spinner', v: state, P: true, D: undefined,
        });
        assert.equal(button.props.disabled, disabled);
        assert.equal(typeof button.props.onClick, 'function');
        const text = nodes(button, node => node.type === 'span').flatMap(node => node.children).join('');
        assert.equal(state ? text : button.children[0], expected);
    }
    const submitCallbackAnchor = 'onClick:async()=>{var U=e,W=e;try';
    const submitCallbackEnd = '},disabled:!P||D!==void 0&&D.fileSize>1E7||v},v?';
    assert.ok(original.includes(submitCallbackAnchor) && original.includes(submitCallbackEnd));
    assert.ok(body.includes(submitCallbackAnchor) && body.includes(submitCallbackEnd),
        'submit callback and its validation/disabled condition remain attached');
    function feedbackCallback(source) {
        const start = source.indexOf(submitCallbackAnchor);
        const end = source.indexOf(submitCallbackEnd, start) + 1;
        assert.ok(start >= 0 && end > start, 'feedback submit callback boundaries exist');
        return source.slice(start, end);
    }
    const originalCallback = feedbackCallback(original).replace(
        'message:"Thank you! Your feedback has been submitted successfully."',
        'message:"感谢您！您的反馈已成功提交。"');
    assert.equal(feedbackCallback(body), originalCallback,
        'production submit callback is identical apart from its localized success toast');

    function legalLink(source, translated) {
        const label = translated ? '如需因法律原因申请更改内容，请访问' : 'Visit';
        const start = source.indexOf(`B.createElement("p",{className:"text-sm opacity-70"},"${label}"`);
        const ending = translated ? '"。")' : '"to ask for content changes for legal reasons.")';
        const end = source.indexOf(ending, start);
        assert.ok(start >= 0 && end > start, 'legal help paragraph exists');
        return vm.runInNewContext(source.slice(start, end + ending.length), { B: { createElement } });
    }
    const legal = legalLink(body, true);
    assert.deepEqual(legal.children[0], '如需因法律原因申请更改内容，请访问');
    assert.deepEqual(legal.children[1], ' ');
    assert.deepEqual(legal.children[2].children[0], '法律帮助');
    assert.equal(legal.children[2].props.href, 'https://support.google.com/legal/troubleshooter/1114905?hl=en#ts=1115658');
    assert.equal(legal.children[2].props.target, '_blank');
    assert.equal(legal.children[2].props.rel, 'noopener noreferrer');
    assert.equal(legal.children[4], '。');
    assert.equal(legalLink(original, false).children[2].props.href, legal.children[2].props.href);

    const desktopStart = body.indexOf('gQ=({title:a,description:b,children:c,scrollable:d=!0,headerRight:f,onBack:g})=>');
    const desktopEnd = body.indexOf(';var sob=', desktopStart);
    assert.ok(desktopStart >= 0 && desktopEnd > desktopStart, 'desktop settings page renderer exists');
    const usageStart = body.indexOf('function _agZhHubUsageLabel(');
    const usageEnd = body.indexOf(';var E0=', usageStart);
    assert.ok(usageStart >= 0 && usageEnd > usageStart, 'production description formatter exists');
    const usageLabel = vm.runInNewContext(body.slice(usageStart, usageEnd) + ';_agZhHubUsageLabel');
    const desktop = vm.runInNewContext('(' + body.slice(desktopStart + 3, desktopEnd) + ')', {
        B: { createElement, useContext: () => false },
        Qi: (...parts) => parts.filter(Boolean).join(' '), rob: {}, Us: 'icon', _agZhHubUsageLabel: usageLabel,
    });
    const backCalls = [];
    const desktopBack = () => backCalls.push('desktop');
    const desktopNode = desktop({ title: 'Tool Permissions', description: 'fixture', onBack: desktopBack, children: [] });
    const desktopButton = nodes(desktopNode, node => node.props['aria-label'] === '返回')[0];
    assert.ok(desktopButton);
    assert.equal(nodes(desktopButton, node => node.type === 'span')[0].children[0], '返回');
    assert.equal(desktopButton.props.onClick, desktopBack);
    desktopButton.props.onClick();

    const compactStart = body.indexOf('function Mxb({onBack:a})');
    const compactEnd = body.indexOf('\nvar Nxb=', compactStart);
    assert.ok(compactStart >= 0 && compactEnd > compactStart, 'compact settings page header exists');
    const compact = vm.runInNewContext(body.slice(compactStart, compactEnd) + ';Mxb', {
        B: { createElement }, CB: 'button', Us: 'icon',
    });
    const compactBack = () => backCalls.push('compact');
    const compactNode = compact({ onBack: compactBack });
    const compactButton = nodes(compactNode, node => node.props['aria-label'] === '返回')[0];
    assert.ok(compactButton);
    assert.equal(compactButton.children.at(-1), '返回');
    assert.equal(compactButton.props.onClick, compactBack);
    compactButton.props.onClick();

    const stackStart = body.indexOf('function Jwb({title:a,onBack:b})');
    const stackEnd = body.indexOf('\nfunction XS(', stackStart);
    assert.ok(stackStart >= 0 && stackEnd > stackStart, 'compact nested settings header exists');
    const stack = vm.runInNewContext(body.slice(stackStart, stackEnd) + ';Jwb', {
        B: { createElement }, CB: 'button', Us: 'icon',
    });
    const stackBack = () => backCalls.push('stack');
    const stackButton = nodes(stack({ title: 'Tool Permissions', onBack: stackBack }), node => node.props['aria-label'] === '返回')[0];
    assert.ok(stackButton);
    assert.equal(stackButton.props.onClick, stackBack);
    stackButton.props.onClick();
    assert.deepEqual(backCalls, ['desktop', 'compact', 'stack']);

    function makeSnoozeState() {
        const values = new Map(), timers = [], notifications = [], now = 1700000000000;
        const storage = {
            get: key => values.get(key),
            store: (key, value) => values.set(key, value),
            onDidChange: () => () => {},
        };
        const React = {
            useCallback: callback => callback,
            useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
            useEffect: callback => callback(),
        };
        const environment = {
            B: React, jd: () => ({ core: { storageService: storage } }),
            Date: { now: () => now },
            setTimeout: (_callback, delay) => { timers.push(delay); return timers.length; },
            clearTimeout() {}, Zpc: () => notifications.push('changed'),
        };
        const start = body.indexOf('function $pc(){');
        const end = body.indexOf(';const aqc=', start);
        assert.ok(start >= 0 && end > start, 'production workspace snooze hook exists');
        const snooze = vm.runInNewContext(body.slice(start, end) + ';$pc', environment);
        return { snooze, values, timers, notifications, now };
    }

    const context = {
        B: {
            createElement,
            useMemo: callback => callback(),
            useState(initial) { return [initial, value => stateUpdates.push(value)]; },
            useEffect() {}, useCallback: callback => callback,
        },
        Qi: (...parts) => parts.filter(Boolean).join(' '),
        Lm: () => ({ changeWorkspace: value => actions.push(['switch', value.workspaceUri]) }),
        Vpc: () => ({ currentWorkspaceUri: undefined, strictWorkspaceRouting: true }),
        G4: () => ({ workspaceUri: undefined }),
        UW: conversationId => conversationId ? [`conversation:${conversationId}`] : [],
        rt: resources => resources || [], Wpc: () => ({ isCompatible: false }),
        Xpc: () => ({ isCompatible: false }), xi: () => false,
        aqc: 'banner', cT: 'action', $S: 'popover', aT: 'trigger', bT: 'menu', CB: 'button', Us: 'icon',
    };
    const actions = [], stateUpdates = [];
    const menuStart = body.indexOf('bqc=({children:a})=>');
    const menuEnd = body.indexOf('var cqc=', menuStart);
    assert.ok(menuStart >= 0 && menuEnd > menuStart, 'workspace mismatch action menu exists');
    const menuExpressionEnd = body.lastIndexOf(';', menuEnd);
    const menu = vm.runInNewContext('(' + body.slice(menuStart + 4, menuExpressionEnd) + ')', context);
    context.bqc = menu;
    const bannerStart = body.indexOf('var cqc=({conversationId:a,project:b})=>');
    const bannerEnd = body.indexOf(';function dqc(', bannerStart);
    assert.ok(bannerStart >= 0 && bannerEnd > bannerStart, 'conversation/project mismatch banner exists');
    const banner = vm.runInNewContext(body.slice(bannerStart, bannerEnd) + ';cqc', context);

    for (const [props, uri, expected] of [
        [{ conversationId: 'fixture-id' }, 'conversation:fixture-id', '此会话属于其他工作区。'],
        [{ project: { project: { projectResources: { resources: ['project:fixture-uri'] } } } }, 'project:fixture-uri', '此项目关联到其他工作区。'],
    ]) {
        const snoozeState = makeSnoozeState();
        context.$pc = snoozeState.snooze;
        const node = banner(props);
        assert.equal(node.props.message, expected);
        const placeholder = node.children[0];
        const renderedMenu = menu({ children: placeholder.children });
        const trigger = nodes(renderedMenu, item => item.props['data-testid'] === 'workspace-mismatch-menu')[0];
        assert.ok(trigger);
        assert.equal(trigger.props['aria-label'], '工作区不匹配操作');
        assert.equal(trigger.props.tooltip, '更多操作');
        const items = nodes(renderedMenu, item => item.type === 'action');
        assert.deepEqual(items.map(item => item.children[0]), ['切换 IDE 工作区', '忽略', '24 小时内不再提醒']);
        items.forEach(item => item.props.onClick());
        assert.deepEqual(actions.at(-1), ['switch', uri]);
        assert.deepEqual(snoozeState.notifications, ['changed']);
        assert.equal(snoozeState.values.get('jetski-workspace-mismatch-banner-snoozed-until'), String(snoozeState.now + 86400000));
        assert.equal(stateUpdates.at(-1), true, 'dismiss only updates the banner state');
        assert.equal(snoozeState.snooze().isSnoozed, true);
        assert.deepEqual(snoozeState.timers, [86400000], 'snooze hides the banner for exactly 24 hours');
    }

    const fallbackStart = body.indexOf('const Jdc={more_vert:"更多操作"');
    const fallbackEnd = body.indexOf('};', fallbackStart);
    assert.ok(fallbackStart >= 0 && fallbackEnd > fallbackStart, 'shared titlebar tooltip fallback exists');
    const fallback = vm.runInNewContext(body.slice(fallbackStart, fallbackEnd + 2) + ';Jdc');
    assert.equal(fallback.more_vert, '更多操作');
    assert.equal(fallback.more_horiz, '更多选项');
    const actionsAria = '"aria-label":"更多操作","data-testid":y?';
    const caretStart = body.lastIndexOf('B.createElement("button",{type:"button",disabled:h', body.indexOf(actionsAria));
    const caretEndMarker = 'B.createElement(Us,{name:"keyboard_arrow_down",size:g}))';
    const caretEnd = body.indexOf(caretEndMarker, caretStart) + caretEndMarker.length;
    assert.ok(caretStart >= 0 && caretEnd > caretStart, 'shared More actions trigger exists');
    const caret = vm.runInNewContext(body.slice(caretStart, caretEnd), {
        B: { createElement }, CB: 'button', Us: 'icon', h: false, y: 'trigger', g: 16, t: 'caret',
    });
    assert.equal(caret.props['aria-label'], '更多操作');

    const optionsAria = '"aria-label":"更多选项","data-testid":"conversation-kebab"';
    const optionsAttr = body.indexOf(optionsAria);
    const optionsStart = body.lastIndexOf('B.createElement(CB,', optionsAttr);
    const optionsEndMarker = 'B.createElement(Us,{name:"more_vert",size:16}))';
    const optionsEnd = body.indexOf(optionsEndMarker, optionsAttr) + optionsEndMarker.length;
    assert.ok(optionsStart >= 0 && optionsEnd > optionsStart, 'conversation More options trigger exists');
    const optionsClick = [];
    const optionsButton = vm.runInNewContext(body.slice(optionsStart, optionsEnd), {
        B: { createElement }, CB: 'button', Us: 'icon',
    });
    assert.equal(optionsButton.props['aria-label'], '更多选项');
    optionsButton.props.onClick({ stopPropagation: () => optionsClick.push('stopped') });
    assert.deepEqual(optionsClick, ['stopped']);

    for (const [variable, value, expected, count] of [
        ['E', 'MCP Server', 'MCP Server 的更多操作', 1],
        ['a', 'Workspace Resource', 'Workspace Resource 的更多操作', 2],
        ['d', 'Plugin Entry', 'Plugin Entry 的更多操作', 1],
    ]) {
        const originalPrefix = `"aria-label":\`More actions for \${${variable}}\``;
        const targetPrefix = `"aria-label":\`\${${variable}} 的更多操作\``;
        assert.equal(original.split(originalPrefix).length - 1, count, `original dynamic aria entries for ${variable}`);
        assert.equal(body.split(targetPrefix).length - 1, count, `translated dynamic aria entries for ${variable}`);
        const start = body.indexOf(targetPrefix) + '"aria-label":'.length;
        const end = body.indexOf('`', body.indexOf('`', start) + 1) + 1;
        const label = vm.runInNewContext(body.slice(start, end), { [variable]: value });
        assert.equal(label, expected);
    }
};
