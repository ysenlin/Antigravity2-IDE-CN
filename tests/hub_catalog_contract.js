'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

module.exports = function (body) {
    const start = body.indexOf('const _agZhHubCatalogDescriptions=');
    const end = body.indexOf('function A3(', start);
    assert.ok(start >= 0 && end > start, 'catalog display helpers exist in the production candidate');
    const helpers = body.slice(start, end);
    const { rows, translate } = vm.runInNewContext(helpers + ';({rows:_agZhHubCatalogDescriptions,translate:_agZhHubCatalogDescription})');
    assert.equal(rows.size, 67);
    const counts = {};
    for (const [id, row] of rows) {
        const [marketplace, name, displayName, description, chinese] = row;
        counts[marketplace] = (counts[marketplace] || 0) + 1;
        assert.equal(id, marketplace + '/plugin/' + name);
        assert.ok(description.length && /[\u3400-\u9fff]/.test(chinese));
        const entry = Object.freeze({ id, marketplace, displayName, description });
        const installed = Object.freeze({ name, displayName, description, installedFrom: Object.freeze({ id, marketplace }) });
        assert.equal(translate(entry), chinese);
        assert.equal(translate(installed), chinese);
        for (const changed of [
            { ...entry, description: description + ' Updated.' },
            { ...entry, marketplace: 'user-marketplace' },
            { ...entry, id: 'user-marketplace/plugin/' + name },
            { ...entry, displayName: 'User ' + displayName },
            { ...entry, kind: { case: 'skill' } },
            { name, displayName, description },
            { ...entry, installedFrom: { id, marketplace: 'user-marketplace' } },
        ]) assert.equal(translate(changed), changed.description, 'unknown or changed catalog data passes through: ' + id);
        assert.equal(translate({ ...entry, description: undefined }), undefined);
        assert.equal(translate({ ...entry, description: null }), null);
    }
    assert.deepEqual(counts, { 'antigravity-plugins-official': 17, 'antigravity-plugins-partners': 50 });
    assert.equal(translate(undefined), undefined);
    assert.equal(translate(null), undefined);

    // Read expressions from the delivered script, rather than reimplementing its callers.
    function expression(left, right) {
        const offset = body.indexOf(left);
        assert.ok(offset >= 0, 'production display path: ' + left);
        assert.equal(body.indexOf(left, offset + left.length), -1, 'unique display anchor: ' + left);
        const finish = body.indexOf(right, offset + left.length);
        assert.ok(finish > offset);
        return body.slice(offset + left.length, finish);
    }
    const displays = {
        list: expression('name:lb,description:', ',logo:Na.logo'),
        bundleMember: expression('name:S,description:', ',logo:Q.logo'),
        installed: expression('name:n.displayName||n.name,description:', ',logo:n.logo'),
        featured: expression('name:U,readableTitle:W,description:', ',installed:P'),
        detail: expression('pf=fa?.displayName||R?.displayName||fa?.name||b||a||"",ie=', ',kh=fa?.logo||R?.logo'),
        conflictCurrent: expression('logo:f?.logo,description:', ',source:f&&'),
        conflictIncoming: expression('logo:a?.logo,description:', ',source:k?'),
        chat: expression('X=M?', ',Z=b?P.cloud?.logoUri'),
    };
    displays.chat = 'M?' + displays.chat;
    for (const [id, row] of rows) {
        const [marketplace, name, displayName, description, chinese] = row;
        const catalog = { id, marketplace, displayName, description, logo: 'https://example.invalid/logo.svg' };
        const installed = { name, displayName, description, installedFrom: { id, marketplace } };
        const bindings = { Na: catalog, Q: catalog, n: installed, L: catalog, fa: installed, R: catalog,
            f: installed, a: catalog, M: false, T: false, W: false, b: false, l: catalog, t: installed };
        const before = JSON.stringify(bindings);
        for (const [surface, code] of Object.entries(displays)) {
            assert.equal(vm.runInNewContext(helpers + ';(' + code + ')', { ...bindings }), chinese, surface + ': ' + id);
        }
        assert.equal(JSON.stringify(bindings), before, 'display conversion never mutates search or protocol data');
        assert.equal(vm.runInNewContext(helpers + ';(' + displays.detail + ')', {
            fa: { ...installed, description: 'Locally updated description' }, R: catalog,
        }), 'Locally updated description', 'installed detail retains precedence over catalog');
    }

    const cardEnd = body.indexOf(';function Kgc(', end);
    assert.ok(cardEnd > end);
    const card = body.slice(end, cardEnd);
    const createElement = (tag, props, ...children) => ({ tag, props, children });
    const render = vm.runInNewContext('(' + card + ')', {
        B: { createElement }, Qi: (...args) => args.filter(Boolean).join(' '), N2: 'logo', z3: 'highlight', hG: 'link',
    });
    function nodes(node, predicate) {
        if (Array.isArray(node)) return node.flatMap(child => nodes(child, predicate));
        if (!node || typeof node !== 'object') return [];
        return (predicate(node) ? [node] : []).concat((node.children || []).flatMap(child => nodes(child, predicate)));
    }
    for (const query of ['Google', '查询空闲时间', 'Calendar', 'query.*']) {
        const params = { pluginId: 'gcalendar' }, search = { id: 'antigravity-plugins-official/plugin/gcalendar', marketplace: 'antigravity-plugins-official' };
        const onClick = () => {};
        const node = render({ name: 'Google Calendar', description: translate({ ...search, displayName: 'Google Calendar', description: rows.get(search.id)[3] }),
            to: '/customizations/marketplaces/$marketplace/plugins/$pluginId', params, search, searchQuery: query, onClick });
        assert.equal(node.props['data-card-name'], 'Google Calendar');
        const link = nodes(node, item => item.tag === 'link')[0];
        assert.equal(link.props.params, params);
        assert.equal(link.props.search, search);
        assert.equal(link.props.onClick, onClick);
        const highlights = nodes(node, item => item.tag === 'highlight');
        assert.equal(highlights[0].props.text, 'Google Calendar');
        assert.equal(highlights[1].props.text, '查询空闲时间、安排日程并回复活动邀请。');
        assert.ok(highlights.every(item => item.props.query === query), 'Chinese and English queries reach the native highlighter unchanged');
    }
    const empty = render({ name: 'Unknown', description: '' });
    assert.equal(nodes(empty, item => item.tag === 'highlight')[1].props.text, '暂无描述。');
    const highlightStart = body.indexOf('function z3(');
    assert.ok(highlightStart >= 0 && highlightStart < start);
    const highlight = vm.runInNewContext('(' + body.slice(highlightStart, start).trim() + ')', {
        B: { createElement, Fragment: 'fragment' },
    });
    for (const [text, query] of [['Google Calendar', 'Google'], ['查询空闲时间、安排日程并回复活动邀请。', '查询空闲时间']]) {
        const node = highlight({ text, query });
        assert.equal(nodes(node, item => item.tag === 'span')[0].children[0], query);
    }
    assert.equal(nodes(highlight({ text: 'Google Calendar', query: 'query.*' }), item => item.tag === 'span').length, 0);
    assert.ok(body.includes('c=c==="Featured"?"精选":c;var l=B.useId()'));
    assert.ok(body.includes('b({query:D})'), 'marketplace search keeps its original query');
    assert.ok(body.includes('g5(A,H.displayName,H.name,H.description)'), 'installed search still uses original descriptions');
    const legacyDescription = expression('className:"text-xs text-muted-foreground mt-0.5 line-clamp-2"},', ')),B.createElement("div",{className:"ml-4 flex-shrink-0"}');
    for (const description of ['', undefined, 'Third-party description']) {
        assert.equal(vm.runInNewContext(legacyDescription, { z: { plugin: { description } } }), description || '暂无描述。');
    }
    const overview = expression('B.createElement("p",{className:"text-sm text-muted-foreground mb-4"},', '),p&&B.createElement');
    const productName = 'Product / 用户原名';
    assert.equal(vm.runInNewContext('[' + overview + '].join("")', { a: productName }),
        '插件将技能与 MCP 打包在一起，帮助 ' + productName + ' 中的智能体使用 Google 开发者产品。您可以随时在设置中更改选择。');

    let verifiedCatalogEntries = null;
    const bundles = expression('(h5,\n{label:aa?', ',count:Na.length-fb.length');
    for (const aa of [true, false]) {
        assert.equal(vm.runInNewContext('aa?' + bundles, { aa }), aa ? '在插件集中收起' : '在插件集中查看更多');
    }
    const directory = process.env.ANTIGRAVITY_MARKETPLACE_DIR;
    if (directory) {
        verifiedCatalogEntries = 0;
        for (const marketplace of Object.keys(counts)) {
            const catalog = JSON.parse(fs.readFileSync(path.join(directory, marketplace, 'marketplace.json'), 'utf8'));
            assert.equal(catalog.name, marketplace);
            assert.equal(catalog.plugins.length, counts[marketplace]);
            for (const plugin of catalog.plugins) {
                const id = marketplace + '/plugin/' + plugin.name;
                const row = rows.get(id);
                assert.ok(row, 'actual catalog ID covered: ' + id);
                assert.deepEqual(Array.from(row.slice(0, 4)), [marketplace, plugin.name, plugin.displayName, plugin.description]);
                assert.equal(translate({ id, marketplace, displayName: plugin.displayName, description: plugin.description }), row[4]);
                verifiedCatalogEntries++;
            }
        }
        assert.equal(verifiedCatalogEntries, 67);
    }
    return { catalogEntries: rows.size, displayPaths: Object.keys(displays).length, verifiedCatalogEntries };
};
