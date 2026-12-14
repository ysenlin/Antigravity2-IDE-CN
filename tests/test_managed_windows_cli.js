'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const test = require('node:test');
const core = require('../patch_core');
const cli = require('../patch_cli');
const manager = require('../managed_agy');

function temporary(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-windows-cli-'));
    t.after(() => {
        assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
        assert.ok(path.basename(directory).startsWith('ag-windows-cli-'));
        fs.rmSync(directory, { recursive: true, force: true });
    });
    return directory;
}

test('an admitted unknown frontend is explicitly reported as official original text', () => {
    const lines = [], log = console.log;
    try {
        console.log = line => lines.push(line);
        cli.printResult('update-managed', { ok: true, changed: true, managed: { frontendMode: 'original' } });
    } finally { console.log = log; }
    assert.ok(lines.some(line => line.includes('保留官方原文')));
    assert.ok(lines.some(line => line.includes('回退')));
});

test('atomic platform publisher runs only after the journal guard and preserves failures', t => {
    const directory = temporary(t), target = path.join(directory, 'target');
    fs.writeFileSync(target, 'before');
    const calls = [];
    core.writeAtomic(fs, target, Buffer.from('after'), (file, bytes) => {
        calls.push('guard');
        assert.equal(file, target);
        assert.equal(bytes.toString(), 'after');
        assert.equal(fs.readFileSync(target, 'utf8'), 'before');
    }, (source, destination) => {
        calls.push('publish');
        assert.equal(destination, target);
        assert.equal(fs.readFileSync(source, 'utf8'), 'after');
        fs.renameSync(source, destination);
    });
    assert.deepEqual(calls, ['guard', 'publish']);
    assert.equal(fs.readFileSync(target, 'utf8'), 'after');
    for (const failure of ['guard', 'publish']) {
        assert.throws(() => core.writeAtomic(fs, target, 'unpublished', () => {
            if (failure === 'guard') throw Error('guard refusal');
        }, () => { throw Error('publisher refusal'); }), /refusal/);
        assert.equal(fs.readFileSync(target, 'utf8'), 'after');
        assert.deepEqual(fs.readdirSync(directory), ['target']);
    }
});

test('Windows candidate freezes existing and absent targets and validates the full script', t => {
    const directory = temporary(t), installDir = path.join(directory, 'resources', 'app');
    fs.mkdirSync(installDir, { recursive: true });
    fs.writeFileSync(path.join(installDir, 'main.js'), 'const original = true;');
    const files = { 'main.js': Buffer.from('const translated = true;'), 'new.json': Buffer.from('{"locale":"zh-cn"}') };
    const candidate = cli.cloneWindowsCandidate(installDir, files);
    try {
        assert.equal(candidate.changes.length, 2);
        assert.equal(candidate.sourceUnchanged(), true);
        assert.equal(fs.readFileSync(path.join(candidate.candidate, 'new.json'), 'utf8'), files['new.json'].toString());
        fs.writeFileSync(path.join(installDir, 'new.json'), '{}');
        assert.equal(candidate.sourceUnchanged(), false);
        assert.equal(fs.readFileSync(path.join(installDir, 'main.js'), 'utf8'), 'const original = true;');
    } finally { candidate.cleanup(); }
    assert.throws(() => cli.cloneWindowsCandidate(installDir, { 'main.js': Buffer.from('const {') }));
    assert.throws(() => cli.cloneWindowsCandidate(installDir, { 'new.json': Buffer.from('{broken') }));
});

test('installed Windows configuration is parsed from matching IDE code, never adjacent receipts', {
    skip: process.platform !== 'win32' && 'Windows DACL contract',
}, t => {
    const directory = temporary(t), installDir = path.join(directory, 'resources', 'app');
    fs.mkdirSync(path.join(installDir, 'out'), { recursive: true });
    fs.mkdirSync(path.join(installDir, 'extensions', 'agy', 'vscode'), { recursive: true });
    const options = { installDir, root: path.join(directory, 'managed'), backupRoot: path.join(directory, 'backups'),
        binding: { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform: 'win32', arch: 'x64' } };
    const config = manager.runtimeConfig(options);
    const source = core.PATCH_MARKER + '\nconst zhManagedConfig = ' + JSON.stringify(config) + ';\n';
    const main = path.join(installDir, 'out', 'main.js'), extension = path.join(installDir, 'extensions', 'agy', 'vscode', 'extension.js');
    fs.writeFileSync(main, source); fs.writeFileSync(extension, source);
    const manifestPath = path.join(options.backupRoot, `${core.TARGET_IDE_VERSION}-${core.TARGET_COMMIT}`, 'manifest.json');
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify({ schemaVersion: 1, ideVersion: core.TARGET_IDE_VERSION,
        commit: core.TARGET_COMMIT, patchVersion: core.PATCH_VERSION, files: Object.fromEntries([
            ['out/main.js', main], ['extensions/agy/vscode/extension.js', extension],
        ].map(([relative, target]) => [relative, { target, backup: `files/${relative}`, patchedSha256: manager.sha(Buffer.from(source)) }])) }));
    const inspection = { installDir, patched: true, partiallyPatched: false };
    assert.deepEqual(cli.readInstalledManagedConfig(options, inspection), config);
    fs.writeFileSync(path.join(directory, 'forged-receipt.json'), JSON.stringify({ profiles: [{ id: 'untrusted' }] }));
    assert.deepEqual(cli.readInstalledManagedConfig(options, inspection), config);
    fs.appendFileSync(main, '// external change');
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /integrity/);
    fs.writeFileSync(main, source + 'const zhManagedConfig = {};\n');
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /ambiguous/);
    fs.writeFileSync(main, source); fs.writeFileSync(extension, source.replace('"schemaVersion":1', '"schemaVersion":2'));
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /disagree/);
    fs.writeFileSync(main, '// unpatched main without config\n'); fs.writeFileSync(extension, source);
    assert.throws(() => cli.readInstalledManagedConfig(options, { ...inspection, patched: false }), /ambiguous/);
});

test('native recovery lock publishes closed status and releases after success or failure', {
    skip: process.platform !== 'win32' && 'Windows native recovery contract',
}, t => {
    const directory = temporary(t);
    // A separate bounded process also proves guards do not leave referenced handles behind.
    const source = `const assert = require('node:assert/strict');
const security = require(${JSON.stringify(require.resolve('../managed_windows'))}).createWindowsSecurity(require);
const root = ${JSON.stringify(directory)};
for (let i = 0; i < 20; i++) assert.equal(security.withRecoveryLock(root, () => i), i);
const failure = new Error('callback failure');
assert.throws(() => security.withRecoveryLock(root, () => { throw failure; }), error => error === failure);
security.withRecoveryLock(root, () => assert.throws(() => security.withRecoveryLock(root, () => {
    throw new Error('competing callback must not run');
}), { code: 'recovery-locked' }));
assert.equal(security.withRecoveryLock(root, () => 'released'), 'released');`;
    const result = cp.spawnSync(process.execPath, ['-e', source], { encoding: 'utf8', timeout: 60000, windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
});

test('CLI recovery keeps published first-install backups in the fixed write set and refuses foreign changes', {
    skip: process.platform !== 'win32' && 'Windows native recovery contract',
}, t => {
    const directory = temporary(t), installDir = path.join(directory, 'IDE', 'resources', 'app');
    const originals = Object.fromEntries(Object.values(core.BUNDLE_PATHS).map(relative => [relative, Buffer.from('const original = true;\n')]));
    originals['out/nls.messages.json'] = Buffer.from('[]');
    originals['product.json'] = Buffer.from(JSON.stringify({ ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT }));
    for (const [relative, bytes] of Object.entries(originals)) {
        fs.mkdirSync(path.dirname(path.join(installDir, relative)), { recursive: true });
        fs.writeFileSync(path.join(installDir, relative), bytes);
    }
    const options = { installDir, packageDir: path.resolve(__dirname, '..'), root: path.join(directory, 'managed'),
        backupRoot: path.join(directory, 'backups'), homeDir: path.join(directory, 'home'),
        languagePacksPath: path.join(directory, 'no-language-packs.json'), localeDirs: [],
        platform: 'win32', arch: 'x64', isProcessRunning: () => false,
        binding: { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform: 'win32', arch: 'x64' } };
    const target = path.join(installDir, 'out', 'main.js');
    const versionBackups = path.join(options.backupRoot, `${core.TARGET_IDE_VERSION}-${core.TARGET_COMMIT}`);
    const backup = path.join(versionBackups, 'files', 'out', 'main.js'), manifest = path.join(versionBackups, 'manifest.json');
    const before = originals['out/main.js'], after = Buffer.from(core.PATCH_MARKER + '\nconst partial = true;\n');
    const transaction = manager.beginTransaction({ ...options, generationID: null, allowedTargets: [backup, manifest], files: [
        { target: backup, after: before }, { target, after }, { target: manifest, after: Buffer.from('{}') },
    ] });
    manager.writeTransactionFile(transaction, backup, before);
    manager.writeTransactionFile(transaction, target, after);
    assert.equal(fs.existsSync(manifest), false);
    assert.equal(core.inspectInstallation(options).partiallyPatched, true);

    fs.writeFileSync(backup, 'foreign backup');
    const refused = cli.runInstallation('recover-managed', options);
    assert.equal(refused.ok, false);
    assert.equal(refused.code, 'recovery-conflict', refused.reason);
    assert.equal(fs.readFileSync(backup, 'utf8'), 'foreign backup');
    assert.deepEqual(fs.readFileSync(target), after);
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);

    fs.writeFileSync(backup, before);
    const recovered = cli.runInstallation('recover-managed', options);
    assert.equal(recovered.ok, true, recovered.reason);
    assert.equal(recovered.state, 'restored');
    assert.deepEqual(fs.readFileSync(target), before);
    assert.equal(fs.existsSync(backup), false);
    assert.equal(fs.existsSync(manifest), false);
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
    assert.equal(cli.runInstallation('recover-managed', options).changed, false);
});

test('native explicit stop ends only the owned selected test installation', {
    skip: process.platform !== 'win32' && 'Windows native process contract',
}, async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-windows-cli-stop-')), children = [];
    const closed = new Set();
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const exited = child => child.exitCode !== null || child.signalCode !== null;
    t.after(async () => {
        for (const child of children) if (!exited(child)) child.kill();
        for (let attempt = 0; attempt < 80 && closed.size < children.length; attempt++) await wait(25);
        assert.equal(closed.size, children.length, 'all owned child processes must close before removing the fixture');
        assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
        // Windows may still hold an executable briefly after the child closes.
        await fs.promises.rm(directory, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
    });
    const installations = [];
    for (const name of ['selected', 'other']) {
        const app = path.join(directory, name), installDir = path.join(app, 'resources', 'app');
        fs.mkdirSync(installDir, { recursive: true });
        const executable = path.join(app, 'Antigravity IDE.exe'), ready = path.join(app, 'ready');
        fs.copyFileSync(process.execPath, executable);
        const child = cp.spawn(executable, ['-e', 'require("node:fs").writeFileSync(' + JSON.stringify(ready) + ',"ready");setInterval(()=>{},1000);'],
            { stdio: 'ignore', windowsHide: true });
        child.once('close', () => closed.add(child));
        children.push(child); installations.push({ installDir, child, ready });
    }
    for (let attempt = 0; attempt < 80 && installations.some(item => !fs.existsSync(item.ready)); attempt++) await wait(25);
    assert.ok(installations.every(item => fs.existsSync(item.ready)), 'owned test processes must be ready');
    assert.equal(cli.isTargetProcessRunning(installations[0].installDir), true);
    assert.equal(cli.stopTargetProcesses(installations[0].installDir), true);
    assert.equal(cli.isTargetProcessRunning(installations[0].installDir), false);
    assert.equal(cli.isTargetProcessRunning(installations[1].installDir), true);
    assert.equal(installations[1].child.exitCode, null, 'another installation must remain running');
});

test('explicit install refreshes only an admitted frontend revision and retains the old generation for rollback', {
    skip: process.platform !== 'win32' || !process.env.ANTIGRAVITY_SAMPLE_DIR || !process.env.ANTIGRAVITY_PREVIOUS_WINDOWS_GENERATION
        ? 'explicit clean IDE and previous Windows generation samples required' : false,
}, async t => {
    for (const titleStatus of ['applied', 'not_applied']) await t.test(titleStatus, t => {
        const directory = temporary(t), installDir = path.join(directory, 'IDE', 'resources', 'app');
        fs.cpSync(process.env.ANTIGRAVITY_SAMPLE_DIR, installDir, { recursive: true });
        const options = { installDir, packageDir: path.resolve(__dirname, '..'), root: path.join(directory, 'managed'),
            backupRoot: path.join(directory, 'backups'), homeDir: path.join(directory, 'home'), localeDirs: [],
            languagePacksPath: path.join(directory, 'no-language-packs.json'), sharedPath: path.join(directory, 'shared.exe'),
            platform: 'win32', arch: 'x64', isProcessRunning: () => false,
            binding: { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform: 'win32', arch: 'x64' } };
        fs.writeFileSync(options.sharedPath, 'independently updated and unrecognized shared slot');
        const binding = manager.bindingFor(options), legacyConfig = { ...manager.runtimeConfig(options), profiles: manager.MANAGED_PROFILES.slice(0, 3) };
        const coreInstalled = core.applyPatch({ ...options, managedRuntime: legacyConfig });
        assert.equal(coreInstalled.ok, true, coreInstalled.reason);
        const setup = manager.beginTransaction({ ...options, files: [] });
        manager.activateTransaction(setup); manager.finishTransaction(setup);
        const sample = process.env.ANTIGRAVITY_PREVIOUS_WINDOWS_GENERATION;
        const manifest = { ...JSON.parse(fs.readFileSync(path.join(sample, 'manifest.json'), 'utf8')), binding };
        if (titleStatus === 'not_applied') {
            manifest.runtimeSha512 = manifest.originalSha512;
            manifest.title = { status: 'not_applied', reason: 'title patch disabled' };
        }
        manifest.generationID = manager.sha(Buffer.from(JSON.stringify({ binding, profileID: manifest.profileID,
            runtimeSha512: manifest.runtimeSha512, cacheSha256: manifest.cacheSha256, rulesSha256: manifest.rulesSha256, titleStatus: manifest.title.status })));
        const oldDirectory = path.join(options.root, 'generations', manifest.generationID);
        fs.mkdirSync(oldDirectory, { recursive: true });
        for (const name of ['original.bin', 'agy.exe', 'main.js']) fs.copyFileSync(
            path.join(sample, name === 'agy.exe' && titleStatus === 'not_applied' ? 'original.bin' : name), path.join(oldDirectory, name));
        fs.writeFileSync(path.join(oldDirectory, 'manifest.json'), JSON.stringify(manifest));
        const activate = manager.beginTransaction({ ...options, files: [], generationID: manifest.generationID });
        manager.activateTransaction(activate); manager.finishTransaction(activate);
        assert.equal(manager.inspectManaged(options).active.manifest.cacheSha256, manifest.cacheSha256);

        const refreshed = cli.runInstallation('install', { ...options, managedSource: options.sharedPath });
        assert.equal(refreshed.ok, true, refreshed.reason); assert.equal(refreshed.changed, true);
        const inspect = () => {
            const trustedConfig = cli.readInstalledManagedConfig({ ...options, binding }, core.inspectInstallation(options));
            return manager.inspectManaged({ ...options, trustedConfig }).active;
        };
        const current = inspect();
        assert.equal(current.manifest.version, manifest.version);
        assert.equal(current.manifest.originalSha512, manifest.originalSha512);
        assert.equal(current.manifest.runtimeSha512, manifest.runtimeSha512);
        assert.deepEqual(current.manifest.title, manifest.title);
        assert.notEqual(current.generationID, manifest.generationID);
        assert.notEqual(current.manifest.cacheSha256, manifest.cacheSha256);
        assert.equal(current.manifest.cacheSha256, manager.FRONTEND_PROFILES.find(p => p.sourceSha256 === manifest.sourceSha256).cacheSha256);
        assert.equal(cli.runInstallation('install', { ...options, usePinnedTarget: false }).changed, false);
        const rollback = cli.runInstallation('rollback-managed', { ...options, generationID: manifest.generationID });
        assert.equal(rollback.ok, true, rollback.reason);
        assert.equal(inspect().generationID, manifest.generationID);
        assert.equal(fs.existsSync(current.path), true);
        assert.equal(fs.readFileSync(options.sharedPath, 'utf8'), 'independently updated and unrecognized shared slot');
    });
});

test('real Windows managed CLI keeps shared-slot upgrades separate from explicit update and rollback', {
    skip: process.platform !== 'win32' || !process.env.ANTIGRAVITY_SAMPLE_DIR
        || !process.env.ANTIGRAVITY_WINDOWS_AGY_1412 || !process.env.ANTIGRAVITY_WINDOWS_AGY_150
        ? 'explicit Windows IDE and two official agy originals required' : false,
}, t => {
    const directory = temporary(t), installDir = path.join(directory, 'IDE', 'resources', 'app');
    fs.cpSync(process.env.ANTIGRAVITY_SAMPLE_DIR, installDir, { recursive: true });
    const sharedPath = path.join(directory, 'shared', 'agy.exe');
    fs.mkdirSync(path.dirname(sharedPath), { recursive: true });
    fs.writeFileSync(sharedPath, 'independently updated shared-slot fixture');
    const shared = fs.readFileSync(sharedPath);
    const options = { installDir, packageDir: path.resolve(__dirname, '..'), root: path.join(directory, 'managed'),
        homeDir: path.join(directory, 'home'), backupRoot: path.join(directory, 'backups'), sharedPath,
        languagePacksPath: path.join(directory, 'no-language-packs.json'), localeDirs: [],
        platform: 'win32', arch: 'x64', isProcessRunning: () => false };
    const inspectOptions = { ...options, binding: { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform: 'win32', arch: 'x64' } };
    const nativeCalls = [], originalSpawn = cp.spawnSync, originalExec = cp.execFileSync;
    const record = command => {
        nativeCalls.push(String(command));
        assert.doesNotMatch(String(command), /(?:^|[\\/])(?:powershell|pwsh)(?:\.exe)?$/i);
    };
    cp.spawnSync = (command, ...args) => { record(command); return originalSpawn(command, ...args); };
    cp.execFileSync = (command, ...args) => { record(command); return originalExec(command, ...args); };
    try {
        const installed = cli.runInstallation('install', { ...options, managedSource: process.env.ANTIGRAVITY_WINDOWS_AGY_1412 });
        assert.equal(installed.ok, true, installed.reason);
        const trusted = cli.readInstalledManagedConfig(inspectOptions, { ...core.inspectInstallation(options), patched: true });
        const first = manager.inspectManaged({ ...inspectOptions, trustedConfig: trusted }).active;
        assert.equal(first.manifest.version, '1.4.12');
        const firstCache = fs.readFileSync(first.cachePath), firstBinary = fs.readFileSync(first.path);
        const repeat = cli.runInstallation('install', { ...options, usePinnedTarget: false });
        assert.equal(repeat.ok, true, repeat.reason); assert.equal(repeat.changed, false);
        assert.deepEqual(fs.readFileSync(sharedPath), shared);

        const invalid = path.join(directory, 'unknown.exe'); fs.writeFileSync(invalid, 'not a signed official backend');
        const refused = cli.runInstallation('update-managed', { ...options, managedSource: invalid });
        assert.equal(refused.ok, false);
        assert.equal(manager.inspectManaged({ ...inspectOptions, trustedConfig: trusted }).active.generationID, first.generationID);

        const manifestPath = path.join(options.backupRoot, `${core.TARGET_IDE_VERSION}-${core.TARGET_COMMIT}`, 'manifest.json');
        const manifestBefore = fs.readFileSync(manifestPath), prepare = manager.prepareGeneration;
        try {
            manager.prepareGeneration = (...args) => {
                const prepared = prepare(...args);
                fs.appendFileSync(manifestPath, '\n');
                return prepared;
            };
            const raced = cli.runInstallation('update-managed', { ...options, managedSource: process.env.ANTIGRAVITY_WINDOWS_AGY_150 });
            assert.equal(raced.ok, false);
            assert.match(raced.reason, /preparation inputs changed/);
            assert.deepEqual(fs.readFileSync(manifestPath), Buffer.concat([manifestBefore, Buffer.from('\n')]));
            assert.equal(manager.inspectManaged({ ...inspectOptions, trustedConfig: trusted }).active.generationID, first.generationID);
        } finally {
            manager.prepareGeneration = prepare;
            fs.writeFileSync(manifestPath, manifestBefore);
        }
        const updated = cli.runInstallation('update-managed', { ...options, managedSource: process.env.ANTIGRAVITY_WINDOWS_AGY_150 });
        assert.equal(updated.ok, true, updated.reason);
        const nextTrusted = cli.readInstalledManagedConfig(inspectOptions, core.inspectInstallation(options));
        const second = manager.inspectManaged({ ...inspectOptions, trustedConfig: nextTrusted }).active;
        assert.equal(second.manifest.version, '1.5.0');
        assert.notEqual(second.generationID, first.generationID);
        assert.deepEqual(fs.readFileSync(first.cachePath), firstCache);
        assert.deepEqual(fs.readFileSync(first.path), firstBinary);
        assert.deepEqual(fs.readFileSync(sharedPath), shared);

        const rollback = cli.runInstallation('rollback-managed', { ...options, generationID: first.generationID });
        assert.equal(rollback.ok, true, rollback.reason);
        const finalTrusted = cli.readInstalledManagedConfig(inspectOptions, core.inspectInstallation(options));
        assert.equal(manager.inspectManaged({ ...inspectOptions, trustedConfig: finalTrusted }).active.generationID, first.generationID);
        assert.equal(fs.existsSync(second.path), true);
        const recovered = cli.runInstallation('recover-managed', options);
        assert.equal(recovered.ok, true, recovered.reason); assert.equal(recovered.changed, false);
        const reverted = cli.runInstallation('revert', options);
        assert.equal(reverted.ok, true, reverted.reason);
        assert.equal(core.inspectInstallation(options).patched, false);
        assert.equal(fs.existsSync(path.join(options.root, 'active.json')), false);
        assert.deepEqual(fs.readFileSync(sharedPath), shared);
        assert.ok(nativeCalls.length > 0);
        t.diagnostic(JSON.stringify({ original: first.manifest.version, updated: second.manifest.version,
            rollback: '1.4.12', sharedUnchanged: true, nativeCalls: nativeCalls.length, powershellCalls: 0 }));
    } finally { cp.spawnSync = originalSpawn; cp.execFileSync = originalExec; }
});
