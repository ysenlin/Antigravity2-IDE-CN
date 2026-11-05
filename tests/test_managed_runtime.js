'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const http = require('node:http');
const vm = require('node:vm');
const { createManagedRuntime } = require('../managed_runtime');
const { createHubLoader, compileHubSource } = require('../hub_loader');
const hash = (bytes, alg = 'sha256') => crypto.createHash(alg).update(bytes).digest('hex');

function runtimeFor(config, requireFn = require, execPath = path.resolve(config.binding.installDir, '../../MacOS/Electron')) {
    return vm.runInNewContext('(' + createManagedRuntime.toString() + ')', {
        process: { ...process, execPath }, Buffer, URL, setTimeout, clearTimeout,
    })(config, requireFn);
}

function fixture(t) {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-runtime-')));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const root = path.join(dir, 'managed');
    const installDir = path.join(dir, 'Antigravity IDE.app', 'Contents', 'Resources', 'app');
    fs.mkdirSync(installDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.join(root, 'generations'), { recursive: true, mode: 0o700 });
    const binding = { installDir, ideVersion: '2.6.0', commit: 'fixture', platform: process.platform, arch: process.arch };
    const binary = Buffer.from('synthetic managed binary');
    const titleBinary = Buffer.from('synthetic title runtime');
    const transport = Buffer.from('synthetic compressed transport');
    const source = Buffer.from('const label="Open Agent Settings";');
    const rules = [['label="Open Agent Settings"', 'label="打开 Agent 设置"']];
    const candidate = compileHubSource(source, rules, hash(source));
    const profile = { id: 'fixture', version: '1.5.0', platform: process.platform, arch: process.arch,
        ideVersion: binding.ideVersion, commit: binding.commit, officialSha512: hash(binary, 'sha512'), officialSha256: hash(binary),
        transport: { format: 'tar.gz', sha512: hash(transport, 'sha512'), sha256: hash(transport), entry: 'antigravity',
            maxArchiveBytes: 1024, maxRawBytes: 1024 },
        runtimeSha512: [hash(binary, 'sha512'), hash(titleBinary, 'sha512')], sourceSha256: hash(source), cacheSha256: hash(candidate), rulesSha256: hash(JSON.stringify(rules)) };
    const generationID = hash(JSON.stringify({ binding, profileID: profile.id, runtimeSha512: profile.runtimeSha512[0],
        cacheSha256: profile.cacheSha256, rulesSha256: profile.rulesSha256, titleStatus: 'not_applied' }));
    const generation = path.join(root, 'generations', generationID);
    fs.mkdirSync(generation, { mode: 0o700 });
    const manifest = { schemaVersion: 1, generationID, profileID: profile.id, binding, version: profile.version,
        originalSha512: profile.officialSha512, runtimeSha512: profile.runtimeSha512[0], sourceSha256: profile.sourceSha256,
        cacheSha256: profile.cacheSha256, rulesSha256: profile.rulesSha256, title: { status: 'not_applied', reason: null }, migration: null };
    const write = (file, value) => fs.writeFileSync(file, typeof value === 'object' && !Buffer.isBuffer(value) ? JSON.stringify(value) : value, { mode: 0o600 });
    write(path.join(installDir, 'product.json'), { ideVersion: binding.ideVersion, commit: binding.commit });
    write(path.join(root, 'active.json'), { schemaVersion: 1, generationID });
    write(path.join(generation, 'manifest.json'), manifest);
    write(path.join(generation, 'agy'), binary);
    fs.chmodSync(path.join(generation, 'agy'), 0o700);
    write(path.join(generation, 'original.bin'), binary);
    write(path.join(generation, 'main.js'), candidate);
    const config = { schemaVersion: 1, root, binding, profiles: [profile] };
    return { dir, root, generation, manifest, profile, config, write, binary, titleBinary, candidate };
}

test('self-contained runtime validates cold bytes once per process and rechecks ctime, pointer and fence', async t => {
    const f = fixture(t);
    let hashes = 0;
    const requireFn = name => name === 'node:fs' ? { ...fs, createReadStream: (...args) => { hashes++; return fs.createReadStream(...args); } } : require(name);
    const runtime = runtimeFor(f.config, requireFn);
    const selected = await runtime.acquire();
    assert.equal(selected.path, path.join(f.generation, 'agy'));
    assert.deepEqual(Buffer.from(selected.candidate), f.candidate);
    assert.equal(await runtime.revalidate(selected.path), selected.path);
    assert.equal(hashes, 1);
    await runtimeFor(f.config, requireFn).acquire();
    assert.equal(hashes, 2, 'another cold process cannot trust the disk stat fingerprint');
    const stat = fs.statSync(selected.path);
    f.write(selected.path, Buffer.alloc(f.binary.length, 88));
    fs.utimesSync(selected.path, stat.atime, stat.mtime);
    await assert.rejects(runtime.revalidate(selected.path), /content identity/);
    assert.equal(hashes, 3, 'same size and restored mtime cannot conceal changed ctime');
    f.write(selected.path, f.binary);
    await runtime.acquire();
    f.write(path.join(f.root, 'transaction.fence.json'), {});
    await assert.rejects(runtime.acquire(), /recovery required/);
    fs.unlinkSync(path.join(f.root, 'transaction.fence.json'));
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID: '../escape' });
    await assert.rejects(runtime.acquire(), /active pointer/);
});

test('manifest cannot expand trusted hashes; malformed binding, links, permissions and cache fail closed', async t => {
    for (const kind of ['manifest', 'binding', 'cache', 'symlink', 'hardlink', 'root-mode', 'execute-mode', 'metadata']) {
        const f = fixture(t);
        const binary = path.join(f.generation, 'agy');
        if (kind === 'manifest') { f.manifest.runtimeSha512 = hash('untrusted', 'sha512'); f.write(path.join(f.generation, 'manifest.json'), f.manifest); f.write(binary, 'untrusted'); }
        if (kind === 'binding') f.write(path.join(f.config.binding.installDir, 'product.json'), { ideVersion: 'future', commit: 'fixture' });
        if (kind === 'cache') f.write(path.join(f.generation, 'main.js'), 'changed');
        if (kind === 'symlink') { fs.unlinkSync(binary); fs.symlinkSync(path.join(f.generation, 'original.bin'), binary); }
        if (kind === 'hardlink') { fs.unlinkSync(binary); fs.linkSync(path.join(f.generation, 'original.bin'), binary); }
        if (kind === 'root-mode') fs.chmodSync(f.root, 0o755);
        if (kind === 'execute-mode') fs.chmodSync(binary, 0o600);
        if (kind === 'metadata') f.write(path.join(f.generation, 'manifest.json'), '{');
        await assert.rejects(runtimeFor(f.config, require).acquire(), undefined, kind);
    }
});

test('runtime host must be the bound app main executable or a known exact helper', async t => {
    const f = fixture(t);
    const appRoot = path.resolve(f.config.binding.installDir, '../../..');
    for (const executable of ['/usr/local/bin/node', path.join(f.dir, 'Other.app/Contents/MacOS/Electron'),
        path.join(appRoot, 'Contents/MacOS/Electron-extra'),
        path.join(appRoot, 'Contents/Frameworks/Other Helper.app/Contents/MacOS/Other Helper')]) {
        assert.throws(() => runtimeFor(f.config, require, executable), /host installation identity/);
    }
    const helper = path.join(appRoot, 'Contents/Frameworks/Antigravity IDE Helper (Plugin).app/Contents/MacOS/Antigravity IDE Helper (Plugin)');
    assert.equal((await runtimeFor(f.config, require, helper).acquire()).version, '1.5.0');
});

test('Hub serves precompiled cache without source fetch or translation and rechecks owner and managed identity', async t => {
    const f = fixture(t);
    let hashes = 0, owners = 0;
    const runtime = runtimeFor(f.config, name => name === 'node:fs' ? { ...fs,
        createReadStream: (...args) => { hashes++; return fs.createReadStream(...args); } } : require(name));
    const loader = createHubLoader({ managedRuntime: runtime, report: false }, require, {
        checkOwner: async () => { owners++; return 'owner'; },
        fetchSource: () => { throw Error('source fetch forbidden'); }, readBinary: () => { throw Error('shared read forbidden'); },
    }, () => { throw Error('runtime translation forbidden'); });
    t.after(() => loader.dispose());
    const details = { url: 'http://127.0.0.1:12345/main.js', method: 'GET', resourceType: 'script', frame: { url: 'http://127.0.0.1:12345/' } };
    const redirect = () => new Promise(resolve => loader.redirect(details, resolve));
    const get = url => new Promise((resolve, reject) => http.get(url, response => {
        const chunks = []; response.on('data', chunk => chunks.push(chunk)); response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks) }));
    }).on('error', reject));
    const first = await redirect();
    assert.ok(first.redirectURL);
    assert.deepEqual((await get(first.redirectURL)).body, f.candidate);
    assert.ok((await redirect()).redirectURL);
    assert.equal(hashes, 1);
    assert.equal(owners, 6);
    f.write(path.join(f.root, 'transaction.fence.json'), {});
    assert.equal((await get(first.redirectURL)).status, 503);
    assert.deepEqual(await redirect(), { cancel: false });
});

test('READY hint request is cancellable, never blocks local acquire, and failure is limited for six hours across runtimes', async t => {
    const f = fixture(t);
    const sockets = new Set();
    let seen, requests = 0;
    const requested = new Promise(resolve => { seen = resolve; });
    const server = http.createServer(() => { requests++; seen(); });
    server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => { for (const socket of sockets) socket.destroy(); return new Promise(resolve => server.close(resolve)); });
    const runtime = runtimeFor(f.config, require);
    await runtime.acquire();
    const base = 'http://127.0.0.1:' + server.address().port;
    const check = runtime.checkUpdates(base);
    await requested;
    assert.equal((await runtime.acquire()).path, path.join(f.generation, 'agy'), 'unanswered manifest has no dependency on startup');
    const status = await check;
    assert.equal(status.status, 'error');
    assert.equal(status.code, 'timeout');
    assert.equal(requests, 1);
    const restarted = runtimeFor(f.config, require);
    await restarted.acquire();
    assert.equal((await restarted.checkUpdates(base)).code, 'timeout');
    assert.equal(requests, 1, 'failed checks are also persisted and rate limited');
    assert.equal(fs.existsSync(path.join(f.root, 'update-check.lease')), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.root, 'active.json'))), { schemaVersion: 1, generationID: f.manifest.generationID });
});

test('update status corruption is explicit and cannot break local startup or issue a manifest request', async t => {
    const f = fixture(t);
    f.write(path.join(f.root, 'update-check.json'), '{');
    const runtime = runtimeFor(f.config, require);
    await runtime.acquire();
    const status = await runtime.checkUpdates(() => { throw Error('must not resolve network endpoint'); });
    assert.equal(status.code, 'status_cache');
    assert.equal((await runtime.acquire()).version, '1.5.0');
});

test('update hints mark unknown or mismatched platform identities unsupported and never change active', async t => {
    for (const known of [true, false]) {
        const f = fixture(t);
        let requests = 0;
        const server = http.createServer((_request, response) => {
            requests++;
            response.end(JSON.stringify({ version: known ? '1.5.0' : '9.0.0',
                binaries: { [process.platform + '-' + process.arch]: { url: 'https://example.invalid/agy', sha512: f.profile.officialSha512 } } }));
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        t.after(() => new Promise(resolve => server.close(resolve)));
        const runtime = runtimeFor(f.config, require);
        await runtime.acquire();
        const status = await runtime.checkUpdates('http://127.0.0.1:' + server.address().port);
        assert.equal(status.supported, known);
        assert.equal(status.status, known ? 'up_to_date' : 'available_unsupported');
        await runtime.checkUpdates('http://127.0.0.1:' + server.address().port);
        assert.equal(requests, 1);
        assert.equal((await runtime.acquire()).version, '1.5.0');
    }
});

test('update hints distinguish pinned raw and transport identities and reject missing or conflicting digests', async t => {
    const cases = ['raw', 'raw-both', 'raw-sha256', 'transport', 'transport-both', 'unknown', 'missing',
        'crossed-raw', 'crossed-transport', 'invalid', 'empty'];
    for (const kind of cases) {
        const f = fixture(t);
        const pins = {
            raw: { sha512: f.profile.officialSha512 },
            'raw-both': { sha512: f.profile.officialSha512, sha256: f.profile.officialSha256 },
            'raw-sha256': { sha256: f.profile.officialSha256 },
            transport: { sha512: f.profile.transport.sha512, sha256: null },
            'transport-both': { sha512: f.profile.transport.sha512, sha256: f.profile.transport.sha256 },
            unknown: { sha512: hash('unknown archive', 'sha512') },
            missing: { sha512: null, sha256: null },
            'crossed-raw': { sha512: f.profile.officialSha512, sha256: f.profile.transport.sha256 },
            'crossed-transport': { sha512: f.profile.transport.sha512, sha256: f.profile.officialSha256 },
            invalid: { sha512: f.profile.transport.sha512, sha256: 'invalid' },
            empty: { sha512: '', sha256: f.profile.officialSha256 },
        }[kind];
        let requests = 0;
        const server = http.createServer((request, response) => {
            requests++;
            assert.equal(request.url, '/manifests/' + (process.platform === 'win32' ? 'windows' : process.platform) + '_' +
                (process.arch === 'x64' ? 'amd64' : process.arch) + '.json', 'hint must query only the platform manifest');
            response.end(JSON.stringify({ version: '1.5.0', url: 'https://example.invalid/no-download.tar.gz', ...pins }));
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        t.after(() => new Promise(resolve => server.close(resolve)));
        const runtime = runtimeFor(f.config);
        const selected = await runtime.acquire();
        const pointerBefore = fs.readFileSync(path.join(f.root, 'active.json'));
        const status = await runtime.checkUpdates('http://127.0.0.1:' + server.address().port);
        const expected = kind.startsWith('raw') || kind.startsWith('transport');
        assert.equal(status.supported, expected, kind);
        assert.equal(status.status, expected ? 'up_to_date' : 'available_unsupported', kind);
        assert.equal(requests, 1, 'hint must never request/download an asset');
        assert.deepEqual(fs.readFileSync(path.join(f.root, 'active.json')), pointerBefore);
        assert.equal((await runtime.acquire()).path, selected.path);
        assert.equal(f.profile.runtimeSha512.includes(f.profile.transport.sha512), false, 'archive hash must remain outside executable pins');
    }
    const f = fixture(t);
    f.manifest.runtimeSha512 = f.profile.transport.sha512;
    f.manifest.title.status = 'applied';
    f.write(path.join(f.generation, 'manifest.json'), f.manifest);
    await assert.rejects(runtimeFor(f.config).acquire(), /manifest identity/, 'a transport pin can never authorize an executable');
});

test('hint cache migrates old unsupported results and is reused only for the current catalog and generation', async t => {
    const f = fixture(t);
    f.write(path.join(f.root, 'update-check.json'), { schemaVersion: 1, attemptedAt: Date.now(), status: 'available_unsupported',
        activeVersion: '1.5.0', availableVersion: '1.5.0', supported: false });
    let requests = 0;
    const server = http.createServer((_request, response) => {
        requests++;
        response.end(JSON.stringify({ version: '1.5.0', binaries: { [process.platform + '-' + process.arch]: {
            url: 'https://example.invalid/no-download.tar.gz', sha512: f.profile.transport.sha512, sha256: null,
        } } }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:' + server.address().port;
    const first = runtimeFor(f.config);
    await first.acquire();
    const migrated = await first.checkUpdates(base);
    assert.equal(migrated.supported, true, 'the old six-hour false result must not survive a catalog upgrade');
    assert.match(migrated.catalogSha256, /^[a-f0-9]{64}$/);
    assert.equal(migrated.generationID, f.manifest.generationID);
    assert.equal(requests, 1);
    const restarted = runtimeFor(f.config);
    await restarted.acquire();
    const cached = await restarted.checkUpdates(() => { throw Error('fresh bound cache must not resolve an endpoint'); });
    assert.equal(cached.supported, true);
    assert.equal(requests, 1);
    f.profile.transport.maxArchiveBytes++;
    const changedCatalog = runtimeFor(f.config);
    await changedCatalog.acquire();
    const refreshed = await changedCatalog.checkUpdates(base);
    assert.notEqual(refreshed.catalogSha256, migrated.catalogSha256);
    assert.equal(requests, 2, 'a new source catalog requires one read-only recheck');
    const nextManifest = { ...f.manifest, runtimeSha512: f.profile.runtimeSha512[1], title: { status: 'applied', reason: null } };
    nextManifest.generationID = hash(JSON.stringify({ binding: f.config.binding, profileID: f.profile.id,
        runtimeSha512: nextManifest.runtimeSha512, cacheSha256: nextManifest.cacheSha256,
        rulesSha256: nextManifest.rulesSha256, titleStatus: nextManifest.title.status }));
    const nextGeneration = path.join(f.root, 'generations', nextManifest.generationID);
    fs.cpSync(f.generation, nextGeneration, { recursive: true });
    fs.chmodSync(nextGeneration, 0o700);
    f.write(path.join(nextGeneration, 'manifest.json'), nextManifest);
    f.write(path.join(nextGeneration, 'agy'), f.titleBinary);
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID: nextManifest.generationID });
    assert.equal((await changedCatalog.acquire()).generationID, nextManifest.generationID);
    const next = await changedCatalog.checkUpdates(base);
    assert.equal(next.catalogSha256, refreshed.catalogSha256);
    assert.equal(next.generationID, nextManifest.generationID);
    assert.equal(requests, 3, 'an active change invalidates both in-process and persisted hints');
    const nextRestart = runtimeFor(f.config);
    await nextRestart.acquire();
    assert.equal((await nextRestart.checkUpdates(() => { throw Error('matching new context must remain limited'); })).supported, true);
    assert.equal(requests, 3);
});

test('malformed bound hints remain status_cache errors instead of being treated as catalog upgrades', async t => {
    for (const broken of ['partial-binding', 'bad-digest', 'invalid-legacy-result']) {
        const f = fixture(t);
        const status = { schemaVersion: 1, attemptedAt: Date.now(), status: 'available_unsupported',
            activeVersion: '1.5.0', availableVersion: '1.5.0', supported: false };
        if (broken === 'partial-binding') status.catalogSha256 = hash('catalog');
        if (broken === 'bad-digest') Object.assign(status, { catalogSha256: 'broken', generationID: f.manifest.generationID });
        if (broken === 'invalid-legacy-result') status.supported = 'false';
        f.write(path.join(f.root, 'update-check.json'), status);
        const runtime = runtimeFor(f.config);
        await runtime.acquire();
        assert.equal((await runtime.checkUpdates(() => { throw Error('corrupt status must not query'); })).code, 'status_cache', broken);
        assert.equal((await runtime.acquire()).version, '1.5.0');
    }
});

test('install-time Hub compiler checks source hash and uses the same exact consumption rules', () => {
    const source = Buffer.from('const label="Open Agent Settings";');
    const rules = [['label="Open Agent Settings"', 'label="设置"']];
    new vm.Script(compileHubSource(source, rules, hash(source)).toString());
    assert.throws(() => compileHubSource(source, rules, hash('wrong')), /source identity/);
    assert.throws(() => compileHubSource(source, [['missing exact anchor', '中文']], hash(source)), /rules count/);
});
