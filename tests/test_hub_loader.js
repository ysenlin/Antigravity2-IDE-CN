'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const vm = require('node:vm');
const { createHubLoader } = require('../hub_loader');

const original = Buffer.from('const label="Open Agent Settings";');
const binary = Buffer.from('synthetic signed binary identity fixture');
const digest = (value, alg) => crypto.createHash(alg).update(value).digest('hex');
function fixture(overrides = {}, configOverrides = {}) {
    const state = { owner: 'pid:100/creation:1', source: original, calls: 0 };
    const config = { expectedAgySha512: digest(binary, 'sha512'), expectedSourceSha256: digest(original, 'sha256'),
        rules: [['label="Open Agent Settings"', 'label="打开 Agent 设置"']], report: false, ...configOverrides };
    const loader = createHubLoader(config, require, { timeoutMs: 300, checkOwner: async () => state.owner,
        readBinary: async () => binary, fetchSource: async () => { state.calls++; return state.source; }, ...overrides });
    return { loader, state, config };
}
const details = { url: 'http://127.0.0.1:12345/main.js', method: 'GET', resourceType: 'script',
    frame: { url: 'http://127.0.0.1:12345/settings' } };
const redirect = (loader, value = details) => new Promise(resolve => loader.redirect(value, resolve));
function get(url, options = {}) {
    return new Promise((resolve, reject) => {
        http.get(url, options, response => {
            const chunks = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('end', () => resolve({ status: response.statusCode, headers: response.headers,
                body: Buffer.concat(chunks).toString() }));
        }).on('error', reject);
    });
}

test('synthetic fixture: exact script redirects, static GET revalidates and exposes no credentials', async t => {
    const { loader, state } = fixture(); t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.match(result.redirectURL, /^http:\/\/127\.0\.0\.[12]:\d+\/[a-f0-9]{48}\/main\.js$/);
    const response = await get(result.redirectURL, { headers: { cookie: 'synthetic-secret', authorization: 'synthetic-secret' } });
    assert.equal(response.status, 200);
    assert.equal(response.body, 'const label="打开 Agent 设置";');
    assert.equal(response.headers['content-type'], 'application/javascript; charset=utf-8');
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(response.headers['access-control-allow-origin'], undefined);
    assert.equal(state.calls, 2);
    assert.equal((await get(result.redirectURL + '?x')).status, 404);
    assert.equal((await get(result.redirectURL, { method: 'POST' })).status, 404);
});

test('non-target and wrong frame requests preserve native callback', async t => {
    const { loader, state } = fixture(); t.after(() => loader.dispose());
    const variants = [{ method: 'POST' }, { resourceType: 'xhr' }, { url: 'http://localhost:12345/main.js' },
        { url: 'http://127.0.0.1:12345/main.js?x' }, { url: 'http://127.0.0.1:12345/main.js#x' },
        { url: 'http://user:pass@127.0.0.1:12345/main.js' }, { url: 'http://127.0.0.1:12345/other.js' },
        { url: 'http://127.0.0.1:12345/main.js?' }, { url: 'http://127.0.0.1:12345/main.js#' },
        { url: 'http://127.0.0.1:12345/a/../main.js' },
        { frame: { url: 'http://127.0.0.1:54321/' } }, { frame: null }, { url: 'invalid' }];
    for (const variant of variants) assert.deepEqual(await redirect(loader, { ...details, ...variant }), { cancel: false });
    assert.equal(state.calls, 0);
});

test('platform frontend pins and rules are selected together and fail closed on the other source', async t => {
    const platformSource = Buffer.from('const label="Platform Agent Settings";');
    const { loader, state } = fixture({}, { platforms: {
        [process.platform]: { expectedSourceSha256: digest(platformSource, 'sha256'),
            rules: [['label="Platform Agent Settings"', 'label="平台智能体设置"']] },
        foreign: { expectedSourceSha256: 'wrong', rules: [['foreign', '错误']] },
    } });
    t.after(() => loader.dispose());
    assert.deepEqual(await redirect(loader), { cancel: false }, 'the old source cannot use the platform rules');
    state.source = platformSource;
    const routed = await redirect(loader);
    assert.ok(routed.redirectURL);
    assert.equal((await get(routed.redirectURL)).body, 'const label="平台智能体设置";');
    state.source = original;
    assert.equal((await get(routed.redirectURL)).status, 503, 'static delivery rechecks the platform source pin');
});

test('explicit macOS 1.5.0 HTTP sample is delivered by the production platform loader', async t => {
    const sample = process.env.ANTIGRAVITY_MACOS150_SAMPLE;
    if (!sample) return t.skip('explicit macOS 1.5.0 frontend required');
    const fs = require('node:fs');
    const path = require('node:path');
    const { HUB_IDENTITY } = require('../patch_core');
    const rules = require('../rules_loader').loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_macos150;
    const source = fs.readFileSync(sample);
    assert.equal(digest(source, 'sha256'), HUB_IDENTITY.macos150SourceSha256);
    const loader = createHubLoader({ ...HUB_IDENTITY,
        expectedAgySha512: digest(binary, 'sha512'), report: false,
        platforms: { [process.platform]: { expectedSourceSha256: HUB_IDENTITY.macos150SourceSha256, rules } },
    }, require, { readProduct: async () => ({ ideVersion: HUB_IDENTITY.expectedIdeVersion, commit: HUB_IDENTITY.expectedIdeCommit }),
        checkOwner: async () => 'offline macOS owner fixture', readBinary: async () => binary, fetchSource: async () => source });
    t.after(() => loader.dispose());
    const route = await redirect(loader);
    assert.ok(route.redirectURL);
    const response = await get(route.redirectURL);
    assert.equal(response.status, 200);
    new vm.Script(response.body);
    assert.equal(digest(response.body, 'sha256'), 'df0d311df83c838ab1fc89f84dbe6333791c8e732810545f25b993446e5f6441');
});

test('owner, binary, original hash and exact rules fail closed', async t => {
    const cases = [
        [{ checkOwner: async () => { throw Error('fake owner'); } }, {}],
        [{ readBinary: async () => Buffer.from('wrong') }, {}],
        [{ fetchSource: async () => Buffer.from('drift') }, {}],
        [{}, { rules: [['absent exact source anchor', '中文']] }],
        [{}, { rules: [['label', '中文']] }],
        [{}, { expectedCounts: [2] }],
    ];
    for (const [adapters, config] of cases) {
        const { loader } = fixture(adapters, config); t.after(() => loader.dispose());
        assert.deepEqual(await redirect(loader), { cancel: false });
    }
});

test('configured IDE version and commit are exact, paired and checked again at static delivery', async t => {
    const pins = { expectedIdeVersion: '2.6.0', expectedIdeCommit: 'fixture-commit' };
    let product = { version: '1.107.0', ideVersion: '2.6.0', commit: 'fixture-commit' };
    const { loader } = fixture({ readProduct: async () => product }, pins);
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.ok(result.redirectURL);
    assert.equal((await get(result.redirectURL)).status, 200);
    product = { version: '1.107.0', ideVersion: '2.6.1', commit: 'fixture-commit' };
    assert.equal((await get(result.redirectURL)).status, 503);
    assert.deepEqual(await redirect(loader), { cancel: false });
    for (const invalid of [{ ideVersion: '2.6.0', commit: 'other' }, { ideVersion: '2.6.0' },
        { version: '2.6.0', commit: 'fixture-commit' }, null]) {
        product = invalid;
        assert.deepEqual(await redirect(loader), { cancel: false });
    }
    for (const config of [{ expectedIdeVersion: '2.6.0' }, { expectedIdeCommit: 'fixture-commit' },
        { ...pins, expectedIdeCommit: '' }]) {
        const other = fixture({ readProduct: async () => ({ ideVersion: '2.6.0', commit: 'fixture-commit' }) }, config);
        t.after(() => other.loader.dispose());
        assert.deepEqual(await redirect(other.loader), { cancel: false });
    }
});

test('production product read uses current executable root and rejects malformed JSON', async t => {
    const { config } = fixture();
    const pins = { ...config, expectedIdeVersion: '2.6.0', expectedIdeCommit: 'fixture-commit' };
    let contents = JSON.stringify({ version: '1.107.0', ideVersion: '2.6.0', commit: 'fixture-commit' });
    const reads = [];
    const requireFn = name => name === 'node:fs' ? { promises: { readFile: async (file, encoding) => {
        reads.push({ file, encoding }); return contents;
    } } } : require(name);
    const loader = createHubLoader(pins, requireFn, { checkOwner: async () => 'identity', readBinary: async () => binary,
        fetchSource: async () => original });
    t.after(() => loader.dispose());
    assert.ok((await redirect(loader)).redirectURL);
    assert.deepEqual(reads[0], { file: require('node:path').join(require('node:path').dirname(process.execPath),
        'resources', 'app', 'product.json'), encoding: 'utf8' });
    contents = '{malformed';
    assert.deepEqual(await redirect(loader), { cancel: false });
});

test('same origin merges in flight only; each new request revalidates', async t => {
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    let calls = 0;
    const { loader } = fixture({ fetchSource: async () => { calls++; await wait; return original; } });
    t.after(() => loader.dispose());
    const a = redirect(loader), b = redirect(loader);
    release();
    assert.equal((await a).redirectURL, (await b).redirectURL);
    assert.equal(calls, 1);
    await redirect(loader); assert.equal(calls, 2);
});

test('content reuse still checks fresh owner, binary and source, and binds the exact rules', async t => {
    const source = Buffer.from(original);
    let translations = 0, owners = 0, binaries = 0, sources = 0;
    source.toString = (...args) => { translations++; return Buffer.prototype.toString.apply(source, args); };
    const { loader, config } = fixture({ checkOwner: async () => { owners++; return 'identity'; },
        readBinary: async () => { binaries++; return binary; }, fetchSource: async () => { sources++; return source; } });
    t.after(() => loader.dispose());
    const first = await redirect(loader);
    assert.equal((await get(first.redirectURL)).status, 200);
    const second = await redirect(loader);
    assert.equal((await get(second.redirectURL)).status, 200);
    assert.deepEqual({ translations, owners, binaries, sources }, { translations: 1, owners: 8, binaries: 4, sources: 4 });
    for (const counts of [null, () => {}]) {
        config.expectedCounts = counts;
        assert.equal((await get(second.redirectURL)).status, 503, 'JSON omission cannot disguise invalid count configuration');
    }
    config.expectedCounts = undefined;
    config.rules[0][1] = 'label="新译文"';
    assert.equal((await get(second.redirectURL)).body, 'const label="新译文";');
    assert.equal(translations, 4);
    config.expectedCounts = [2];
    assert.equal((await get(second.redirectURL)).status, 503, 'cached content cannot bypass changed rule counts');
});

test('parallel byte checks cannot deliver before either pending or mismatched pin', async t => {
    for (const phase of ['redirect', 'static']) for (const blocked of ['binary', 'source']) for (const valid of [true, false]) {
        let release, armed = false, settled = false, binaries = 0, sources = 0;
        const gate = new Promise(resolve => { release = resolve; });
        const { loader } = fixture({ readBinary: async () => {
            binaries++; return armed && blocked === 'binary' ? gate : binary;
        }, fetchSource: async () => {
            sources++; return armed && blocked === 'source' ? gate : original;
        } });
        t.after(() => loader.dispose());
        const route = phase === 'static' ? (await redirect(loader)).redirectURL : undefined;
        binaries = 0; sources = 0; armed = true;
        const pending = (route ? get(route) : redirect(loader)).then(result => { settled = true; return result; });
        await new Promise(resolve => setTimeout(resolve, 20));
        assert.deepEqual({ binaries, sources, settled }, { binaries: 1, sources: 1, settled: false },
            phase + ' must wait for ' + blocked + ' while both branches run');
        release(valid ? (blocked === 'binary' ? binary : original) : Buffer.from('pin mismatch'));
        const result = await pending;
        if (route) {
            assert.equal(result.status, valid ? 200 : 503);
            if (!valid) assert.equal(result.body, '');
        } else if (valid) assert.ok(result.redirectURL);
        else assert.deepEqual(result, { cancel: false });
    }
    const bothFail = fixture({ readBinary: async () => { throw Error('binary unavailable'); },
        fetchSource: async () => { throw Error('source unavailable'); } });
    t.after(() => bothFail.loader.dispose());
    assert.deepEqual(await redirect(bothFail.loader), { cancel: false });
});

test('outer deadline calls once and late validation cannot redirect', async t => {
    const { loader } = fixture({ timeoutMs: 25, fetchSource: async () => {
        await new Promise(resolve => setTimeout(resolve, 90)); return original;
    } });
    t.after(() => loader.dispose());
    const results = [];
    loader.redirect(details, value => results.push(value));
    await new Promise(resolve => setTimeout(resolve, 140));
    assert.deepEqual(results, [{ cancel: false }]);
});

test('static phase rejects port reuse, source drift and dead backend', async t => {
    for (const mutate of [state => { state.owner = 'replacement pid'; }, state => { state.source = Buffer.from('changed'); },
        state => { state.owner = null; }]) {
        const { loader, state } = fixture(); t.after(() => loader.dispose());
        const result = await redirect(loader); mutate(state);
        const response = await get(result.redirectURL);
        assert.equal(response.status, 503); assert.equal(response.body, '');
        if (state.owner === null || state.source.toString() === 'changed') {
            assert.deepEqual(await redirect(loader), { cancel: false }, 'reload returns to native after persistent drift');
        }
    }
});

test('owner changes during validation and binary changes after redirect are rejected', async t => {
    let ownerCalls = 0;
    const first = fixture({ checkOwner: async () => ++ownerCalls === 1 ? 'old' : 'new' });
    t.after(() => first.loader.dispose());
    assert.deepEqual(await redirect(first.loader), { cancel: false });
    let bytes = binary;
    const second = fixture({ readBinary: async () => bytes }); t.after(() => second.loader.dispose());
    const result = await redirect(second.loader); bytes = Buffer.from('new version');
    assert.equal((await get(result.redirectURL)).status, 503);
});

test('explicit repeated rule counts are enforced', async t => {
    const twice = Buffer.concat([original, original]);
    const { loader } = fixture({ fetchSource: async () => twice }, {
        expectedSourceSha256: digest(twice, 'sha256'), expectedCounts: [2],
    });
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.equal((await get(result.redirectURL)).body, 'const label="打开 Agent 设置";const label="打开 Agent 设置";');
});

test('default counts consume every repeated literal in the hash-pinned original', async t => {
    const twice = Buffer.concat([original, original]);
    const { loader } = fixture({ fetchSource: async () => twice }, {
        expectedSourceSha256: digest(twice, 'sha256'),
    });
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.equal((await get(result.redirectURL)).body, 'const label="打开 Agent 设置";const label="打开 Agent 设置";');
});

test('full-source counting scans stay bounded as the rule batch grows', async t => {
    const anchors = Array.from({ length: 128 }, (_, index) => 'source-anchor-' + String(index).padStart(6, '0') + '-label');
    const prefix = '/*' + 'padding.'.repeat(16000) + '*/const labels=';
    const source = Buffer.from(prefix + JSON.stringify(anchors) + ';');
    const context = vm.createContext({ process, Buffer, URL, console, setTimeout, clearTimeout,
        fullSourceLength: source.length, scans: 0 });
    vm.runInContext(`
        for (const method of ['split', 'indexOf', 'lastIndexOf', 'includes', 'match', 'matchAll', 'replace', 'replaceAll', 'search']) {
            const original = String.prototype[method];
            String.prototype[method] = function (...args) {
                if (this.length === fullSourceLength) scans++;
                return Reflect.apply(original, this, args);
            };
        }
    `, context);
    const embedded = vm.runInContext('(' + createHubLoader.toString() + ')', context);
    const rules = anchors.map((anchor, index) => [anchor, '标签-' + index]);
    const { config } = fixture({}, { rules, expectedSourceSha256: digest(source, 'sha256') });
    const loader = embedded(config, require, { checkOwner: async () => 'identity', readBinary: async () => binary,
        fetchSource: async () => source });
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.ok(result.redirectURL);
    assert.equal((await get(result.redirectURL)).body, prefix + JSON.stringify(rules.map(rule => rule[1])) + ';');
    assert.ok(context.scans <= 2, `counting plus replacement must stay within two full-source scans; observed ${context.scans}`);
});

test('automatic counts preserve per-literal non-overlap and regex-special source bytes', async t => {
    const special = 'anchor.*+?^${}()|[]\\-🚀\nlabel';
    const cases = [
        { anchor: 'a'.repeat(16), source: 'a'.repeat(34), expected: '替换替换aa' },
        { anchor: '🚀'.repeat(9), source: '🚀'.repeat(20), expected: '替换替换🚀🚀' },
        { anchor: special, source: special + ';' + special, expected: '替换;替换' },
    ];
    for (const item of cases) {
        const source = Buffer.from(item.source);
        const { loader } = fixture({ fetchSource: async () => source }, {
            rules: [[item.anchor, '替换']], expectedSourceSha256: digest(source, 'sha256'),
        });
        t.after(() => loader.dispose());
        const result = await redirect(loader);
        assert.ok(result.redirectURL);
        assert.equal((await get(result.redirectURL)).body, item.expected);
    }
});

test('automatic counts reject hidden prefix, contained and crossing rule matches', async t => {
    const short = 'source-anchor-1234';
    const cases = [
        { source: short + '-long;' + short, anchors: [short, short + '-long'] },
        { source: 'left-' + short + '-tail;' + short, anchors: [short, 'left-' + short + '-tail'] },
        { source: 'abcdefghijklmnopqrstuvwxyz;klmnopqrstuvwxyz', anchors: ['abcdefghijklmnopq', 'klmnopqrstuvwxyz'] },
    ];
    for (const item of cases) {
        const source = Buffer.from(item.source);
        const { loader } = fixture({ fetchSource: async () => source }, {
            rules: item.anchors.map((anchor, index) => [anchor, '译文-' + index]),
            expectedSourceSha256: digest(source, 'sha256'),
        });
        t.after(() => loader.dispose());
        assert.deepEqual(await redirect(loader), { cancel: false });
    }
});

test('longest literal consumes the original once and translated targets never cascade', async t => {
    const short = 'source-anchor-1234';
    const long = short + '-long';
    const next = 'next-source-anchor';
    const source = Buffer.from(long + ';' + short + ';' + next);
    const { loader } = fixture({ fetchSource: async () => source }, {
        expectedSourceSha256: digest(source, 'sha256'),
        rules: [[short, next], [long, '最长原文'], [next, '下一处']],
        expectedCounts: [1, 1, 1],
    });
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.ok(result.redirectURL);
    assert.equal((await get(result.redirectURL)).body, '最长原文;' + next + ';下一处');
});

test('overlapping rules cannot claim the same original bytes as two consumed matches', async t => {
    const short = 'source-anchor-1234';
    const long = short + '-long';
    const source = Buffer.from(long);
    const { loader } = fixture({ fetchSource: async () => source }, {
        expectedSourceSha256: digest(source, 'sha256'), rules: [[short, '短'], [long, '长']],
    });
    t.after(() => loader.dispose());
    assert.deepEqual(await redirect(loader), { cancel: false });
});

test('dispose releases endpoint and future requests remain native', async () => {
    const { loader } = fixture();
    const result = await redirect(loader);
    await loader.dispose();
    await assert.rejects(get(result.redirectURL));
    assert.deepEqual(await redirect(loader), { cancel: false });
    await loader.dispose();
});

test('embedded function has no module closure dependency', async () => {
    const embedded = vm.runInNewContext('(' + createHubLoader.toString() + ')', { process, Buffer, URL, console, setTimeout, clearTimeout });
    const { config } = fixture();
    const loader = embedded(config, require, { checkOwner: async () => 'identity', readBinary: async () => binary,
        fetchSource: async () => original });
    try { assert.ok((await redirect(loader)).redirectURL); } finally { await loader.dispose(); }
});

test('actual HTTP source fetch follows no redirects and forwards no identity headers', async t => {
    let mode = 'ok';
    const received = [];
    const backend = http.createServer((request, response) => {
        received.push({ method: request.method, url: request.url, headers: request.headers });
        if (mode === 'redirect') { response.writeHead(302, { location: '/elsewhere' }); response.end(); }
        else response.end(original);
    });
    await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => backend.close(resolve)));
    const { config } = fixture();
    const loader = createHubLoader(config, require, { checkOwner: async () => 'identity', readBinary: async () => binary });
    t.after(() => loader.dispose());
    const origin = 'http://127.0.0.1:' + backend.address().port;
    const request = { ...details, url: origin + '/main.js', frame: { url: origin + '/' } };
    assert.ok((await redirect(loader, request)).redirectURL);
    assert.equal(received.length, 1);
    assert.deepEqual(Object.keys(received[0].headers).sort(), ['connection', 'host']);
    assert.equal(received[0].method, 'GET'); assert.equal(received[0].url, '/main.js');
    mode = 'redirect';
    assert.deepEqual(await redirect(loader, request), { cancel: false });
    assert.equal(received.length, 2);
});

test('production owner probe uses static encoded PowerShell and dedicated environment values', async t => {
    if (process.platform !== 'win32') { t.skip('Windows process probe contract'); return; }
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-owner-'));
    t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
    const executablePath = path.join(profile, '.gemini', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(executablePath), { recursive: true });
    fs.writeFileSync(executablePath, binary);
    const calls = [];
    const requireFn = name => name === 'node:os' ? { ...os, homedir: () => profile }
        : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
        calls.push({ executable, args, options });
        if (executable.toLowerCase().includes('powershell.exe')) {
            callback(null, '{"identity":"pid:1/creation:1"}');
        } else {
            callback(Object.assign(new Error('probe unavailable'), { code: 'ENOENT' }));
        }
    } } : require(name);
    const { config } = fixture();
    const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
    t.after(() => loader.dispose());
    assert.ok((await redirect(loader)).redirectURL);
    const psCalls = calls.filter(c => c.executable.includes('powershell.exe'));
    assert.equal(psCalls.length, 2);
    const call = psCalls[0];
    assert.equal(call.executable, require('node:path').join(process.env.SystemRoot,
        'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'));
    assert.deepEqual(call.args.slice(0, 3), ['-NoProfile', '-NonInteractive', '-EncodedCommand']);
    const script = Buffer.from(call.args[3], 'base64').toString('utf16le');
    assert.ok(script.includes('$env:AGY_CN_PORT'));
    assert.ok(script.includes('$i -lt 8'));
    assert.ok(script.includes("$listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1'"));
    assert.equal(script.includes(process.execPath), false);
    assert.equal(call.options.env.AGY_CN_IDE_EXE, process.execPath);
    assert.equal(call.options.env.AGY_CN_IDE_PID, String(process.pid));
    assert.equal(call.options.env.AGY_CN_PORT, '12345');
    assert.equal(call.options.env.AGY_CN_BINARY, executablePath);
    assert.equal(call.options.windowsHide, true);

    assert.ok(script.includes('"$env:SystemRoot/System32/netstat.exe" -ano'));
    assert.ok(script.includes("if($LASTEXITCODE -ne 0){throw 'listener query'}"));
    assert.ok(script.includes("[wmi]('Win32_Process.Handle='+"));
    assert.ok(script.includes('[Management.ManagementDateTimeConverter]::ToDateTime($owner.CreationDate).ToUniversalTime().Ticks'));

    // Replace only OS query expressions; execute the production parsing and identity gates.
    const prefix = `
function Get-TestConnections {
 $global:LASTEXITCODE=[int]$env:AGY_TEST_EXIT
 $env:AGY_TEST_CONNECTIONS -split ';'
}
function Get-TestProcess($processId) {
 if($processId -eq 10){
  [pscustomobject]@{ProcessId=10;ParentProcessId=20;ExecutablePath=$env:AGY_TEST_BINARY;CreationDate='20220928221320.000020+000'}
 }else{
  [pscustomobject]@{ProcessId=20;ParentProcessId=[int]$env:AGY_TEST_PARENT_PID;ExecutablePath=$env:AGY_TEST_IDE;CreationDate=$env:AGY_TEST_PARENT_DATE}
 }
}
`;
    const isolated = script.replace('& "$env:SystemRoot/System32/netstat.exe" -ano', 'Get-TestConnections')
        .replaceAll("[wmi]('Win32_Process.Handle='+", 'Get-TestProcess(');
    const encoded = Buffer.from(prefix + isolated, 'utf16le').toString('base64');
    const validEnvironment = { ...call.options.env, AGY_CN_IDE_PID: '20', AGY_TEST_EXIT: '0',
        AGY_TEST_CONNECTIONS: '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING    10',
        AGY_TEST_BINARY: call.options.env.AGY_CN_BINARY, AGY_TEST_IDE: call.options.env.AGY_CN_IDE_EXE,
        AGY_TEST_PARENT_PID: '0', AGY_TEST_PARENT_DATE: '20220928221320.000010+000' };
    const probe = (overrides = {}) => require('node:child_process').spawnSync(call.executable,
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { encoding: 'utf8', windowsHide: true,
            env: { ...validEnvironment, ...overrides } });
    const valid = probe();
    assert.equal(valid.status, 0);
    assert.equal(JSON.parse(valid.stdout).identity, '10:638000000000000200/20:638000000000000100');
    const badConnections = [
        'TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING 10;TCP [::]:12345 [::]:0 LISTENING 10',
        'TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING 10;TCP 0.0.0.0:12345 0.0.0.0:0 LISTENING 10',
        'TCP 0.0.0.0:12345 0.0.0.0:0 LISTENING 10',
        'TCP [::1]:12345 [::]:0 LISTENING 10',
        'TCP 127.0.0.1:123456 0.0.0.0:0 LISTENING 10',
        'TCP 127.0.0.1:12345 0.0.0.0:0 ESTABLISHED 10',
        'TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING 10x',
        'TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING $(throw)',
    ];
    for (const connections of [...badConnections,
        ...badConnections.slice(-2).map(line => validEnvironment.AGY_TEST_CONNECTIONS + ';' + line),
        validEnvironment.AGY_TEST_CONNECTIONS + ';TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING']) {
        assert.notEqual(probe({ AGY_TEST_CONNECTIONS: connections }).status, 0, connections);
    }
    for (const overrides of [{ AGY_TEST_EXIT: '1' }, { AGY_TEST_BINARY: 'other.exe' }, { AGY_TEST_IDE: 'other.exe' },
        { AGY_CN_IDE_PID: '30' }, { AGY_CN_IDE_PID: '30', AGY_TEST_PARENT_PID: '20' },
        { AGY_TEST_PARENT_DATE: '20220928221320.000021+000' }, { AGY_TEST_PARENT_DATE: 'malformed' }]) {
        assert.notEqual(probe(overrides).status, 0, JSON.stringify(overrides));
    }
    assert.equal(JSON.parse(probe({ AGY_TEST_PARENT_DATE: '20220929061320.000010+480' }).stdout).identity,
        JSON.parse(valid.stdout).identity, 'DMTF timezone conversion preserves the same creation microseconds');
});

test('actual HTTP source fetch rejects oversized resources', async t => {
    const backend = http.createServer((_request, response) => response.end(Buffer.alloc(12 * 1024 * 1024 + 1)));
    await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => backend.close(resolve)));
    const { config } = fixture();
    const loader = createHubLoader(config, require, { checkOwner: async () => 'identity', readBinary: async () => binary });
    t.after(() => loader.dispose());
    const origin = 'http://127.0.0.1:' + backend.address().port;
    assert.deepEqual(await redirect(loader, { ...details, url: origin + '/main.js', frame: { url: origin } }), { cancel: false });
});

test('macOS owner probe trace and binary identity contract', async t => {
    if (process.platform !== 'darwin') return t.skip('macOS process probe contract');
    const { config } = fixture();
    const loader = createHubLoader(config, require);
    t.after(() => loader.dispose());
    // Non-listening port fails closed
    const invalidOrigin = 'http://127.0.0.1:1';
    assert.deepEqual(await redirect(loader, { ...details, url: invalidOrigin + '/main.js', frame: { url: invalidOrigin } }), { cancel: false });
});

test('macOS executable identity is exact even for paths containing spaces and shared prefixes', async t => {
    if (process.platform !== 'darwin') return t.skip('macOS process probe contract');
    const path = require('node:path');
    const home = '/private/fixture home';
    const expected = path.join(home, '.gemini', 'bin', 'agy');
    for (const command of [expected, expected + '-other', expected + ' --argument']) {
        const calls = [];
        const requireFn = name => name === 'node:os' ? { ...require(name), homedir: () => home }
            : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
                calls.push({ executable, args });
                if (executable === '/usr/sbin/lsof') return callback(null, 'p101\n');
                assert.equal(args.at(-1), 'ppid=,lstart=,comm=');
                const root = args[2] === String(process.pid);
                callback(null, `${root ? 1 : process.pid} Thu Nov  5 10:00:00 2026 ${root ? process.execPath : command}\n`);
            } } : require(name);
        const { config } = fixture();
        const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
        t.after(() => loader.dispose());
        const result = await redirect(loader);
        assert.equal(!!result.redirectURL, command === expected);
        assert.ok(calls.length > 0);
    }
});

test('macOS ancestry accepts the current IDE helper name and rejects sibling app prefixes and arbitrary helpers', async t => {
    const execPath = '/Applications/Antigravity IDE.app/Contents/MacOS/Electron';
    const binaryPath = '/private/managed path/agy';
    const framework = '/Applications/Antigravity IDE.app/Contents/Frameworks/';
    const valid = framework + 'Antigravity IDE Helper (Plugin).app/Contents/MacOS/Antigravity IDE Helper (Plugin)';
    const legacy = framework + 'Antigravity Helper (Plugin).app/Contents/MacOS/Antigravity Helper (Plugin)';
    for (const helperPath of [valid, legacy, valid.replace('IDE.app/', 'IDE.app-other/'),
        framework + 'Other Helper.app/Contents/MacOS/Other Helper', valid.replace('(Plugin).app', '(Renderer).app')]) {
        const requireFn = name => name === 'node:child_process' ? { execFile(executable, args, options, callback) {
            if (executable === '/usr/sbin/lsof') return callback(null, 'p101\n');
            const pid = Number(args[2]);
            const parent = pid === 101 ? 102 : pid === 102 ? 77 : 1;
            const command = pid === 101 ? binaryPath : pid === 102 ? helperPath : execPath;
            callback(null, `${parent} Thu Nov  5 10:00:00 2026 ${command}\n`);
        } } : require(name);
        const factory = vm.runInNewContext('(' + createHubLoader.toString() + ')', {
            process: { ...process, platform: 'darwin', pid: 77, execPath }, Buffer, URL, setTimeout, clearTimeout, console,
        });
        const loader = factory({ report: false, managedRuntime: { acquire: async () => ({ path: binaryPath, candidate: original }),
            revalidate: async () => binaryPath } }, requireFn);
        t.after(() => loader.dispose());
        assert.equal(!!(await redirect(loader)).redirectURL, helperPath === valid || helperPath === legacy, helperPath);
    }
});

test('managed owner validation captures the selected path for each concurrent request', async t => {
    const paths = ['managed-generation-a/agy.exe', 'managed-generation-b/agy.exe'];
    const firstOrigin = 'http://127.0.0.1:12345', secondOrigin = 'http://127.0.0.1:12346';
    let acquisitions = 0, signal, release;
    const entered = new Promise(resolve => { signal = resolve; });
    const waiting = new Promise(resolve => { release = resolve; });
    const owners = [];
    const loader = createHubLoader({ report: false, managedRuntime: {
        acquire: async () => ({ path: paths[acquisitions++], candidate: original }),
        revalidate: async file => file,
    } }, require, { checkOwner: async (origin, binaryPath) => {
        owners.push({ origin, binaryPath });
        if (origin === firstOrigin && owners.length === 1) { signal(); await waiting; }
        assert.equal(binaryPath, paths[origin === firstOrigin ? 0 : 1]);
        return origin;
    }, readBinary: () => { throw Error('shared binary forbidden'); }, fetchSource: () => { throw Error('source fetch forbidden'); } });
    t.after(() => loader.dispose());
    const first = redirect(loader);
    await entered;
    assert.ok((await redirect(loader, { ...details, url: secondOrigin + '/main.js', frame: { url: secondOrigin } })).redirectURL);
    release();
    assert.ok((await first).redirectURL);
    assert.equal(owners.length, 4);
});

test('Windows managed owner probe uses the generation executable without inspecting the shared slot', async t => {
    if (process.platform !== 'win32') return t.skip('Windows native owner contract');
    const path = require('node:path'), fs = require('node:fs');
    const binaryPath = path.join(require('node:os').tmpdir(), 'managed owner fixture', 'generations', 'pinned', 'agy.exe');
    const checked = [];
    const requireFn = name => name === 'node:fs' ? { ...fs, existsSync(file) {
        assert.doesNotMatch(file, /[\\/]\.(?:gemini|local)[\\/]/, 'managed startup must not depend on the shared slot');
        return fs.existsSync(file);
    } } : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
        if (executable.toLowerCase().endsWith('netstat.exe')) return callback(null, ' TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING 10\n');
        assert.ok(executable.toLowerCase().endsWith('cscript.exe'));
        assert.equal(args[4], binaryPath);
        assert.equal(args[5], process.execPath);
        checked.push(args[4]);
        callback(null, '{"identity":"10:100/20:99"}');
    } } : require(name);
    const loader = createHubLoader({ report: false, managedRuntime: {
        acquire: async () => ({ path: binaryPath, candidate: original }),
        revalidate: async file => { assert.equal(file, binaryPath); return file; },
    } }, requireFn, { readBinary: () => { throw Error('shared read forbidden'); }, fetchSource: () => { throw Error('fetch forbidden'); } });
    t.after(() => loader.dispose());
    const route = await redirect(loader);
    assert.ok(route.redirectURL);
    assert.equal((await get(route.redirectURL)).status, 200);
    assert.equal(checked.length, 4, 'both redirect and HTTP delivery recheck the current owner twice');
});

test('Windows managed owner probe fails closed when cscript is unavailable without invoking PowerShell', async t => {
    if (process.platform !== 'win32') return t.skip('Windows native owner contract');
    const calls = [];
    const requireFn = name => name === 'node:child_process' ? { execFile(executable, args, options, callback) {
        calls.push(executable);
        if (executable.toLowerCase().endsWith('netstat.exe')) return callback(null, ' TCP 127.0.0.1:12345 0.0.0.0:0 LISTENING 10\n');
        assert.ok(executable.toLowerCase().endsWith('cscript.exe'));
        callback(Object.assign(Error('unavailable'), { code: 'ENOENT' }));
    } } : require(name);
    const loader = createHubLoader({ report: false, managedRuntime: {
        acquire: async () => ({ path: 'managed-generation/agy.exe', candidate: original }),
        revalidate: async file => file,
    } }, requireFn);
    t.after(() => loader.dispose());
    assert.deepEqual(await redirect(loader), { cancel: false });
    assert.equal(calls.length, 2);
    assert.ok(calls.every(executable => !/(?:powershell|pwsh)(?:\.exe)?$/i.test(executable)));
});

test('production fast owner probe uses netstat and cscript WMI on Windows', async t => {
    if (process.platform !== 'win32') { t.skip('Windows fast owner probe'); return; }
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-fast-owner-'));
    t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
    const executablePath = path.join(profile, '.gemini', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(executablePath), { recursive: true });
    fs.writeFileSync(executablePath, binary);

    const calls = [];
    const requireFn = name => name === 'node:os' ? { ...os, homedir: () => profile }
        : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
        calls.push({ executable, args, options });
        if (executable.toLowerCase().includes('netstat.exe')) {
            callback(null, '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING       10\n');
        } else if (executable.toLowerCase().includes('cscript.exe')) {
            callback(null, '{"identity":"10:638000000000000200/20:638000000000000100"}');
        } else {
            callback(new Error('unexpected executable: ' + executable));
        }
    } } : require(name);

    const { config } = fixture();
    const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.ok(result.redirectURL);
    assert.equal(calls.length, 4);
    assert.ok(calls[0].executable.toLowerCase().includes('netstat.exe'));
    assert.ok(calls[1].executable.toLowerCase().includes('cscript.exe'));
    assert.deepEqual(calls[1].args.slice(0, 2), ['//nologo', calls[1].args[1]]);
    assert.equal(calls[1].args[2], '10');
    assert.equal(calls[1].args[3], String(process.pid));
    assert.equal(calls[1].args[4], executablePath);
    assert.equal(calls[1].args[5], process.execPath);
    assert.equal(calls.some(c => c.executable.toLowerCase().includes('powershell.exe')), false);
});

test('P1: Windows owner probe definitive rejection fails closed without falling back to PowerShell', async t => {
    if (process.platform !== 'win32') { t.skip('Windows definitive rejection test'); return; }
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rej-'));
    t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
    const executablePath = path.join(profile, '.gemini', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(executablePath), { recursive: true });
    fs.writeFileSync(executablePath, binary);

    // 1. Cscript definitive rejections
    const cscriptRejections = ['executable', 'ancestry', 'cycle', 'reused parent pid', 'root', 'date', 'arguments'];
    for (const errType of cscriptRejections) {
        const calls = [];
        const requireFn = name => name === 'node:os' ? { ...os, homedir: () => profile }
            : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
            calls.push({ executable, args });
            if (executable.toLowerCase().includes('netstat.exe')) {
                callback(null, '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING       10\n');
            } else if (executable.toLowerCase().includes('cscript.exe')) {
                // Exit code 1 with explicit error JSON in stdout
                const err = Object.assign(new Error('Command failed'), { code: 1 });
                callback(err, `{"error":"${errType}"}`);
            } else {
                calls.push({ executable });
                callback(null, '{"identity":"fake"}');
            }
        } } : require(name);

        const { config } = fixture();
        const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
        t.after(() => loader.dispose());
        const res = await redirect(loader);
        assert.deepEqual(res, { cancel: false }, `Definitive error ${errType} must fail closed`);
        assert.equal(calls.some(c => c.executable.toLowerCase().includes('powershell.exe')), false,
            `PowerShell must NOT be called on definitive cscript rejection: ${errType}`);
    }

    // 2. Netstat definitive rejections
    const netstatRejections = [
        { label: 'multi-listener', out: '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING    10\n  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING    20' },
        { label: 'non-127.0.0.1', out: '  TCP    0.0.0.0:12345      0.0.0.0:0    LISTENING    10' },
        { label: 'ipv6-loopback', out: '  TCP    [::1]:12345        [::]:0       LISTENING    10' },
        { label: 'non-digit-pid', out: '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING    10x' },
        { label: 'exit-error', err: Object.assign(new Error('failed'), { code: 1 }), out: '' }
    ];
    for (const item of netstatRejections) {
        const calls = [];
        const requireFn = name => name === 'node:os' ? { ...os, homedir: () => profile }
            : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
            calls.push({ executable, args });
            if (executable.toLowerCase().includes('netstat.exe')) {
                callback(item.err || null, item.out);
            } else {
                callback(new Error('unexpected'));
            }
        } } : require(name);

        const { config } = fixture();
        const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
        t.after(() => loader.dispose());
        const res = await redirect(loader);
        assert.deepEqual(res, { cancel: false }, `Netstat rejection ${item.label} must fail closed`);
        assert.equal(calls.some(c => c.executable.toLowerCase().includes('powershell.exe')), false,
            `PowerShell must NOT be called on netstat rejection: ${item.label}`);
    }
});

test('P1: Windows owner probe probe-unavailable errors trigger PowerShell fallback and succeed', async t => {
    if (process.platform !== 'win32') { t.skip('Windows fallback success'); return; }
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-unavail-'));
    t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
    const executablePath = path.join(profile, '.gemini', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(executablePath), { recursive: true });
    fs.writeFileSync(executablePath, binary);

    const unavailableErrors = [
        { label: 'ENOENT', csErr: Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }), csOut: '' },
        { label: 'EACCES', csErr: Object.assign(new Error('blocked'), { code: 'EACCES' }), csOut: '' },
        { label: 'timeout', csErr: Object.assign(new Error('timed out'), { killed: true }), csOut: '' },
        { label: 'wmi-com-error', csErr: Object.assign(new Error('failed'), { code: 1 }), csOut: '{"error":"wmi"}' },
        { label: 'garbled-output', csErr: null, csOut: 'syntax error in script' }
    ];

    for (const item of unavailableErrors) {
        const calls = [];
        const requireFn = name => name === 'node:os' ? { ...os, homedir: () => profile }
            : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
            calls.push({ executable, args });
            if (executable.toLowerCase().includes('netstat.exe')) {
                callback(null, '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING       10\n');
            } else if (executable.toLowerCase().includes('cscript.exe')) {
                callback(item.csErr, item.csOut);
            } else if (executable.toLowerCase().includes('powershell.exe')) {
                callback(null, '{"identity":"10:638000000000000200/20:638000000000000100"}');
            } else {
                callback(new Error('unexpected'));
            }
        } } : require(name);

        const { config } = fixture();
        const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
        t.after(() => loader.dispose());
        const res = await redirect(loader);
        assert.ok(res.redirectURL, `Fallback on ${item.label} should succeed`);
        const psCalls = calls.filter(c => c.executable.toLowerCase().includes('powershell.exe'));
        assert.equal(psCalls.length, 2, `PowerShell must be called twice as fallback on ${item.label}`);
    }
});

test('P1: fallback to PowerShell fails closed when PowerShell also rejects', async t => {
    if (process.platform !== 'win32') { t.skip('Windows fallback rejection'); return; }
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-both-rej-'));
    t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
    const executablePath = path.join(profile, '.gemini', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(executablePath), { recursive: true });
    fs.writeFileSync(executablePath, binary);

    const calls = [];
    const requireFn = name => name === 'node:os' ? { ...os, homedir: () => profile }
        : name === 'node:child_process' ? { execFile(executable, args, options, callback) {
        calls.push({ executable, args });
        if (executable.toLowerCase().includes('netstat.exe')) {
            callback(null, '  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING       10\n');
        } else if (executable.toLowerCase().includes('cscript.exe')) {
            callback(Object.assign(new Error('blocked'), { code: 'EACCES' }));
        } else if (executable.toLowerCase().includes('powershell.exe')) {
            callback(new Error('PowerShell execution failed'));
        } else {
            callback(new Error('unexpected'));
        }
    } } : require(name);

    const { config } = fixture();
    const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
    t.after(() => loader.dispose());
    assert.deepEqual(await redirect(loader), { cancel: false });
    assert.equal(calls.filter(c => c.executable.toLowerCase().includes('powershell.exe')).length, 1);
});

test('P2: binary SHA-512 does not cache when stat drifts between pre-read and post-read', async t => {
    let stats = [
        { size: 100, mtimeMs: 1000 }, // pre-read (stat1)
        { size: 100, mtimeMs: 1001 }, // post-read (stat2) -> mismatch, cannot cache!
        { size: 100, mtimeMs: 1001 }, // subsequent pre-read
        { size: 100, mtimeMs: 1001 }  // subsequent post-read
    ];
    let reads = 0;
    const { loader } = fixture({
        statBinary: async () => stats.shift() || { size: 100, mtimeMs: 1001 },
        readBinary: async () => { reads++; return binary; }
    });
    t.after(() => loader.dispose());

    // First delivery (redirect phase): stat1 != stat2, verifies hash but does NOT cache
    const first = await redirect(loader);
    assert.ok(first.redirectURL);
    assert.equal(reads, 1);

    // Static delivery: cache missed because drift prevented caching, so it reads again!
    const res1 = await get(first.redirectURL);
    assert.equal(res1.status, 200);
    assert.equal(reads, 2, 'Second delivery must re-read binary when pre/post stat drifted');
});

test('P3: ensureWmiScript singleton Promise handles concurrent requests creating exactly one file', async t => {
    if (process.platform !== 'win32') { t.skip('Windows ensureWmiScript concurrency'); return; }
    const fs = require('node:fs');
    let getScript;
    const { config } = fixture();
    const loader = createHubLoader(config, require, { getWmiScript: (_text, fn) => { getScript = fn; } });
    t.after(() => loader.dispose());

    // Concurrently trigger ensureWmiScript 10 times
    const promises = Array.from({ length: 10 }, () => getScript());
    const results = await Promise.all(promises);

    // All returned file paths must be strictly identical
    const uniquePaths = new Set(results);
    assert.equal(uniquePaths.size, 1);
    const scriptPath = results[0];
    assert.ok(fs.existsSync(scriptPath));

    // Dispose cleans up the file completely
    await loader.dispose();
    assert.equal(fs.existsSync(scriptPath), false);
});

test('Windows cscript WMI script fails closed on path mismatch, parent mismatch, cycle, reused PID, deep chain and root mismatch', async t => {
    if (process.platform !== 'win32') { t.skip('Windows cscript mock validation'); return; }
    const cp = require('node:child_process');
    const path = require('node:path');
    const os = require('node:os');
    const fs = require('node:fs');
    const cscriptExe = path.join(process.env.SystemRoot, 'System32', 'cscript.exe');

    let scriptBody;
    const { config } = fixture();
    const loader = createHubLoader(config, require, { getWmiScript: text => { scriptBody = text; } });
    t.after(() => loader.dispose());
    const tempDir = typeof os.tmpdir === 'function' ? os.tmpdir() : '.';

    function runMock(args, mockDb) {
        const mockService = `
var service = {
 Get: function(handle) {
  var pid = parseInt(handle.replace("Win32_Process.Handle=", ""), 10);
  var db = ${JSON.stringify(mockDb)};
  if (!db[pid]) throw new Error("not found");
  return db[pid];
 }
};
`;
        const isolated = scriptBody
            .replace('var locator = new ActiveXObject("WbemScripting.SWbemLocator");', '')
            .replace(/var service = locator\.ConnectServer\([^)]+\);/, mockService);
        const tmp = path.join(tempDir, 'agy_test_mock_' + Math.random().toString(36).slice(2) + '.js');
        fs.writeFileSync(tmp, isolated, 'utf8');
        try {
            return cp.spawnSync(cscriptExe, ['//nologo', tmp, ...args], { encoding: 'utf8' });
        } finally {
            try { fs.unlinkSync(tmp); } catch {}
        }
    }

    const validDb = {
        10: { ProcessId: 10, ParentProcessId: 20, ExecutablePath: 'C:\\bin\\agy.exe', CreationDate: '20261103104919.914402+480' },
        20: { ProcessId: 20, ParentProcessId: 30, ExecutablePath: 'C:\\ide\\ide.exe', CreationDate: '20261103104913.805468+480' },
        30: { ProcessId: 30, ParentProcessId: 0,  ExecutablePath: 'C:\\ide\\ide.exe', CreationDate: '20261103104904.953281+480' },
    };

    // 1. Positive
    const pos = runMock(['10', '30', 'C:\\bin\\agy.exe', 'C:\\ide\\ide.exe'], validDb);
    assert.equal(pos.status, 0);
    assert.equal(JSON.parse(pos.stdout).identity, '10:639292709599144020/20:639292709538054680/30:639292709449532810');

    // 2. Executable mismatch
    const badBin = runMock(['10', '30', 'C:\\bin\\other.exe', 'C:\\ide\\ide.exe'], validDb);
    assert.notEqual(badBin.status, 0);

    // 3. Parent executable mismatch
    const badParent = runMock(['10', '30', 'C:\\bin\\agy.exe', 'C:\\ide\\other.exe'], validDb);
    assert.notEqual(badParent.status, 0);

    // 4. Cycle in ancestry
    const cycleDb = {
        10: { ProcessId: 10, ParentProcessId: 20, ExecutablePath: 'C:\\bin\\agy.exe', CreationDate: '20261103104910.000000+480' },
        20: { ProcessId: 20, ParentProcessId: 30, ExecutablePath: 'C:\\ide\\ide.exe', CreationDate: '20261103104910.000000+480' },
        30: { ProcessId: 30, ParentProcessId: 20, ExecutablePath: 'C:\\ide\\ide.exe', CreationDate: '20261103104910.000000+480' }
    };
    const cycle = runMock(['10', '99', 'C:\\bin\\agy.exe', 'C:\\ide\\ide.exe'], cycleDb);
    assert.notEqual(cycle.status, 0);
    assert.ok(cycle.stdout.includes('cycle'));

    // 5. Parent creation date later than child (reused parent PID)
    const reusedDb = {
        10: { ProcessId: 10, ParentProcessId: 20, ExecutablePath: 'C:\\bin\\agy.exe', CreationDate: '20261103104913.805468+480' },
        20: { ProcessId: 20, ParentProcessId: 0,  ExecutablePath: 'C:\\ide\\ide.exe', CreationDate: '20261103104919.914402+480' }
    };
    const reused = runMock(['10', '20', 'C:\\bin\\agy.exe', 'C:\\ide\\ide.exe'], reusedDb);
    assert.notEqual(reused.status, 0);
    assert.ok(reused.stdout.includes('reused parent pid'));

    // 6. Root PID mismatch
    const rootMismatch = runMock(['10', '99', 'C:\\bin\\agy.exe', 'C:\\ide\\ide.exe'], validDb);
    assert.notEqual(rootMismatch.status, 0);

    // 7. Ancestry chain > 8 levels
    const deepDb = {};
    for (let i = 1; i <= 10; i++) {
        deepDb[i] = {
            ProcessId: i,
            ParentProcessId: i + 1,
            ExecutablePath: i === 1 ? 'C:\\bin\\agy.exe' : 'C:\\ide\\ide.exe',
            CreationDate: '20261103104900.000000+480'
        };
    }
    const deep = runMock(['1', '10', 'C:\\bin\\agy.exe', 'C:\\ide\\ide.exe'], deepDb);
    assert.notEqual(deep.status, 0);
    assert.ok(deep.stdout.includes('root'));
});

test('cscript and PowerShell probe equivalence on identical live process', async t => {
    if (process.platform !== 'win32') { t.skip('Windows live process equivalence'); return; }
    const cp = require('node:child_process');
    const path = require('node:path');
    const os = require('node:os');
    const fs = require('node:fs');

    const cscriptExe = path.join(process.env.SystemRoot, 'System32', 'cscript.exe');
    const powershellExe = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

    const child = cp.spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 10000)'], { windowsHide: true });
    t.after(() => { try { child.kill(); } catch {} });

    const childPid = child.pid;
    const rootPid = process.pid;
    const binary = process.execPath;
    const ideExe = process.execPath;

    let getScript;
    const { config } = fixture();
    const loader = createHubLoader(config, require, { getWmiScript: (_text, fn) => { getScript = fn; } });
    t.after(() => loader.dispose());
    const scriptPath = await getScript();

    const csRes = cp.spawnSync(cscriptExe, ['//nologo', scriptPath, String(childPid), String(rootPid), binary, ideExe], {
        encoding: 'utf8', windowsHide: true
    });
    assert.equal(csRes.status, 0, 'cscript probe should succeed on live process: ' + csRes.stderr);
    const csIdentity = JSON.parse(csRes.stdout).identity;

    const ps = `
$owner=[wmi]('Win32_Process.Handle='+$env:CHILD_PID)
if(!$owner -or $owner.ExecutablePath -ne $env:EXPECTED_BIN){throw 'executable'}
$childTicks=[Management.ManagementDateTimeConverter]::ToDateTime($owner.CreationDate).ToUniversalTime().Ticks
$chain=@([string]$owner.ProcessId+':'+[string]$childTicks)
$seen=@{}
$ok=$false
for($i=0;$i -lt 8;$i++){
 if($seen.ContainsKey([int]$owner.ProcessId)){throw 'cycle'}
 $seen[[int]$owner.ProcessId]=$true
 $owner=[wmi]('Win32_Process.Handle='+$owner.ParentProcessId)
 if(!$owner -or $owner.ExecutablePath -ne $env:EXPECTED_IDE){throw 'ancestry'}
 $parentTicks=[Management.ManagementDateTimeConverter]::ToDateTime($owner.CreationDate).ToUniversalTime().Ticks
 if($parentTicks -gt $childTicks){throw 'reused parent pid'}
 $childTicks=$parentTicks
 $chain+=([string]$owner.ProcessId+':'+[string]$parentTicks)
 if($owner.ProcessId -eq [int]$env:ROOT_PID){$ok=$true;break}
}
if(!$ok){throw 'root'}
'{"identity":"'+($chain -join '/')+'"}'
`;
    const psRes = cp.spawnSync(powershellExe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], {
        encoding: 'utf8', windowsHide: true,
        env: { ...process.env, CHILD_PID: String(childPid), ROOT_PID: String(rootPid), EXPECTED_BIN: binary, EXPECTED_IDE: ideExe }
    });
    assert.equal(psRes.status, 0, 'PowerShell probe should succeed on live process: ' + psRes.stderr);
    const psIdentity = JSON.parse(psRes.stdout).identity;

    assert.equal(csIdentity, psIdentity);
});
