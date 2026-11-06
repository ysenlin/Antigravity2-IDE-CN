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
const { createWindowsSecurity } = require('../managed_windows');
const { createHubLoader, compileHubSource } = require('../hub_loader');
const hash = (bytes, alg = 'sha256') => crypto.createHash(alg).update(bytes).digest('hex');
const OFFICIAL_WINDOWS_MANIFEST = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/windows_amd64.json';

function manifestRequire(getServer, requireFn = require) {
    return name => name !== 'node:https' ? requireFn(name) : { ...requireFn(name), get(url, options, callback) {
        assert.equal(url.href, OFFICIAL_WINDOWS_MANIFEST);
        return http.get('http://127.0.0.1:' + getServer().address().port + url.pathname, options, callback);
    } };
}

function runtimeFor(config, requireFn = require, execPath = config.binding.platform === 'win32'
    ? path.resolve(config.binding.installDir, '../../Antigravity IDE.exe') : path.resolve(config.binding.installDir, '../../MacOS/Electron'),
    windowsSecurityFactory = createWindowsSecurity) {
    return vm.runInNewContext('(' + createManagedRuntime.toString() + ')', {
        process: { ...process, platform: config.binding.platform, arch: config.binding.arch, execPath }, Buffer, URL, setTimeout, clearTimeout,
    })(config, requireFn, windowsSecurityFactory);
}

function fixture(t, platform = process.platform === 'win32' ? 'win32' : 'darwin', version = '1.5.0') {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-runtime-')));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const root = path.join(dir, 'managed');
    const installDir = platform === 'win32' ? path.join(dir, 'Antigravity IDE', 'resources', 'app')
        : path.join(dir, 'Antigravity IDE.app', 'Contents', 'Resources', 'app');
    fs.mkdirSync(installDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.join(root, 'generations'), { recursive: true, mode: 0o700 });
    if (platform === 'win32') {
        createWindowsSecurity(require).protect(root, true);
        fs.writeFileSync(path.resolve(installDir, '../../Antigravity IDE.exe'), 'synthetic IDE host');
    }
    const binding = { installDir, ideVersion: '2.6.0', commit: 'fixture', platform, arch: platform === 'win32' ? 'x64' : 'arm64' };
    const binary = Buffer.from('synthetic managed binary');
    const titleBinary = Buffer.from('synthetic title runtime');
    const transport = Buffer.from('synthetic compressed transport');
    const source = Buffer.from('const label="Open Agent Settings";');
    const rules = [['label="Open Agent Settings"', 'label="打开 Agent 设置"']];
    const candidate = compileHubSource(source, rules, hash(source));
    const profile = { id: 'fixture', version, platform: binding.platform, arch: binding.arch,
        executableName: platform === 'win32' ? 'agy.exe' : 'agy',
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
    write(path.join(generation, profile.executableName), binary);
    fs.chmodSync(path.join(generation, profile.executableName), 0o700);
    write(path.join(generation, 'original.bin'), binary);
    write(path.join(generation, 'main.js'), candidate);
    const config = { schemaVersion: 1, root, binding, profiles: [profile],
        ...(platform === 'win32' ? { officialManifestURL: OFFICIAL_WINDOWS_MANIFEST } : {}) };
    return { dir, root, generation, manifest, profile, config, write, binary, titleBinary, candidate,
        binaryPath: path.join(generation, profile.executableName) };
}

test('self-contained runtime validates cold bytes once per process and rechecks ctime, pointer and fence', async t => {
    const f = fixture(t);
    let hashes = 0;
    const requireFn = name => name === 'node:fs' ? { ...fs, createReadStream: (...args) => { hashes++; return fs.createReadStream(...args); } } : require(name);
    const runtime = runtimeFor(f.config, requireFn);
    const selected = await runtime.acquire();
    assert.equal(selected.path, f.binaryPath);
    assert.deepEqual(Buffer.from(selected.candidate), f.candidate);
    assert.equal(await runtime.revalidate(selected.path), selected.path);
    assert.equal(hashes, 2);
    await runtimeFor(f.config, requireFn).acquire();
    assert.equal(hashes, 4, 'another cold process must rehash both runtime and original');
    const stat = fs.statSync(selected.path);
    f.write(selected.path, Buffer.alloc(f.binary.length, 88));
    fs.utimesSync(selected.path, stat.atime, stat.mtime);
    await assert.rejects(runtime.revalidate(selected.path), /content identity/);
    assert.equal(hashes, 6, 'same size and restored mtime cannot conceal changed ctime');
    f.write(selected.path, f.binary);
    await runtime.acquire();
    f.write(path.join(f.root, 'transaction.fence.json'), {});
    await assert.rejects(runtime.acquire(), /recovery required/);
    fs.unlinkSync(path.join(f.root, 'transaction.fence.json'));
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID: '../escape' });
    await assert.rejects(runtime.acquire(), /active pointer/);
});

test('original bytes require both configured digests and stay stable across cold and warm validation', async t => {
    const f = fixture(t), originalPath = path.join(f.generation, 'original.bin');
    const runtime = runtimeFor(f.config);
    await runtime.acquire();
    const before = fs.statSync(originalPath);
    f.write(originalPath, Buffer.alloc(f.binary.length, 88));
    fs.utimesSync(originalPath, before.atime, before.mtime);
    await assert.rejects(runtime.acquire(), /content identity/);
    await assert.rejects(runtimeFor(f.config).acquire(), /content identity/);
    f.write(originalPath, f.binary);
    f.profile.officialSha256 = hash('a forged second digest');
    await assert.rejects(runtimeFor(f.config).acquire(), /content identity/);
    f.profile.officialSha256 = hash(f.binary);
    const racing = runtimeFor(f.config, name => name === 'node:fs' ? { ...fs, createReadStream(file, ...args) {
        const stream = fs.createReadStream(file, ...args);
        if (file === originalPath) stream.once('end', () => f.write(originalPath, 'changed after the original hash'));
        return stream;
    } } : require(name));
    await assert.rejects(racing.acquire(), /content changed/);
});

test('manifest cannot expand trusted hashes; malformed binding, links, permissions and cache fail closed', async t => {
    for (const kind of ['manifest', 'binding', 'cache', 'symlink', 'hardlink', 'metadata',
        ...(process.platform === 'win32' ? [] : ['root-mode', 'execute-mode'])]) {
        const f = fixture(t);
        const binary = f.binaryPath;
        if (kind === 'manifest') { f.manifest.runtimeSha512 = hash('untrusted', 'sha512'); f.write(path.join(f.generation, 'manifest.json'), f.manifest); f.write(binary, 'untrusted'); }
        if (kind === 'binding') f.write(path.join(f.config.binding.installDir, 'product.json'), { ideVersion: 'future', commit: 'fixture' });
        if (kind === 'cache') f.write(path.join(f.generation, 'main.js'), 'changed');
        if (kind === 'symlink') {
            if (process.platform === 'win32') {
                fs.renameSync(f.generation, f.generation + '-original');
                fs.symlinkSync(f.generation + '-original', f.generation, 'junction');
            } else { fs.unlinkSync(binary); fs.symlinkSync(path.join(f.generation, 'original.bin'), binary); }
        }
        if (kind === 'hardlink') { fs.unlinkSync(binary); fs.linkSync(path.join(f.generation, 'original.bin'), binary); }
        if (kind === 'root-mode') fs.chmodSync(f.root, 0o755);
        if (kind === 'execute-mode') fs.chmodSync(binary, 0o600);
        if (kind === 'metadata') f.write(path.join(f.generation, 'manifest.json'), '{');
        await assert.rejects(runtimeFor(f.config, require).acquire(), undefined, kind);
    }
});

test('runtime host must be the bound app main executable or a known exact helper', async t => {
    const f = fixture(t, 'darwin');
    const appRoot = path.resolve(f.config.binding.installDir, '../../..');
    for (const executable of ['/usr/local/bin/node', path.join(f.dir, 'Other.app/Contents/MacOS/Electron'),
        path.join(appRoot, 'Contents/MacOS/Electron-extra'),
        path.join(appRoot, 'Contents/Frameworks/Other Helper.app/Contents/MacOS/Other Helper')]) {
        assert.throws(() => runtimeFor(f.config, require, executable), /host installation identity/);
    }
    const helper = path.join(appRoot, 'Contents/Frameworks/Antigravity IDE Helper (Plugin).app/Contents/MacOS/Antigravity IDE Helper (Plugin)');
    assert.equal(runtimeFor(f.config, require, helper).owns('unselected'), false);
});

test('Windows reader binds the exact IDE executable, architecture and native security factory', async t => {
    if (process.platform !== 'win32') return t.skip('actual Windows path and DACL contract');
    const f = fixture(t);
    const executable = path.resolve(f.config.binding.installDir, '../../Antigravity IDE.exe');
    for (const host of [process.execPath, executable + '-other', executable.replace('Antigravity IDE.exe', 'Antigravity.exe'),
        path.join(f.dir, 'Other IDE', 'Antigravity IDE.exe')]) {
        assert.throws(() => runtimeFor(f.config, require, host), /host installation identity/);
    }
    assert.throws(() => runtimeFor(f.config, require, executable, null), /host installation identity/);
    assert.throws(() => runtimeFor(f.config, require, executable, () => undefined), /Windows security configuration/);
    assert.throws(() => runtimeFor({ ...f.config, binding: { ...f.config.binding, arch: 'arm64' } }), /host installation identity/);
    assert.throws(() => runtimeFor({ ...f.config, officialManifestURL: 'https://example.invalid/manifest.json' }), /official manifest configuration/);
    assert.equal((await runtimeFor(f.config).acquire()).path, f.binaryPath);
});

test('macOS reader keeps private modes, user ownership and executable checks in a platform fixture', async t => {
    const f = fixture(t, 'darwin');
    const factory = vm.runInNewContext('(' + createManagedRuntime.toString() + ')', {
        process: { ...process, platform: 'darwin', arch: 'arm64', getuid: () => 1000,
            execPath: path.resolve(f.config.binding.installDir, '../../MacOS/Electron') },
        Buffer, URL, setTimeout, clearTimeout,
    });
    for (const kind of ['valid', 'root-mode', 'file-mode', 'execute-mode', 'owner']) {
        const requireFn = name => name === 'node:fs' ? { ...fs, promises: { ...fs.promises, async lstat(file) {
            const stat = await fs.promises.lstat(file);
            let mode = stat.isDirectory() || file === f.binaryPath ? 0o700 : 0o600;
            if (kind === 'root-mode' && file === f.root) mode = 0o755;
            if (kind === 'file-mode' && file === f.binaryPath) mode = 0o722;
            if (kind === 'execute-mode' && file === f.binaryPath) mode = 0o600;
            return Object.assign(Object.create(stat), { mode: stat.mode & ~0o777 | mode, uid: kind === 'owner' ? 1001 : 1000 });
        } } } : require(name);
        if (kind === 'valid') {
            const runtime = factory(f.config, requireFn);
            assert.equal((await runtime.acquire()).path, f.binaryPath);
            f.write(path.join(f.root, 'update-check.json'), { schemaVersion: 1, attemptedAt: Date.now(), status: 'up_to_date',
                activeVersion: f.profile.version, availableVersion: f.profile.version, supported: true,
                catalogSha256: hash(JSON.stringify({ policyVersion: 2, profiles: f.config.profiles })), generationID: f.manifest.generationID });
            assert.equal((await runtime.checkUpdates(() => { throw Error('macOS policy-2 hint must remain current'); })).supported, true);
        } else await assert.rejects(factory(f.config, requireFn).acquire(), /(?:directory|file) identity/, kind);
    }
});

test('Windows reader rejects real DACL drift after a warm acquire without trusting POSIX metadata', async t => {
    if (process.platform !== 'win32') return t.skip('actual NTFS DACL contract');
    const f = fixture(t);
    let hashes = 0;
    const runtime = runtimeFor(f.config, name => name === 'node:fs' ? { ...fs,
        createReadStream: (...args) => { hashes++; return fs.createReadStream(...args); } } : require(name));
    const started = performance.now();
    await runtime.acquire();
    const coldMs = performance.now() - started;
    const repeated = performance.now();
    await runtime.acquire();
    t.diagnostic('actual Windows DACL batch: cold=' + Math.round(coldMs) + 'ms, warm=' + Math.round(performance.now() - repeated) + 'ms');
    assert.equal(hashes, 2);
    for (const target of [f.binaryPath, path.join(f.generation, 'original.bin')]) {
        const before = fs.statSync(target);
        require('node:child_process').execFileSync(path.join(process.env.SystemRoot, 'System32', 'icacls.exe'),
            [target, '/grant', '*S-1-5-32-545:(W)'], { windowsHide: true, stdio: 'pipe' });
        const after = fs.statSync(target);
        t.diagnostic('actual ' + path.basename(target) + ' DACL change updated ctime=' + (before.ctimeMs !== after.ctimeMs));
        await assert.rejects(runtime.acquire(), /Windows managed validate failed/);
        require('node:child_process').execFileSync(path.join(process.env.SystemRoot, 'System32', 'icacls.exe'),
            [target, '/remove:g', '*S-1-5-32-545'], { windowsHide: true, stdio: 'pipe' });
        await runtime.acquire();
    }
});

test('manifest mutation during asynchronous content validation is rejected before cache delivery', async t => {
    const f = fixture(t);
    const runtime = runtimeFor(f.config, name => name === 'node:fs' ? { ...fs, createReadStream(...args) {
        const stream = fs.createReadStream(...args);
        stream.once('end', () => f.write(path.join(f.generation, 'manifest.json'), { ...f.manifest, migration: { changed: true } }));
        return stream;
    } } : require(name));
    await assert.rejects(runtime.acquire(), /manifest changed/);
});

test('Windows cold runtime, revalidation, Hub delivery and read-only hint execute native probes without PowerShell', async t => {
    if (process.platform !== 'win32') return t.skip('actual Windows process invocation contract');
    const f = fixture(t), childProcess = require('node:child_process'), launched = [];
    const traced = { ...childProcess };
    for (const method of ['execFile', 'execFileSync', 'spawn', 'spawnSync', 'exec', 'execSync']) {
        traced[method] = (...args) => {
            launched.push(String(args[0]));
            assert.doesNotMatch(String(args[0]), /(?:^|[\\/\s])(?:powershell|pwsh)(?:\.exe)?(?:$|\s)/i);
            assert.ok(!method.endsWith('Sync'), 'runtime native probes must remain asynchronous, including cold helper preparation');
            assert.ok(['whoami.exe', 'icacls.exe', 'cscript.exe'].includes(path.basename(String(args[0])).toLowerCase()),
                'runtime must not invoke signature helpers or compilers');
            return childProcess[method](...args);
        };
    }
    const requireFn = manifestRequire(() => server, name => name === 'node:child_process' ? traced : require(name));
    const runtime = runtimeFor(f.config, requireFn);
    const selected = await runtime.acquire();
    await runtime.revalidate(selected.path);
    const loader = createHubLoader({ managedRuntime: runtime, report: false }, requireFn, { checkOwner: async () => 'synthetic-owner',
        fetchSource: () => { throw Error('source fetch forbidden'); }, readBinary: () => { throw Error('shared read forbidden'); } });
    t.after(() => loader.dispose());
    const route = await new Promise(resolve => loader.redirect({ url: 'http://127.0.0.1:12345/main.js', method: 'GET',
        resourceType: 'script', frame: { url: 'http://127.0.0.1:12345/' } }, resolve));
    assert.ok(route.redirectURL);
    await new Promise((resolve, reject) => http.get(route.redirectURL, response => {
        assert.equal(response.statusCode, 200); response.resume(); response.on('end', resolve);
    }).on('error', reject));
    let requests = 0;
    const server = http.createServer((_request, response) => {
        requests++;
        response.end(JSON.stringify({ version: f.profile.version, url: 'https://example.invalid/no-download', sha512: f.profile.officialSha512 }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const pointer = fs.readFileSync(path.join(f.root, 'active.json'));
    assert.equal((await runtime.checkUpdates('http://127.0.0.1:' + server.address().port)).status, 'up_to_date');
    assert.equal(requests, 1);
    assert.deepEqual(fs.readFileSync(path.join(f.root, 'active.json')), pointer);
    assert.ok(launched.some(executable => /[\\/]cscript\.exe$/i.test(executable)), 'the test must execute actual native permission queries');
    t.diagnostic('actual native runtime process calls=' + launched.length + '; PowerShell calls=0');
});

test('Windows profile generations switch executable and compiled cache while unknown shared binaries cannot invalidate active', async t => {
    if (process.platform !== 'win32') return t.skip('Windows generations and cache contract');
    const f = fixture(t, 'win32', '1.4.12'), nextBinary = Buffer.from('synthetic Windows 1.5.0 executable');
    const nextCache = Buffer.from('const settings="新版设置";');
    const nextProfile = { ...f.profile, id: 'fixture-windows-1.5.0', version: '1.5.0',
        officialSha512: hash(nextBinary, 'sha512'), officialSha256: hash(nextBinary), runtimeSha512: [hash(nextBinary, 'sha512')],
        sourceSha256: hash('synthetic 1.5.0 source'), cacheSha256: hash(nextCache), rulesSha256: hash('synthetic shared macOS 1.5.0 rules') };
    f.config.profiles.push(nextProfile);
    const generationID = hash(JSON.stringify({ binding: f.config.binding, profileID: nextProfile.id,
        runtimeSha512: nextProfile.officialSha512, cacheSha256: nextProfile.cacheSha256,
        rulesSha256: nextProfile.rulesSha256, titleStatus: 'not_applied' }));
    const generation = path.join(f.root, 'generations', generationID);
    const manifest = { ...f.manifest, generationID, profileID: nextProfile.id, version: nextProfile.version,
        originalSha512: nextProfile.officialSha512, runtimeSha512: nextProfile.officialSha512,
        sourceSha256: nextProfile.sourceSha256, cacheSha256: nextProfile.cacheSha256, rulesSha256: nextProfile.rulesSha256 };
    fs.mkdirSync(generation, { mode: 0o700 });
    f.write(path.join(generation, 'manifest.json'), manifest);
    f.write(path.join(generation, 'agy.exe'), nextBinary);
    f.write(path.join(generation, 'original.bin'), nextBinary);
    f.write(path.join(generation, 'main.js'), nextCache);
    const shared = path.join(f.dir, '.gemini', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(shared), { recursive: true });
    f.write(shared, 'unknown future shared executable');
    const oldManifest = fs.readFileSync(path.join(f.generation, 'manifest.json'));
    const runtime = runtimeFor(f.config);
    const loader = createHubLoader({ managedRuntime: runtime, report: false }, name => name === 'node:os'
        ? { ...os, homedir: () => f.dir } : require(name), {
        checkOwner: async (_origin, binaryPath) => 'owner:' + binaryPath,
        readBinary: () => { throw Error('shared read forbidden'); }, fetchSource: () => { throw Error('source fetch forbidden'); },
    });
    t.after(() => loader.dispose());
    const redirect = () => new Promise(resolve => loader.redirect({ url: 'http://127.0.0.1:12345/main.js', method: 'GET',
        resourceType: 'script', frame: { url: 'http://127.0.0.1:12345/' } }, resolve));
    const get = url => new Promise((resolve, reject) => http.get(url, response => {
        const chunks = []; response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode, bytes: Buffer.concat(chunks) }));
    }).on('error', reject));
    const originalRoute = await redirect();
    assert.deepEqual((await get(originalRoute.redirectURL)).bytes, f.candidate);
    f.write(shared, 'another unknown shared update');
    assert.equal((await runtime.acquire()).path, f.binaryPath);
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID });
    await assert.rejects(runtime.revalidate(f.binaryPath), /selected path changed/);
    const active = await runtime.acquire();
    assert.equal(active.path, path.join(generation, 'agy.exe'));
    assert.equal(active.version, '1.5.0');
    assert.equal(active.manifest.profileID, nextProfile.id);
    const nextRoute = await redirect();
    assert.deepEqual((await get(nextRoute.redirectURL)).bytes, nextCache);
    assert.equal((await get(originalRoute.redirectURL)).status, 503, 'a route for the old owner cannot serve the new generation');
    assert.deepEqual(fs.readFileSync(path.join(f.generation, 'manifest.json')), oldManifest);
    assert.deepEqual(fs.readFileSync(f.binaryPath), f.binary);
    assert.equal(fs.readFileSync(shared, 'utf8'), 'another unknown shared update');
    f.write(path.join(generation, 'manifest.json'), { ...manifest, profileID: 'unknown-profile' });
    await assert.rejects(runtime.acquire(), /manifest identity/);
    f.write(path.join(generation, 'manifest.json'), manifest);
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID: f.manifest.generationID });
    assert.equal((await runtime.acquire()).version, '1.4.12');
});

test('an embedded admitted tuple runs a new version and serves an unknown frontend unchanged', async t => {
    const f = fixture(t, process.platform === 'win32' ? 'win32' : 'darwin', '9.87.654');
    const source = Buffer.from('const newBuild=true;const label="Open Agent Settings";');
    const profile = { ...f.profile, id: 'admitted-' + hash(f.binary), frontendMode: 'original', rulesModule: null,
        rulesSha256: null, sourceSha256: hash(source), cacheSha256: hash(source) };
    const manifest = { ...f.manifest, profileID: profile.id, frontendMode: 'original', rulesSha256: null,
        sourceSha256: profile.sourceSha256, cacheSha256: profile.cacheSha256 };
    manifest.generationID = hash(JSON.stringify({ binding: f.config.binding, profileID: profile.id,
        runtimeSha512: manifest.runtimeSha512, cacheSha256: manifest.cacheSha256,
        rulesSha256: manifest.rulesSha256, titleStatus: manifest.title.status }));
    const generation = path.join(f.root, 'generations', manifest.generationID);
    fs.mkdirSync(generation, { mode: 0o700 });
    for (const name of [f.profile.executableName, 'original.bin']) f.write(path.join(generation, name), f.binary);
    fs.chmodSync(path.join(generation, f.profile.executableName), 0o700);
    f.write(path.join(generation, 'main.js'), source);
    f.write(path.join(generation, 'manifest.json'), manifest);
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID: manifest.generationID });
    f.config.profiles = [profile];
    const runtime = runtimeFor(f.config);
    const selected = await runtime.acquire();
    assert.equal(selected.version, '9.87.654');
    assert.equal(selected.frontendMode, 'original');
    assert.deepEqual(Buffer.from(selected.candidate), source);
    const loader = createHubLoader({ managedRuntime: runtime, report: false }, require, {
        checkOwner: async () => 'owner', fetchSource: () => { throw Error('source fetch forbidden'); },
        readBinary: () => { throw Error('shared read forbidden'); },
    });
    t.after(() => loader.dispose());
    const route = await new Promise(resolve => loader.redirect({ url: 'http://127.0.0.1:12345/main.js', method: 'GET',
        resourceType: 'script', frame: { url: 'http://127.0.0.1:12345/' } }, resolve));
    assert.ok(route.redirectURL);
    const delivered = await new Promise((resolve, reject) => http.get(route.redirectURL, response => {
        const chunks = []; response.on('data', bytes => chunks.push(bytes));
        response.on('end', () => resolve({ status: response.statusCode, bytes: Buffer.concat(chunks) }));
    }).on('error', reject));
    assert.equal(delivered.status, 200);
    assert.deepEqual(delivered.bytes, source);
    for (const change of [
        { frontendMode: 'translated' },
        { runtimeSha512: hash('unadmitted runtime', 'sha512') },
        { originalSha512: hash('unadmitted original', 'sha512') },
        { cacheSha256: hash('unadmitted translation') },
        { profileID: 'admitted-only-in-manifest' },
    ]) {
        f.write(path.join(generation, 'manifest.json'), { ...manifest, ...change });
        await assert.rejects(runtime.acquire(), /manifest identity/);
    }
    f.write(path.join(generation, 'manifest.json'), manifest);
    profile.cacheSha256 = hash('a translated cache cannot be original');
    f.write(path.join(generation, 'manifest.json'), { ...manifest, cacheSha256: profile.cacheSha256 });
    await assert.rejects(runtimeFor(f.config).acquire(), /manifest identity/);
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
    const redirectedAt = performance.now();
    const first = await redirect();
    const redirectMs = performance.now() - redirectedAt;
    assert.ok(first.redirectURL);
    const deliveredAt = performance.now();
    assert.deepEqual((await get(first.redirectURL)).body, f.candidate);
    if (process.platform === 'win32') t.diagnostic('Windows managed Hub with synthetic owner: redirect=' + Math.round(redirectMs) +
        'ms, HTTP delivery=' + Math.round(performance.now() - deliveredAt) + 'ms (both include two fresh DACL batches)');
    assert.ok((await redirect()).redirectURL);
    assert.equal(hashes, 2);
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
    const runtime = runtimeFor(f.config, manifestRequire(() => server));
    await runtime.acquire();
    const base = 'http://127.0.0.1:' + server.address().port;
    const check = runtime.checkUpdates(base);
    await requested;
    assert.equal((await runtime.acquire()).path, f.binaryPath, 'unanswered manifest has no dependency on startup');
    const status = await check;
    assert.equal(status.status, 'error');
    assert.equal(status.code, 'timeout');
    assert.equal(requests, 1);
    const restarted = runtimeFor(f.config, manifestRequire(() => server));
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

test('update hints leave unknown Windows artifacts unverified and never change active', async t => {
    for (const known of [true, false]) {
        const f = fixture(t);
        let requests = 0;
        const server = http.createServer((_request, response) => {
            requests++;
            response.end(JSON.stringify({ version: known ? '1.5.0' : '9.0.0',
                binaries: { [f.config.binding.platform + '-' + f.config.binding.arch]: { url: 'https://example.invalid/agy', sha512: f.profile.officialSha512 } } }));
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        t.after(() => new Promise(resolve => server.close(resolve)));
        const runtime = runtimeFor(f.config, manifestRequire(() => server));
        await runtime.acquire();
        const status = await runtime.checkUpdates('http://127.0.0.1:' + server.address().port);
        assert.equal(status.supported, process.platform === 'win32' ? undefined : known);
        assert.equal(status.artifactKnown, process.platform === 'win32' ? known : undefined);
        if (process.platform === 'win32') assert.equal(status.verification, 'not_performed');
        assert.equal(status.status, known ? 'up_to_date' : process.platform === 'win32' ? 'available_unverified' : 'available_unsupported');
        await runtime.checkUpdates('http://127.0.0.1:' + server.address().port);
        assert.equal(requests, 1);
        assert.equal((await runtime.acquire()).version, '1.5.0');
    }
});

test('update hints distinguish pinned raw and transport identities and reject missing or conflicting digests', async t => {
    const cases = ['raw', 'raw-both', 'raw-sha256', 'raw-other', 'transport', 'transport-both', 'unknown', 'missing',
        'crossed-raw', 'crossed-transport', 'invalid', 'empty'];
    for (const kind of cases) {
        const f = fixture(t);
        const other = { ...f.profile, id: 'admitted-other-build', transport: undefined,
            officialSha512: hash('another signed build', 'sha512'), officialSha256: hash('another signed build') };
        if (kind === 'raw-other') f.config.profiles.push(other);
        const pins = {
            raw: { sha512: f.profile.officialSha512 },
            'raw-both': { sha512: f.profile.officialSha512, sha256: f.profile.officialSha256 },
            'raw-sha256': { sha256: f.profile.officialSha256 },
            'raw-other': { sha512: other.officialSha512, sha256: other.officialSha256 },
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
            assert.equal(request.url, '/manifests/' + (f.config.binding.platform === 'win32' ? 'windows' : f.config.binding.platform) + '_' +
                (f.config.binding.arch === 'x64' ? 'amd64' : f.config.binding.arch) + '.json', 'hint must query only the platform manifest');
            response.end(JSON.stringify({ version: '1.5.0', url: 'https://example.invalid/no-download.tar.gz', ...pins }));
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        t.after(() => new Promise(resolve => server.close(resolve)));
        const runtime = runtimeFor(f.config, manifestRequire(() => server));
        const selected = await runtime.acquire();
        const pointerBefore = fs.readFileSync(path.join(f.root, 'active.json'));
        const status = await runtime.checkUpdates('http://127.0.0.1:' + server.address().port);
        const expected = kind.startsWith('raw') || kind.startsWith('transport');
        assert.equal(status.supported, process.platform === 'win32' ? undefined : expected, kind);
        assert.equal(status.artifactKnown, process.platform === 'win32' ? expected : undefined, kind);
        assert.equal(status.status, expected ? process.platform === 'win32' && kind === 'raw-other' ? 'available' : 'up_to_date'
            : process.platform === 'win32' ? 'available_unverified' : 'available_unsupported', kind);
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
        response.end(JSON.stringify({ version: '1.5.0', binaries: { [f.config.binding.platform + '-' + f.config.binding.arch]: {
            url: 'https://example.invalid/no-download.tar.gz', sha512: f.profile.transport.sha512, sha256: null,
        } } }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:' + server.address().port;
    const requireFn = manifestRequire(() => server);
    const first = runtimeFor(f.config, requireFn);
    await first.acquire();
    const migrated = await first.checkUpdates(base);
    assert.equal(process.platform === 'win32' ? migrated.artifactKnown : migrated.supported, true, 'the old six-hour false result must not survive a catalog upgrade');
    assert.match(migrated.catalogSha256, /^[a-f0-9]{64}$/);
    assert.equal(migrated.generationID, f.manifest.generationID);
    assert.equal(requests, 1);
    const restarted = runtimeFor(f.config, requireFn);
    await restarted.acquire();
    const cached = await restarted.checkUpdates(() => { throw Error('fresh bound cache must not resolve an endpoint'); });
    assert.equal(process.platform === 'win32' ? cached.artifactKnown : cached.supported, true);
    assert.equal(requests, 1);
    f.profile.transport.maxArchiveBytes++;
    const changedCatalog = runtimeFor(f.config, requireFn);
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
    f.write(path.join(nextGeneration, f.profile.executableName), f.titleBinary);
    f.write(path.join(f.root, 'active.json'), { schemaVersion: 1, generationID: nextManifest.generationID });
    assert.equal((await changedCatalog.acquire()).generationID, nextManifest.generationID);
    const next = await changedCatalog.checkUpdates(base);
    assert.equal(next.catalogSha256, refreshed.catalogSha256);
    assert.equal(next.generationID, nextManifest.generationID);
    assert.equal(requests, 3, 'an active change invalidates both in-process and persisted hints');
    const nextRestart = runtimeFor(f.config, requireFn);
    await nextRestart.acquire();
    const matching = await nextRestart.checkUpdates(() => { throw Error('matching new context must remain limited'); });
    assert.equal(process.platform === 'win32' ? matching.artifactKnown : matching.supported, true);
    assert.equal(requests, 3);
});

test('Windows fixed official hint invalidates old policy and never claims a new artifact is supported', async t => {
    if (process.platform !== 'win32') return t.skip('Windows official discovery policy');
    const f = fixture(t);
    f.write(path.join(f.root, 'update-check.json'), { schemaVersion: 1, attemptedAt: Date.now(), status: 'up_to_date',
        activeVersion: f.profile.version, availableVersion: f.profile.version, supported: true,
        catalogSha256: hash(JSON.stringify({ policyVersion: 2, profiles: f.config.profiles })), generationID: f.manifest.generationID });
    let requests = 0;
    const server = http.createServer((request, response) => {
        requests++;
        assert.equal(request.url, '/manifests/windows_amd64.json');
        response.end(JSON.stringify({ version: '9.9.9', url: 'https://example.invalid/not-downloaded.exe', sha512: hash('unknown official artifact', 'sha512') }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const requireFn = manifestRequire(() => server), runtime = runtimeFor(f.config, requireFn);
    await runtime.acquire();
    const pointer = fs.readFileSync(path.join(f.root, 'active.json'));
    const status = await runtime.checkUpdates(() => { throw Error('extension endpoint must be ignored'); });
    assert.equal(status.status, 'available_unverified');
    assert.equal(status.verification, 'not_performed');
    assert.equal(status.artifactKnown, false);
    assert.equal(Object.hasOwn(status, 'supported'), false);
    assert.equal(requests, 1);
    assert.deepEqual(fs.readFileSync(path.join(f.root, 'active.json')), pointer);
    f.write(path.join(f.root, 'update-check.json'), { ...status, supported: true });
    const restarted = runtimeFor(f.config, requireFn);
    await restarted.acquire();
    assert.equal((await restarted.checkUpdates('https://example.invalid/manifest.json')).code, 'status_cache');
    assert.equal(requests, 1);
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

test('new macOS configuration fixes official discovery and invalidates legacy hints without runtime native tools', async t => {
    if (process.platform === 'win32') return t.skip('macOS official discovery policy');
    const f = fixture(t), official = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/darwin_arm64.json';
    f.write(path.join(f.root, 'update-check.json'), { schemaVersion: 1, attemptedAt: Date.now(), status: 'available_unsupported',
        activeVersion: f.profile.version, availableVersion: '1.5.2', supported: false,
        catalogSha256: hash(JSON.stringify({ policyVersion: 2, profiles: f.config.profiles })), generationID: f.manifest.generationID });
    f.config.officialManifestURL = official;
    assert.throws(() => runtimeFor({ ...f.config, officialManifestURL: 'https://example.invalid/manifest.json' }), /official manifest configuration/);
    let requests = 0;
    const server = http.createServer((request, response) => {
        requests++; assert.equal(request.url, '/manifests/darwin_arm64.json');
        response.end(JSON.stringify({ version: '1.5.2', url: 'https://example.invalid/never-download.tar.gz', sha512: hash('new archive', 'sha512') }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const requireFn = name => {
        assert.notEqual(name, 'node:child_process', 'runtime cannot invoke codesign, download or compilation');
        return name === 'node:https' ? { ...require(name), get(url, options, callback) {
            assert.equal(url.href, official);
            return http.get('http://127.0.0.1:' + server.address().port + url.pathname, options, callback);
        } } : require(name);
    };
    const pointer = fs.readFileSync(path.join(f.root, 'active.json')), runtime = runtimeFor(f.config, requireFn);
    await runtime.acquire(); const status = await runtime.checkUpdates(() => { throw Error('extension endpoint must be ignored'); });
    assert.equal(status.status, 'available_unverified'); assert.equal(status.verification, 'not_performed'); assert.equal(status.artifactKnown, false);
    assert.equal(Object.hasOwn(status, 'supported'), false); assert.equal(requests, 1);
    assert.deepEqual(fs.readFileSync(path.join(f.root, 'active.json')), pointer);
    const restarted = runtimeFor(f.config, requireFn); await restarted.acquire();
    assert.equal((await restarted.checkUpdates()).status, 'available_unverified'); assert.equal(requests, 1);
    f.write(path.join(f.root, 'update-check.json'), { ...status, supported: true });
    const corrupted = runtimeFor(f.config, requireFn); await corrupted.acquire();
    assert.equal((await corrupted.checkUpdates()).code, 'status_cache');
});

test('install-time Hub compiler checks source hash and uses the same exact consumption rules', () => {
    const source = Buffer.from('const label="Open Agent Settings";');
    const rules = [['label="Open Agent Settings"', 'label="设置"']];
    new vm.Script(compileHubSource(source, rules, hash(source)).toString());
    assert.throws(() => compileHubSource(source, rules, hash('wrong')), /source identity/);
    assert.throws(() => compileHubSource(source, [['missing exact anchor', '中文']], hash(source)), /rules count/);
});
