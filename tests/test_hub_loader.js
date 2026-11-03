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
        calls.push({ executable, args, options }); callback(null, '{"identity":"pid:1/creation:1"}');
    } } : require(name);
    const { config } = fixture();
    const loader = createHubLoader(config, requireFn, { readBinary: async () => binary, fetchSource: async () => original });
    t.after(() => loader.dispose());
    assert.ok((await redirect(loader)).redirectURL);
    assert.equal(calls.length, 2);
    const call = calls[0];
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
