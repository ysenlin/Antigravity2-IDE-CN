'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { loadRuleSet } = require('../rules_loader');
const previousRules = require('../translations/rules/agy_hub_web_1530/03-dynamic-surfaces-and-marketplace-1530.json');
const marketRules = require('../translations/rules/agy_hub_web_1531/05-marketplace.json');

const sourceSha256 = 'a389c23caf6e85c90bd2ecc427cd01c463abdfa788fc6a728538777e60a2619f';
const docs = Object.freeze({
    id: 'antigravity-plugins-official/plugin/gdocs',
    marketplace: 'antigravity-plugins-official',
    kind: Object.freeze({ case: 'plugin' }),
    displayName: 'Google Docs',
    description: 'Read, draft, and edit docs.',
    logo: 'https://example.invalid/docs.svg',
});
const docsChinese = '阅读、起草和编辑文档。';
const installedDocs = Object.freeze({
    installedFrom: Object.freeze({ id: docs.id, marketplace: docs.marketplace }),
    name: 'gdocs',
    displayName: docs.displayName,
    description: docs.description,
});

function fragment(source, start, end) {
    const first = source.indexOf(start);
    assert.ok(first >= 0, start);
    const last = source.indexOf(end, first + start.length);
    assert.ok(last >= 0, end);
    return source.slice(first, last);
}

function loadMarketHelpers(candidate) {
    const context = vm.createContext({
        H: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
        chrome: { i18n: { getMessage: (key, args = []) => [key, ...args].join(':') } },
    });
    vm.runInContext(fragment(candidate, 'const _agZhHubCatalogDescriptions=new Map(', 'function c4({'), context);
    return context;
}

test('1.5.31 preserves exact descriptions for the 1.5.30 verified plugin identities', () => {
    const previous = previousRules.find(([, target]) => target.startsWith('const _agZhHubCatalogDescriptions='));
    const table = fragment(previous[1], 'const _agZhHubCatalogDescriptions=new Map(', ');function')
        .slice('const _agZhHubCatalogDescriptions=new Map('.length);
    const context = loadMarketHelpers(marketRules[0][1]);
    const catalogDescription = vm.runInContext('_agZhHubCatalogDescription', context);
    for (const [id, [marketplace, , displayName, description, translated]] of JSON.parse(table)) {
        const plugin = Object.freeze({ id, marketplace, displayName, description, kind: docs.kind });
        assert.equal(catalogDescription(plugin), translated, id);
        assert.equal(catalogDescription({ ...plugin, kind: { case: 'skill' } }), description, id);
    }
});

test('[hub-upgrade:plugin-marketplace] official agy 1.5.31 marketplace candidate keeps display and catalog identities separate', async t => {
    const sample = process.env.ANTIGRAVITY_HUB_1531_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.31 HTTP frontend required');
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1531;
    const original = fs.readFileSync(sample);
    const candidate = compileHubSource(original, rules, sourceSha256, rules.map(() => 1)).toString('utf8');
    new vm.Script(candidate);
    const context = loadMarketHelpers(candidate);
    const renderProps = (parameters, from, to) =>
        vm.runInContext('(' + parameters + ')=>(' + fragment(candidate, from, to) + '})', context);

    await t.test('[hub-check:plugin-marketplace/cards-and-groups]', () => {
        const summary = vm.runInNewContext(
            fragment(candidate, 'function SId({memberCount:', 'function TId(') +
            ';(g,fa,ma,Y,ca)=>({' + fragment(candidate, 'Ba={summary:g?', ',cautionMessage:MKc(ea)').slice(4) + '}).summary',
            { EKc: value => value, j4: count => count + ' 个插件', Z: { memberCount: 3 }, na: false, qa: 0, ka: 1 }
        );
        assert.equal(summary(true, true), '3 个插件。由您的组织管理。');
        assert.equal(summary(true, false), '3 个插件。由您的组织管理。停用插件包也会停用其中的插件。');
        assert.equal(summary(false, false, true), '3 个插件。停用或移除插件包只影响由该插件包安装的插件。');
        assert.equal(summary(false, false, false, true), '\u00a0');
        assert.equal(summary(false, false, false, false, 2), '3 个插件。添加插件包将安装 2 个插件，已安装的插件保持不变。');
        const status = vm.runInNewContext(fragment(candidate, 'function rXd(', ';var sXd=') + ';rXd');
        assert.equal(status({ isStarting: true }), '正在启动…');
        assert.equal(status({ isReady: true, toolCount: 2, signInCount: 1 }), '2 个工具 · 登录以使用更多工具');
        assert.ok(candidate.includes('u("无法加载插件，请重试。")'));
        const browseCard = renderProps('kb,tc,be', '{key:tc,name:be,description:', ',userCount:');
        const figma = Object.freeze({
            ...docs, id: 'antigravity-plugins-partners/plugin/figma', displayName: 'Figma',
            marketplace: 'antigravity-plugins-partners',
            description: 'Turn Figma designs into production code, map components with Code Connect, and create or edit Figma files in Antigravity.',
        });
        assert.equal(browseCard(docs, docs.id, docs.displayName).description, docsChinese);
        assert.match(browseCard(figma, figma.id, figma.displayName).description, /生产代码/);
        assert.equal(browseCard(docs, docs.id, docs.displayName).name, docs.displayName);
        assert.equal(browseCard(docs, docs.id, docs.displayName).logo, docs.logo);

        const bundleCard = renderProps('Ua,Sa,ab,g,hb,h', '{key:Sa.id,name:ab,description:', ',userCount:');
        const bundleState = Object.freeze({ id: docs.id, isSkill: false });
        assert.equal(bundleCard(docs, bundleState, docs.displayName, false).description, docsChinese);
        const memberFromInstalledBundle = Object.freeze({ ...docs, kind: { case: undefined } });
        assert.equal(bundleCard(memberFromInstalledBundle, bundleState, docs.displayName, false, installedDocs).description, docsChinese);
        assert.equal(bundleCard(docs, { ...bundleState, isSkill: true }, docs.displayName, false).description, docs.description);
        assert.equal(bundleCard(memberFromInstalledBundle, bundleState, docs.displayName, true, installedDocs).description, docs.description);
        assert.equal(bundleCard(memberFromInstalledBundle, bundleState, docs.displayName, false, installedDocs, {}).description, docs.description);
        const customNameMember = { ...memberFromInstalledBundle, displayName: 'Different name' };
        assert.equal(bundleCard(customNameMember, bundleState, customNameMember.displayName, false, installedDocs).description, docs.description);

        const featured = vm.runInContext('(a,H,b)=>H.createElement("p",{"data-testid":b?\n' +
            fragment(candidate, '"featured-carousel-description":void 0,', ',H.createElement("div",{ref:k'), context);
        const shown = featured({ item: docs, description: docs.description }, context.H, true);
        assert.equal(shown.children[0], docsChinese);
        assert.equal(shown.props.title, docsChinese);
        const raw = '  Third-party text  ';
        const display = raw.trim();
        assert.equal(featured({ item: { ...docs, description: raw }, description: display }, context.H, true).children[0], display);
        assert.equal(featured({ item: docs, description: 'Different text' }, context.H, true).children[0], 'Different text');

        const renderShelf = vm.runInContext('(kb)=>{const ' +
            fragment(candidate, '[_agShelfTitle,_agShelfDesc]=', ',H.createElement("div",{className:"grid gap-2 grid-cols-1 sm:grid-cols-2"}') +
            ')}', context);
        const group = Object.freeze({
            id: 'developer-tools', displayName: 'Developer Tools',
            description: 'APIs, services, and tools to build, test, secure, and run your apps.',
        });
        assert.equal(renderShelf(group).props.key, group.id);
        assert.equal(renderShelf(group).props['aria-label'], '开发者工具');
        assert.equal(renderShelf(group).children[0].children[1].children[0], '用于构建、测试、保护和运行应用的 API、服务和工具。');
        assert.equal(renderShelf({ ...group, id: 'third-party' }).props['aria-label'], group.displayName);
        assert.equal(renderShelf({ ...group, description: 'User-defined text' }).children[0].children[1].children[0], 'User-defined text');
        assert.equal(renderShelf({ id: 'more', displayName: 'More Plugins', description: 'Explore other marketplace plugins' }).props['aria-label'], '更多插件');

        const chipExpression = fragment(candidate, 'chips:C&&x?', ',onInputClick:');
        const makeChip = vm.runInContext('(C,x,D,B)=>({' + chipExpression + '}).chips', context);
        const close = [], removalLabel = '移除筛选条件';
        const [chip] = makeChip(true, { id: group.id, label: group.displayName }, removalLabel, x => close.push(x));
        assert.equal(chip.label, '开发者工具');
        assert.equal(chip.removeLabel, removalLabel);
        chip.onRemove();
        assert.deepEqual(close, [null]);
        assert.equal(makeChip(true, { id: 'third-party', label: group.displayName }, removalLabel)[0].label, group.displayName);
        assert.equal(makeChip(false, null, removalLabel).length, 0);
        for (const [id, label, translated] of [
            ['google-workspace', 'Google Workspace', 'Google Workspace'],
            ['build-with-google', 'Build with Google', '使用 Google 平台开发'],
            ['design-creative-media', 'Design, Creative & Media', '设计、创意与媒体'],
            ['science', 'Science', '科学研究'],
            ['productivity-project-management', 'Productivity & Project Management', '效率与项目管理'],
            ['cloud-hosting-deployment', 'Cloud Hosting & Deployment', '云托管与部署'],
            ['developer-tools', 'Developer Tools', '开发者工具'],
            ['business', 'Business', '业务'],
            ['more', 'More Plugins', '更多插件'],
        ]) assert.equal(makeChip(true, { id, label }, removalLabel)[0].label, translated);
        const categoryMenu = vm.runInContext('(h,d,b)=>[{' +
            fragment(candidate, 'onCheckedChange:k=>{d(h.id,k);b(k?h:null)}', ')))))};var t8d=') +
            ']', context);
        const selection = Object.freeze({ id: group.id, label: group.displayName });
        const changes = [];
        const [props, menuText] = categoryMenu(selection, (...args) => changes.push(args), value => changes.push(value));
        assert.equal(menuText, '开发者工具');
        props.onCheckedChange(true);
        assert.deepEqual(changes, [[group.id, true], selection]);
    });

    await t.test('[hub-check:plugin-marketplace/identity-and-remote]', () => {
        const browseCard = renderProps('kb,tc,be', '{key:tc,name:be,description:', ',userCount:');
        for (const changes of [
            { marketplace: 'third-party' }, { id: 'custom/plugin/gdocs' }, { displayName: 'My Google Docs' },
            { kind: undefined }, { kind: { case: 'skill' } }, { description: docs.description + ' ' },
        ]) {
            const item = Object.freeze({ ...docs, ...changes });
            assert.equal(browseCard(item, item.id, item.displayName).description, item.description);
        }

        const installedCard = renderProps('E,XV', '{key:XV(E),name:E.displayName||E.name,description:', ',params:');
        assert.equal(installedCard(installedDocs, () => 'installed-path').description, docsChinese);
        for (const changes of [
            { installedFrom: undefined }, { installedFrom: { id: docs.id, marketplace: 'third-party' } },
            { name: 'user-plugin' }, { displayName: 'User-controlled name' }, { bundleMembers: [docs.id] },
        ]) {
            assert.equal(installedCard({ ...installedDocs, ...changes }, () => 'installed-path').description, docs.description);
        }
        const detailDescription = vm.runInContext('(ka,W,uf)=>{const ' +
            fragment(candidate, 'Of=_agZhHubInstalledDescription(', ',tg=ka?.logo||W?.logo') + ';return Of}', context);
        assert.equal(detailDescription(installedDocs, undefined, 'fallback'), docsChinese);
        assert.equal(detailDescription(undefined, docs, 'fallback'), docsChinese);
        assert.equal(detailDescription({ description: 'Local description' }, docs, 'fallback'), 'Local description');
        assert.equal(detailDescription(undefined, null, 'fallback'), 'fallback');
        assert.ok(candidate.includes('className:"text-muted-foreground leading-relaxed m-0"},Z.description||Na))'));

        const gitHub = Object.freeze({
            pluginId: 'github', displayName: 'GitHub', description: 'Access and clone GitHub repositories in remote projects',
            logoUri: 'https://example.invalid/github.svg',
        });
        const remote = Object.freeze({ source: 'remote' });
        const direct = renderProps('a,d,p6d', '{key:a.pluginId,name:d,description:', ',searchQuery:b,action:a.connected');
        const group = renderProps('Y,Z,t8d', '{key:Y.name,name:Z,description:', ',searchQuery:p,\nbadge:a');
        for (const render of [direct, item => group({ ...item, name: item.pluginId, logo: item.logoUri }, item.displayName, remote)]) {
            const result = render(gitHub, gitHub.displayName, remote);
            assert.equal(result.description, '在远程项目中访问和克隆 GitHub 仓库');
            assert.equal(result.params.pluginId, 'github');
            assert.equal(result.search, remote);
            assert.equal(result.logo, gitHub.logoUri);
            for (const changes of [{ pluginId: 'custom' }, { displayName: 'Other connector' }, { description: 'Private connector text' }]) {
                const other = Object.freeze({ ...gitHub, ...changes });
                assert.equal(render(other, other.displayName, remote).description, other.description);
            }
        }
    });
});
