'use strict';

const assert = require('node:assert/strict');

function findNode(tree, predicate) {
    if (Array.isArray(tree)) {
        for (const child of tree) {
            const found = findNode(child, predicate);
            if (found) return found;
        }
    } else if (tree?.component) {
        if (predicate(tree)) return tree;
        return findNode(tree.children, predicate);
    }
}

function byTestId(tree, id) {
    const node = findNode(tree, item => item.props?.['data-testid'] === id);
    assert.ok(node, id);
    return node;
}

function checkKeyboard({ render, raw, candidate }, isMac) {
    const actions = [];
    const original = render(raw, isMac, []);
    const panel = render(candidate, isMac, actions);
    assert.equal(panel.props.title, '快捷键');
    const chords = text => text.match(/(?:[⌘⌥⇧]+(?:\[\/\]|[A-Z,])|Ctrl\+(?:Shift\+|Alt\+)?(?:\[\/\]|[A-Z,]))/g);
    for (const [id, label, description] of [
        ['vscode', 'VS Code 默认', '沿用 VS Code 标准快捷键'],
        ['agy', 'Antigravity（AGY）风格', '使用 Antigravity 独立版组合键'],
    ]) {
        const row = byTestId(panel, 'scheme-option-' + id);
        const oldRow = byTestId(original, 'scheme-option-' + id);
        assert.equal(row.props.value, oldRow.props.value);
        assert.equal(row.props['aria-label'], label);
        const details = findNode(row, item => item.props?.id === row.props['aria-describedby']).children[0];
        const previous = findNode(oldRow, item => item.props?.id === oldRow.props['aria-describedby']).children[0];
        assert.ok(details.includes(description));
        assert.ok(details.includes(isMac ? '⌘' : 'Ctrl+'));
        assert.deepEqual(chords(details), chords(previous));
        assert.doesNotMatch(details, /Focus Input|New Conversation|Picker|, Settings/);
    }
    assert.ok(findNode(panel, item => item.children.includes('推荐')));
    const group = findNode(panel, item => item.component === 'schemeGroup');
    assert.equal(group.props['aria-label'], '快捷键方案');
    group.props.onValueChange('agy');
    group.props.onValueChange('vscode');
    byTestId(panel, 'open-vscode-keybindings-btn').props.onClick();
    assert.deepEqual(actions, ['agy', 'vscode', 'open']);
}

const searchLabels = new Map([['Conversations', '会话'], ['Files', '文件'], ['Code Search', '代码搜索'],
    ['Projects', '项目'], ['Commands', '命令']]);

const granted = Object.freeze({ scope: 2, projectId: 'project-123', projectName: 'Project / English',
    grant: 'plugin:write:project-123', description: 'User-supplied grant description', anyResource: true,
    plugin: 'Example Plugin', action: 'write', actionLabel: 'Custom Action' });
const fallback = Object.freeze({ ...granted, projectName: undefined, resourceName: 'Custom resource name' });
const included = Object.freeze({ ...granted, scope: 3, grant: 'included-resource', description: 'Provider permission' });

function marketplaceFixture() {
    const catalogs = [
        ['antigravity-plugins-official', 'looker', 'Looker',
            'Connect to your managed Looker MCP server to explore data, run saved Looks, build dashboards, and validate LookML.', /连接到您托管的 Looker/],
        ['antigravity-plugins-partners', 'n8n-skills', 'n8n',
            'Build, test, and manage n8n workflows and Agents through your instance MCP server. Use official skills for node setup, credentials, and debugging.', /通过您的 n8n 实例/],
        ['antigravity-plugins-partners', 'descrybe-legal-engine', 'Descrybe Legal Engine',
            'Research U.S. case law, statutes, regulations, and court rules. Find authorities, check quotations against opinions, and see how later courts cite a case.', /研究美国判例法/],
        ['antigravity-plugins-partners', 'midpage', 'Midpage Legal Research',
            'Research US case law, statutes, and regulations, plus live dockets from federal and state courts. A Midpage account is required.', /查询联邦及州法院的实时案卷/],
    ];
    const entries = catalogs.map(([marketplace, id, displayName, description]) => Object.freeze({
        id: `${marketplace}/plugin/${id}`, marketplace, displayName, description,
    }));
    const more = Object.freeze({ id: 'more', displayName: 'More Plugins',
        description: 'Explore other marketplace customizations', items: entries, nextPageToken: 'cursor' });
    const unknown = Object.freeze({ ...more, id: 'third-party-category', items: [] });
    const developer = Object.freeze({ ...unknown, id: 'developer-tools', displayName: 'Developer Tools',
        description: 'APIs, services, and tools to build, test, secure, and run your apps.' });
    const categories = [Object.freeze({ id: more.id, label: more.displayName }),
        Object.freeze({ id: unknown.id, label: unknown.displayName })];
    const selections = [];
    const log = [];
    return { catalogs, entries, more, unknown, developer, categories, selections, log, query: '', controls: {} };
}

function marketplaceSection(view, id) {
    return findNode(view.market({}), node => node.component === 'section' && node.props.key === id);
}

function checkCatalog({ view, entries, catalogs, more }, slug) {
    const index = catalogs.findIndex(([, id]) => id === slug);
    assert.notEqual(index, -1, `Missing marketplace fixture ${slug}`);
    const entry = entries[index];
    const element = findNode(marketplaceSection(view, more.id), node => node.component === view.card && node.props.key === entry.id);
    const card = view.card(element.props);
    const route = findNode(card, node => node.component === 'link').props;
    assert.equal(route.to, '/customizations/plugins/$pluginId');
    assert.equal(route.params.pluginId, entry.id);
    assert.equal(route.search.marketplace, entry.marketplace);
    assert.equal(element.props.name, entry.displayName);
    assert.match(element.props.description, catalogs[index][4]);
    assert.equal(card.props['data-card-name'], entry.displayName);
    assert.ok(findNode(card, node => node.component === 'highlight' && node.props.text === element.props.description));
    assert.equal(typeof findNode(card, node => node.component === 'install').props.onInstall, 'function');
    for (const unknownEntry of [{ ...entry, marketplace: 'third-party' }, { ...entry, id: 'third-party' },
        { ...entry, displayName: 'Unrecognized product' }, { ...entry, description: 'Unrecognized description' }]) {
        assert.equal(view.description(unknownEntry), unknownEntry.description);
    }
}

module.exports = {
    marketplaceFixture,
    surfaceChecks: {
        'keyboard-profiles': {
            'mac-bindings'(fixture) {
                checkKeyboard(fixture, true);
            },
            'windows-bindings'(fixture) {
                checkKeyboard(fixture, false);
            },
        },
        'quick-search': {
            'category-labels'({ view }) {
                assert.deepEqual(Array.from(view.groups[0].items, ({ item }) => item.id), [...searchLabels.keys()]);
                for (const { item } of view.groups[0].items) {
                    assert.equal(item.label, item.id);
                    const row = byTestId(view.item({ item }), 'fastpick-item-' + item.id);
                    assert.equal(findNode(row, node => node.component === 'match').props.text, searchLabels.get(item.id));
                }
            },
            'bilingual-query'({ view }) {
                const palette = view.palette({ query: '', categories: view.groups, showUnifiedSearch: false });
                for (const { item } of view.groups[0].items) {
                    const chinese = searchLabels.get(item.id);
                    for (const query of [item.id, chinese]) {
                        assert.ok(palette.props.scorer.filter(query, item));
                        assert.ok(palette.props.scorer.score(query, item).score > 0);
                    }
                    assert.equal(palette.props.scorer.filter(chinese, { label: item.id }), false);
                }
            },
            'prefix-and-selection'({ view, selected }) {
                for (const { item } of view.groups[0].items) item.onSelect();
                const prefix = view.prefix({ prefix: view.metadata.Commands, onPrefixChange: option => selected.push(option.title) });
                const menu = findNode(prefix, item => item.component === 'prefixSelect');
                assert.equal(menu.props.value, 'Commands');
                assert.equal(byTestId(prefix, 'fastpick-prefix-option-Files').children[0], '文件');
                menu.props.onValueChange('Files');
                assert.deepEqual(selected, [...searchLabels.keys(), 'Files']);
                assert.deepEqual(Array.from(view.metadata.Commands.prefix), ['commands:', '>']);
            },
            'result-groups-and-recent'({ view }) {
                const external = { item: { id: '/repo/Commands', label: 'Commands', description: '/repo/Commands' } };
                const grouped = view.unifiedResults([['Commands', [external], void 0, true],
                    ['Commands', [external], true]], 'command');
                assert.deepEqual(Array.from(grouped, group => [group.id, group.barrier.label, group.items[0].item]),
                    [['Commands', '命令', external.item], ['Commands', 'Commands', external.item]]);
                const recent = view.defaultResults([], [{ item: external.item }], []);
                assert.equal(recent[0].barrier.label, '最近会话');
                assert.equal(findNode(view.item(recent[0].items[1]), item => item.component === 'match').props.text, '查看全部');
                const untitled = view.searchHit({ title: '', snippet: '', cascadeId: 'conversation-id' });
                assert.equal(untitled.item.id, 'conversation-id');
                assert.equal(findNode(view.item(untitled), item => item.component === 'match').props.text, '未命名会话');
            },
        },
        'plugin-permissions': {
            'grant-scope-and-names'({ view, candidate }) {
                const onRevoke = async () => true;
                const row = view.row({ grant: granted, onRevoke });
                assert.equal(row.props.title, granted.grant);
                assert.equal(byTestId(row, 'plugin-permission-name').children[0], '任意资源');
                assert.ok(findNode(row, node => node.children.includes('在 Project / English 中允许')));
                const alternate = view.row({ grant: fallback, onRevoke });
                assert.equal(byTestId(alternate, 'plugin-permission-name').children[0], 'Custom resource name');
                assert.ok(findNode(alternate, node => node.children.includes('在 project-123 中允许')));
                assert.match(candidate, /"data-testid":"plugin-permissions-row",label:"插件权限"/);
            },
            'revoke'({ view }) {
                const revoked = [];
                const onRevoke = async value => { revoked.push(value); return true; };
                const row = view.row({ grant: granted, onRevoke });
                const revokeButton = findNode(row, node => node.component === 'button');
                assert.equal(revokeButton.props['aria-label'], '撤销：User-supplied grant description');
                revokeButton.props.onClick();
                assert.equal(revoked[0], granted);
            },
            'declared-and-provider'({ view }) {
                const onRevoke = async () => true;
                const page = view.page({ grants: [granted, included], onRevoke, groupByPlugin: true, error: 'Upstream diagnostic' });
                const allowed = byTestId(page, 'plugin-permissions-allowed');
                assert.ok(findNode(allowed, node => node.children.includes('您已授予')));
                assert.ok(findNode(allowed, node => node.children.includes('Example Plugin')));
                const revokeGroup = findNode(allowed, node => node.props?.grants?.[0] === granted);
                assert.equal(revokeGroup.props.label, 'Custom Action');
                assert.equal(revokeGroup.props.onRevoke, onRevoke);
                const defaults = byTestId(page, 'plugin-permissions-included');
                const declared = byTestId(defaults, 'plugin-permission-default-row');
                assert.equal(declared.props.title, included.grant);
                assert.ok(declared.children.some(child => typeof child === 'string' && child.includes('Provider permission')));
                assert.equal(findNode(defaults, node => node.component === 'button'), undefined);
                assert.equal(findNode(page, node => node.props?.role === 'alert').children[0], 'Upstream diagnostic');
            },
            async 'bulk-revoke'({ view }) {
                const bulk = [];
                const group = view.group({ label: 'Custom Action', grants: [granted, fallback], onRevoke: async value => {
                    bulk.push(value);
                    return false;
                } });
                const dialog = findNode(group, node => node.component === 'confirmDialog');
                assert.equal(dialog.props.title, '全部撤销：Custom Action');
                assert.equal(byTestId(dialog, 'confirm-revoke-all').children[0], '全部撤销');
                dialog.props.onSubmit();
                await new Promise(resolve => setImmediate(resolve));
                assert.deepEqual(bulk, [granted], 'bulk revoke stops after the first rejected grant');
            },
        },
        'plugin-marketplace': {
            'shelf-rendering'({ view, more, developer, unknown }) {
                const section = marketplaceSection(view, more.id);
                assert.equal(section.props['aria-label'], '更多插件');
                assert.equal(findNode(section, node => node.component === 'h2').children[0], '更多插件');
                assert.equal(findNode(section, node => node.component === 'p').children[0], '探索插件市场中的其他自定义项');
                assert.equal(marketplaceSection(view, developer.id).props['aria-label'], '开发者工具');
                assert.equal(marketplaceSection(view, unknown.id).props['aria-label'], unknown.displayName);
            },
            'browse-more'({ view, more, selections, log }) {
                const button = findNode(marketplaceSection(view, more.id), node => node.component === 'showMore');
                assert.equal(button.props.label, '在 更多插件 中查看更多');
                const selectionStart = selections.length;
                const logStart = log.length;
                button.props.onClick();
                assert.deepEqual(selections.slice(selectionStart).map(({ id, label }) => [id, label]), [[more.id, more.displayName]]);
                assert.deepEqual(log.slice(logStart), [['shelf', 'more']]);
            },
            'catalog-looker'(fixture) {
                checkCatalog(fixture, 'looker');
            },
            'catalog-n8n'(fixture) {
                checkCatalog(fixture, 'n8n-skills');
            },
            'catalog-descrybe'(fixture) {
                checkCatalog(fixture, 'descrybe-legal-engine');
            },
            'catalog-midpage'(fixture) {
                checkCatalog(fixture, 'midpage');
            },
            'category-filter'({ view, categories, selections, log, unknown }) {
                const filters = view.filter({ category: categories[0], onCategoryChange: value => selections.push(value) });
                const option = byTestId(filters, 'marketplace-category-option-more');
                assert.equal(option.children[0], '更多插件');
                assert.equal(option.props.checked, true);
                assert.equal(byTestId(filters, 'marketplace-category-option-third-party-category').children[0], unknown.displayName);
                const selectionStart = selections.length;
                const logStart = log.length;
                option.props.onCheckedChange(true);
                const changes = selections.slice(selectionStart);
                assert.equal(changes.length, 1);
                assert.equal(changes[0], categories[0]);
                assert.deepEqual(log.slice(logStart), [['more', true]]);
            },
            'ranking'(fixture) {
                const { view } = fixture;
                fixture.query = 'Looker';
                try {
                    assert.equal(byTestId(view.market({}), 'marketplace-ranking-label').children[0], '优先显示热门匹配项');
                } finally {
                    fixture.query = '';
                }
            },
            'remove-action'({ view }) {
                const name = 'Fixture Plugin';
                let removals = 0;
                const onUninstall = () => { removals++; };
                const menu = view.actions({ name, canUninstall: true, onUninstall });
                const trigger = findNode(menu, node => node.component === 'button');
                assert.equal(trigger.props['aria-label'], name + ' 的更多操作');
                const remove = findNode(menu, node => node.component === 'menuAction' && node.props.onClick === onUninstall);
                assert.ok(findNode(remove, node => node.component === 'span' && node.children.includes('移除')));
                remove.props.onClick();
                assert.equal(removals, 1);
                assert.equal(view.actions({ name, canUninstall: false, onUninstall }), null);
            },
            'organization-policy'(fixture) {
                const { view } = fixture;
                const controls = view.policy({ adminControlsApplicable: true, pluginControls: { marketplaceDisabled: true } }, false);
                assert.equal(controls.pluginsDisabled, false);
                assert.equal(controls.marketplaceDisabled, true);
                fixture.controls = controls;
                try {
                    assert.equal(byTestId(view.market({}), 'plugin-controls-note').children[0], '您的组织已停用插件市场。');
                } finally {
                    fixture.controls = {};
                }
                assert.equal(view.policy(undefined, true).pluginControlsReason, '加载组织策略后才能使用插件。');
                assert.match(view.policy({ adminControlsApplicable: true, pluginControls: { pluginsDisabled: true } }, false)
                    .pluginControlsReason, /^您的组织已停用插件。(?:内置插件仍保持启用。)?$/);
                assert.equal(view.policy(undefined, false).pluginControlsReason, undefined);
            },
        },
    },
};
