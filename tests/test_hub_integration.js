'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { injectHubLoader, applyPatch, buildCandidates, PATCH_MARKER } = require('../patch_core');
const { createHubLoader, compileHubSource } = require('../hub_loader');
const crypto = require('node:crypto');
const { loadRuleSet } = require('../rules_loader');
const { HUB_IDENTITY } = require('../patch_core');

function watcherHarness(content) {
    const end = content.indexOf('ph.getErrorWatcherScript=th;');
    const start = content.lastIndexOf('function th(', end);
    assert.ok(start >= 0 && end > start, 'actual watcher function required');
    const render = vm.runInNewContext('(' + content.slice(start, end) + ')');
    const script = render('http://127.0.0.1:12345/settings-standalone?targetScreen=General', 'antigravity-iframe')
        .replace(/^\s*(?:\/\/[^\n]*\n\s*)?<script>/, '').replace(/<\/script>\s*$/, '');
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
        Date: { now: () => now }, URL, URLSearchParams, console: { debug() {}, warn() {} },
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
        loadingText() { return elements.get('loading-details').textContent; },
        errorDetail() { return elements.get('error-state-details').textContent; },
    };
}

test('actual hub watcher keeps a valid in-flight load and preserves timeout, retry and explicit recovery', t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit original watcher sample required');
    const original = fs.readFileSync(path.join(sample, 'extensions/agy/vscode/extension.js'), 'utf8');
    const loading = watcherHarness(original);
    loading.advance(3000);
    assert.equal(loading.navigations.length, 0);
    loading.message({ source: 'antigravity-iframe' }, {});
    assert.equal(loading.messages.length, 0, 'wrong iframe cannot mark connected');
    loading.message({ source: 'antigravity-iframe' });
    loading.advance(4500);
    assert.equal(loading.errorVisible(), false);
    assert.equal(loading.messages.find(message => message.type === 'connected').at, 3000);
    assert.equal(loading.messages.some(message => message.type === 'connectTimeout'), false);

    const late = watcherHarness(original);
    late.advance(14399);
    assert.equal(late.errorVisible(), false);
    late.advance(14400);
    assert.equal(late.errorVisible(), true, 'genuine timeout remains visible at the original deadline');
    assert.equal(late.messages.find(message => message.type === 'connectTimeout').at, 14400);
    late.advance(15500);
    late.message({ source: 'antigravity-iframe' });
    assert.equal(late.errorVisible(), false, 'late successful connection still restores the view');

    const retry = watcherHarness(original);
    retry.advance(14400);
    retry.retry();
    assert.equal(retry.errorVisible(), false);
    assert.equal(retry.navigations.length, 1, 'manual retry still navigates');
    assert.equal(retry.messages.some(message => message.type === 'reload'), true);
    retry.advance(15500);
    retry.message({ source: 'antigravity-iframe' });
    assert.equal(retry.messages.some(message => message.type === 'connected'), true);

    const recovery = watcherHarness(original);
    recovery.message({ source: 'antigravity-error', type: 'showError', detail: 'fixture failure' });
    assert.equal(recovery.navigations.at(-1).value, 'about:blank');
    recovery.message({ source: 'antigravity-iframe' });
    assert.equal(recovery.errorVisible(), true, 'explicit backend error cannot be cleared by stale iframe traffic');
    recovery.message({ source: 'antigravity-error', type: 'recovering', attempt: 1, maxAttempts: 3 });
    assert.equal(recovery.errorVisible(), false);
    assert.equal(recovery.navigations.at(-1).value, 'about:blank');
    recovery.message({ source: 'antigravity-error', type: 'serverChanged', origin: 'http://127.0.0.1:54321',
        bootstrapToken: 'fixture-only' });
    assert.equal(recovery.navigations.at(-1).value, 'http://127.0.0.1:54321/settings-standalone?targetScreen=General#t=fixture-only');
    recovery.message({ source: 'antigravity-iframe' });
    assert.equal(recovery.messages.find(message => message.type === 'connected').reconnect, true);
});

test('production candidate localizes the official watcher across platforms', t => {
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
    const loading = watcherHarness(native.files[watcher].toString());
    loading.advance(1800);
    assert.equal(loading.navigations.length, 0, 'blind reload stays disabled in the production candidate');
    assert.equal(loading.loadingText(), '正在连接 Antigravity…');
    loading.message({ source: 'antigravity-error', type: 'recovering', attempt: 1, maxAttempts: 3 });
    assert.equal(loading.loadingText(), '正在重新连接 Antigravity（第 1 次，共 3 次）…');
    const detail = 'backend 503: retry http://127.0.0.1:34567/_healthz';
    loading.message({ source: 'antigravity-error', type: 'showError', detail });
    assert.equal(loading.errorDetail(), detail);
    assert.equal(watcherHarness(windows.files[watcher].toString()).navigations.length, 0);
    assert.equal(fs.existsSync(isolated), false, 'candidate generation must not write into any profile or backup');
});

test('the production extension starts and recovers from the managed generation without staging or downloading', async t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit clean sample required for managed startup and recovery');
    const installDir = path.resolve(sample);
    const isolated = path.join(require('node:os').tmpdir(), 'ag-managed-start-' + crypto.randomBytes(8).toString('hex'));
    const relative = 'extensions/agy/vscode/extension.js';
    const options = { installDir, packageDir: path.resolve(__dirname, '..'), backupRoot: path.join(isolated, 'backups'),
        languagePacksPath: path.join(isolated, 'no-languagepacks.json'), managedRuntime: { binding: { platform: 'darwin' } } };
    const result = buildCandidates(options);
    assert.equal(result.ok, true, result.reason);
    const source = result.files[relative].toString();
    new vm.Script(source, { filename: relative });

    const methods = [
        ['async getHostDiagnostics(){', 'getInstalledTargetPath(){'],
        ['schedulePeriodicUpdateCheck(){', 'triggerPeriodicUpdateCheck(){'],
        ['async acquireInstalledBinaryPath(a,b,c,d){', 'async waitForServerReady('],
        ['async start(a,b,c,d){', 'async stop(a){'],
    ].map(([start, next]) => {
        const begin = source.indexOf(start), end = source.indexOf(next, begin + start.length);
        assert.ok(begin >= 0 && end > begin, start);
        return source.slice(begin, end);
    });
    const calls = [], log = [];
    const selection = { path: '/fixture/managed/agy', version: '9.8.7' };
    const runtime = {
        async acquire() { calls.push('acquire'); return selection; },
        async revalidate(binary) { calls.push('revalidate'); assert.equal(binary, selection.path); return selection.path; },
        owns: binary => binary === selection.path,
        async checkUpdates(base, output) { assert.equal(base, undefined); calls.push('read-only hint'); output.appendLine('checked'); },
    };
    function server(managed) {
        const Type = vm.runInNewContext(`(class { ${methods.join('\n')} })`, {
            zhManagedRuntime: managed, process,
            f: { asyncContextStart: () => () => value => value },
            of: () => calls.push('security'), qf: () => calls.push('proxy'),
            na: { existsSync: () => true }, wf: () => undefined, zf: () => 100,
            l: { workspace: { workspaceFolders: [], getConfiguration: () => ({ get: () => [] }) } },
            sf: () => '/fixture', rf: () => ({}), Bf: () => '/fixture', fg: () => false, gg: () => 'fixture failure', jg: () => 'fixture failure', hg: () => false,
            tf: () => '/fixture', uf: () => ({}), vf: () => false, xf: () => 'fixture failure', yf: () => false,
            Ag: () => false, Bg: () => false, Cg: () => '',
            qa: { CdeAuthService: { getInstance: () => ({ isCdeEnvironment: () => false }) } },
            dc: () => assert.fail('managed diagnostics must not execute a path for its version'),
            setTimeout: () => { calls.push('native timer'); return {}; },
        });
        return Object.assign(new Type(), {
            getOrCreateOutputChannel: () => ({ appendLine: line => log.push(line) }), getOutputChannelLogs: () => [],
            getInstalledTargetPath: () => assert.fail('managed startup must not resolve the shared binary path'),
            binaryAcquirer: () => assert.fail('managed startup must not use the native downloader'),
            promoteStagedBinaryOnSkipAcquire: async () => { calls.push('native promotion'); return true; },
            cancelPendingRecovery() {}, startHeartbeat() {}, maybePromptStaleServerUpgrade() {}, cancelPeriodicUpdateTimer() {},
            resolvePeriodicUpdateCheckIntervalMs: () => 100, wasSuspendedSince: () => false,
            recordRunningServerVersion(version) { this.runningCliVersion = version; },
            async resolveStartupPort() { return { port: 12345 }; },
            async spawnAndWaitForPort({ binaryPath }) {
                assert.equal(binaryPath, selection.path);
                calls.push('spawn');
                this.serverProcess = {};
                return { ready: true };
            },
        });
    }
    const startOptions = { context: { extensionPath: '/fixture' } };
    const first = server(runtime);
    assert.equal((await first.getHostDiagnostics()).binaryPath, '');
    assert.equal(await first.start(startOptions), 'http://127.0.0.1:12345');
    assert.equal((await first.getHostDiagnostics()).binaryVersion, selection.version);
    assert.equal((await first.getHostDiagnostics()).binaryPath, selection.path);
    assert.deepEqual(calls.splice(0), ['security', 'proxy', 'acquire', 'spawn', 'read-only hint']);
    assert.deepEqual(log.splice(0), ['checked']);

    const recovered = server(runtime);
    recovered.lastBinaryPath = selection.path;
    recovered.lastCliVersion = selection.version;
    recovered.backgroundInstalledCliVersion = '9.9.0';
    assert.equal(await recovered.start({ ...startOptions, skipAcquire: true }), 'http://127.0.0.1:12345');
    assert.deepEqual(calls.splice(0), ['revalidate', 'spawn', 'read-only hint']);
    assert.equal(recovered.runningCliVersion, selection.version);

    const refused = new Error('fixture generation identity changed');
    for (const stage of ['acquire', 'revalidate']) {
        const rejected = server({ ...runtime, async [stage]() { throw refused; } });
        if (stage === 'revalidate') rejected.lastBinaryPath = selection.path;
        assert.equal(await rejected.start({ ...startOptions, skipAcquire: stage === 'revalidate' }).catch(error => error), refused);
        assert.deepEqual(calls.splice(0), stage === 'acquire' ? ['security', 'proxy'] : []);
    }

    const native = server(undefined);
    native.lastBinaryPath = selection.path;
    native.lastCliVersion = selection.version;
    await native.start({ ...startOptions, skipAcquire: true });
    assert.deepEqual(calls.splice(0), ['native promotion', 'spawn', 'native timer']);
    assert.equal(native.lastDownloadReason, 'staged_promoted');

    const micStart = source.indexOf('async spawnLocalMicServe()');
    const micVersionGate = source.indexOf('if(!c||!Jb(c,this.minBinaryVersion))', micStart);
    assert.ok(micStart !== -1 && micVersionGate > micStart, 'real microphone version gate');
    const micSelection = source.slice(micStart, micVersionGate) + 'return { path: d, version: c };}finally{b()}}';
    function microphone(managed, lookup) {
        const Type = vm.runInNewContext('(class { ' + micSelection + ' })', {
            zhManagedRuntime: managed,
            f: { asyncContextStart: () => () => value => value },
        });
        return Object.assign(new Type(), {
            acquireBinaryPathFn: async () => selection.path,
            enforceSpawnRateLimit() {},
            getBinaryVersionFn: lookup,
        });
    }
    const sharedLookup = () => assert.fail('managed microphone must use the admitted version of its executable');
    assert.deepEqual({ ...await microphone(runtime, sharedLookup).spawnLocalMicServe() }, selection);
    await assert.rejects(microphone({ acquire: async () => ({ ...selection, path: '/fixture/other' }) },
        sharedLookup).spawnLocalMicServe(), /microphone binary changed/);
    assert.deepEqual({ ...await microphone(undefined, async () => '9.8.6').spawnLocalMicServe() },
        { path: selection.path, version: '9.8.6' });
    assert.equal(fs.existsSync(isolated), false);
});

test('missing or duplicated recovery seam stops patching before any write', t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit clean sample required for the managed recovery seam');
    const installDir = path.resolve(sample), target = path.join(installDir, 'extensions/agy/vscode/extension.js');
    const raw = fs.readFileSync(target, 'utf8');
    const seam = [
        'if(g.skipAcquire&&!this.forceVersionCheckOnNextAcquire&& // secret-detector:ignore',
        'this.lastBinaryPath){var Ma=this.lastBinaryPath;this.lastCacheHit=!0;this.lastDownloadReason=R(await V(this.promoteStagedBinaryOnSkipAcquire(Ma)))?"staged_promoted":v;let Tc;this.lastCliVersion=(Tc=this.backgroundInstalledCliVersion)!=null?Tc:H;',
    ].join(raw.includes('\r\n') ? '\r\n' : '\n');
    assert.equal(raw.split(seam).length - 1, 1);
    const isolated = path.join(require('node:os').tmpdir(), 'ag-managed-seam-' + crypto.randomBytes(8).toString('hex'));
    for (const replacement of [seam.replace('var Ma=', 'var Ma ='), '/*' + seam + '*/' + seam]) {
        let enteredWrite = false;
        const drift = raw.replace(seam, replacement);
        const result = applyPatch({ installDir, backupRoot: path.join(isolated, 'backups'),
            languagePacksPath: path.join(isolated, 'no-languagepacks.json'), managedRuntime: { binding: { platform: 'darwin' } },
            isProcessRunning: () => false, beforeWrite() { enteredWrite = true; throw Error('unexpected publication'); },
            fs: { ...fs, readFileSync(file, encoding) {
                return file === target ? encoding === 'utf8' ? drift : Buffer.from(drift) : fs.readFileSync(file, encoding);
            } },
        });
        assert.equal(result.ok, false);
        assert.match(result.reason, /managed extension safety seam mismatch/);
        assert.equal(enteredWrite, false);
        assert.equal(fs.existsSync(isolated), false);
        assert.equal(fs.readFileSync(target, 'utf8'), raw);
    }
});

test('actual main safety handler preserves all original refusals before the hub seam', t => {
    const sample = process.env.ANTIGRAVITY_SAMPLE_DIR;
    if (!sample) return t.skip('explicit clean sample required for actual handler extraction');
    const source = fs.readFileSync(path.join(sample, 'out/main.js'), 'utf8');
    const rules = [['label:"Synthetic UI label"', 'label:"合成界面标签"']];
    const macosRules = [['label:"Synthetic macOS label"', 'label:"合成平台标签"']];
    const managedConfig = { binding: { platform: process.platform } };
    const output = injectHubLoader(PATCH_MARKER + '\n' + source, rules, macosRules, managedConfig);
    const syntax = require('node:child_process').spawnSync(process.execPath, ['--input-type=module', '--check'], {
        input: output, encoding: 'utf8',
    });
    assert.equal(syntax.status, 0, syntax.stderr);
    assert.equal(injectHubLoader(PATCH_MARKER + '\n' + source, rules), PATCH_MARKER + '\n' + source);
    assert.equal(output.includes('Synthetic UI label'), false);
    assert.equal(output.includes('Synthetic macOS label'), false);
    assert.equal(output.includes('compileHubSource'), false);
    assert.equal(output.includes('compileSource'), false);
    const reportCall = 'zhHubRuntime.redirect(m,g,(stage,ms)=>this.logService.warn("[Antigravity Chinese hub] main.js "+stage+" "+ms+"ms"))';
    assert.equal(output.split(reportCall).length - 1, 1);
    assert.equal(output.split('const zhHubRuntime = (').length - 1, 1);
    assert.equal(output.split(PATCH_MARKER).length - 1, 1, 'serialized replacement syntax stays literal');
    assert.throws(() => injectHubLoader(source, rules, undefined, managedConfig), /marker/);
    assert.throws(() => injectHubLoader(PATCH_MARKER + '\nno native handler', rules, undefined, managedConfig), /seam/);
    function callback(text, hooks, warnings = []) {
        const prefix = '$P.defaultSession.webRequest.onBeforeRequest(';
        const start = text.indexOf(prefix) + prefix.length;
        const end = text.indexOf('}),$P.defaultSession.webRequest.onHeadersReceived', start) + 1;
        assert.ok(start >= prefix.length && end > start);
        return vm.runInNewContext('(' + text.slice(start, end) + ')', {
            tn: { parse(value) { const url = new URL(value); return { scheme: url.protocol.slice(0, -1), path: url.pathname }; } },
            tr: { vscodeWebview: 'vscode-webview', vscodeFileResource: 'vscode-file' },
            d: () => false, u: () => false, l: () => false, s: new Set(),
            logService: { error() {}, warn(message) { warnings.push(message); } }, zhHubRuntime: hooks,
        });
    }
    let calls = 0;
    const hooks = { redirect(_details, done, report) { calls++; if (report) report('eligible_ok', 4); done({ cancel: false }); } };
    const raw = callback(source, hooks);
    const warnings = [];
    const translated = callback(output, hooks, warnings);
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
    assert.deepEqual(warnings, Array(3).fill('[Antigravity Chinese hub] main.js eligible_ok 4ms'));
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
    const explicitSample = process.env.ANTIGRAVITY_HUB_SAMPLE;
    const sampleFile = explicitSample || (sample ? path.join(sample, 'agy_hub_web/main.js') : null);
    if (!explicitSample && (!sampleFile || !fs.existsSync(sampleFile))) return t.skip('set ANTIGRAVITY_HUB_SAMPLE for the historical 1.4.12 frontend');
    const source = fs.readFileSync(sampleFile);
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
    assert.ok(rules.length > 100, 'exercise the complete batch');
    assert.equal(crypto.createHash('sha256').update(source).digest('hex'), HUB_IDENTITY.expectedSourceSha256);
    const body = compileHubSource(source, rules, HUB_IDENTITY.expectedSourceSha256).toString();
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
