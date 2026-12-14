'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const vm = require('node:vm');
const { createHubLoader, compileHubSource } = require('../hub_loader');

const original = Buffer.from('const label="Open Agent Settings";');
const binary = Buffer.from('synthetic signed binary identity fixture');
const digest = (value, alg) => crypto.createHash(alg).update(value).digest('hex');
function fixture(overrides = {}, configOverrides = {}) {
    const state = { owner: 'pid:100/creation:1', calls: 0 };
    const config = { report: false, managedRuntime: {
        acquire: async () => { state.calls++; return { path: require('node:path').join(require('node:os').homedir(), '.gemini', 'bin', process.platform === 'win32' ? 'agy.exe' : 'agy'), candidate: Buffer.from('const label="打开 Agent 设置";') }; },
        revalidate: async file => file,
    }, ...configOverrides };
    const loader = createHubLoader(config, require, { timeoutMs: 300, checkOwner: async () => state.owner, ...overrides });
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

test('stage reporter is optional, target-scoped, redacted, and cannot alter the native callback', async t => {
    const { loader } = fixture(); t.after(() => loader.dispose());
    const events = [];
    const report = (stage, ms) => events.push([stage, ms]);
    const invoke = value => new Promise(resolve => loader.redirect(value, resolve, report));

    assert.deepEqual(await invoke({ url: 'https://example.invalid/unrelated?token=do-not-log', method: 'GET', resourceType: 'script' }), { cancel: false });
    assert.deepEqual(events.map(([stage]) => stage), ['hook_active'], 'first reporter proves the callback is live even on a non-target');
    assert.deepEqual(await invoke({ url: 'http://127.0.0.1:12345/main.js', method: 'POST', resourceType: 'script', frame: details.frame }), { cancel: false });
    assert.deepEqual(events.map(([stage]) => stage), ['hook_active', 'target_seen', 'eligible_rejected', 'decision_native']);
    for (const [frame, reason] of [[{ url: 'http://127.0.0.1:54321/' }, 'frame_origin_mismatch'], [null, 'frame_missing'],
        [{ url: 'not a URL' }, 'frame_url_invalid']]) {
        assert.deepEqual(await invoke({ ...details, frame }), { cancel: false });
        assert.deepEqual(events.slice(-4).map(([stage]) => stage), ['target_seen', 'eligible_ok', reason, 'decision_native']);
    }
    assert.ok(events.every(([, ms]) => Number.isSafeInteger(ms) && ms >= 0));
    assert.doesNotMatch(JSON.stringify(events), /example\.invalid|do-not-log|127\.0\.0\.1|12345|54321|main\.js|打开 Agent 设置/);

    let frameReads = 0;
    const oneReadFrame = Object.defineProperty({}, 'url', { get() { frameReads++; return details.frame.url; } });
    let callbackCount = 0;
    const noReporter = await new Promise(resolve => loader.redirect({ ...details, frame: oneReadFrame }, value => { callbackCount++; resolve(value); }));
    assert.ok(noReporter.redirectURL, 'third argument remains optional');
    assert.equal(frameReads, 1, 'frame URL accessor is read once');
    assert.equal(callbackCount, 1);
});

test('stage reporting records validation phases and HTTP served status without sensitive values', async t => {
    const { loader, config } = fixture({ checkOwner: async () => 'owner-secret-identifier' }); t.after(() => loader.dispose());
    const events = [];
    const report = (stage, ms) => events.push([stage, ms]);
    const redirected = await new Promise(resolve => loader.redirect(details, resolve, report));
    assert.ok(redirected.redirectURL);
    assert.deepEqual(events.map(([stage]) => stage), ['hook_active', 'target_seen', 'eligible_ok', 'frame_ok', 'acquire_ok',
        'owner_before_ok', 'revalidate_ok', 'owner_after_ok', 'decision_redirect']);
    const served = await get(redirected.redirectURL);
    assert.equal(served.status, 200);
    assert.ok(events.some(([stage]) => stage === 'served_200'));

    config.managedRuntime.revalidate = async () => { throw Error('private path and token must not be logged'); };
    const failed = await get(redirected.redirectURL + '?x');
    assert.equal(failed.status, 404, 'a modified route remains rejected before revalidation');
    const failedAgain = await get(redirected.redirectURL);
    assert.equal(failedAgain.status, 503);
    assert.ok(events.some(([stage]) => stage === 'revalidate_rejected'));
    assert.ok(events.some(([stage]) => stage === 'served_503'));
    assert.ok(events.every(([stage, ms]) => /^(?:hook_active|target_seen|eligible_ok|eligible_rejected|frame_ok|frame_missing|frame_url_invalid|frame_origin_mismatch|acquire_ok|acquire_rejected|owner_before_ok|owner_before_rejected|revalidate_ok|revalidate_rejected|owner_after_ok|owner_after_rejected|timeout|decision_redirect|decision_native|served_200|served_503)$/.test(stage)
        && Number.isSafeInteger(ms) && ms >= 0));
    assert.doesNotMatch(JSON.stringify(events), /owner-secret-identifier|private path|token|127\.0\.0\.1|main\.js|[a-f0-9]{40,}/i);
});

test('phase rejections are visible without exposing failure text and logger exceptions are isolated', async t => {
    const phases = [
        ['acquire_rejected', {}, { managedRuntime: { acquire: async () => { throw Error('private acquire path'); }, revalidate: async () => {} } }],
        ['owner_before_rejected', { checkOwner: async () => '' }],
        ['revalidate_rejected', {}, { managedRuntime: { acquire: async () => ({ path: '/private/agy', candidate: original }),
            revalidate: async () => { throw Error('private revalidate token'); } } }],
        ['owner_after_rejected', { checkOwner: (() => { let calls = 0; return async () => ++calls === 1 ? 'owner' : 'replacement-owner'; })() }],
    ];
    for (const [expectedStage, adapterOverrides, configOverrides] of phases) {
        const { loader } = fixture(adapterOverrides, configOverrides); t.after(() => loader.dispose());
        const events = [];
        const result = await new Promise(resolve => loader.redirect(details, resolve, (stage, ms) => events.push([stage, ms])));
        assert.deepEqual(result, { cancel: false }, expectedStage);
        assert.ok(events.some(([stage]) => stage === expectedStage), expectedStage);
        assert.ok(events.some(([stage]) => stage === 'decision_native'));
        assert.doesNotMatch(JSON.stringify(events), /private|replacement-owner|127\.0\.0\.1|main\.js/i);
    }
    const { loader } = fixture({ checkOwner: async () => '' }); t.after(() => loader.dispose());
    let count = 0;
    await new Promise(resolve => loader.redirect(details, result => { count++; assert.deepEqual(result, { cancel: false }); resolve(); }, () => { throw Error('logger failure'); }));
    assert.equal(count, 1, 'a broken logger cannot change fail-closed behavior or callback count');
});

test('non-target and wrong frame requests preserve native callback', async t => {
    const { loader, state } = fixture(); t.after(() => loader.dispose());
    const variants = [{ method: 'POST' }, { resourceType: 'xhr' }, { url: 'http://localhost:12345/main.js' },
        { url: 'http://127.0.0.1:12345/main.js?x' }, { url: 'http://127.0.0.1:12345/main.js#x' },
        { url: 'http://127.0.0.1:12345/main.js?v=nothex' }, { url: 'http://127.0.0.1:12345/main.js?v=4a38a056&x=1' },
        { url: 'http://127.0.0.1:12345/main.js?v=1234567' }, { url: 'http://127.0.0.1:12345/main.js?v=' + 'a'.repeat(65) },
        { url: 'http://127.0.0.1:12345/main.js?v=4A38A056' }, { url: 'http://127.0.0.1:12345/main.js?v=4a38a056#x' },
        { url: 'http://user:pass@127.0.0.1:12345/main.js' }, { url: 'http://127.0.0.1:12345/other.js' },
        { url: 'http://127.0.0.1:12345/main.js?' }, { url: 'http://127.0.0.1:12345/main.js#' },
        { url: 'http://127.0.0.1:12345/a/../main.js' },
        { frame: { url: 'http://127.0.0.1:54321/' } }, { frame: null }, { url: 'invalid' }];
    for (const variant of variants) assert.deepEqual(await redirect(loader, { ...details, ...variant }), { cancel: false });
    assert.equal(state.calls, 0);

    const versioned = await redirect(loader, { ...details, url: 'http://127.0.0.1:12345/main.js?v=4a38a056' });
    assert.match(versioned.redirectURL, /^http:\/\/127\.0\.0\.[12]:\d+\/[0-9a-f]{48}\/main\.js$/);
    assert.equal(state.calls, 1);
});

test('same origin merges in flight only; each new request revalidates', async t => {
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    let calls = 0;
    const { config } = fixture();
    const acquire = config.managedRuntime.acquire;
    config.managedRuntime.acquire = async () => { calls++; await wait; return acquire(); };
    const loader = createHubLoader(config, require, { checkOwner: async () => 'owner' });
    t.after(() => loader.dispose());
    const events = [];
    const withReporter = () => new Promise(resolve => loader.redirect(details, resolve, (stage, ms) => events.push(stage)));
    const a = withReporter(), b = withReporter();
    release();
    assert.equal((await a).redirectURL, (await b).redirectURL);
    assert.equal(calls, 1);
    for (const stage of ['acquire_ok', 'owner_before_ok', 'revalidate_ok', 'owner_after_ok']) {
        assert.equal(events.filter(value => value === stage).length, 1, stage + ' is emitted once per singleflight job');
    }
    assert.equal(events.filter(value => value === 'decision_redirect').length, 2, 'each waiting request receives a decision');
    await redirect(loader); assert.equal(calls, 2);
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
        const loader = createHubLoader({ ...config, managedRuntime: { acquire: async () => ({ path: expected, candidate: original }), revalidate: async file => file } }, requireFn);
        t.after(() => loader.dispose());
        const result = await redirect(loader);
        assert.equal(!!result.redirectURL, command === expected);
        assert.ok(calls.length > 0);
    }
});

test('macOS ps owner probe forces C locale so non-English LANG cannot break lstart parsing', async t => {
    const execPath = '/Applications/Antigravity IDE.app/Contents/MacOS/Electron';
    const binaryPath = '/private/managed path/agy';
    const psCalls = [];
    const requireFn = name => name === 'node:child_process' ? { execFile(executable, args, options, callback) {
        if (executable === '/usr/sbin/lsof') return callback(null, 'p101\n');
        psCalls.push({ executable, args, options });
        const env = options?.env || {};
        const isCLocale = env.LC_ALL === 'C' && env.LANG === 'C';
        const pid = Number(args[2]);
        const parent = pid === 101 ? 77 : 1;
        const command = pid === 101 ? binaryPath : execPath;
        const lstart = isCLocale ? 'Wed Dec  2 15:07:43 2026' : '三 12月/ 2 15:07:43 2026';
        callback(null, `${parent} ${lstart} ${command}\n`);
    } } : require(name);
    const factory = vm.runInNewContext('(' + createHubLoader.toString() + ')', {
        process: { ...process, platform: 'darwin', pid: 77, execPath, env: { ...process.env, LANG: 'zh_CN.UTF-8' } },
        Buffer, URL, setTimeout, clearTimeout, console,
    });
    const loader = factory({
        report: false,
        managedRuntime: { acquire: async () => ({ path: binaryPath, candidate: original }), revalidate: async file => file },
    }, requireFn);
    t.after(() => loader.dispose());
    const result = await redirect(loader);
    assert.ok(result.redirectURL, 'redirect should succeed when parent process has LANG=zh_CN.UTF-8');
    assert.ok(psCalls.length >= 2);
    for (const call of psCalls) {
        assert.equal(call.options?.env?.LC_ALL, 'C');
        assert.equal(call.options?.env?.LANG, 'C');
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
    const loader = createHubLoader({ ...config, managedRuntime: { acquire: async () => ({ path: executablePath, candidate: original }), revalidate: async file => file } }, requireFn);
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
        const loader = createHubLoader({ ...config, managedRuntime: { acquire: async () => ({ path: executablePath, candidate: original }), revalidate: async file => file } }, requireFn);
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
        const loader = createHubLoader({ ...config, managedRuntime: { acquire: async () => ({ path: executablePath, candidate: original }), revalidate: async file => file } }, requireFn);
        t.after(() => loader.dispose());
        const res = await redirect(loader);
        assert.deepEqual(res, { cancel: false }, `Netstat rejection ${item.label} must fail closed`);
        assert.equal(calls.some(c => c.executable.toLowerCase().includes('powershell.exe')), false,
            `PowerShell must NOT be called on netstat rejection: ${item.label}`);
    }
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

test('missing managed runtime never uses shared slots, source fetch or process probes', async t => {
    const denied = () => { throw Error('legacy runtime forbidden'); };
    const requireFn = name => name === 'node:fs' ? new Proxy({}, { get: denied })
        : name === 'node:os' ? { homedir: denied } : name === 'node:child_process' ? { execFile: denied }
        : name === 'node:http' ? { ...http, get: denied } : require(name);
    const loader = createHubLoader({ report: false }, requireFn);
    t.after(() => loader.dispose());
    assert.deepEqual(await redirect(loader), { cancel: false });
    assert.doesNotMatch(createHubLoader.toString(), /compileHubSource|compileSource|fetchSource|powershell|expectedAgySha512|homedir/);
});

test('static delivery rejects changed owner and managed identity', async t => {
    const { loader, state, config } = fixture(); t.after(() => loader.dispose());
    const result = await redirect(loader);
    state.owner = 'replacement';
    assert.equal((await get(result.redirectURL)).status, 503);
    state.owner = 'pid:100/creation:1';
    config.managedRuntime.revalidate = async () => { throw Error('identity'); };
    assert.equal((await get(result.redirectURL)).status, 503);
    assert.deepEqual(await redirect(loader), { cancel: false });
});

test('owner changes during validation are rejected', async t => {
    let calls = 0;
    const { loader } = fixture({ checkOwner: async () => String(calls++) }); t.after(() => loader.dispose());
    assert.deepEqual(await redirect(loader), { cancel: false });
});

test('outer deadline calls once and late validation cannot redirect', async t => {
    const { loader } = fixture({ timeoutMs: 25, checkOwner: async () => {
        await new Promise(resolve => setTimeout(resolve, 90)); return 'owner';
    } }); t.after(() => loader.dispose());
    const results = [], events = [];
    loader.redirect(details, value => results.push(value), (stage, ms) => events.push([stage, ms]));
    await new Promise(resolve => setTimeout(resolve, 220));
    assert.deepEqual(results, [{ cancel: false }]);
    assert.equal(events.filter(([stage]) => stage === 'timeout').length, 1);
    assert.equal(events.filter(([stage]) => stage === 'decision_native').length, 1);
    assert.equal(events.some(([stage]) => stage === 'decision_redirect'), false);
});

test('install-time compiler validates pins, rules, repeated counts and non-cascading replacement', () => {
    const rules = [['label="Open Agent Settings"', 'label="打开 Agent 设置"']];
    const twice = Buffer.concat([original, original]), expected = 'const label="打开 Agent 设置";const label="打开 Agent 设置";';
    assert.equal(compileHubSource(twice, rules, digest(twice, 'sha256'), [2]).toString(), expected);
    assert.equal(compileHubSource(twice, rules, digest(twice, 'sha256')).toString(), expected);
    assert.throws(() => compileHubSource(original, rules, 'wrong'), /source identity/);
    for (const invalid of [[], [['label', '中文']], [['absent exact source anchor', '中文']], [rules[0], rules[0]]]) assert.throws(() => compileHubSource(original, invalid, digest(original, 'sha256')), /rules/);
    for (const counts of [null, [2], [], [0], [1.5]]) assert.throws(() => compileHubSource(original, rules, digest(original, 'sha256'), counts), /rules/);
    const short = 'source-anchor-1234', long = short + '-long', next = 'next-source-anchor';
    const source = Buffer.from(long + ';' + short + ';' + next);
    assert.equal(compileHubSource(source, [[short, next], [long, '最长原文'], [next, '下一处']], digest(source, 'sha256'), [1, 1, 1]).toString(), '最长原文;' + next + ';下一处');
});

test('compiler preserves special bytes and non-overlap, rejects hidden and crossing matches', () => {
    const special = 'anchor.*+?^${}()|[]\\-🚀\nlabel';
    for (const [anchor, input, expected] of [['a'.repeat(16), 'a'.repeat(34), '替换替换aa'], ['🚀'.repeat(9), '🚀'.repeat(20), '替换替换🚀🚀'], [special, special + ';' + special, '替换;替换']]) {
        const source = Buffer.from(input);
        assert.equal(compileHubSource(source, [[anchor, '替换']], digest(source, 'sha256')).toString(), expected);
    }
    const short = 'source-anchor-1234';
    for (const [input, anchors] of [[short + '-long;' + short, [short, short + '-long']], ['left-' + short + '-tail;' + short, [short, 'left-' + short + '-tail']], ['abcdefghijklmnopqrstuvwxyz;klmnopqrstuvwxyz', ['abcdefghijklmnopq', 'klmnopqrstuvwxyz']]]) {
        const source = Buffer.from(input);
        assert.throws(() => compileHubSource(source, anchors.map(anchor => [anchor, '译文']), digest(source, 'sha256')), /rules count/);
    }
});

test('full-source counting scans stay bounded as the rule batch grows', async t => {
    const anchors = Array.from({ length: 128 }, (_, index) => 'source-anchor-' + String(index).padStart(6, '0') + '-label');
    const prefix = '/*' + 'padding.'.repeat(16000) + '*/const labels=';
    const source = Buffer.from(prefix + JSON.stringify(anchors) + ';');
    const context = vm.createContext({ require, process, Buffer, URL, console, setTimeout, clearTimeout,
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
    const embedded = vm.runInContext('(' + compileHubSource.toString() + ')', context);
    const rules = anchors.map((anchor, index) => [anchor, '标签-' + index]);
    const output = embedded(source, rules, digest(source, 'sha256')).toString();
    assert.equal(output, prefix + JSON.stringify(rules.map(rule => rule[1])) + ';');
    assert.ok(context.scans <= 2, `counting plus replacement must stay within two full-source scans; observed ${context.scans}`);
});
