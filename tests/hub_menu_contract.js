'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

// Exercise the expressions actually served by the loader, including their props and callbacks.
module.exports = function checkHubMenus(body) {
    function between(start, end, script = body) {
        const i = script.indexOf(start);
        const j = script.indexOf(end, i + start.length);
        assert.ok(i >= 0 && j > i, 'missing candidate seam: ' + start);
        return script.slice(i, j);
    }
    const B = { createElement: (type, props, ...children) => ({ type, props, children }) };
    const evaluate = (source, bindings = {}) => vm.runInNewContext(source, { B, ...bindings });

    const searchField = between('B.createElement(lT,{"data-testid":"project-selector-search"', ',B.createElement(mT');
    for (const [E, expected] of [['Search Projects', '搜索项目'], ['Search Recent Workspaces', '搜索最近的工作区'], ['Find partner projects', 'Find partner projects']]) {
        assert.equal(evaluate(searchField, { lT: 'input', E }).props.placeholder, expected);
    }
    const recent = between('Ja.length>0&&B.createElement(hT,null,B.createElement(iT,null,', '),Ja.map');
    const header = evaluate(recent + '))', { Ja: ['opaque-id'], hT: 'group', iT: 'heading' });
    assert.equal(header.children[0].children[0], '最近');
    const newProject = evaluate(between('onc=a=>', ',pnc=a=>').slice(4), { v4: 'folder' });
    const openFolder = () => {};
    const option = newProject({ handleStartOsFolderPicker: openFolder });
    assert.equal(option.label, '新建项目');
    assert.equal(option.tooltipText, '选择一个文件夹。');
    assert.equal(option.onClick, openFolder);
    assert.equal(option.type, 'DEFAULT');

    for (const [count, title, anchor] of [
        [0, '上传文件', 'count:h?.length??0,collapsible:a,showCountBadge:b},k=>B.createElement(Tec,{artifacts:h,reviewState:g,visibleCount:k,emptyText:"暂无上传文件"'],
        [3, '后台任务', 'count:n.length,badgeCount:d,collapsible:a,showCountBadge:b,actions:h}'],
    ]) {
        const end = body.indexOf(anchor);
        const start = body.lastIndexOf('B.createElement(g3,{title:', end);
        assert.ok(end > start && start >= 0, title);
        const node = evaluate(body.slice(start, body.indexOf('}', end) + 1) + ')', {
            g3: 'section', a: true, b: true, h: [], n: new Array(count), d: 2,
        });
        assert.equal(node.props.title, title);
        assert.equal(node.props.count, count);
        assert.equal(node.props.showCountBadge, true);
    }
    const tabLabels = [...body.matchAll(/accessibilityLabel:"([^"]+)",(?:getTabId:\(\)=>"(overview)",)?getTabTitle:\(\)=>"([^"]+)",getTabIcon:\(\)=>"article"/g)];
    assert.equal(tabLabels.length, 2, 'both overview tab implementations');
    for (const [, aria, , title] of tabLabels) assert.deepEqual([aria, title], ['概览', '概览']);
    assert.ok(tabLabels.some(match => match[2] === 'overview'));

    const titlebar = between('function u5(', 'function aAc(');
    const actions = between('var P=[];a&&(P.push', ';return P}', titlebar) + ';return P';
    const callbacks = [];
    for (const toggled of [false, true]) {
        const items = evaluate('(()=>{' + actions + '})()', {
            a: true, I: toggled, H: toggled, z: true, l: false, L: () => callbacks.push('rename'),
            y: () => callbacks.push('unpin'), x: () => callbacks.push('pin'),
            w: () => callbacks.push('restore'), v: () => callbacks.push('archive'),
        });
        assert.deepEqual(Array.from(items, item => item.tooltip),
            ['重命名', toggled ? '取消置顶' : '置顶', toggled ? '取消归档' : '归档']);
        items.forEach(item => item.onClick());
    }
    assert.deepEqual(callbacks, ['rename', 'pin', 'archive', 'rename', 'unpin', 'restore']);
    for (const [start, end, label] of [
        ['Uzc=({actions:a})', ';var Vzc=', '复制'], ['Xzc=({actions:a})', ';var Yzc=', '拆分'],
    ]) {
        const render = evaluate(between(start, end).slice(4), {
            jT: 'menu', kT: 'trigger', bT: 'popup', cT: 'item', Us: 'icon',
        });
        assert.equal(render({ actions: [] }), null);
        const menu = render({ actions: [{ label: '数据项', onClick: openFolder }] });
        assert.equal(menu.children[0].children[1].children[0], label);
        assert.equal(menu.children[1].children[0][0].props.onClick, openFolder);
    }
};
