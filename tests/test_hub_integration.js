'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { injectHubLoader, preserveHubNavigation, buildCandidates, PATCH_MARKER } = require('../patch_core');
const { createHubLoader } = require('../hub_loader');
const crypto = require('node:crypto');
const http = require('node:http');
const { loadRuleSet } = require('../rules_loader');
const { HUB_IDENTITY } = require('../patch_core');

function watcherHarness(content) {
    const start = content.indexOf('function kq(');
    const end = content.indexOf('hq.getErrorWatcherScript=kq;', start);
    assert.ok(start >= 0 && end > start, 'actual watcher function required');
    const render = vm.runInNewContext('(' + content.slice(start, end) + ')');
    const script = render('http://127.0.0.1:12345/settings-standalone?targetScreen=General', 'antigravity-iframe')
        .replace(/^\s*<script>/, '').replace(/<\/script>\s*$/, '');
    let now = 0, sequence = 0;
    const timers = new Map(), listeners = [], messages = [], navigations = [];
    const elements = new Map();
    for (const name of ['jetski-frame', 'loading-indicator', 'error-state', 'error-state-details',
        'error-reload-btn', 'error-report-btn', 'loading-details']) {
        const classes = new Set(), handlers = {};
        elements.set(name, { style: {}, handlers, classList: {
            add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value),
        }, addEventListener: (event, handler) => { handlers[event] = handler; } });
    }
    const iframe = elements.get('jetski-frame');
    iframe.contentWindow = {};
    Object.defineProperty(iframe, 'src', { set(value) { navigations.push({ at: now, value }); } });
    vm.runInNewContext(script, {
        document: { getElementById: name => elements.get(name) },
        window: { addEventListener: (_event, handler) => listeners.push(handler) },
        acquireVsCodeApi: () => ({ postMessage: data => messages.push({ at: now, ...data }) }),
        Date: { now: () => now }, URL, console: { debug() {}, warn() {} },
        setTimeout(handler, delay) { const id = ++sequence; timers.set(id, { handler, at: now + delay }); return id; },
        clearTimeout: id => timers.delete(id),
    });
    return {
        messages, navigations,
        advance(time) {
            assert.ok(time >= now);
            while (timers.size) {
                const [id, next] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
                if (next.at > time) break;
                timers.delete(id); now = next.at; next.handler();
            }
            now = time;
        },
        message(data, source = iframe.contentWindow) { for (const handler of listeners) handler({ data, source }); },
        retry() { elements.get('error-reload-btn').handlers.click(); },
        errorVisible() { return elements.get('error-state').classList.contains('visible'); },
    };
}

test('actual hub watcher keeps a valid in-flight load and preserves timeout, retry and explicit recovery', t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit original watcher sample required');
    const original = fs.readFileSync(path.join(sample, 'extensions/agy/vscode/extension.js'), 'utf8');
    const patched = preserveHubNavigation(PATCH_MARKER + '\n' + original);
    const native = watcherHarness(original);
    native.advance(1800);
    assert.equal(native.navigations.length, 1, 'original fault: blind navigation interrupts the pending script');

    const loading = watcherHarness(patched);
    loading.advance(3000);
    assert.equal(loading.navigations.length, 0);
    loading.message({ source: 'antigravity-iframe' }, {});
    assert.equal(loading.messages.length, 0, 'wrong iframe cannot mark connected');
    loading.message({ source: 'antigravity-iframe' });
    loading.advance(4500);
    assert.equal(loading.errorVisible(), false);
    assert.equal(loading.messages.find(message => message.type === 'connected').at, 3000);
    assert.equal(loading.messages.some(message => message.type === 'connectTimeout'), false);

    const late = watcherHarness(patched);
    late.advance(6699);
    assert.equal(late.errorVisible(), false);
    late.advance(6700);
    assert.equal(late.errorVisible(), true, 'genuine timeout remains visible at the original deadline');
    assert.equal(late.messages.find(message => message.type === 'connectTimeout').at, 6700);
    late.advance(7500);
    late.message({ source: 'antigravity-iframe' });
    assert.equal(late.errorVisible(), false, 'late successful connection still restores the view');

    const retry = watcherHarness(patched);
    retry.advance(6700);
    retry.retry();
    assert.equal(retry.errorVisible(), false);
    assert.equal(retry.navigations.length, 1, 'manual retry still navigates');
    assert.equal(retry.messages.some(message => message.type === 'reload'), true);
    retry.advance(7500);
    retry.message({ source: 'antigravity-iframe' });
    assert.equal(retry.messages.some(message => message.type === 'connected'), true);

    const recovery = watcherHarness(patched);
    recovery.message({ source: 'antigravity-error', type: 'showError', detail: 'fixture failure' });
    assert.equal(recovery.navigations.at(-1).value, 'about:blank');
    recovery.message({ source: 'antigravity-iframe' });
    assert.equal(recovery.errorVisible(), true, 'explicit backend error cannot be cleared by stale iframe traffic');
    recovery.message({ source: 'antigravity-error', type: 'recovering', attempt: 1, maxAttempts: 3 });
    assert.equal(recovery.errorVisible(), false);
    assert.equal(recovery.navigations.at(-1).value, 'about:blank');
    recovery.message({ source: 'antigravity-error', type: 'serverChanged', origin: 'http://127.0.0.1:54321' });
    assert.equal(recovery.navigations.at(-1).value, 'http://127.0.0.1:54321/settings-standalone?targetScreen=General');
    recovery.message({ source: 'antigravity-iframe' });
    assert.equal(recovery.messages.find(message => message.type === 'connected').reconnect, true);

    assert.throws(() => preserveHubNavigation(original), /marker/);
    assert.throws(() => preserveHubNavigation(PATCH_MARKER + '\nno watcher'), /seam/);
    assert.throws(() => preserveHubNavigation(PATCH_MARKER + '\n' + original + original), /seam/);
});

test('production candidate applies the watcher change across platforms', t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit clean sample required for production candidate');
    const isolated = path.join(require('node:os').tmpdir(), 'ag-hub-watcher-' + crypto.randomBytes(8).toString('hex'));
    const options = { installDir: sample, packageDir: path.resolve(__dirname, '..'),
        backupRoot: path.join(isolated, 'backups'), languagePacksPath: path.join(isolated, 'no-languagepacks.json') };
    const native = buildCandidates({ ...options, platform: 'darwin' });
    const windows = buildCandidates({ ...options, platform: 'win32' });
    assert.equal(native.ok, true, native.reason);
    assert.equal(windows.ok, true, windows.reason);
    const watcher = 'extensions/agy/vscode/extension.js';
    assert.equal(windows.files[watcher].toString(), native.files[watcher].toString());
    assert.equal(watcherHarness(native.files[watcher].toString()).navigations.length, 0);
    assert.equal(watcherHarness(windows.files[watcher].toString()).navigations.length, 0);
    assert.equal(fs.existsSync(isolated), false, 'candidate generation must not write into any profile or backup');
});

test('actual main safety handler preserves all original refusals before the hub seam', t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit clean sample required for actual handler extraction');
    const source = fs.readFileSync(path.join(sample, 'out/main.js'), 'utf8');
    const rules = [['label:"Synthetic UI label"', 'label:"合成界面标签"']];
    const output = injectHubLoader(PATCH_MARKER + '\n' + source, rules);
    assert.equal(output.split('zhHubRuntime.redirect(m,g)').length - 1, 1);
    assert.equal(output.split('const zhHubRuntime = (').length - 1, 1);
    assert.equal(output.split(PATCH_MARKER).length - 1, 1, 'serialized replacement syntax stays literal');
    assert.throws(() => injectHubLoader(source, rules), /marker/);
    assert.throws(() => injectHubLoader(PATCH_MARKER + '\nno native handler', rules), /seam/);
    function callback(text, hooks) {
        const prefix = '$P.defaultSession.webRequest.onBeforeRequest(';
        const start = text.indexOf(prefix) + prefix.length;
        const end = text.indexOf('}),$P.defaultSession.webRequest.onHeadersReceived', start) + 1;
        assert.ok(start >= prefix.length && end > start);
        return vm.runInNewContext('(' + text.slice(start, end) + ')', {
            tn: { parse(value) { const url = new URL(value); return { scheme: url.protocol.slice(0, -1), path: url.pathname }; } },
            tr: { vscodeWebview: 'vscode-webview', vscodeFileResource: 'vscode-file' },
            d: () => false, u: () => false, l: () => false, s: new Set(),
            logService: { error() {} }, zhHubRuntime: hooks,
        });
    }
    let calls = 0;
    const hooks = { redirect(_details, done) { calls++; done({ cancel: false }); } };
    const raw = callback(source, hooks);
    const translated = callback(output, hooks);
    for (const url of ['vscode-webview://test/a', 'vscode-file://test/a', 'http://127.0.0.1/a.svg']) {
        let original, actual;
        raw({ url }, result => { original = result; });
        translated({ url }, result => { actual = result; });
        assert.equal(original.cancel, true, url);
        assert.equal(actual.cancel, original.cancel, url);
        assert.equal(calls, 0, url);
    }
    for (const url of ['http://127.0.0.1/main.js', 'https://example.invalid/api', 'ws://127.0.0.1/ws']) {
        let actual;
        translated({ url }, result => { actual = result; });
        assert.equal(actual.cancel, false);
    }
    assert.equal(calls, 3);
});

test('non-script requests never query or fetch a backend', async () => {
    let lookups = 0;
    const loader = createHubLoader({ report: false }, require, { checkOwner() { lookups++; throw Error('must not execute'); } });
    try {
        for (const details of [
            { url: 'http://127.0.0.1:1234/api', method: 'POST', resourceType: 'xhr' },
            { url: 'ws://127.0.0.1:1234/ws', method: 'GET', resourceType: 'webSocket' },
            { url: 'http://127.0.0.1:1234/diff_worker.js', method: 'GET', resourceType: 'script' },
            { url: 'https://example.invalid/main.js', method: 'GET', resourceType: 'script' },
        ]) {
            let calls = 0;
            loader.redirect(details, result => { calls++; assert.equal(result.cancel, false); });
            assert.equal(calls, 1);
        }
        assert.equal(lookups, 0);
    } finally { await loader.dispose(); }
});

test('real HTTP frontend consumes the full batch as a classic script and retains the CSRF identifier', async t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    const sampleFile = sample ? path.join(sample, 'agy_hub_web/main.js') : null;
    if (!sampleFile || !fs.existsSync(sampleFile)) return t.skip('explicit HTTP frontend sample required');
    const source = fs.readFileSync(sampleFile);
    const product = JSON.parse(fs.readFileSync(path.join(sample, 'product.json'), 'utf8'));
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
    assert.ok(rules.length > 100, 'exercise the complete batch');
    assert.equal(crypto.createHash('sha256').update(source).digest('hex'), HUB_IDENTITY.expectedSourceSha256);
    const syntheticBinary = Buffer.from('offline binary identity fixture');
    const loader = createHubLoader({
        ...HUB_IDENTITY, report: false, rules,
        expectedAgySha512: crypto.createHash('sha512').update(syntheticBinary).digest('hex'),
    }, require, {
        checkOwner: async () => 'offline owner fixture', readBinary: async () => syntheticBinary,
        readProduct: async () => product, fetchSource: async () => source,
    });
    t.after(() => loader.dispose());
    const result = await new Promise(resolve => loader.redirect({
        method: 'GET', resourceType: 'script', url: 'http://127.0.0.1:1234/main.js',
        frame: { url: 'http://127.0.0.1:1234/settings-standalone' },
    }, resolve));
    assert.ok(result.redirectURL, 'all indexed sources must consume their exact regions');
    const body = await new Promise((resolve, reject) => {
        http.get(result.redirectURL, response => {
            assert.equal(response.statusCode, 200);
            const chunks = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('end', () => resolve(Buffer.concat(chunks).toString()));
        }).on('error', reject);
    });
    for (const [, target] of rules) assert.ok(body.includes(target), 'effective translated output required');
    t.diagnostic(JSON.stringify({
        hubRules: rules.length, responseBytes: Buffer.byteLength(body),
        responseSha256: crypto.createHash('sha256').update(body).digest('hex'),
    }));
    new vm.Script(body, { filename: 'agy-hub-main.js' });
    assert.ok(body.includes('"搜索会话"'));
    assert.ok(body.includes('label:"计划审查策略"'));
    assert.ok(body.includes('"查看用量"'));
    assert.ok(body.includes('"新建工作树"'));
    assert.ok(body.includes('"x-codeium-csrf-token"'), 'original CSRF protocol identifier retained');
    require('./hub_menu_contract')(body);
    require('./hub_activity_contract')(body);
    t.diagnostic(JSON.stringify(require('./hub_tool_card_contract')(body)));
    require('./hub_slash_contract')(body);
    t.diagnostic(JSON.stringify(require('./hub_catalog_contract')(body)));
    const original = source.toString('utf8');
    require('./hub_model_group_contract')(body, original);
    require('./hub_overview_activity_contract')(body, original);
    require('./hub_customization_actions_contract')(body, original);
    require('./hub_feedback_navigation_contract')(body, original);
});
