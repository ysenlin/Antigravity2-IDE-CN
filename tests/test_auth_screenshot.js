'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { buildCandidates, HUB_IDENTITY } = require('../patch_core');
const { createHubLoader } = require('../hub_loader');
const { loadRuleSet } = require('../rules_loader');

const projectDir = path.resolve(__dirname, '..');
const sampleDir = process.env.ANTIGRAVITY_SAMPLE_DIR;

async function renderHub(source, product, rules, t) {
    const binary = Buffer.from('offline extension identity fixture');
    const loader = createHubLoader({
        ...HUB_IDENTITY,
        report: false,
        rules,
        expectedAgySha512: crypto.createHash('sha512').update(binary).digest('hex'),
    }, require, {
        checkOwner: async () => 'offline owner fixture',
        readBinary: async () => binary,
        readProduct: async () => product,
        fetchSource: async () => source,
    });
    t.after(() => loader.dispose());
    const result = await new Promise(resolve => loader.redirect({
        method: 'GET', resourceType: 'script', url: 'http://127.0.0.1:1234/main.js',
        frame: { url: 'http://127.0.0.1:1234/settings-standalone' },
    }, resolve));
    assert.ok(result.redirectURL, `indexed HTTP rules must consume the fixed source: ${JSON.stringify(result)}`);
    return new Promise((resolve, reject) => http.get(result.redirectURL, response => {
        assert.equal(response.statusCode, 200);
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks).toString()));
    }).on('error', reject));
}

test('2.6.0 authentication and conversation screenshot leaves translate without changing actions', async t => {
    if (!sampleDir) return t.skip('explicit fixed 2.6.0 sample required');
    const nativeSource = fs.readFileSync(path.join(sampleDir, 'extensions/agy/vscode/extension.js'), 'utf8');
    const hubSource = fs.readFileSync(path.join(sampleDir, 'agy_hub_web/main.js'), 'utf8');
    const product = JSON.parse(fs.readFileSync(path.join(sampleDir, 'product.json'), 'utf8'));
    const candidates = buildCandidates({
        installDir: sampleDir,
        packageDir: projectDir,
        backupRoot: path.join(require('node:os').tmpdir(), 'ag-t17-must-not-write'),
        languagePacksPath: path.join(require('node:os').tmpdir(), 'ag-t17-no-languagepacks.json'),
        isProcessRunning: () => false,
    });
    assert.equal(candidates.ok, true, candidates.reason);
    const nativeOutput = candidates.files['extensions/agy/vscode/extension.js'].toString();
    const hubRules = loadRuleSet(projectDir).rules.agy_hub_web;
    const hubOutput = await renderHub(hubSource, product, hubRules, t);

    assert.equal(nativeOutput.includes('b.title=`${m} Settings`'), false);
    assert.ok(nativeOutput.includes('b.title=`${m} 设置`'), 'the editor tab title keeps its dynamic brand prefix');
    for (const text of [
        '"Authentication Required"',
        '"Please sign in using the Antigravity sidebar panel to view this page."',
        '"data-testid":"unauthenticated-open-panel",onClick:a},"Open ",pQ," panel"',
        '"Continue with Google"),g&&B.createElement(Buc,{onClick:g})',
        '"Having trouble signing in?"));var Duc=',
        'B.createElement(CB,{variant:"ghost",size:"icon-sm","data-tooltip-id":Ta,"aria-label":"New Conversation",\nclassName:"hover:bg-sidebar-secondary",onClick:()=>{ib("outside-of-project")}}',
        'place:"top"},"New Conversation")),[ib,Ta]',
        'f==="location"?"Conversations":xa',
    ]) assert.equal(hubOutput.includes(text), false, `untranslated screenshot source remains: ${text}`);
    assert.ok(hubOutput.includes('className:"text-lg font-semibold text-foreground"},"需要身份验证"),B.createElement("p",{className:"text-sm text-muted-foreground"},"请使用 Antigravity 侧边栏面板登录以查看此页面。"'));
    assert.ok(hubOutput.includes('"data-testid":"unauthenticated-open-panel",onClick:a},"打开 ",pQ," 面板"'));
    assert.ok(hubOutput.includes('title:"继续使用 Google"},l?B.createElement(Us,{name:"check_circle",size:16,className:"flex-shrink-0"})'));
    assert.ok(hubOutput.includes('B.createElement(Duc,null)),"继续使用 Google"),g&&B.createElement(Buc,{onClick:g})'));
    assert.ok(hubOutput.includes('disabled:k,className:"text-xs text-muted-foreground hover:text-foreground underline bg-transparent border-none outline-none cursor-pointer p-0 font-normal disabled:opacity-50 disabled:cursor-not-allowed"},\n"登录遇到问题？"'));
    assert.ok(hubOutput.includes('"aria-label":"新建会话",\nclassName:"hover:bg-sidebar-secondary",onClick:()=>{ib("outside-of-project")}'));
    assert.ok(hubOutput.includes('place:"top"},"新建会话")),[ib,Ta]'));

    assert.match(nativeOutput, /b\.text="Antigravity - Settings";b\.tooltip="Open Antigravity Settings";b\.command="antigravity\.openSettings"/);
    assert.ok(hubOutput.includes('tooltipKeybinding:x?.keybindings'));
    assert.ok(hubOutput.includes('f==="location"?"会话":xa'), 'the current history header uses the existing screenshot title rule');
    assert.ok(hubOutput.includes('"Continue with SSO"'));
    assert.ok(hubOutput.includes('"Conversation 3"'));
    new vm.Script(nativeOutput, { filename: 'agy-vscode-extension.js' });
    new vm.Script(hubOutput, { filename: 'agy-hub-main.js' });
});

test('MCP server controls and plugin creation labels stay localized without changing data or actions', async t => {
    if (!sampleDir) return t.skip('explicit fixed 2.6.0 sample required');
    const source = fs.readFileSync(path.join(sampleDir, 'agy_hub_web/main.js'), 'utf8');
    const product = JSON.parse(fs.readFileSync(path.join(sampleDir, 'product.json'), 'utf8'));
    const output = await renderHub(source, product, loadRuleSet(projectDir).rules.agy_hub_web, t);

    assert.ok(output.includes('title:"MCP 服务器",count:H?void 0:Pa.length'));
    assert.ok(output.includes('`${F} 个工具已启用`:`${a.tools.length} 个工具已停用`'));
    assert.ok(output.includes('onClick:O=>{O.preventDefault();O.stopPropagation();p()}'));
    assert.ok(output.includes('"认证"'));
    assert.ok(output.includes('"重启"'));
    assert.ok(output.includes('f?\n"禁用":"启用"'));
    assert.ok(output.includes('"删除"'));
    assert.ok(output.includes('"错误：",M'));
    assert.ok(output.includes('B.createElement("span",null,"创建"))'));

    const events = [];
    const B = {
        Fragment: 'Fragment',
        useState: value => [value, () => {}],
        useCallback: callback => callback,
        createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    };
    const context = {
        B, K: { McpServerStatus: { ERROR: 'error', PENDING: 'pending', DISABLED_BY_ADMIN: 'admin-disabled' } },
        Qi: (...values) => values.filter(Boolean).join(' '), Wxb: () => false, mhc: () => 'Status',
        lhc: 'ErrorDetails', fx: 'Spinner', u3: 'Badge', CB: 'Button', Us: 'Icon',
        nhc: 'McpServerRow',
        $S: 'Menu', aT: 'MenuTrigger', bT: 'MenuContent', cT: 'MenuItem', AB: 'Tooltip',
    };
    function compile(source, start, end) {
        const begin = source.indexOf(start), finish = source.indexOf(end, begin);
        assert.ok(begin >= 0 && finish > begin, `${start} component required`);
        return vm.runInNewContext(`(${source.slice(begin, finish)})`, context);
    }
    function findElements(node, type, result = []) {
        if (Array.isArray(node)) for (const child of node) findElements(child, type, result);
        else if (node && typeof node === 'object') {
            if (node.type === type) result.push(node);
            findElements(node.children, type, result);
        }
        return result;
    }
    function texts(node, result = []) {
        if (Array.isArray(node)) for (const child of node) texts(child, result);
        else if (typeof node === 'string' || typeof node === 'number') result.push(String(node));
        else if (node && typeof node === 'object') texts(node.children, result);
        return result;
    }
    const listServers = compile(output, 'function ohc(', ';function K3(');
    const renderServer = compile(output, 'function nhc(', ';function ohc(');
    const backendError = 'calling "initialize": sending "initialize": rejected by transport: Post "https://mcp.context7.com/mcp": EOF';
    function getRow({ count = 1, status = 'error', allowed = true } = {}) {
        const serverName = 'context7';
        const tools = Array.from({ length: Math.max(1, count) }, (_, index) => ({ name: `tool-${index}` }));
        const state = {
            spec: { serverName, originalServerName: serverName, disabled: false,
                disabledTools: count === 0 ? tools.map(tool => tool.name) : [] },
            status, error: backendError, tools, authUrl: 'https://auth.example.test/oauth?server=context7',
            hasAuthToken: false,
        };
        const props = listServers({
            mcpStates: [state], expandedServers: new Set([serverName]), onExpandedChange() {},
            onAuthorize: url => events.push(['authorize', url]),
            onToggle: (...args) => events.push(['toggle', ...args]),
            onToolToggle: (...args) => events.push(['tool', ...args]),
            onDelete: name => events.push(['delete', name]),
            onRestart: name => events.push(['restart', name]),
            onConfigure: name => events.push(['configure', name]),
            configurableServerNames: new Set([serverName]),
            allowedServerNames: allowed ? [serverName] : [],
        });
        const row = findElements(props, 'McpServerRow')[0];
        assert.ok(row);
        return { state, row: row.props, tree: renderServer(row.props) };
    }
    for (const count of [0, 1, 3]) {
        const { tree } = getRow({ count });
        assert.ok(texts(tree).includes(`${count} 个工具已启用`));
    }
    const { tree, row } = getRow({ count: 3 });
    assert.ok(texts(tree).includes('context7'));
    assert.ok(texts(tree).includes('错误：'));
    assert.ok(texts(tree).includes(backendError), 'backend error text and endpoint remain byte-for-byte visible');
    assert.ok(texts(tree).includes('认证'));
    assert.ok(texts(tree).includes('重启'));
    assert.ok(texts(tree).includes('禁用'));
    assert.ok(texts(tree).includes('删除'));
    const click = element => element.props.onClick({ preventDefault() {}, stopPropagation() {} });
    click(findElements(tree, 'Button').find(element => texts(element).includes('认证')));
    click(findElements(tree, 'Button').find(element => texts(element).includes('Configure')));
    const menu = findElements(tree, 'MenuItem');
    menu.find(element => texts(element).includes('重启')).props.onClick();
    menu.find(element => texts(element).includes('禁用')).props.onClick();
    menu.find(element => texts(element).includes('删除')).props.onClick();
    row.onToolToggle('tool-0', false);
    assert.deepEqual(events, [
        ['authorize', 'https://auth.example.test/oauth?server=context7'], ['configure', 'context7'],
        ['restart', 'context7'],
        ['toggle', 'context7', false], ['delete', 'context7'],
        ['tool', 'context7', 'tool-0', false],
    ]);
    const pending = getRow({ status: 'pending' });
    const restart = findElements(pending.tree, 'MenuItem').find(item => texts(item).includes('重启'));
    assert.equal(restart.props.disabled, true, 'pending server restart stays disabled');
    const blocked = getRow({ allowed: false });
    const blockedMenu = findElements(blocked.tree, 'MenuItem');
    assert.equal(blockedMenu.find(item => texts(item).includes('重启')).props.disabled, true);
    assert.equal(blockedMenu.find(item => texts(item).includes('启用')).props.disabled, true);

    const createEvents = [], drafts = [];
    context.ZE = () => (...args) => createEvents.push(args);
    context.YY = () => () => {};
    context.Sj = () => ({ get: () => false });
    context.Cg = { PLUGIN_NEW: 'PLUGIN_NEW' };
    context.tZ = () => value => drafts.push(value);
    const createPlugin = compile(output, 'function svc(', ';const tvc=');
    const pluginButton = createPlugin();
    assert.ok(texts(pluginButton).includes('创建'));
    pluginButton.props.onClick();
    assert.equal(createEvents.length, 1);
    assert.deepEqual(createEvents[0].slice(0, 2), ['PLUGIN_NEW', 'new_plugin_button']);
    assert.equal(createEvents[0][2].extra.prompt, 'true');
    assert.deepEqual(drafts, ['[plugin](slashCommand;plugin) Create a plugin that ...']);
    new vm.Script(output, { filename: 'agy-hub-main.js' });
});
