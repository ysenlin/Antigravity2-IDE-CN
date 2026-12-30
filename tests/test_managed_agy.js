'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const cp = require('node:child_process');
const m = require('../managed_agy');
const { parseArgs } = require('../patch_cli');
const windows = process.platform === 'win32' ? require('../managed_windows').createWindowsSecurity(require) : null;
const posixOnly = { skip: process.platform === 'win32' && 'POSIX mode/uid contract; Windows DACL has separate actual-filesystem tests' };

function fixture(t) {
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-test-')));
    windows?.protect(directory, true);
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const installDir = path.join(directory, 'Antigravity IDE.app', 'Contents', 'Resources', 'app');
    fs.mkdirSync(installDir, { recursive: true });
    return { directory, installDir, root: path.join(directory, 'managed'),
        binding: { ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd', platform: 'darwin', arch: 'arm64' },
        isProcessRunning: () => false };
}
const previousIDE = { ideVersion: '2.7.0', commit: '71bedb45923debaf49871bdcb7c7d3a47918e247' };
const upgradedIDE = { ideVersion: '2.10.0', commit: 'e712547946e22d9e25f4b8d2c262da5f6862ac8b' };
function zip(source, options = {}) {
    const name = Buffer.from('main.js'), data = options.method === 0 ? source : zlib.deflateRawSync(source);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(options.flags || 0, 6); local.writeUInt16LE(options.method ?? 8, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(source.length, 22); local.writeUInt16LE(name.length, 26);
    const directory = Buffer.alloc(46); directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(options.flags || 0, 8); directory.writeUInt16LE(options.method ?? 8, 10);
    directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(source.length, 24); directory.writeUInt16LE(name.length, 28);
    const prefix = Buffer.from('executable-prefix'), body = Buffer.concat([local, name, data]), central = Buffer.concat([directory, name]);
    if (options.crc) {
        let crc = 0xffffffff;
        for (const byte of source) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? crc >>> 1 ^ 0xedb88320 : crc >>> 1; }
        local.writeUInt32LE((crc ^ 0xffffffff) >>> 0, 14); directory.writeUInt32LE((crc ^ 0xffffffff) >>> 0, 16);
        body.set(local); central.set(directory);
    }
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(body.length, 16);
    return Buffer.concat([prefix, body, central, end, Buffer.from('signature-trailer')]);
}

// Unit admission fixtures are deliberately not authentic signed executables.
// Only the OS/network adapters are replaced; the production admission state is private.
function admissionFixture(t, sourceJS = Buffer.from('globalThis.originalFixture = "keep original";'), frontendProfiles, managedProfiles, pinnedTargets) {
    const options = windowsFixture(t), sourcePath = path.join(options.directory, 'synthetic-product.exe');
    const bytes = zip(sourceJS, { crc: true }); fs.writeFileSync(sourcePath, bytes);
    const state = { sourcePath, bytes, signatureCalls: 0, requests: [], signature: { status: 'Valid', kind: 'Authenticode', signer: 'A'.repeat(40), publisher: 'Google LLC', subject: 'CN=Google LLC, O=Google LLC, C=US' } };
    state.manifest = { version: '99.0.0', url: 'https://storage.googleapis.com/antigravity-public/antigravity-cli/99.0.0-fixture/windows-x64/cli_windows_x64.exe', sha512: m.sha(bytes, 'sha512') };
    const fakeCP = { ...cp, execFileSync(binary, args, runOptions) {
        if (binary === process.execPath && args[0] === '-e' && /^https:/.test(args[2])) {
            state.requests.push({ url: args[2], script: args[1] });
            if (args[2] === m.officialManifestURL(options.binding)) return Buffer.from(JSON.stringify(state.manifest));
            assert.equal(args[2], state.manifest.url); fs.writeFileSync(args[3], state.bytes, { flag: 'wx' }); return Buffer.alloc(0);
        }
        return cp.execFileSync(binary, args, runOptions);
    } };
    const Module = require('node:module'), filename = path.resolve(__dirname, '../managed_agy.js'), isolated = new Module(filename, module);
    isolated.paths = module.paths;
    const normalRequire = Module.createRequire(filename);
    isolated.require = name => name === './managed_agy_profiles' ? { ...normalRequire(name),
        ...(frontendProfiles ? { FRONTEND_PROFILES: frontendProfiles } : {}), ...(managedProfiles ? { MANAGED_PROFILES: managedProfiles } : {}),
        ...(pinnedTargets ? { PINNED_TARGET_AGY: pinnedTargets } : {}) }
        : name === 'node:child_process' ? fakeCP : name === './managed_windows' ? { createWindowsSecurity(requireFn) {
        const actual = require('../managed_windows').createWindowsSecurity(requireFn);
        return { ...actual, signature(target) { state.signatureCalls++; return state.signatureFor ? state.signatureFor(target) : { ...state.signature }; } };
    } } : normalRequire(name);
    isolated._compile(fs.readFileSync(filename, 'utf8'), filename);
    return { options: { ...options, sourcePath }, state, manager: isolated.exports, sourceJS };
}

function frontendRevision(source, rules, cache) {
    return { sourceSha256: m.sha(source), rulesModule: 'agy_hub_web_165', rulesSha256: m.sha(Buffer.from(JSON.stringify(rules))), cacheSha256: m.sha(cache) };
}

function macArchive(raw, mutate) {
    const header = Buffer.alloc(512);
    header.write('antigravity'); header.write('0000755\0', 100); header.write('0000000\0', 108); header.write('0000000\0', 116);
    header.write(raw.length.toString(8).padStart(11, '0') + '\0', 124); header.write('00000000000\0', 136);
    header.fill(32, 148, 156); header.write('0', 156); header.write('ustar\0', 257); header.write('00', 263);
    mutate?.(header);
    let sum = 0; for (const byte of header) sum += byte;
    header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    return zlib.gzipSync(Buffer.concat([header, raw, Buffer.alloc((512 - raw.length % 512) % 512), Buffer.alloc(1024)]));
}

function macAdmissionFixture(t, sourceJS = Buffer.from('globalThis.macOriginal = "keep original";'), frontends, pinnedTargets) {
    const options = fixture(t), sourcePath = path.join(options.directory, 'synthetic-product');
    const state = { bytes: zip(sourceJS, { crc: true }), signatureCalls: 0, requests: [], signatureStatus: 0 };
    state.archive = macArchive(state.bytes); fs.writeFileSync(sourcePath, state.bytes, { mode: 0o700 });
    state.manifest = { version: '99.0.0', url: 'https://storage.googleapis.com/antigravity-public/antigravity-cli/99.0.0-fixture/darwin-arm/cli_mac_arm64.tar.gz', sha512: m.sha(state.archive, 'sha512') };
    const fakeCP = { ...cp, execFileSync(binary, args, runOptions) {
        if (binary === process.execPath && args[0] === '-e' && /^https:/.test(args[2])) {
            state.requests.push({ url: args[2], script: args[1] });
            if (args[2] === m.officialManifestURL(options.binding)) return Buffer.from(JSON.stringify(state.manifest));
            assert.equal(args[2], state.manifest.url); fs.writeFileSync(args[3], state.archive, { flag: 'wx' }); return Buffer.alloc(0);
        }
        return cp.execFileSync(binary, args, runOptions);
    }, spawnSync(binary, args, runOptions) {
        if (binary === '/usr/bin/codesign') {
            state.signatureCalls++; state.signatureArgs = args;
            state.onSignature?.();
            return { status: state.signatureStatus, stdout: '', stderr: '' };
        }
        return cp.spawnSync(binary, args, runOptions);
    } };
    const Module = require('node:module'), filename = path.resolve(__dirname, '../managed_agy.js'), isolated = new Module(filename, module);
    isolated.paths = module.paths; const normalRequire = Module.createRequire(filename);
    isolated.require = name => name === 'node:child_process' ? fakeCP : name === './managed_agy_profiles' && (frontends || pinnedTargets)
        ? { ...normalRequire(name), ...(frontends ? { FRONTEND_PROFILES: frontends } : {}), ...(pinnedTargets ? { PINNED_TARGET_AGY: pinnedTargets } : {}) } : normalRequire(name);
    isolated._compile(fs.readFileSync(filename, 'utf8'), filename);
    return { options: { ...options, sourcePath }, sourceJS, state, manager: isolated.exports };
}

function officialMacSample(sourcePath) {
    const source = fs.readFileSync(sourcePath), officialSha512 = m.sha(source, 'sha512'), officialSha256 = m.sha(source);
    const profile = m.MANAGED_PROFILES.find(p => p.platform === 'darwin' && p.arch === 'arm64'
        && p.officialSha512 === officialSha512 && p.officialSha256 === officialSha256);
    assert.ok(profile, 'the explicit macOS sample must match a source-maintained official raw profile');
    const frontend = m.FRONTEND_PROFILES.find(p => p.sourceSha256 === profile.sourceSha256);
    assert.ok(frontend, 'the official raw profile must resolve to a source-maintained frontend');
    const rules = require('../rules_loader').loadRuleSet(path.resolve(__dirname, '..')).rules[frontend.rulesModule];
    assert.ok(rules, `rules for ${frontend.rulesModule} must be loaded`);
    return { profile, frontend, rules, source };
}

test('managed CLI modes are exclusive and generation/source arguments are bounded', () => {
    assert.deepEqual(parseArgs(['--update-managed', '--managed-source', '/private/tmp/agy']), { command: 'update-managed', installDir: null, stopRunning: false, managedSource: path.resolve('/private/tmp/agy') });
    const id = 'a'.repeat(64);
    assert.equal(parseArgs(['--rollback-managed', id]).generationID, id);
    assert.equal(parseArgs(['--recover-managed']).command, 'recover-managed');
    assert.throws(() => parseArgs(['--update-managed', '--revert']), /only one/i);
    assert.throws(() => parseArgs(['--rollback-managed', '../../other']), /generation ID/);
    assert.throws(() => parseArgs(['--managed-source']), /requires a path/);
});

test('source trust catalog fixes architecture, source, rules and compiled cache identities', t => {
    const options = fixture(t), config = m.runtimeConfig(options), p = config.profiles[0];
    assert.equal(p.platform, 'darwin'); assert.equal(p.arch, 'arm64');
    assert.match(p.officialSha512, /^[a-f0-9]{128}$/); assert.match(p.cacheSha256, /^[a-f0-9]{64}$/);
    assert.equal(p.cacheSha256, '361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7');
    assert.throws(() => m.runtimeConfig({ ...options, binding: { ...options.binding, arch: 'x64' } }), /does not support/);
    assert.throws(() => m.runtimeConfig({ ...options, binding: { ...options.binding, platform: 'win32' } }), /does not support/);
    assert.notEqual(m.managedRoot({ ...options, root: undefined }), m.managedRoot({ ...options, root: undefined, installDir: options.installDir + '-other' }));
});

test('IDE 2.9 uses a separate managed root and cannot inherit trust from an earlier shell', t => {
    const f = fixture(t);
    const options = { ...f, root: undefined, managedBase: path.join(f.directory, 'isolated-managed-store') };
    const prior = { ...options, binding: { ...options.binding, ...previousIDE } };
    const next = { ...options, binding: { ...options.binding, ...upgradedIDE } };
    const legacy = m.runtimeConfig(options), old = m.runtimeConfig(prior), upgraded = m.runtimeConfig(next);
    assert.ok(legacy.profiles.length);
    assert.equal(new Set([upgraded.root, old.root, legacy.root]).size, 3);
    assert.deepEqual(upgraded.profiles, [], 'new IDE requires a verified product admission');
    for (const trustedConfig of [old, legacy]) {
        assert.throws(() => m.runtimeConfig({ ...next, trustedConfig }), { code: 'trusted-config-binding' });
    }
    assert.throws(() => m.runtimeConfig({ ...next, trustedConfig: { ...upgraded, profiles: legacy.profiles } }), { code: 'profile-invalid' });
    assert.equal(m.bindingFor({ ...next, binding: { ...next.binding, platform: 'win32', arch: 'x64' } }).ideVersion, upgradedIDE.ideVersion);
    for (const binding of [{ ...upgradedIDE, commit: previousIDE.commit }, { ...upgradedIDE, ideVersion: '2.9.1' },
        { ...upgradedIDE, arch: 'x64' }, { ...upgradedIDE, platform: 'linux' }]) {
        assert.throws(() => m.bindingFor({ ...next, binding: { ...next.binding, ...binding } }), { code: 'binding-unsupported' });
    }
});

test('IDE 2.9 dynamically admits the official archive and rejects a mismatched shared binary despite a legacy backup', posixOnly, t => {
    const f = macAdmissionFixture(t), { manager } = f;
    const backupRoot = path.join(f.options.directory, 'backups'), sharedPath = path.join(f.options.directory, 'shared-agy');
    const transportSourcePath = path.join(f.options.directory, 'official.tar.gz');
    fs.writeFileSync(transportSourcePath, f.state.archive);
    const legacyRoot = path.join(backupRoot, 'agy-title-' + m.sha(Buffer.from(sharedPath)));
    fs.mkdirSync(legacyRoot, { recursive: true });
    const legacyManifest = path.join(legacyRoot, 'manifest.json'), legacyBytes = Buffer.from('old manifest imported only by the old binding');
    fs.writeFileSync(legacyManifest, legacyBytes);
    const options = { ...f.options, binding: { ...f.options.binding, ...upgradedIDE }, backupRoot, sharedPath, transportSourcePath, sourcePath: undefined };
    const stale = Buffer.from('different shared executable');
    fs.writeFileSync(sharedPath, stale);
    assert.throws(() => manager.findOfficialSource(options), error => error.code === 'official-product-identity' && error.message.includes('--update-managed'));
    assert.deepEqual(fs.readFileSync(sharedPath), stale);
    assert.deepEqual(fs.readFileSync(legacyManifest), legacyBytes);
    assert.equal(fs.existsSync(path.join(options.root, 'active.json')), false);

    const imported = manager.downloadSupportedOriginal(options);
    t.after(imported.cleanup);
    assert.equal(imported.sourceProfile.ideVersion, upgradedIDE.ideVersion);
    assert.equal(imported.sourceProfile.commit, upgradedIDE.commit);
    assert.equal(imported.migration.source, 'official-product-manifest');
    assert.throws(() => manager.prepareGeneration({ ...f.options, ...imported, rules: [] }), { code: 'source-unadmitted' });
    assert.throws(() => manager.prepareGeneration({ ...options, binding: { ...options.binding, ...previousIDE }, ...imported, rules: [] }), { code: 'source-unadmitted' });
    const selected = manager.prepareGeneration({ ...options, ...imported, rules: [], title: false });
    assert.equal(selected.manifest.frontendMode, 'original');
    assert.equal(selected.manifest.cacheSha256, m.sha(f.sourceJS));
    assert.deepEqual(fs.readFileSync(sharedPath), stale);
    assert.deepEqual(fs.readFileSync(legacyManifest), legacyBytes);
});

test('frontend revisions retain every legacy raw, signature and runtime pin for both platforms', () => {
    assert.deepEqual(m.MANAGED_PROFILES.slice(0, 3).map(p => p.id), ['darwin-arm64-1.5.0', 'win32-x64-1.4.12', 'win32-x64-1.5.0']);
    for (const legacy of m.MANAGED_PROFILES.slice(0, 3)) {
        const frontend = m.FRONTEND_PROFILES.find(p => p.sourceSha256 === legacy.sourceSha256);
        const current = m.MANAGED_PROFILES.find(p => p.officialSha512 === legacy.officialSha512 && p.cacheSha256 === frontend.cacheSha256);
        assert.ok(current); assert.notEqual(current.id, legacy.id); assert.notEqual(current.rulesSha256, legacy.rulesSha256);
        assert.deepEqual({ ...current, id: legacy.id, rulesSha256: legacy.rulesSha256, cacheSha256: legacy.cacheSha256 }, legacy);
        assert.ok(m.FRONTEND_PROFILES.some(p => p.sourceSha256 === legacy.sourceSha256 && p.rulesSha256 === legacy.rulesSha256 && p.cacheSha256 === legacy.cacheSha256));
        for (const authorized of m.FRONTEND_PROFILES.filter(p => p.sourceSha256 === legacy.sourceSha256)) {
            assert.ok(m.MANAGED_PROFILES.some(p => p.officialSha512 === legacy.officialSha512 && p.rulesSha256 === authorized.rulesSha256 && p.cacheSha256 === authorized.cacheSha256));
        }
        assert.ok(Object.isFrozen(legacy)); assert.ok(Object.isFrozen(current));
    }
});

function permissionGeneration(options) {
    const config = m.runtimeConfig(options), p = config.profiles[0];
    const manifest = { schemaVersion: 1, profileID: p.id, binding: config.binding, version: p.version,
        originalSha512: p.officialSha512, runtimeSha512: p.officialSha512, sourceSha256: p.sourceSha256,
        cacheSha256: p.cacheSha256, rulesSha256: p.rulesSha256, title: { status: 'not_applied', reason: 'fixture' } };
    const id = m.sha(Buffer.from(JSON.stringify({ binding: manifest.binding, profileID: manifest.profileID, runtimeSha512: manifest.runtimeSha512,
        cacheSha256: manifest.cacheSha256, rulesSha256: manifest.rulesSha256, titleStatus: manifest.title.status })));
    manifest.generationID = id;
    const directory = path.join(options.root, 'generations', id);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    for (const name of ['original.bin', 'agy', 'main.js']) fs.writeFileSync(path.join(directory, name), 'untrusted fixture bytes', { mode: name === 'agy' ? 0o700 : 0o600 });
    fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest), { mode: 0o600 });
    return { id, directory };
}

test('preexisting non-private managed directories are rejected without changing their permissions', posixOnly, t => {
    for (const location of ['root', 'generations', 'generation']) {
        const options = fixture(t), generation = permissionGeneration(options);
        const target = location === 'root' ? options.root : location === 'generations' ? path.dirname(generation.directory) : generation.directory;
        fs.chmodSync(target, 0o755);
        assert.throws(() => m.verifyGeneration({ ...options, generationID: generation.id }), error => error.code === 'managed-directory-permissions');
        if (location !== 'generation') {
            assert.throws(() => m.beginTransaction({ ...options, files: [] }), error => error.code === 'managed-directory-permissions');
            assert.throws(() => m.prepareGeneration({ ...options, sourcePath: '/unread/source' }), error => error.code === 'managed-directory-permissions');
        }
        assert.equal(fs.statSync(target).mode & 0o777, 0o755);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.lock')), false);
    }
});

test('managed manifest, cache and runtime permissions match runtime including owner execute', posixOnly, t => {
    for (const [name, mode] of [['manifest.json', 0o666], ['main.js', 0o620], ['original.bin', 0o602], ['agy', 0o600], ['agy', 0o722]]) {
        const options = fixture(t), generation = permissionGeneration(options), target = path.join(generation.directory, name);
        fs.chmodSync(target, mode);
        assert.throws(() => m.verifyGeneration({ ...options, generationID: generation.id }), error => error.code === 'managed-file-permissions');
        assert.equal(fs.statSync(target).mode & 0o777, mode);
    }
});

test('managed directory and file owners are checked before generation verification', t => {
    if (typeof process.getuid !== 'function') { t.skip('Unix ownership contract'); return; }
    for (const name of ['root', 'generations', 'generation', 'manifest.json', 'main.js', 'agy']) {
        const options = fixture(t), generation = permissionGeneration(options);
        const target = name === 'root' ? options.root : name === 'generations' ? path.dirname(generation.directory) : name === 'generation' ? generation.directory : path.join(generation.directory, name);
        const originalLstat = fs.lstatSync;
        try {
            fs.lstatSync = (file, ...args) => {
                const stat = originalLstat(file, ...args);
                return file === target ? Object.assign(Object.create(Object.getPrototypeOf(stat)), stat, { uid: process.getuid() + 1 }) : stat;
            };
            assert.throws(() => m.verifyGeneration({ ...options, generationID: generation.id }), error => /^managed-(?:directory|file)-permissions$/.test(error.code));
        } finally { fs.lstatSync = originalLstat; }
    }
});

test('journal publication modes preserve an existing 0600 manifest and match new files under umask 077', posixOnly, t => {
    const options = fixture(t), backupRoot = path.join(options.directory, 'backups');
    const { coreBackupPlan, publicationMode } = require('../patch_cli'), { writeAtomic } = require('../patch_core');
    const originalMask = process.umask(0o077);
    try {
        const original = path.join(options.installDir, 'original.js'), external = path.join(options.directory, 'external-new.json');
        fs.writeFileSync(original, 'before');
        let plan = coreBackupPlan({ ...options, backupRoot }, { files: { 'original.js': Buffer.from('after') }, externalFiles: { [external]: Buffer.from('{}') } });
        assert.ok(plan.files.every(entry => entry.mode === 0o600));
        for (const entry of plan.files) { writeAtomic(fs, entry.target, entry.after); assert.equal(fs.statSync(entry.target).mode & 0o777, entry.mode); }
        assert.equal(publicationMode(external), 0o600);
        writeAtomic(fs, external, Buffer.from('{}')); assert.equal(fs.statSync(external).mode & 0o777, 0o600);
        plan = coreBackupPlan({ ...options, backupRoot }, { files: { 'original.js': Buffer.from('after-again') }, externalFiles: { [external]: Buffer.from('{"changed":true}') } });
        const manifest = plan.files.find(entry => entry.target === plan.manifestPath);
        assert.equal(manifest.mode, 0o600);
        writeAtomic(fs, manifest.target, manifest.after); assert.equal(fs.statSync(manifest.target).mode & 0o777, 0o600);
    } finally { process.umask(originalMask); }
});

test('embedded ZIP accepts one bounded exact source and rejects wrong hash, encryption, method and sizes', () => {
    const source = Buffer.from('globalThis.managed = true;'), binary = zip(source), hash = m.sha(source);
    assert.deepEqual(m.extractMainJS(binary, hash), source);
    assert.deepEqual(m.extractMainJS(zip(source, { method: 0 }), hash), source);
    assert.throws(() => m.extractMainJS(binary, '0'.repeat(64)), /source identity/);
    assert.throws(() => m.extractMainJS(zip(source, { flags: 1 }), hash), /ZIP entry/);
    assert.throws(() => m.extractMainJS(zip(source, { method: 12 }), hash), /ZIP entry/);
    const corrupt = Buffer.from(binary), central = corrupt.indexOf(Buffer.from('504b0102', 'hex'));
    corrupt.writeUInt32LE(64 * 1024 * 1024, central + 24);
    assert.throws(() => m.extractMainJS(corrupt, hash), /ZIP entry/);
    assert.throws(() => m.extractMainJS(Buffer.concat([binary, binary]), hash), /exactly one/);
});

test('transaction creates a startup fence and explicit recovery restores bytes, mode and absent files', posixOnly, t => {
    const options = fixture(t), existing = path.join(options.installDir, 'existing.js'), added = path.join(options.installDir, 'new.js');
    fs.writeFileSync(existing, 'before', { mode: 0o600 });
    const transaction = m.beginTransaction({ ...options, files: [{ target: existing, after: Buffer.from('after'), mode: 0o700 }, { target: added, after: Buffer.from('added'), mode: 0o600 }] });
    assert.throws(() => m.inspectManaged(options), /explicit recovery/);
    m.publishTransactionFiles(transaction);
    assert.equal(fs.readFileSync(existing, 'utf8'), 'after'); assert.equal(fs.statSync(existing).mode & 0o777, 0o700);
    const result = m.recoverTransaction(options);
    assert.equal(result.state, 'restored'); assert.equal(fs.readFileSync(existing, 'utf8'), 'before');
    assert.equal(fs.statSync(existing).mode & 0o777, 0o600); assert.equal(fs.existsSync(added), false);
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
    assert.equal(fs.existsSync(path.join(options.root, 'transactions', transaction.id, 'journal.json')), true);
});

test('deleted before-image restores exact 0644 bytes and mode under a recovery umask of 077', posixOnly, t => {
    const options = fixture(t), target = path.join(options.installDir, 'deleted');
    fs.writeFileSync(target, 'original'); fs.chmodSync(target, 0o644);
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: null }] });
    m.publishTransactionFiles(transaction); assert.equal(fs.existsSync(target), false);
    const originalMask = process.umask(0o077);
    try {
        const result = m.recoverTransaction(options);
        assert.equal(result.state, 'restored'); assert.equal(fs.readFileSync(target, 'utf8'), 'original');
        assert.equal(fs.statSync(target).mode & 0o777, 0o644);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
    } finally { process.umask(originalMask); }
});

test('a journaled new 0755 after-image publishes exactly under umask 077', posixOnly, t => {
    const options = fixture(t), target = path.join(options.installDir, 'new-executable');
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('candidate'), mode: 0o755 }] });
    const originalMask = process.umask(0o077);
    try {
        m.publishTransactionFiles(transaction);
        assert.equal(fs.readFileSync(target, 'utf8'), 'candidate'); assert.equal(fs.statSync(target).mode & 0o777, 0o755);
        m.activateTransaction(transaction); m.finishTransaction(transaction);
    } finally { process.umask(originalMask); }
});

test('atomic replacement keeps a read-only target unchanged until exact-mode publication and rollback', posixOnly, t => {
    const options = fixture(t), target = path.join(options.installDir, 'read-only');
    fs.writeFileSync(target, 'before'); fs.chmodSync(target, 0o444);
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after'), mode: 0o444 }] });
    const originalMask = process.umask(0o077);
    try {
        m.publishTransactionFiles(transaction);
        assert.equal(fs.readFileSync(target, 'utf8'), 'after'); assert.equal(fs.statSync(target).mode & 0o777, 0o444);
        const result = m.recoverTransaction(options);
        assert.equal(result.state, 'restored'); assert.equal(fs.readFileSync(target, 'utf8'), 'before');
        assert.equal(fs.statSync(target).mode & 0o777, 0o444);
    } finally { process.umask(originalMask); }
});

test('committed completion recreates exact 0755 after-images under umask 077', posixOnly, t => {
    const options = fixture(t), target = path.join(options.installDir, 'committed-executable');
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('committed'), mode: 0o755 }] });
    m.publishTransactionFiles(transaction); m.activateTransaction(transaction);
    // The known before-image is absence; completion is allowed to reproduce the after-image.
    fs.unlinkSync(target);
    const originalMask = process.umask(0o077);
    try {
        const result = m.recoverTransaction(options);
        assert.equal(result.state, 'committed'); assert.equal(fs.readFileSync(target, 'utf8'), 'committed');
        assert.equal(fs.statSync(target).mode & 0o777, 0o755);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
    } finally { process.umask(originalMask); }
});

test('active pointer removal and rollback preserve its journaled 0644 mode under umask 077', posixOnly, t => {
    const options = fixture(t); fs.mkdirSync(options.root, { mode: 0o700 });
    const pointer = path.join(options.root, 'active.json'), bytes = Buffer.from('{"schemaVersion":1,"generationID":"' + 'a'.repeat(64) + '"}\n');
    fs.writeFileSync(pointer, bytes); fs.chmodSync(pointer, 0o644);
    const transaction = m.beginTransaction({ ...options, files: [] });
    fs.unlinkSync(pointer);
    const originalMask = process.umask(0o077);
    try {
        const result = m.recoverTransaction(options);
        assert.equal(result.state, 'restored'); assert.deepEqual(fs.readFileSync(pointer), bytes);
        assert.equal(fs.statSync(pointer).mode & 0o777, 0o644);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
    } finally { process.umask(originalMask); }
});

test('recovery preflights the complete write set and preserves external content and chmod', posixOnly, t => {
    const options = fixture(t), one = path.join(options.installDir, 'one'), two = path.join(options.installDir, 'two');
    fs.writeFileSync(one, 'one'); fs.writeFileSync(two, 'two');
    const transaction = m.beginTransaction({ ...options, files: [{ target: one, after: Buffer.from('after-one') }, { target: two, after: Buffer.from('after-two') }] });
    m.publishTransactionFiles(transaction); fs.writeFileSync(two, 'external');
    assert.throws(() => m.recoverTransaction(options), /external changes/);
    assert.equal(fs.readFileSync(one, 'utf8'), 'after-one'); assert.equal(fs.readFileSync(two, 'utf8'), 'external');
    fs.writeFileSync(two, 'after-two'); fs.chmodSync(two, 0o600);
    assert.throws(() => m.recoverTransaction(options), /external changes/);
    assert.equal(fs.readFileSync(one, 'utf8'), 'after-one');
});

test('journal tampering, links, target escape and concurrent writers fail closed', t => {
    const options = fixture(t), file = path.join(options.installDir, 'one'); fs.writeFileSync(file, 'before');
    const transaction = m.beginTransaction({ ...options, files: [{ target: file, after: Buffer.from('after') }] });
    assert.throws(() => m.beginTransaction({ ...options, files: [] }), /recovered first/);
    const payload = path.join(options.root, 'transactions', transaction.id, '0.before'); fs.writeFileSync(payload, 'forged');
    m.publishTransactionFiles(transaction);
    assert.throws(() => m.recoverTransaction(options), /payload changed/); assert.equal(fs.readFileSync(file, 'utf8'), 'after');
    const other = fixture(t), link = path.join(other.installDir, 'linked');
    if (windows) fs.linkSync(file, link); else fs.symlinkSync(file, link);
    assert.throws(() => m.beginTransaction({ ...other, files: [{ target: link, after: Buffer.from('after') }] }), error => ['linked-path', 'invalid-file'].includes(error.code));
    assert.throws(() => m.beginTransaction({ ...fixture(t), files: [{ target: path.join(options.directory, 'escaped'), after: Buffer.from('after') }] }), /outside/);
});

test('preexisting dangling links are unknown objects and are never journaled as absence', t => {
    const options = fixture(t), target = path.join(options.installDir, 'dangling'), destination = path.join(options.directory, 'missing');
    fs.symlinkSync(destination, target, windows ? 'junction' : undefined);
    assert.throws(() => m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('candidate') }] }), error => error.code === 'linked-path');
    assert.equal(fs.lstatSync(target).isSymbolicLink(), true); assert.equal(fs.readlinkSync(target), destination);
    assert.equal(fs.existsSync(destination), false); assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
});

test('dangling links inserted after preparation block complete publication and recovery without changing any target', t => {
    const options = fixture(t), one = path.join(options.installDir, 'one'), target = path.join(options.installDir, 'later'), destination = path.join(options.directory, 'missing');
    fs.writeFileSync(one, 'before');
    m.beginTransaction({ ...options, files: [{ target: one, after: Buffer.from('after') }, { target, after: Buffer.from('candidate') }] });
    const journal = JSON.parse(fs.readFileSync(path.join(options.root, 'transaction.journal.json'), 'utf8'));
    const transaction = { ...options, id: journal.id, journal };
    fs.symlinkSync(destination, target, windows ? 'junction' : undefined);
    assert.throws(() => m.publishTransactionFiles(transaction), error => error.code === 'linked-path');
    assert.equal(fs.readFileSync(one, 'utf8'), 'before');
    assert.throws(() => m.recoverTransaction(options), error => error.code === 'linked-path');
    assert.equal(fs.readFileSync(one, 'utf8'), 'before'); assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
    assert.equal(fs.readlinkSync(target), destination); assert.equal(fs.existsSync(destination), false);
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
});

test('the shared atomic journal guard accepts only declared exact after-images and fresh before/after states', t => {
    const options = fixture(t), target = path.join(options.installDir, 'one'); fs.writeFileSync(target, 'before');
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }] });
    m.assertTransactionWrite(transaction, target, Buffer.from('after'));
    assert.throws(() => m.assertTransactionWrite(transaction, path.join(options.installDir, 'undeclared'), Buffer.from('after')), error => error.code === 'transaction-write-undeclared');
    assert.throws(() => m.assertTransactionWrite(transaction, target, Buffer.from('wrong')), error => error.code === 'transaction-write-undeclared');
    fs.writeFileSync(target, 'foreign');
    assert.throws(() => m.assertTransactionWrite(transaction, target, Buffer.from('after')), error => error.code === 'recovery-conflict');
    assert.equal(fs.readFileSync(target, 'utf8'), 'foreign');
});

test('publication deletion and recovery replacement recheck foreign bytes immediately before mutation', t => {
    for (const operation of ['delete', 'recover']) {
        const options = fixture(t), target = path.join(options.installDir, operation); fs.writeFileSync(target, 'before');
        const transaction = m.beginTransaction({ ...options, files: [{ target, after: operation === 'delete' ? null : Buffer.from('after') }] });
        if (operation === 'recover') m.publishTransactionFiles(transaction);
        const originalRead = fs.readFileSync;
        let injected = false;
        try {
            fs.readFileSync = (file, ...args) => {
                const bytes = originalRead(file, ...args);
                if (file === target && !injected) { injected = true; fs.writeFileSync(target, 'foreign after complete preflight'); }
                return bytes;
            };
            assert.throws(() => operation === 'delete' ? m.publishTransactionFiles(transaction) : m.recoverTransaction(options), error => error.code === 'recovery-conflict');
        } finally { fs.readFileSync = originalRead; }
        assert.equal(injected, true); assert.equal(fs.readFileSync(target, 'utf8'), 'foreign after complete preflight');
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
    }
});

test('publication, recovery and active guards recheck stopped state after complete file preflight', t => {
    for (const operation of ['publish', 'recover', 'active']) for (const failure of ['running', 'unknown']) {
        const options = fixture(t), target = path.join(options.installDir, 'file');
        let changed = false;
        options.isProcessRunning = () => {
            if (changed && failure === 'unknown') throw Error('process probe failed');
            return changed;
        };
        fs.writeFileSync(target, 'before');
        const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }] });
        if (operation !== 'publish') m.publishTransactionFiles(transaction);
        const read = fs.readFileSync;
        try {
            fs.readFileSync = (file, ...args) => {
                const bytes = read(file, ...args);
                if (file === target) changed = true;
                return bytes;
            };
            assert.throws(() => operation === 'publish' ? m.publishTransactionFiles(transaction)
                : operation === 'active' ? m.activateTransaction(transaction) : m.recoverTransaction(options),
            /confirmed stopped|process probe failed/);
        } finally { fs.readFileSync = read; }
        assert.equal(changed, true);
        assert.equal(fs.readFileSync(target, 'utf8'), operation === 'publish' ? 'before' : 'after');
        assert.equal(fs.existsSync(path.join(options.root, 'active.json')), false);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
        const journal = JSON.parse(fs.readFileSync(path.join(options.root, 'transaction.journal.json'), 'utf8'));
        assert.equal(journal.state, 'prepared');
    }
});

test('committed interruption completes only the journaled signed after image', t => {
    const options = fixture(t), target = path.join(options.installDir, 'one'); fs.writeFileSync(target, 'before');
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }] });
    m.publishTransactionFiles(transaction); m.activateTransaction(transaction);
    // Simulate the core rolling a subset back after the pointer commit callback failed.
    fs.writeFileSync(target, 'before');
    const result = m.recoverTransaction(options);
    assert.equal(result.state, 'committed'); assert.equal(fs.readFileSync(target, 'utf8'), 'after');
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
});

test('recovery handles interruptions before fence creation and during terminal cleanup', t => {
    for (const point of ['journal-before-fence', 'journal-removed', 'journal-and-lock-removed']) {
        const options = fixture(t), target = path.join(options.installDir, 'one'); fs.writeFileSync(target, 'before');
        const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }] });
        m.publishTransactionFiles(transaction);
        if (point === 'journal-before-fence') fs.unlinkSync(path.join(options.root, 'transaction.fence.json'));
        else {
            m.activateTransaction(transaction);
            const history = path.join(options.root, 'transactions', transaction.id, 'journal.json');
            fs.copyFileSync(path.join(options.root, 'transaction.journal.json'), history);
            fs.unlinkSync(path.join(options.root, 'transaction.journal.json'));
            if (point === 'journal-and-lock-removed') fs.unlinkSync(path.join(options.root, 'transaction.lock'));
        }
        const result = m.recoverTransaction(options);
        assert.equal(result.state, point === 'journal-before-fence' ? 'restored' : 'committed');
        assert.equal(fs.readFileSync(target, 'utf8'), point === 'journal-before-fence' ? 'before' : 'after');
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
    }
});

test('active pointers cannot add paths or escape the managed generation directory', t => {
    const options = fixture(t); fs.mkdirSync(options.root, { mode: 0o700 });
    for (const pointer of [{ schemaVersion: 1, generationID: '../../escaped' }, { schemaVersion: 1, generationID: 'a'.repeat(64), path: '/other' }]) {
        fs.writeFileSync(path.join(options.root, 'active.json'), JSON.stringify(pointer));
        assert.throws(() => m.inspectManaged(options), /generation ID|active pointer/);
    }
});

test('process uncertainty blocks before creating any managed transaction', t => {
    const options = fixture(t);
    for (const value of [true, undefined]) assert.throws(() => m.beginTransaction({ ...options, isProcessRunning: () => value }), /confirmed stopped/);
    assert.equal(fs.existsSync(options.root), false);
});

test('a second recovery cannot enter while another recovery owns the atomic PID lock', t => {
    const options = fixture(t); fs.mkdirSync(options.root, { mode: 0o700 });
    const guard = path.join(options.root, 'recovery.guard');
    if (process.platform === 'darwin') cp.execFileSync('/usr/bin/shlock', ['-p', String(process.pid), '-f', guard]);
    else fs.writeFileSync(guard, String(process.pid));
    assert.throws(() => m.recoverTransaction(options), /another managed recovery/);
    assert.equal(fs.readFileSync(guard, 'utf8').trim(), String(process.pid));
});

test('quarantine publication and recovery preserve the exact metadata and unrelated attributes', t => {
    if (process.platform !== 'darwin') { t.skip('macOS xattr contract'); return; }
    const options = fixture(t), app = path.resolve(options.installDir, '../../..'), target = path.join(options.installDir, 'one');
    fs.writeFileSync(target, 'before');
    cp.execFileSync('/usr/bin/xattr', ['-w', 'com.apple.quarantine', '0083;test', app]);
    cp.execFileSync('/usr/bin/xattr', ['-w', 'com.example.keep', 'keep', target]);
    const before = require('../patch_cli').applicationAttributes(app);
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }],
        metadata: [{ target: app, before: Buffer.from('0083;test').toString('hex'), after: null }] });
    m.publishTransactionFiles(transaction); m.publishTransactionMetadata(transaction);
    const published = require('../patch_cli').applicationAttributes(app);
    assert.equal(published['']['com.apple.quarantine'], undefined);
    assert.equal(published['Contents/Resources/app/one']['com.example.keep'], Buffer.from('keep').toString('hex'));
    m.recoverTransaction(options);
    assert.deepEqual(require('../patch_cli').applicationAttributes(app), before);
});

test('macOS atomic replacement preserves the full quarantine value until its journaled transition', t => {
    if (process.platform !== 'darwin') { t.skip('macOS xattr contract'); return; }
    const options = fixture(t), target = path.join(options.installDir, 'one');
    const key = 'com.apple.quarantine', value = '0083;50000000;PatchFixture;00000000-0000-4000-8000-000000000001';
    const before = Buffer.from(value).toString('hex');
    fs.writeFileSync(target, 'before');
    cp.execFileSync('/usr/bin/xattr', ['-w', key, value, target]);
    cp.execFileSync('/usr/bin/xattr', ['-w', 'com.example.keep', 'keep', target]);
    const attributes = require('../patch_cli').applicationAttributes;
    const original = attributes(target)[''];
    assert.equal(original[key], before);
    const candidate = Buffer.from('after'), transaction = m.beginTransaction({ ...options,
        files: [{ target, after: candidate }], metadata: [{ target, before, after: null }] });
    m.writeTransactionFile(transaction, target, candidate);
    assert.deepEqual(attributes(target)[''], original);
    m.publishTransactionMetadata(transaction);
    assert.equal(attributes(target)[''][key], undefined);
    m.recoverTransaction(options);
    assert.equal(fs.readFileSync(target, 'utf8'), 'before');
    assert.deepEqual(attributes(target)[''], original);
});

test('macOS atomic replacement and recovery refuse a foreign quarantine value before writing that target', t => {
    if (process.platform !== 'darwin') { t.skip('macOS xattr contract'); return; }
    const options = fixture(t), target = path.join(options.installDir, 'one');
    const key = 'com.apple.quarantine', original = Buffer.from('0083;50000000;PatchFixture;00000000-0000-4000-8000-000000000001').toString('hex');
    const foreign = Buffer.from('0083;50000001;PatchFixture;00000000-0000-4000-8000-000000000001').toString('hex');
    fs.writeFileSync(target, 'before');
    cp.execFileSync('/usr/bin/xattr', ['-wx', key, original, target]);
    const candidate = Buffer.from('after'), transaction = m.beginTransaction({ ...options,
        files: [{ target, after: candidate }], metadata: [{ target, before: original, after: null }] });
    cp.execFileSync('/usr/bin/xattr', ['-wx', key, foreign, target]);
    assert.throws(() => m.writeTransactionFile(transaction, target, candidate), { code: 'recovery-conflict' });
    assert.throws(() => m.recoverTransaction(options), { code: 'recovery-conflict' });
    assert.equal(fs.readFileSync(target, 'utf8'), 'before');
    assert.equal(require('../patch_cli').applicationAttributes(target)[''][key], foreign);
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
});

test('macOS batched quarantine publication and recovery handle multiple special-char paths and reject foreign drift', t => {
    if (process.platform !== 'darwin') { t.skip('macOS xattr contract'); return; }
    const options = fixture(t);
    const key = 'com.apple.quarantine';
    const before = Buffer.from('0083;50000000;BatchFixture;00000000-0000-4000-8000-000000000002').toString('hex');
    const foreign = Buffer.from('0083;50000001;BatchFixture;00000000-0000-4000-8000-000000000002').toString('hex');
    const targets = ['space file.js', 'colon:name.js', 'plain.js'].map(name => path.join(options.installDir, name));
    for (const target of targets) {
        fs.writeFileSync(target, 'content');
        cp.execFileSync('/usr/bin/xattr', ['-wx', key, before, target]);
    }
    const metadata = targets.map(target => ({ target, before, after: null }));
    const tx = m.beginTransaction({ ...options, files: [], metadata });
    m.publishTransactionMetadata(tx);
    const attributes = require('../patch_cli').applicationAttributes;
    for (const target of targets) assert.equal(attributes(target)['']?.[key], undefined);
    // Recover restores all quarantined targets in batch
    m.recoverTransaction(options);
    for (const target of targets) assert.equal(attributes(target)['']?.[key], before);
    // Foreign drift on one file in batch blocks publication and recovery
    const tx2 = m.beginTransaction({ ...options, files: [], metadata });
    cp.execFileSync('/usr/bin/xattr', ['-wx', key, foreign, targets[1]]);
    assert.throws(() => m.publishTransactionMetadata(tx2), { code: 'recovery-conflict' });
    assert.throws(() => m.recoverTransaction(options), { code: 'recovery-conflict' });
});

test('macOS publication and recovery reject quarantine drift during temporary file copying', t => {
    if (process.platform !== 'darwin') { t.skip('macOS xattr contract'); return; }
    const key = 'com.apple.quarantine', value = '0083;50000000;PatchFixture;00000000-0000-4000-8000-000000000001';
    const before = Buffer.from(value).toString('hex'), foreign = Buffer.from(value.replace('50000000', '50000001')).toString('hex');
    for (const operation of ['publish', 'recover']) {
        const options = fixture(t), target = path.join(options.installDir, operation);
        fs.writeFileSync(target, 'before');
        cp.execFileSync('/usr/bin/xattr', ['-wx', key, before, target]);
        const candidate = Buffer.from('after'), transaction = m.beginTransaction({ ...options,
            files: [{ target, after: candidate }], metadata: [{ target, before, after: null }] });
        if (operation === 'recover') m.writeTransactionFile(transaction, target, candidate);
        const originalExec = cp.execFileSync;
        let injected = false;
        try {
            cp.execFileSync = (command, args, ...rest) => {
                const result = originalExec(command, args, ...rest);
                if (command === '/bin/cp' && args[0] === '-p' && args[1] === target) {
                    injected = true;
                    originalExec('/usr/bin/xattr', operation === 'publish' ? ['-d', key, target] : ['-wx', key, foreign, target]);
                }
                return result;
            };
            assert.throws(() => operation === 'publish' ? m.writeTransactionFile(transaction, target, candidate) : m.recoverTransaction(options), { code: 'recovery-conflict' });
        } finally { cp.execFileSync = originalExec; }
        assert.equal(injected, true);
        assert.equal(fs.readFileSync(target, 'utf8'), operation === 'publish' ? 'before' : 'after');
        assert.equal(require('../patch_cli').applicationAttributes(target)['']?.[key], operation === 'publish' ? undefined : foreign);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
    }
});

test('candidate metadata tolerates only the exact OS-managed provenance key and reports hashes without raw values', () => {
    const compare = require('../patch_cli').compareCandidateAttributes;
    const before = { 'Contents/Resources/app/out/main.js': { 'com.apple.provenance': '010203', 'com.example.user': '0405' } };
    const after = { 'Contents/Resources/app/out/main.js': { 'com.apple.provenance': '060708', 'com.example.user': '0405' } };
    const result = compare(before, after, '/temporary/Antigravity IDE.app');
    assert.equal(result.osMetadata.key, 'com.apple.provenance'); assert.equal(result.osMetadata.policy, 'os-managed-no-byte-restoration');
    assert.equal(result.osMetadata.transitions[0].count, 1); assert.equal(result.osMetadata.transitions[0].before.bytes, 3);
    assert.equal(result.osMetadata.transitions[0].before.sha256, m.sha(Buffer.from('010203', 'hex')));
    assert.equal(JSON.stringify(result).includes('010203'), false); assert.deepEqual(result.metadata, []);
    for (const key of ['com.example.user', 'com.apple.FinderInfo', 'com.apple.macl', 'com.apple.lastuseddate#PS', 'com.apple.provenance.extra']) {
        assert.throws(() => compare({ '': { [key]: '0102' } }, { '': { [key]: '0304' } }, '/temporary/Antigravity IDE.app'), /unsupported extended attributes/);
    }
    const quarantine = compare({ '': { 'com.apple.quarantine': '0102' } }, { '': {} }, '/temporary/Antigravity IDE.app');
    assert.deepEqual(quarantine.metadata, [{ target: path.join('/temporary/Antigravity IDE.app'), before: '0102', after: null }]);
});

test('candidate metadata excludes symbolic links from quarantine changes so managed transactions reject linked paths cleanly', t => {
    const compare = require('../patch_cli').compareCandidateAttributes;
    const tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-quarantine-link-test-')));
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
    const realFile = path.join(tempDir, 'real-file.txt');
    fs.writeFileSync(realFile, 'real content');
    const symlinkFile = path.join(tempDir, 'symlink.txt');
    fs.symlinkSync('real-file.txt', symlinkFile);

    const before = {
        '': { 'com.apple.quarantine': '0102' },
        'real-file.txt': { 'com.apple.quarantine': '0102' },
        'symlink.txt': { 'com.apple.quarantine': '0102' },
    };
    const after = { '': {}, 'real-file.txt': {}, 'symlink.txt': {} };

    const result = compare(before, after, tempDir);
    const targets = result.metadata.map(item => item.target);
    assert.ok(targets.includes(tempDir), 'directory target is retained');
    assert.ok(targets.includes(realFile), 'real file target is retained');
    assert.equal(targets.includes(symlinkFile), false, 'symlink target must be strictly excluded');
});

test('manifest platform selection retains official priority and cannot turn unknown data into trust', () => {
    const exact = { url: 'exact' }, fallback = { url: 'fallback' };
    assert.deepEqual(m.resolvePlatformBinary({ binaries: { 'darwin-arm64': exact }, platforms: { 'darwin-arm': fallback } }), exact);
    assert.deepEqual(m.resolvePlatformBinary({ platforms: { 'darwin-arm': fallback } }), fallback);
    assert.deepEqual(m.resolvePlatformBinary({ url: 'top', sha512: 'unknown', binaries: { 'darwin-arm64': exact } }), { url: 'top', sha512: 'unknown', sha256: undefined });
    assert.equal(m.resolvePlatformBinary({ version: 'future' }), undefined);
});

test('official raw and transport digests are separate identities and every supplied digest must agree', t => {
    const options = fixture(t), binding = m.bindingFor(options), p = m.MANAGED_PROFILES[0];
    const resolve = binary => m.resolveSupportedAsset({ version: p.version, binaries: { 'darwin-arm64': binary } }, binding);
    assert.equal(resolve({ sha512: p.transport.sha512, sha256: null }).kind, 'transport');
    assert.equal(resolve({ sha256: p.transport.sha256 }).kind, 'transport');
    assert.equal(resolve({ sha512: p.transport.sha512, sha256: p.transport.sha256 }).kind, 'transport');
    assert.equal(resolve({ sha512: p.officialSha512, sha256: p.officialSha256 }).kind, 'raw');
    for (const binary of [{}, { sha512: '' }, { sha512: 'f'.repeat(128) }, { sha512: p.transport.sha512, sha256: p.officialSha256 },
        { sha512: p.officialSha512, sha256: p.transport.sha256 }, { sha512: p.transport.sha512, sha256: 'invalid' }]) {
        assert.throws(() => resolve(binary), error => error.code === 'available_unsupported');
    }
    assert.throws(() => m.resolveSupportedAsset({ version: '99.0.0', url: 'https://example.test/archive', sha512: p.transport.sha512 }, binding), error => error.code === 'available_unsupported');
    assert.equal(p.runtimeSha512.includes(p.transport.sha512), false, 'archive identity must never enter the accepted executable hashes');
});

test('pinned tar transport accepts only the single fixed ordinary file and rejects links, duplicates and bounds', () => {
    const t = m.MANAGED_PROFILES[0].transport;
    const ordinary = `-rwxr-xr-x  0 root root ${t.maxRawBytes} Nov  4 10:54 antigravity\n`;
    m.validateTransportListing(ordinary, t);
    for (const listing of [ordinary + ordinary, ordinary.replace('antigravity', '../antigravity'), ordinary.replace('antigravity', 'other'),
        ordinary.replace(/^-/, 'l'), ordinary.replace(/^-/, 'h'), ordinary.replace(/^-/, 'd'), ordinary.replace(String(t.maxRawBytes), String(t.maxRawBytes + 1))]) {
        assert.throws(() => m.validateTransportListing(listing, t), error => error.code === 'transport-entry');
    }
});

test('explicit pinned official archive extracts to the existing raw identity and fails closed on tar or raw failures', t => {
    const archive = process.env.ANTIGRAVITY_MANAGED_TRANSPORT_SOURCE;
    if (!archive || process.platform !== 'darwin') { t.skip('set ANTIGRAVITY_MANAGED_TRANSPORT_SOURCE to the independently downloaded pinned official archive'); return; }
    const p = m.MANAGED_PROFILES[0], raw = m.extractSupportedTransport(archive, p);
    assert.equal(raw.length, p.transport.maxRawBytes); assert.equal(m.sha(raw, 'sha512'), p.officialSha512); assert.equal(m.sha(raw), p.officialSha256);
    const originalExec = cp.execFileSync;
    for (const fault of ['list', 'extract', 'wrong-raw']) {
        try {
            cp.execFileSync = (command, args, options) => {
                if (command === '/usr/bin/tar') {
                    if (fault === 'list' && args[0] === '-tzvf' || fault === 'extract' && args[0] === '-xOf') throw Error('injected tar failure or bounded-output overflow');
                    if (fault === 'wrong-raw' && args[0] === '-xOf') return Buffer.from('unrecognized raw bytes');
                }
                return originalExec(command, args, options);
            };
            assert.throws(() => m.extractSupportedTransport(archive, p), error => error.code === (fault === 'list' ? 'transport-list' : fault === 'extract' ? 'transport-extract' : 'transport-raw-identity'));
        } finally { cp.execFileSync = originalExec; }
    }
    const options = fixture(t), wrong = path.join(options.directory, 'wrong.tar.gz'); fs.writeFileSync(wrong, 'unknown archive');
    assert.throws(() => m.extractSupportedTransport(wrong, p), error => error.code === 'transport-identity');
    const originalLstat = fs.lstatSync;
    try {
        fs.lstatSync = (file, ...args) => { const stat = originalLstat(file, ...args); return file === wrong ? Object.assign(Object.create(Object.getPrototypeOf(stat)), stat, { size: p.transport.maxArchiveBytes + 1 }) : stat; };
        assert.throws(() => m.extractSupportedTransport(wrong, p), error => error.code === 'transport-size');
        assert.throws(() => m.downloadSupportedOriginal({ ...options, transportSourcePath: wrong }), error => error.code === 'transport-size');
    } finally { fs.lstatSync = originalLstat; }
});

test('explicit official sample prepares an immutable signed generation and ignores later shared updates', t => {
    const sourcePath = process.env.ANTIGRAVITY_MANAGED_AGY_SOURCE;
    if (!sourcePath || process.platform !== 'darwin' || process.arch !== 'arm64') { t.skip('set ANTIGRAVITY_MANAGED_AGY_SOURCE to verify a signed macOS arm64 official sample'); return; }
    const options = fixture(t), sample = officialMacSample(sourcePath), sourceBefore = m.sha(sample.source, 'sha512');
    const originalLstat = fs.lstatSync;
    let prepared;
    try {
        // Only the external source's ownership is simulated; real bytes and the
        // official signature still pass through the production verifier.
        fs.lstatSync = (file, ...args) => {
            const stat = originalLstat(file, ...args);
            return file === sourcePath ? Object.assign(Object.create(Object.getPrototypeOf(stat)), stat, { uid: 0, mode: stat.mode & ~0o222 }) : stat;
        };
        prepared = m.prepareGeneration({ ...options, sourcePath, rules: sample.rules, compileHubSource: require('../hub_loader').compileHubSource });
    } finally { fs.lstatSync = originalLstat; }
    assert.equal(prepared.manifest.title.status, 'applied');
    assert.equal(prepared.manifest.version, sample.profile.version);
    assert.equal(prepared.manifest.frontendMode, 'translated');
    assert.equal(prepared.manifest.sourceSha256, sample.frontend.sourceSha256);
    assert.equal(prepared.manifest.cacheSha256, sample.frontend.cacheSha256);
    const transaction = m.beginTransaction({ ...options, files: [], generationID: prepared.generationID });
    fs.chmodSync(prepared.path, 0o600);
    assert.throws(() => m.activateTransaction(transaction), error => error.code === 'managed-file-permissions');
    assert.equal(fs.existsSync(path.join(options.root, 'active.json')), false);
    assert.equal(fs.statSync(prepared.path).mode & 0o777, 0o600);
    fs.chmodSync(prepared.path, 0o700);
    m.activateTransaction(transaction); m.finishTransaction(transaction);
    fs.mkdirSync(path.join(options.directory, '.gemini', 'bin'), { recursive: true });
    fs.writeFileSync(path.join(options.directory, '.gemini', 'bin', 'agy'), 'unknown future official version');
    assert.equal(m.inspectManaged({ ...options, homeDir: options.directory }).active.generationID, prepared.generationID);
    assert.equal(m.sha(fs.readFileSync(sourcePath), 'sha512'), sourceBefore);
    const manifestPath = path.join(options.root, 'generations', prepared.generationID, 'manifest.json'), manifestBytes = fs.readFileSync(manifestPath);
    const forged = JSON.parse(manifestBytes); forged.cacheSha256 = 'f'.repeat(64);
    fs.writeFileSync(manifestPath, JSON.stringify(forged));
    assert.throws(() => m.inspectManaged(options), /immutable profile/);
    fs.writeFileSync(manifestPath, manifestBytes);
    const cache = path.join(options.root, 'generations', prepared.generationID, 'main.js'), link = path.join(options.directory, 'cache-hardlink');
    fs.linkSync(cache, link); assert.throws(() => m.inspectManaged(options), /hard links/); fs.unlinkSync(link);
    fs.appendFileSync(cache, '//tampered');
    assert.throws(() => m.inspectManaged(options), /contents changed/);
});

test('only an optional title failure can degrade to an independently verified official runtime', t => {
    const sourcePath = process.env.ANTIGRAVITY_MANAGED_AGY_SOURCE;
    if (!sourcePath || process.platform !== 'darwin' || process.arch !== 'arm64') { t.skip('explicit signed official sample required'); return; }
    const options = fixture(t), sample = officialMacSample(sourcePath);
    const originalSpawn = cp.spawnSync;
    let prepared;
    try {
        cp.spawnSync = (command, args, other) => command === '/usr/bin/codesign' && args.includes('--force') ? { status: 1 } : originalSpawn(command, args, other);
        prepared = m.prepareGeneration({ ...options, sourcePath, rules: sample.rules, compileHubSource: require('../hub_loader').compileHubSource });
    } finally { cp.spawnSync = originalSpawn; }
    assert.equal(prepared.manifest.title.status, 'not_applied'); assert.equal(prepared.manifest.title.reason, 'title-signing');
    assert.equal(prepared.manifest.runtimeSha512, sample.profile.officialSha512);
    assert.equal(prepared.manifest.cacheSha256, sample.frontend.cacheSha256);
    assert.throws(() => m.prepareGeneration({ ...options, sourcePath, rules: [], compileHubSource: require('../hub_loader').compileHubSource }), /rules differ/);
});

function productionCLIFaultProbe() {
    const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
    const repository = process.env.AG_MANAGED_TEST_REPO, source = process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE;
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ag-managed-cli-fault-')));
    const app = path.join(directory, 'Antigravity IDE.app'), installDir = path.join(app, 'Contents', 'Resources', 'app');
    try {
        cp.execFileSync('/bin/cp', ['-cRp', source, app]);
        assert.doesNotMatch(fs.readFileSync(path.join(installDir, 'out/main.js'), 'utf8'), /zh-hans-patched/);
        const core = require(path.join(repository, 'patch_core')), manager = require(path.join(repository, 'managed_agy'));
        const fault = process.env.AG_MANAGED_TEST_FAULT;
        const options = { installDir, packageDir: repository, homeDir: path.join(directory, 'home'), backupRoot: path.join(directory, 'backups'),
            languagePacksPath: path.join(directory, 'missing-languagepacks.json'), localeDirs: [],
            managedSource: process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE,
            transportSourcePath: process.env.ANTIGRAVITY_MANAGED_CURRENT_TRANSPORT_SOURCE, isProcessRunning: () => false };
        let enabled = false, injectedTarget;
        const missing = path.join(directory, 'foreign-future-target');
        const inject = () => {
            if (!enabled) return;
            if (fault === 'backup-dangling') {
                injectedTarget = path.join(options.backupRoot, `${core.TARGET_IDE_VERSION}-${core.TARGET_COMMIT}`, 'files/out/main.js');
                fs.mkdirSync(path.dirname(injectedTarget), { recursive: true }); fs.symlinkSync(missing, injectedTarget);
            } else { injectedTarget = path.join(installDir, 'out/main.js'); fs.writeFileSync(injectedTarget, 'foreign bytes after journal preparation'); }
        };
        const apply = core.applyPatch, revert = core.revertPatch;
        core.applyPatch = opts => apply({ ...opts, beforeWrite() { opts.beforeWrite?.(); inject(); } });
        core.revertPatch = opts => revert({ ...opts, beforeWrite() { opts.beforeWrite?.(); inject(); } });
        const cli = require(path.join(repository, 'patch_cli'));
        if (fault === 'revert-foreign') {
            const installed = cli.runInstallation('install', options); assert.equal(installed.ok, true, installed.reason);
        }
        const untouched = path.join(installDir, 'out/jetskiAgent/main.js'), before = fs.readFileSync(untouched);
        enabled = true;
        const result = cli.runInstallation(fault === 'revert-foreign' ? 'revert' : 'install', options);
        assert.equal(result.ok, false, 'production CLI must reject an unknown post-prepare target');
        assert.equal(result.partial, true, 'unknown target must retain the fence for explicit recovery');
        const root = manager.managedRoot({ ...options, binding: { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT } });
        assert.equal(fs.existsSync(path.join(root, 'transaction.fence.json')), true);
        if (fault === 'backup-dangling') { assert.equal(fs.lstatSync(injectedTarget).isSymbolicLink(), true); assert.equal(fs.readlinkSync(injectedTarget), missing); assert.equal(fs.existsSync(missing), false); }
        else assert.equal(fs.readFileSync(injectedTarget, 'utf8'), 'foreign bytes after journal preparation');
        assert.deepEqual(fs.readFileSync(untouched), before, 'core must not partially restore another app target');
        process.stdout.write(JSON.stringify({ fault, rejected: true, foreignPreserved: true, fenceRetained: true }) + '\n');
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

for (const fault of ['backup-dangling', 'app-foreign', 'revert-foreign']) test(`production managed CLI preserves ${fault} injected after complete journal preparation`, { timeout: 240000 }, t => {
    if (!process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE || !process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE || process.platform !== 'darwin' || process.arch !== 'arm64') {
        t.skip('set ANTIGRAVITY_MANAGED_APP_SAMPLE and ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE, optionally with its CURRENT_TRANSPORT_SOURCE'); return;
    }
    cp.execFileSync(process.execPath, ['-e', '(' + productionCLIFaultProbe.toString() + ')()'], { encoding: 'utf8', timeout: 220000, maxBuffer: 1024 * 1024,
        env: { ...process.env, AG_MANAGED_TEST_REPO: path.resolve(__dirname, '..'), AG_MANAGED_TEST_FAULT: fault, ELECTRON_RUN_AS_NODE: '1' } });
});

function bundledElectronCLIProbe() {
    const cli = require(process.env.AG_MANAGED_TEST_REPO + '/patch_cli');
    const core = require(process.env.AG_MANAGED_TEST_REPO + '/patch_core');
    const manager = require(process.env.AG_MANAGED_TEST_REPO + '/managed_agy');
    const { resignMacApp, verifyMacApp } = require(process.env.AG_MANAGED_TEST_REPO + '/scripts/resign_macos_app');
    const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
    assert.ok(process.versions.electron, 'the test must use the actual bundled Electron');
    assert.equal(process.noAsar, true);
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ag-electron-cli-')));
    const app = path.join(directory, 'Antigravity IDE.app'), installDir = path.join(app, 'Contents', 'Resources', 'app');
    try {
        cp.execFileSync('/bin/cp', ['-cRp', process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE, app]);
        if (process.env.ANTIGRAVITY_MANAGED_SOURCE_BACKUP) {
            const manifestPath = process.env.ANTIGRAVITY_MANAGED_SOURCE_BACKUP, manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
            const sourceInstall = path.join(process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE, 'Contents', 'Resources', 'app');
            assert.equal(manifest.ideVersion, core.TARGET_IDE_VERSION); assert.equal(manifest.commit, core.TARGET_COMMIT); assert.equal(manifest.patchVersion, core.PATCH_VERSION);
            for (const [key, record] of Object.entries(manifest.files)) {
                if (key === '@active-language-pack') continue;
                assert.equal(record.target, path.join(sourceInstall, key)); assert.equal(record.backup, `files/${key}`); assert.equal(key.split(/[\\/]/).includes('..'), false);
                const target = path.join(installDir, key), bytes = fs.readFileSync(path.join(path.dirname(manifestPath), record.backup));
                assert.equal(manager.sha(fs.readFileSync(target)), record.patchedSha256);
                assert.equal(manager.sha(bytes), record.originalSha256);
                core.writeAtomic(fs, target, bytes);
            }
        }
        const userAttribute = 'com.example.t22-user-preserved', userBytes = Buffer.from('temporary fixture attribute').toString('hex');
        const userTarget = path.join(installDir, 'out/main.js');
        const quarantineKey = 'com.apple.quarantine';
        // A mounted DMG may have no quarantine on its entries. Ensure the
        // production path replaces at least one quarantined existing file.
        if (cli.applicationAttributes(userTarget)['']?.[quarantineKey] === undefined) {
            cp.execFileSync('/usr/bin/xattr', ['-w', quarantineKey,
                '0083;50000000;PatchFixture;00000000-0000-4000-8000-000000000001', userTarget]);
        }
        const initialQuarantine = cli.applicationAttributes(userTarget)[''][quarantineKey];
        assert.ok(initialQuarantine);
        cp.execFileSync('/usr/bin/xattr', ['-wx', userAttribute, userBytes, userTarget]);
        const archive = path.join(installDir, 'node_modules.asar'), archiveStat = fs.lstatSync(archive);
        assert.equal(archiveStat.isFile(), true); assert.equal(archiveStat.isDirectory(), false);
        // Keep the tested input untouched by signing. Its independent clone
        // establishes the locally signed inventory expected after revert.
        const originalResources = cli.applicationInventory(installDir);
        const referenceDir = path.join(directory, 'revert-reference');
        fs.mkdirSync(referenceDir);
        const reference = path.join(referenceDir, path.basename(app));
        cp.execFileSync('/bin/cp', ['-cRp', app, reference]);
        resignMacApp(reference);
        const baseline = cli.applicationInventory(reference);
        for (const [relative, entry] of Object.entries(originalResources)) {
            assert.deepEqual(baseline[path.join('Contents', 'Resources', 'app', relative)], entry, `local signing changed an original app resource: ${relative}`);
        }
        assert.equal(baseline['Contents/Resources/app/node_modules.asar'].kind, 'file');
        assert.equal(Object.keys(baseline).some(key => key.startsWith('Contents/Resources/app/node_modules.asar/')), false);
        const localeDir = path.join(directory, 'locale'); fs.mkdirSync(localeDir);
        const argvPath = path.join(localeDir, 'argv.json'); fs.writeFileSync(argvPath, '\uFEFF{\n// preserve this comment\n"locale":"en", "other":true, "large":900719925474099312345,\n}\n');
        const parser = require(path.join(installDir, 'node_modules', 'jsonc-parser'));
        assert.equal(typeof parser.parseTree, 'function');
        const options = { installDir, packageDir: process.env.AG_MANAGED_TEST_REPO, homeDir: path.join(directory, 'home'), backupRoot: path.join(directory, 'backups'),
            languagePacksPath: path.join(directory, 'missing-languagepacks.json'), localeDirs: [localeDir],
            managedSource: process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE,
            transportSourcePath: process.env.ANTIGRAVITY_MANAGED_CURRENT_TRANSPORT_SOURCE, isProcessRunning: () => false };
        const clones = [], originalMkdtemp = fs.mkdtempSync;
        fs.mkdtempSync = (prefix, ...args) => {
            const created = originalMkdtemp(prefix, ...args);
            if (String(prefix).includes('ag-managed-app-')) clones.push(created);
            return created;
        };
        try {
            const installed = cli.runInstallation('install', options); assert.equal(installed.ok, true, installed.reason); assert.equal(installed.changed, true);
            assert.equal(cli.applicationAttributes(userTarget)[''][userAttribute], userBytes, 'actual atomic app write must preserve user metadata');
            assert.equal(cli.applicationAttributes(userTarget)[''][quarantineKey], undefined, 'install must publish the candidate quarantine removal');
            assert.equal(clones.length, 1); assert.ok(clones.every(dir => !fs.existsSync(dir)), 'signed installation clone must be physically removed');
            const configured = fs.readFileSync(argvPath, 'utf8'); assert.equal(configured[0], '\uFEFF'); assert.equal(parser.parse(configured.slice(1)).locale, 'zh-cn');
            assert.equal(parser.parse(configured.slice(1)).other, true); assert.match(configured, /preserve this comment/); assert.match(configured, /900719925474099312345/);
            const managedOptions = { ...options, binding: { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT } };
            const checked = cli.runInstallation('check', options); assert.equal(checked.ok, true, checked.reason);
            const selected = checked.managed.active, pointerPath = path.join(checked.managed.root, 'active.json');
            const activeBefore = fs.readFileSync(pointerPath), source = fs.readFileSync(options.managedSource);
            const frontend = manager.FRONTEND_PROFILES.find(profile => profile.sourceSha256 === manager.sha(manager.extractMainJS(source)));
            assert.ok(frontend, 'the explicit official sample must have an authorized translation');
            assert.equal(selected.manifest.originalSha512, manager.sha(source, 'sha512'));
            assert.equal(selected.manifest.cacheSha256, frontend.cacheSha256);
            assert.equal(selected.manifest.frontendMode, 'translated');
            const shared = path.join(options.homeDir, '.gemini', 'bin', 'agy'), sharedBytes = Buffer.from('unselected shared-slot update');
            fs.mkdirSync(path.dirname(shared), { recursive: true }); fs.writeFileSync(shared, sharedBytes);
            const second = cli.runInstallation('install', { ...options, managedSource: undefined, transportSourcePath: undefined, usePinnedTarget: false });
            assert.equal(second.ok, true, second.reason); assert.equal(second.changed, false);
            assert.deepEqual(fs.readFileSync(pointerPath), activeBefore, 'default install must not follow a different shared agy');
            assert.deepEqual(fs.readFileSync(shared), sharedBytes, 'default install leaves the shared agy untouched');
            assert.equal(clones.length, 1, 'idempotent install must avoid another full clone');
            const reverted = cli.runInstallation('revert', options); assert.equal(reverted.ok, true, reverted.reason);
            assert.equal(cli.applicationAttributes(userTarget)[''][userAttribute], userBytes, 'actual revert must preserve user metadata');
            assert.equal(clones.length, 2); assert.ok(clones.every(dir => !fs.existsSync(dir)), 'revert clone must also be physically removed');
            assert.deepEqual(cli.applicationInventory(app), baseline, 'all physical app files must restore to the local ad-hoc baseline');
            verifyMacApp(app);
            const original = fs.readFileSync(userTarget);
            const quarantine = Buffer.from('0083;temporary-fixture').toString('hex');
            cp.execFileSync('/usr/bin/xattr', ['-wx', 'com.apple.quarantine', quarantine, userTarget]);
            const transactionOptions = managedOptions;
            const transaction = manager.beginTransaction({ ...transactionOptions, files: [{ target: userTarget, after: Buffer.concat([original, Buffer.from('\n// temporary rollback fixture\n')]), mode: fs.statSync(userTarget).mode & 0o777 }],
                metadata: [{ target: userTarget, before: quarantine, after: null }] });
            manager.publishTransactionFiles(transaction); manager.publishTransactionMetadata(transaction); manager.recoverTransaction(transactionOptions);
            assert.deepEqual(fs.readFileSync(userTarget), original);
            const recoveredAttrs = cli.applicationAttributes(userTarget)['']; assert.equal(recoveredAttrs['com.apple.quarantine'], quarantine); assert.equal(recoveredAttrs[userAttribute], userBytes);
            verifyMacApp(app);
            process.stdout.write(JSON.stringify({ electron: process.versions.electron, noAsar: process.noAsar, asarOrdinaryFile: true,
                physicalJSONCParser: true, install: true, idempotent: true, revert: true, userMetadataPreserved: true, quarantineExactlyRestored: true,
                provenancePolicy: installed.osMetadata.policy, originalQuarantinedInput: true, originalResourcesPreserved: true,
                exactLocalAdHocInventoryRestored: true, clonesCleaned: clones.length }) + '\n');
        } finally { fs.mkdtempSync = originalMkdtemp; }
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

// The copied official DMG fixture can have about 19,000 quarantine entries.
// The complete bundled-Electron probe on that input took 292 seconds.
test('actual bundled Electron uses physical ASAR files for an isolated CLI install, idempotency and exact revert', { timeout: 620000 }, t => {
    const executable = process.env.ANTIGRAVITY_BUNDLED_ELECTRON;
    if (!executable || !process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE || !process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE || process.platform !== 'darwin' || process.arch !== 'arm64') {
        t.skip('set ANTIGRAVITY_BUNDLED_ELECTRON plus the explicit clean app and official agy sample paths'); return;
    }
    const result = cp.execFileSync(executable, ['-e', '(' + bundledElectronCLIProbe.toString() + ')()'], { encoding: 'utf8', timeout: 600000, maxBuffer: 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, AG_MANAGED_TEST_REPO: path.resolve(__dirname, '..'), ELECTRON_RUN_AS_NODE: '1' } });
    const proof = JSON.parse(result.trim().split('\n').at(-1));
    assert.equal(proof.asarOrdinaryFile, true); assert.equal(proof.originalQuarantinedInput, true);
    assert.equal(proof.originalResourcesPreserved, true);
    assert.equal(proof.exactLocalAdHocInventoryRestored, true); assert.equal(proof.clonesCleaned, 2);
});

test('actual bundled Electron still edits physical JSONC with BOM, comments and exact large-number text', t => {
    const executable = process.env.ANTIGRAVITY_BUNDLED_ELECTRON, sample = process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE;
    if (!executable || !sample || process.platform !== 'darwin') { t.skip('explicit bundled Electron and clean app sample required'); return; }
    const probe = `const cli=require(process.env.AG_MANAGED_TEST_REPO+'/patch_cli');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const dir=fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ag-electron-jsonc-')));try{const file=path.join(dir,'argv.json');fs.writeFileSync(file,'\\uFEFF{\\n// keep comment\\n"locale":"en","large":900719925474099312345,"other":true,\\n}\\n');cli.ensureLocaleConfigured(path.join(process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE,'Contents','Resources','app'),[dir]);const raw=fs.readFileSync(file,'utf8');const parser=require(path.join(process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE,'Contents','Resources','app','node_modules','jsonc-parser'));assert.equal(process.noAsar,true);assert.equal(raw[0],'\\uFEFF');assert.equal(parser.parse(raw.slice(1)).locale,'zh-cn');assert.equal(parser.parse(raw.slice(1)).other,true);assert.match(raw,/keep comment/);assert.match(raw,/900719925474099312345/);console.log('physical JSONC updated; BOM, comment and exact large-number text retained')}finally{fs.rmSync(dir,{recursive:true,force:true})}`;
    cp.execFileSync(executable, ['-e', probe], { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, AG_MANAGED_TEST_REPO: path.resolve(__dirname, '..'), ELECTRON_RUN_AS_NODE: '1' } });
});

test('plain Node CLI loading leaves the process ASAR setting unchanged', t => {
    if (process.versions.electron) { t.skip('plain Node host contract'); return; }
    cp.execFileSync(process.execPath, ['-e', `const assert=require('node:assert/strict');const before=process.noAsar;require(process.env.AG_MANAGED_TEST_REPO+'/patch_cli');assert.equal(process.noAsar,before)`],
        { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, AG_MANAGED_TEST_REPO: path.resolve(__dirname, '..') } });
});

function windowsFixture(t) {
    const options = fixture(t);
    options.installDir = path.join(options.directory, 'Antigravity IDE', 'resources', 'app');
    fs.mkdirSync(options.installDir, { recursive: true });
    options.binding = { ...options.binding, platform: 'win32', arch: 'x64' };
    return options;
}
const windowsOnly = { skip: process.platform !== 'win32' && 'actual Windows NTFS and Authenticode contract' };
function grantEveryoneModify(target) {
    cp.execFileSync(path.join(process.env.SystemRoot, 'System32', 'icacls.exe'), [target, '/grant', '*S-1-1-0:(M)'], { windowsHide: true, stdio: 'pipe' });
}
test('Windows fixed raw identity binds x64, rules, cache and local storage without widening supported versions', () => {
    const profile = m.MANAGED_PROFILES.find(p => p.platform === 'win32');
    assert.equal(profile.id, 'win32-x64-1.4.12'); assert.equal(profile.executableName, 'agy.exe');
    assert.equal(profile.cacheSha256, '1a5171e3e70787c4dcfbaf89fb863c62893a3ab3c2342617f78483ffcb191016');
    assert.equal(profile.transport, undefined, 'an unknown archive must not inherit raw trust');
    const binding = { platform: 'win32', arch: 'x64', ideVersion: profile.ideVersion, commit: profile.commit };
    assert.equal(m.resolveSupportedAsset({ version: profile.version, url: 'https://example.invalid/agy.exe', sha256: profile.officialSha256 }, binding).kind, 'raw');
    assert.throws(() => m.resolveSupportedAsset({ version: '1.5.1', url: 'https://example.invalid/agy.exe', sha256: profile.officialSha256 }, binding), /unsupported/);
});

test('Windows actual private DACL rejects ordinary-user grants without chmod repair', windowsOnly, async t => {
    const options = windowsFixture(t), target = path.join(options.directory, 'private-file'); fs.writeFileSync(target, 'private');
    const entries = [{ path: options.directory, kind: 'directory' }, { path: target, kind: 'file' }];
    windows.validatePaths(entries); await windows.validatePathsAsync(entries);
    const before = fs.readFileSync(target), originalAcl = windows.snapshot(target);
    grantEveryoneModify(target); const changedAcl = windows.snapshot(target);
    assert.notEqual(changedAcl, originalAcl);
    assert.throws(() => windows.validatePaths(entries), /private-access/);
    await assert.rejects(windows.validatePathsAsync(entries), /private-access/);
    assert.deepEqual(fs.readFileSync(target), before); assert.equal(windows.snapshot(target), changedAcl);
    windows.restore(target, originalAcl); windows.validatePaths(entries);
});

test('Windows actual reparse ancestors and hardlinks fail the same batch reader used by runtime', windowsOnly, async t => {
    const options = windowsFixture(t), target = path.join(options.directory, 'target'); fs.mkdirSync(target);
    const linked = path.join(options.directory, 'junction'); fs.symlinkSync(target, linked, 'junction');
    const nested = path.join(target, 'file'); fs.writeFileSync(nested, 'bytes');
    await assert.rejects(windows.validatePathsAsync([{ path: path.join(linked, 'file'), kind: 'file' }]), /linked-path/);
    assert.throws(() => windows.validatePaths([{ path: path.join(linked, 'file'), kind: 'file' }]), /linked-path/);
    const hardlink = path.join(options.directory, 'hardlink'); fs.linkSync(nested, hardlink);
    await assert.rejects(windows.validatePathsAsync([{ path: hardlink, kind: 'file' }]), /nonordinary/);
});

test('Windows journal preserves exact ACL and bytes, and complete recovery rejects unchanged bytes with foreign ACL', windowsOnly, t => {
    const options = windowsFixture(t), target = path.join(options.installDir, 'file'); fs.writeFileSync(target, 'before');
    const originalAcl = windows.snapshot(target);
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }] });
    assert.equal(transaction.journal.records[0].beforeAcl, originalAcl);
    m.writeTransactionFile(transaction, target, Buffer.from('after'));
    assert.equal(windows.snapshot(target), originalAcl); assert.equal(fs.readFileSync(target, 'utf8'), 'after');
    grantEveryoneModify(target); const foreignAcl = windows.snapshot(target);
    assert.throws(() => m.recoverTransaction(options), /external changes/);
    assert.equal(fs.readFileSync(target, 'utf8'), 'after'); assert.equal(windows.snapshot(target), foreignAcl);
    windows.restore(target, originalAcl); m.recoverTransaction(options);
    assert.equal(fs.readFileSync(target, 'utf8'), 'before'); assert.equal(windows.snapshot(target), originalAcl);
    assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
});

test('Windows preexisting broad managed root is rejected before the first transaction write', windowsOnly, t => {
    const options = windowsFixture(t); fs.mkdirSync(options.root); grantEveryoneModify(options.root);
    const acl = windows.snapshot(options.root);
    assert.throws(() => m.beginTransaction({ ...options, files: [] }), /private-access/);
    assert.equal(windows.snapshot(options.root), acl); assert.deepEqual(fs.readdirSync(options.root), []);
});

test('Windows native process query preserves identity and stop override never starts a process', windowsOnly, () => {
    const rows = windows.processes([path.basename(process.execPath)]), self = rows.find(row => row.pid === process.pid);
    assert.ok(self); assert.equal(self.path.toLowerCase(), process.execPath.toLowerCase()); assert.ok(self.created); assert.ok(Number.isInteger(self.ppid));
    let command;
    assert.equal(windows.stopProcesses('C:\\uninstalled-fixture\\Antigravity IDE.exe', process.pid, (binary, args) => { command = { binary, args }; return 'NONE'; }), 'NONE');
    assert.equal(command.binary, '<managed-native-stop>'); assert.equal(command.args[0], 'stop');
    assert.throws(() => windows.stopProcesses('C:\\uninstalled-fixture\\Antigravity IDE.exe', 0), /invalid excluded/);
});

test('Windows dead recovery guard is reclaimed only under the native process-lifetime mutex', windowsOnly, t => {
    const options = windowsFixture(t), target = path.join(options.installDir, 'file'); fs.writeFileSync(target, 'before');
    const transaction = m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('after') }] }); m.publishTransactionFiles(transaction);
    const guard = path.join(options.root, 'recovery.guard');
    cp.execFileSync(process.execPath, ['-e', "require('fs').writeFileSync(process.argv[1],String(process.pid)+'\\n')", guard], { stdio: 'pipe' });
    assert.equal(m.recoverTransaction(options).state, 'restored'); assert.equal(fs.readFileSync(target, 'utf8'), 'before'); assert.equal(fs.existsSync(guard), false);
});

test('Windows missing system compiler fails before modifying a target', windowsOnly, t => {
    const options = windowsFixture(t), target = path.join(options.directory, 'unchanged'); fs.writeFileSync(target, 'before');
    const fakeCP = { ...cp, spawnSync(binary, ...args) { return /[\\/]csc\.exe$/i.test(binary) ? { status: 1, stdout: 'compiler unavailable', stderr: '' } : cp.spawnSync(binary, ...args); } };
    const security = require('../managed_windows').createWindowsSecurity(name => name === 'node:child_process' ? fakeCP : require(name));
    assert.throws(() => security.snapshot(target), /compiler unavailable/); assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('explicit Windows official copy prepares an immutable Authenticode-bound exe and cached 826-rule frontend', windowsOnly, t => {
    const source = process.env.ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE;
    if (!source) { t.skip('set ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE to a supported official original; only temporary copies are written'); return; }
    const options = windowsFixture(t), sourcePath = path.join(options.directory, 'official-agy.exe'); fs.copyFileSync(source, sourcePath);
    const rules = require('../rules_loader').loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
    const prepared = m.prepareGeneration({ ...options, sourcePath, rules, compileHubSource: require('../hub_loader').compileHubSource });
    assert.equal(path.basename(prepared.path), 'agy.exe'); assert.equal(prepared.manifest.title.status, 'applied');
    const profile = m.MANAGED_PROFILES.find(p => p.platform === 'win32');
    assert.equal(m.sha(fs.readFileSync(sourcePath)), profile.officialSha256);
    assert.equal(prepared.manifest.cacheSha256, m.FRONTEND_PROFILES.find(p => p.sourceSha256 === profile.sourceSha256).cacheSha256);
    assert.equal(windows.signature(sourcePath).status, 'Valid'); assert.equal(windows.signature(prepared.path).status, 'HashMismatch');
    const transaction = m.beginTransaction({ ...options, files: [], generationID: prepared.generationID });
    m.activateTransaction(transaction); m.finishTransaction(transaction);
    assert.equal(m.inspectManaged(options).active.path, prepared.path);
    fs.writeFileSync(prepared.cachePath, 'foreign cache');
    assert.throws(() => m.inspectManaged(options), error => error.code === 'generation-content');
});

test('explicit Windows 1.4.12 and 1.5.0 copies update and rollback immutable generations without consulting shared slots', windowsOnly, t => {
    const oldSource = process.env.ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE, newSource = process.env.ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE_150;
    if (!oldSource || !newSource) { t.skip('explicit supported Windows 1.4.12 and 1.5.0 sample paths are required'); return; }
    const options = windowsFixture(t), rules = require('../rules_loader').loadRuleSet(path.resolve(__dirname, '..')).rules, prepared = [];
    for (const [index, source] of [oldSource, newSource].entries()) {
        const sourcePath = path.join(options.directory, `official-${index}.exe`); fs.copyFileSync(source, sourcePath);
        const imported = m.findOfficialSource({ ...options, sourcePath }), profile = m.MANAGED_PROFILES.find(p => p.id === imported.profileID);
        const next = m.prepareGeneration({ ...options, ...imported, rules: rules[profile.rulesModule], compileHubSource: require('../hub_loader').compileHubSource });
        prepared.push(next); const transaction = m.beginTransaction({ ...options, files: [], generationID: next.generationID }); m.activateTransaction(transaction); m.finishTransaction(transaction);
        assert.equal(m.inspectManaged(options).active.manifest.profileID, profile.id);
    }
    assert.notEqual(prepared[0].generationID, prepared[1].generationID); assert.equal(prepared[0].manifest.version, '1.4.12'); assert.equal(prepared[1].manifest.version, '1.5.0');
    const transaction = m.beginTransaction({ ...options, files: [], generationID: prepared[0].generationID }); m.activateTransaction(transaction); m.finishTransaction(transaction);
    assert.equal(m.inspectManaged(options).active.generationID, prepared[0].generationID); assert.equal(m.verifyGeneration({ ...options, generationID: prepared[1].generationID }).manifest.version, '1.5.0');
});

function officialArchiveCLIProbe() {
    const cli = require(process.env.AG_MANAGED_TEST_REPO + '/patch_cli');
    const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
    const manager = require(process.env.AG_MANAGED_TEST_REPO + '/managed_agy');
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ag-transport-cli-')));
    try {
        const app = path.join(directory, 'Antigravity IDE.app'); cp.execFileSync('/bin/cp', ['-cRp', process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE, app]);
        const installDir = path.join(app, 'Contents', 'Resources', 'app');
        assert.doesNotMatch(fs.readFileSync(path.join(installDir, 'out/main.js'), 'utf8'), /zh-hans-patched/);
        const options = { installDir, packageDir: process.env.AG_MANAGED_TEST_REPO, homeDir: path.join(directory, 'home'), backupRoot: path.join(directory, 'backups'),
            languagePacksPath: path.join(directory, 'missing-languagepacks.json'), localeDirs: [],
            transportSourcePath: process.env.ANTIGRAVITY_MANAGED_CURRENT_TRANSPORT_SOURCE, isProcessRunning: () => false };
        const installed = cli.runInstallation('update-managed', options); assert.equal(installed.ok, true, installed.reason);
        const checked = cli.runInstallation('check', options); assert.equal(checked.ok, true, checked.reason);
        const pointerPath = path.join(checked.managed.root, 'active.json'), activeBefore = fs.readFileSync(pointerPath), scriptBefore = fs.readFileSync(path.join(installDir, 'out/main.js'));
        const selected = checked.managed.active, source = fs.readFileSync(process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE);
        const frontend = manager.FRONTEND_PROFILES.find(profile => profile.sourceSha256 === manager.sha(manager.extractMainJS(source)));
        assert.ok(frontend, 'the expected official raw must have an authorized translation');
        assert.equal(selected.manifest.originalSha512, manager.sha(source, 'sha512'));
        assert.equal(selected.manifest.cacheSha256, frontend.cacheSha256);
        assert.equal(selected.manifest.migration.source, 'official-product-manifest');
        const second = cli.runInstallation('install', { ...options, transportSourcePath: undefined, usePinnedTarget: false });
        assert.equal(second.ok, true, second.reason); assert.equal(second.changed, false);
        const unknown = path.join(directory, 'unknown.tar.gz'); fs.writeFileSync(unknown, 'unrecognized transport');
        const rejected = cli.runInstallation('update-managed', { ...options, transportSourcePath: unknown });
        assert.equal(rejected.ok, false); assert.equal(rejected.code, 'transport-identity');
        assert.deepEqual(fs.readFileSync(pointerPath), activeBefore); assert.deepEqual(fs.readFileSync(path.join(installDir, 'out/main.js')), scriptBefore);
        require(process.env.AG_MANAGED_TEST_REPO + '/scripts/resign_macos_app').verifyMacApp(app);
        process.stdout.write(JSON.stringify({ officialArchiveUpdate: true, rawAndCacheVerified: true, idempotent: true, unsupportedPreservedActive: true }) + '\n');
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

test('explicit official archive completes the isolated production CLI update chain and preserves active on rejection', { timeout: 240000 }, t => {
    if (!process.env.ANTIGRAVITY_MANAGED_CURRENT_TRANSPORT_SOURCE || !process.env.ANTIGRAVITY_MANAGED_CURRENT_AGY_SOURCE
        || !process.env.ANTIGRAVITY_MANAGED_APP_SAMPLE || process.platform !== 'darwin' || process.arch !== 'arm64') {
        t.skip('explicit current official archive, raw and clean .app samples required'); return;
    }
    cp.execFileSync(process.env.ANTIGRAVITY_BUNDLED_ELECTRON || process.execPath, ['-e', '(' + officialArchiveCLIProbe.toString() + ')()'], {
        encoding: 'utf8', timeout: 220000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, AG_MANAGED_TEST_REPO: path.resolve(__dirname, '..'), ELECTRON_RUN_AS_NODE: '1' } });
});

test('dynamic admission fixture binds the official product before accepting Google signatures', windowsOnly, t => {
    const f = admissionFixture(t), wrong = Buffer.from(f.state.bytes); wrong[0] ^= 1; fs.writeFileSync(f.options.sourcePath, wrong);
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-product-identity');
    assert.equal(f.state.signatureCalls, 0, 'a Chrome-class Google signature cannot authorize an executable absent from the product manifest');
    assert.deepEqual(f.state.requests.map(r => r.url), [m.officialManifestURL(f.options.binding)]);
    assert.match(f.state.requests[0].script, /redirect:'error'/);
    fs.writeFileSync(f.options.sourcePath, f.state.bytes); f.state.signature.publisher = 'Other Publisher';
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'signature-invalid');
    f.state.signature.publisher = 'Google LLC'; f.state.signature.status = 'HashMismatch';
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'signature-invalid');
    assert.equal(fs.existsSync(f.options.root), false);
});

test('macOS admission binds local raw to the official archive before native publisher verification', posixOnly, t => {
    const f = macAdmissionFixture(t), wrong = Buffer.from(f.state.bytes); wrong[0] ^= 1; fs.writeFileSync(f.options.sourcePath, wrong);
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-product-identity');
    assert.equal(f.state.signatureCalls, 0, 'an unrelated Google-signed raw cannot acquire product identity');
    assert.deepEqual(f.state.requests.map(r => r.url), [m.officialManifestURL(f.options.binding), f.state.manifest.url]);
    assert.match(f.state.requests[0].script, /redirect:'error'/);
    fs.writeFileSync(f.options.sourcePath, f.state.bytes); f.state.signatureStatus = 1;
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'signature-invalid');
    assert.ok(f.state.signatureArgs.includes('-R')); assert.match(f.state.signatureArgs.join(' '), /Google LLC/);
    f.state.signatureStatus = 0; f.state.onSignature = () => fs.writeFileSync(f.options.sourcePath, wrong);
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'source-changed');
    assert.equal(fs.existsSync(f.options.root), false);
});

test('macOS official product provenance rejects wrong hosts, versions, platforms and archive digests', posixOnly, t => {
    const f = macAdmissionFixture(t), url = f.state.manifest.url;
    for (const bad of [url.replace('https:', 'http:'), url.replace('storage.googleapis.com', 'mirror.example'), url.replace('antigravity-public', 'other-bucket'),
        url.replace('darwin-arm', 'windows-x64'), url.replace('99.0.0-fixture', '1.0.0-wrong'), url + '?other=1', url + '#fragment', url.replace('https://', 'https://user@')]) {
        f.state.manifest.url = bad;
        assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-asset-url', bad);
    }
    f.state.manifest.url = url;
    for (const fields of [{ platform: 'win32' }, { arch: 'x64' }, { version: 'invalid' }, { sha512: '' }]) {
        const before = { ...f.state.manifest }; Object.assign(f.state.manifest, fields);
        assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-manifest'); f.state.manifest = before;
    }
    f.state.manifest.sha256 = m.sha(f.state.bytes);
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'transport-identity', 'raw digest cannot stand in for archive digest');
    assert.equal(f.state.signatureCalls, 0); assert.equal(fs.existsSync(f.options.root), false);
});

test('macOS admission rejects oversized raw and archive inputs before buffering them', posixOnly, t => {
    const f = macAdmissionFixture(t), archive = path.join(f.options.directory, 'oversized.tar.gz'); fs.writeFileSync(archive, f.state.archive);
    const originalLstat = fs.lstatSync;
    try {
        fs.lstatSync = (target, ...args) => {
            const stat = originalLstat(target, ...args);
            return [f.options.sourcePath, archive].includes(target) ? Object.assign(Object.create(stat), { size: 513 * 1024 * 1024 }) : stat;
        };
        assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'source-size');
        assert.throws(() => f.manager.downloadSupportedOriginal({ ...f.options, transportSourcePath: archive }), error => error.code === 'transport-size');
    } finally { fs.lstatSync = originalLstat; }
    assert.equal(f.state.requests.length, 0); assert.equal(f.state.signatureCalls, 0);
});

test('macOS bounded archive decoder rejects links, traversals, duplicate entries, extensions and corrupt gzip', posixOnly, t => {
    const f = macAdmissionFixture(t), raw = f.state.bytes;
    const bad = [macArchive(raw, h => h.write('l', 156)), macArchive(raw, h => h.write('1', 156)), macArchive(raw, h => h.write('x', 156)),
        macArchive(raw, h => { h.fill(0, 0, 100); h.write('../antigravity'); }), macArchive(raw, h => { h[0] |= 0x80; }), macArchive(raw, h => h.write('nested/', 345)),
        macArchive(raw, h => h.write('target', 157)), macArchive(raw, h => h.write('77777777777\0', 124)),
        zlib.gzipSync(Buffer.concat([zlib.gunzipSync(macArchive(raw)).subarray(0, -1024), zlib.gunzipSync(macArchive(raw))])),
        Buffer.from('invalid gzip')];
    for (const archive of bad) {
        f.state.archive = archive; f.state.manifest.sha512 = m.sha(archive, 'sha512');
        assert.throws(() => f.manager.findOfficialSource(f.options), error => ['transport-entry', 'transport-extract'].includes(error.code));
    }
    f.state.archive = macArchive(raw); f.state.archive[f.state.archive.length - 1] ^= 1;
    f.state.manifest.sha512 = m.sha(f.state.archive, 'sha512');
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'transport-extract');
    assert.equal(f.state.signatureCalls, 0); assert.equal(fs.existsSync(f.options.root), false);
});

test('macOS dynamic tuples keep unknown frontend original and remain offline selectable without trusting manifests', posixOnly, t => {
    const f = macAdmissionFixture(t), imported = f.manager.findOfficialSource(f.options);
    assert.equal(imported.sourceProfile.frontendMode, 'original'); assert.equal(imported.sourceProfile.rulesModule, null);
    assert.equal(imported.sourceProfile.runtimeSha512.includes(imported.sourceProfile.transport.sha512), false);
    assert.throws(() => f.manager.runtimeConfig({ ...f.options, admittedProfiles: [imported.sourceProfile] }), error => error.code === 'profile-unadmitted');
    assert.throws(() => f.manager.prepareGeneration({ ...f.options, ...imported, admissionToken: {}, rules: [], title: false }), error => error.code === 'source-unadmitted');
    assert.throws(() => f.manager.prepareGeneration({ ...f.options, ...imported, rules: [['"keep original"', '"中文"']], title: false }), error => error.code === 'rules-identity');
    const selected = f.manager.prepareGeneration({ ...f.options, ...imported, rules: [], title: false, compileHubSource() { throw Error('unknown frontend cannot translate'); } });
    assert.match(selected.profile.id, /^darwin-arm64-admitted-/); assert.deepEqual(fs.readFileSync(selected.cachePath), f.sourceJS);
    const trustedConfig = JSON.parse(JSON.stringify(f.manager.runtimeConfig({ ...f.options, admittedProfiles: [selected.profile] })));
    assert.equal(trustedConfig.officialManifestURL, m.officialManifestURL(f.options.binding));
    const requests = f.state.requests.length;
    assert.equal(f.manager.findOfficialSource({ ...f.options, trustedConfig }).profileID, selected.profile.id);
    assert.equal(f.state.requests.length, requests, 'trusted raw continues to work offline');
    const common = { ...f.options, trustedConfig }, tx = f.manager.beginTransaction({ ...common, files: [], generationID: selected.generationID });
    f.manager.activateTransaction(tx); f.manager.finishTransaction(tx);
    const pointer = fs.readFileSync(path.join(f.options.root, 'active.json'));
    fs.writeFileSync(selected.cachePath, 'forged cache');
    assert.throws(() => f.manager.inspectManaged(common), error => error.code === 'generation-content');
    fs.writeFileSync(selected.cachePath, f.sourceJS);
    const manifestPath = path.join(path.dirname(selected.path), 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify({ ...selected.manifest, runtimeSha512: selected.profile.transport.sha512 }));
    assert.throws(() => f.manager.inspectManaged(common), error => error.code === 'generation-mismatch');
    assert.deepEqual(fs.readFileSync(path.join(f.options.root, 'active.json')), pointer);
});

test('macOS dynamic download reuses a known exact frontend and rejects invalid source or translation candidates', posixOnly, t => {
    const source = Buffer.from('globalThis.label="Original display";'), rules = [['"Original display"', '"中文"']], cache = Buffer.from('globalThis.label="中文";');
    const f = macAdmissionFixture(t, source, [frontendRevision(source, rules, cache)]);
    const imported = f.manager.downloadSupportedOriginal(f.options); t.after(imported.cleanup);
    assert.equal(imported.sourceProfile.frontendMode, 'translated');
    assert.throws(() => f.manager.prepareGeneration({ ...f.options, ...imported, rules, title: false, compileHubSource: () => Buffer.from('wrong') }), error => error.code === 'cache-identity');
    const selected = f.manager.prepareGeneration({ ...f.options, ...imported, rules, title: false, compileHubSource: require('../hub_loader').compileHubSource });
    assert.deepEqual(fs.readFileSync(selected.cachePath), cache);
    assert.equal(fs.existsSync(path.join(f.options.root, 'active.json')), false, 'preparation cannot select active');
    for (const bytes of [zip(Buffer.from('function incomplete('), { crc: true }), zip(Buffer.from('globalThis.valid=true;'))]) {
        f.state.archive = macArchive(bytes); f.state.manifest.sha512 = m.sha(f.state.archive, 'sha512');
        assert.throws(() => f.manager.downloadSupportedOriginal(f.options), error => error instanceof SyntaxError || error.code === 'zip-crc');
    }
});

test('macOS CLI restores admitted tuples only from matching embedded code and current core backup hashes', posixOnly, t => {
    const cli = require('../patch_cli'), core = require('../patch_core');
    const f = macAdmissionFixture(t), options = { ...f.options, backupRoot: path.join(f.options.directory, 'backups'),
        binding: { ...f.options.binding, ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT } };
    const imported = f.manager.findOfficialSource(options);
    const selected = f.manager.prepareGeneration({ ...options, ...imported, rules: [], title: false });
    const config = f.manager.runtimeConfig({ ...options, admittedProfiles: [selected.profile] });
    const main = path.join(options.installDir, 'out/main.js'), extension = path.join(options.installDir, 'extensions/agy/vscode/extension.js');
    const source = core.PATCH_MARKER + '\nconst zhManagedConfig = ' + JSON.stringify(config) + ';\n';
    for (const target of [main, extension]) { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, source, { mode: 0o600 }); }
    const manifestPath = path.join(options.backupRoot, `${core.TARGET_IDE_VERSION}-${core.TARGET_COMMIT}`, 'manifest.json');
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    const manifest = { schemaVersion: 1, ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, patchVersion: core.PATCH_VERSION,
        files: Object.fromEntries([['out/main.js', main], ['extensions/agy/vscode/extension.js', extension]].map(([relative, target]) => [relative,
            { target, backup: `files/${relative}`, patchedSha256: m.sha(Buffer.from(source)) }])) };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), { mode: 0o600 });
    const inspection = { installDir: options.installDir, patched: true, partiallyPatched: false };
    const trustedConfig = cli.readInstalledManagedConfig(options, inspection);
    assert.deepEqual(trustedConfig, JSON.parse(JSON.stringify(config)));
    assert.equal(f.manager.verifyGeneration({ ...options, trustedConfig, generationID: selected.generationID }).profile.id, selected.profile.id);
    fs.appendFileSync(main, '// foreign change');
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /integrity/);
    fs.writeFileSync(main, source); fs.writeFileSync(extension, source.replace(selected.profile.id, 'forged-profile'));
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /disagree/);
    fs.writeFileSync(extension, source); fs.writeFileSync(main, source + 'const zhManagedConfig = {};\n');
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /ambiguous/);
    fs.writeFileSync(main, source);
    const originalRead = fs.readFileSync, counts = new Map(), forged = Buffer.from(source.replace(selected.profile.id, 'forged-profile'));
    try {
        fs.readFileSync = (target, ...args) => {
            if ([main, extension].includes(target) && !counts.has(target)) { counts.set(target, 1); return forged; }
            return originalRead(target, ...args);
        };
        assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /integrity/, 'a read/hash race cannot lend trusted hashes to different parsed bytes');
    } finally { fs.readFileSync = originalRead; }
    fs.writeFileSync(main, source); manifest.commit = 'foreign'; fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(() => cli.readInstalledManagedConfig(options, inspection), /binding/);
    fs.writeFileSync(main, '// unpatched main without config\n'); fs.writeFileSync(extension, source);
    assert.throws(() => cli.readInstalledManagedConfig(options, { ...inspection, patched: false }), /ambiguous/, 'extension-only embedded config must not be treated as unpatched');
});

test('unpatched IDE treats only orphaned profile-unsupported active pointer as inactive while keeping security gates', posixOnly, t => {
    const cli = require('../patch_cli'), core = require('../patch_core');
    const f = macAdmissionFixture(t);
    const appDir = path.join(f.options.directory, 'Antigravity IDE.app');
    const installDir = path.join(appDir, 'Contents', 'Resources', 'app');
    for (const relative of Object.values(core.BUNDLE_PATHS)) {
        const target = path.join(installDir, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, 'const clean = true;\n', { mode: 0o600 });
    }
    fs.writeFileSync(path.join(installDir, 'out/nls.messages.json'), '[]\n', { mode: 0o600 });
    fs.writeFileSync(path.join(installDir, 'product.json'), JSON.stringify({ ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT }), { mode: 0o600 });
    const managedOptions = {
        installDir,
        homeDir: f.options.directory,
        backupRoot: path.join(f.options.directory, 'backups'),
        platform: 'darwin',
        arch: 'arm64',
        isProcessRunning: () => false,
    };
    const binding = { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform: 'darwin', arch: 'arm64' };
    const admitOpts = { ...f.options, installDir, root: m.managedRoot({ ...managedOptions, binding }), binding };
    const imported = f.manager.findOfficialSource(admitOpts);
    const selected = f.manager.prepareGeneration({ ...admitOpts, ...imported, rules: [], title: false });
    const activePath = path.join(admitOpts.root, 'active.json');
    fs.writeFileSync(activePath, JSON.stringify({ schemaVersion: 1, generationID: selected.generationID }, null, 2) + '\n', { mode: 0o600 });

    const inspection = core.inspectInstallation({ installDir });
    assert.equal(inspection.ok, true);
    assert.equal(inspection.patched, false);
    assert.equal(inspection.partiallyPatched, false);

    // Positive: unpatched IDE with orphaned dynamic active pointer does not deadlock check or revert.
    const checked = cli.runManagedInstallation('check', managedOptions, inspection);
    assert.equal(checked.ok, true, checked.reason);
    assert.equal(checked.patched, false);
    assert.equal(checked.managed.active, null);
    assert.equal(checked.managed.orphanedActive, true);

    const reverted = cli.runManagedInstallation('revert', managedOptions, inspection);
    assert.equal(reverted.ok, true, reverted.reason);
    assert.equal(reverted.changed, false);

    // Negative 1: rollback-managed must still refuse an unadmitted/orphaned generation.
    const rollback = cli.runManagedInstallation('rollback-managed', { ...managedOptions, generationID: selected.generationID }, inspection);
    assert.equal(rollback.ok, false);
    assert.equal(rollback.code, 'profile-unsupported');

    // Negative 2: patched, partially patched, or trustedConfig-present IDE must never ignore profile-unsupported.
    const common = { ...managedOptions, backupRoot: managedOptions.backupRoot, binding };
    const config = m.runtimeConfig(common);
    assert.throws(() => cli.inspectManagedState(common, config, { ...inspection, patched: true }), error => error.code === 'profile-unsupported');
    assert.throws(() => cli.inspectManagedState(common, config, { ...inspection, partiallyPatched: true }), error => error.code === 'profile-unsupported');
    assert.throws(() => cli.inspectManagedState({ ...common, trustedConfig: config }, config, inspection), error => error.code === 'profile-unsupported');

    // Negative 3: every unfinished transaction marker must still require explicit recovery.
    for (const marker of ['transaction.fence.json', 'transaction.journal.json', 'transaction.lock']) {
        const markerPath = path.join(admitOpts.root, marker);
        fs.writeFileSync(markerPath, JSON.stringify({ schemaVersion: 1, id: 'a'.repeat(32), pid: process.pid }) + '\n', { mode: 0o600 });
        const blocked = cli.runManagedInstallation('check', managedOptions, inspection);
        assert.equal(blocked.ok, false, `${marker} must block check`);
        assert.equal(blocked.code, 'recovery-required');
        fs.unlinkSync(markerPath);
    }

    // Positive 2: orphaned active.json survives transaction rollback (active.before) and is atomically replaced on commit.
    const orphanedBytes = fs.readFileSync(activePath);
    const nextFixture = macAdmissionFixture(t, Buffer.from('globalThis.frontendMessage = "Reinstalled 1530";'));
    const nextAdmitOpts = { ...nextFixture.options, installDir, root: admitOpts.root, binding, isProcessRunning: () => false };
    const nextImported = nextFixture.manager.findOfficialSource(nextAdmitOpts);
    const nextSelected = nextFixture.manager.prepareGeneration({ ...nextAdmitOpts, ...nextImported, rules: [], title: false });
    const nextTxOpts = { ...nextAdmitOpts, admittedProfiles: [nextSelected.profile] };
    nextFixture.manager.beginTransaction({ ...nextTxOpts, files: [], generationID: nextSelected.generationID });
    const recovered = nextFixture.manager.recoverTransaction(nextTxOpts);
    assert.equal(recovered.ok, true);
    assert.equal(recovered.state, 'restored');
    assert.deepEqual(fs.readFileSync(activePath), orphanedBytes);
    const commitTx = nextFixture.manager.beginTransaction({ ...nextTxOpts, files: [], generationID: nextSelected.generationID });
    nextFixture.manager.activateTransaction(commitTx);
    nextFixture.manager.finishTransaction(commitTx);
    assert.equal(JSON.parse(fs.readFileSync(activePath, 'utf8')).generationID, nextSelected.generationID);

    // Negative 4: malformed active.json must still be rejected.
    fs.writeFileSync(activePath, JSON.stringify({ schemaVersion: 99, generationID: selected.generationID }) + '\n', { mode: 0o600 });
    const blockedByInvalid = cli.runManagedInstallation('check', managedOptions, inspection);
    assert.equal(blockedByInvalid.ok, false);
    assert.equal(blockedByInvalid.code, 'active-invalid');
});

test('recovery skips untouched targets already at before state so read-only first-write failures still close cleanly', posixOnly, t => {
    const options = fixture(t), protectedDir = path.join(options.installDir, 'locked');
    const target = path.join(protectedDir, 'unchanged.bin');
    fs.mkdirSync(protectedDir, { recursive: true });
    fs.writeFileSync(target, 'original-bytes', { mode: 0o644 });
    m.beginTransaction({ ...options, files: [{ target, after: Buffer.from('updated-bytes'), mode: 0o644 }] });
    fs.chmodSync(protectedDir, 0o555);
    try {
        const recovered = m.recoverTransaction(options);
        assert.equal(recovered.ok, true);
        assert.equal(recovered.state, 'restored');
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.lock')), false);
        assert.equal(fs.readFileSync(target, 'utf8'), 'original-bytes');
    } finally {
        fs.chmodSync(protectedDir, 0o755);
    }
});

test('source-pinned target catalog locks 2.10.0 to official 1.6.5 versioned URLs and digests on both platforms', () => {
    const core = require('../patch_core');
    for (const [platform, arch, suffix] of [
        ['darwin', 'arm64', '/darwin-arm/cli_mac_arm64.tar.gz'],
        ['win32', 'x64', '/windows-x64/cli_windows_x64.exe'],
    ]) {
        const pin = m.pinnedTargetFor({ ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform, arch });
        assert.ok(pin, `missing pinned target for ${platform}-${arch}`);
        assert.equal(pin.version, '1.6.5');
        assert.equal(pin.url, 'https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.5-6320729260687360' + suffix);
        assert.match(pin.sha256, /^[a-f0-9]{64}$/);
        assert.match(pin.sha512, /^[a-f0-9]{128}$/);
        assert.match(pin.rawSha256, /^[a-f0-9]{64}$/);
        assert.match(pin.rawSha512, /^[a-f0-9]{128}$/);
        assert.equal(pin.sourceSha256, m.FRONTEND_PROFILES.find(p => p.rulesModule === 'agy_hub_web_165').sourceSha256);
        if (platform === 'darwin') {
            assert.ok(pin.maxArchiveBytes < pin.maxRawBytes);
            assert.notEqual(pin.sha512, pin.rawSha512);
            assert.notEqual(pin.sha256, pin.rawSha256);
        } else {
            assert.equal(pin.sha512, pin.rawSha512);
            assert.equal(pin.sha256, pin.rawSha256);
        }
    }
    assert.equal(m.pinnedTargetFor({ ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd', platform: 'darwin', arch: 'arm64' }), null);
});

test('admitPinnedTarget bypasses stale shared slot via verified pinned download, reuses verified local copy offline, and fails closed on tampering', posixOnly, t => {
    const sourceJS = Buffer.from('globalThis.pinnedMessage = "Pinned official 1530 display value";');
    const rules = [['"Pinned official 1530 display value"', '"固定版本 1530 显示文本"']];
    const cache = Buffer.from('globalThis.pinnedMessage = "固定版本 1530 显示文本";');
    const frontends = [frontendRevision(sourceJS, rules, cache)];
    const pins = [];
    const f = macAdmissionFixture(t, sourceJS, frontends, pins);
    const pin = {
        ideVersion: f.options.binding.ideVersion, commit: f.options.binding.commit,
        platform: 'darwin', arch: 'arm64', version: '99.0.0',
        url: f.state.manifest.url,
        sha256: m.sha(f.state.archive), sha512: m.sha(f.state.archive, 'sha512'),
        rawSha256: m.sha(f.state.bytes), rawSha512: m.sha(f.state.bytes, 'sha512'),
        maxArchiveBytes: f.state.archive.length, maxRawBytes: f.state.bytes.length,
        sourceSha256: m.sha(sourceJS),
    };
    pins.push(pin);

    // Put a stale unrelated binary in the shared slot (~/.gemini/bin/agy)
    const staleShared = path.join(f.options.directory, 'stale-shared-agy');
    fs.writeFileSync(staleShared, 'stale-old-1.5.0-binary', { mode: 0o700 });
    const opts = { ...f.options, sharedPath: staleShared };

    // 1. Stale shared slot is bypassed: downloads exact pinned URL, verifies archive + raw + signature
    const imported = f.manager.admitPinnedTarget(opts);
    try {
        assert.equal(imported.migration.source, 'pinned-official-download');
        assert.deepEqual(f.state.requests.map(r => r.url), [pin.url], 'must download pinned versioned URL directly without consulting mutable manifest');
        const prepared = f.manager.prepareGeneration({ ...opts, ...imported, rules, title: false, compileHubSource: require('../hub_loader').compileHubSource });
        assert.equal(prepared.manifest.version, '99.0.0');
        assert.equal(prepared.manifest.cacheSha256, m.sha(cache));
        assert.equal(fs.readFileSync(staleShared, 'utf8'), 'stale-old-1.5.0-binary', 'shared slot must never be modified');

        // 2. Subsequent admitPinnedTarget reuses verified generations/*/original.bin offline with 0 network requests
        const beforeReqs = f.state.requests.length;
        const reused = f.manager.admitPinnedTarget(opts);
        assert.equal(reused.migration.source, 'pinned-local-reuse');
        assert.equal(f.state.requests.length, beforeReqs, 'verified local original.bin must be reused offline');

        // 3. Negative: invalid signature, symlink swap (linked-path), or byte swap (source-changed) on a digest-matching local copy must fail closed with 0 network requests
        const beforeNegReqs = f.state.requests.length;
        f.state.signatureStatus = 1;
        assert.throws(() => f.manager.admitPinnedTarget(opts), error => error.code === 'signature-invalid');
        f.state.signatureStatus = 0;
        assert.equal(f.state.requests.length, beforeNegReqs);

        const localCopy = path.join(f.options.directory, 'toctou-shared-agy');
        const symlinkTarget = path.join(f.options.directory, 'symlink-decoy');
        fs.writeFileSync(symlinkTarget, f.state.bytes, { mode: 0o700 });
        fs.writeFileSync(localCopy, f.state.bytes, { mode: 0o700 });
        f.state.onSignature = () => { fs.unlinkSync(localCopy); fs.symlinkSync(symlinkTarget, localCopy); };
        assert.throws(() => f.manager.admitPinnedTarget({ ...opts, sharedPath: localCopy }), error => error.code === 'linked-path');
        f.state.onSignature = null;
        assert.equal(f.state.requests.length, beforeNegReqs);

        fs.unlinkSync(localCopy);
        fs.writeFileSync(localCopy, f.state.bytes, { mode: 0o700 });
        f.state.onSignature = () => { fs.appendFileSync(localCopy, 'mutated'); };
        assert.throws(() => f.manager.admitPinnedTarget({ ...opts, sharedPath: localCopy }), error => error.code === 'source-changed');
        f.state.onSignature = null;
        assert.equal(f.state.requests.length, beforeNegReqs);
    } finally {
        imported.cleanup?.();
    }

    // 4. Negative: tampered archive download fails closed on digest check
    const cleanRoot = path.join(f.options.directory, 'clean-root');
    const savedArchive = f.state.archive;
    f.state.archive = macArchive(Buffer.concat([f.state.bytes, Buffer.from('x')]));
    assert.throws(() => f.manager.admitPinnedTarget({ ...opts, root: cleanRoot }), error => error.code === 'transport-identity');
    f.state.archive = savedArchive;

    // 5. Negative: wrong pin URL host fails closed before network fetch
    const beforeBadHostReqs = f.state.requests.length;
    pins[0] = { ...pin, url: 'https://mirror.example/antigravity-cli/99.0.0/darwin-arm/cli_mac_arm64.tar.gz' };
    assert.throws(() => f.manager.admitPinnedTarget({ ...opts, root: cleanRoot }), error => error.code === 'official-asset-url');
    assert.equal(f.state.requests.length, beforeBadHostReqs);
    pins[0] = pin;

    // 6. Explicit --managed-source matching pinned raw or pinned tar.gz archive admits offline with 0 network requests
    const offlineRoot = path.join(f.options.directory, 'offline-source-root');
    const archivePath = path.join(f.options.directory, 'pinned-official.tar.gz');
    fs.writeFileSync(archivePath, f.state.archive, { mode: 0o600 });
    const reqsBeforeOffline = f.state.requests.length;
    const rawImported = f.manager.findOfficialSource({ ...opts, root: offlineRoot, sourcePath: f.options.sourcePath });
    assert.equal(rawImported.migration.source, 'pinned-local-reuse');
    assert.equal(f.state.requests.length, reqsBeforeOffline);
    const archiveImported = f.manager.findOfficialSource({ ...opts, root: offlineRoot, sourcePath: archivePath });
    try {
        assert.equal(archiveImported.sourceProfile.officialSha512, pin.rawSha512);
        assert.equal(f.state.requests.length, reqsBeforeOffline);
    } finally {
        archiveImported.cleanup?.();
    }
});

test('pinned local reuse preserves the CLI result and only cleans up downloaded inputs', posixOnly, t => {
    const cli = require('../patch_cli');
    const opts = { ...fixture(t), platform: 'darwin', arch: 'arm64' };
    opts.backupRoot = path.join(opts.directory, 'backups');
    for (const file of ['out/main.js', 'extensions/agy/vscode/extension.js']) {
        const target = path.join(opts.installDir, file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, '// clean fixture');
    }
    const inspection = { ...upgradedIDE, installDir: opts.installDir, patched: false };
    const local = { sourceProfile: { frontendMode: 'original' } };
    const cleanup = t.mock.fn();
    const admit = t.mock.method(m, 'admitPinnedTarget', () => local);
    t.mock.method(m, 'prepareGeneration', () => { throw Error('generation rejected'); });
    const install = () => cli.runManagedInstallation('install', opts, inspection);
    assert.equal(install().reason, 'generation rejected');
    assert.equal(cleanup.mock.callCount(), 0);
    admit.mock.mockImplementation(() => ({ ...local, cleanup }));
    assert.equal(install().reason, 'generation rejected');
    assert.equal(cleanup.mock.callCount(), 1);
});

test('resolvePinnedInstallPolicy converges only default install to pinned target while preserving explicit modes and legacy releases', () => {
    const cli = require('../patch_cli'), core = require('../patch_core');
    const binding = { ideVersion: core.TARGET_IDE_VERSION, commit: core.TARGET_COMMIT, platform: 'darwin', arch: 'arm64' };
    const pin = m.pinnedTargetFor(binding);
    const config = { binding };
    const matchingActive = { manifest: { originalSha512: pin.rawSha512, sourceSha256: pin.sourceSha256 } };
    const olderActive = { manifest: { originalSha512: '0'.repeat(128), sourceSha256: '1'.repeat(64) } };

    assert.equal(cli.resolvePinnedInstallPolicy('install', {}, config, { active: null }).needsPinnedSwitch, true);
    assert.equal(cli.resolvePinnedInstallPolicy('install', {}, config, { active: olderActive }).needsPinnedSwitch, true);
    assert.equal(cli.resolvePinnedInstallPolicy('install', {}, config, { active: matchingActive }).needsPinnedSwitch, false);
    assert.equal(cli.resolvePinnedInstallPolicy('install', {}, config, { active: matchingActive }).activeMatchesPinned, true);
    assert.equal(cli.resolvePinnedInstallPolicy('install', { managedSource: '/tmp/custom' }, config, { active: olderActive }).needsPinnedSwitch, false);
    assert.equal(cli.resolvePinnedInstallPolicy('install', { usePinnedTarget: false }, config, { active: olderActive }).needsPinnedSwitch, false);
    for (const cmd of ['update-managed', 'rollback-managed', 'revert', 'check']) {
        assert.equal(cli.resolvePinnedInstallPolicy(cmd, {}, config, { active: olderActive }).needsPinnedSwitch, false);
    }
    const legacyConfig = { binding: { ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd', platform: 'darwin', arch: 'arm64' } };
    assert.equal(cli.resolvePinnedInstallPolicy('install', {}, legacyConfig, { active: null }).needsPinnedSwitch, false);
});

test('Windows admitPinnedTarget downloads verified pinned exe, reuses verified local copy offline, and fails closed on signature or digest drift', windowsOnly, t => {
    const sourceJS = Buffer.from('globalThis.winPinned = "Pinned Windows 1530 value";');
    const rules = [['"Pinned Windows 1530 value"', '"固定 Windows 1530 文案"']];
    const cache = Buffer.from('globalThis.winPinned = "固定 Windows 1530 文案";');
    const frontends = [frontendRevision(sourceJS, rules, cache)];
    const pins = [];
    const f = admissionFixture(t, sourceJS, frontends, undefined, pins);
    const pin = {
        ideVersion: f.options.binding.ideVersion, commit: f.options.binding.commit,
        platform: 'win32', arch: 'x64', version: '99.0.0',
        url: f.state.manifest.url,
        sha256: m.sha(f.state.bytes), sha512: m.sha(f.state.bytes, 'sha512'),
        rawSha256: m.sha(f.state.bytes), rawSha512: m.sha(f.state.bytes, 'sha512'),
        maxRawBytes: f.state.bytes.length, sourceSha256: m.sha(sourceJS),
    };
    pins.push(pin);
    const staleShared = path.join(f.options.directory, 'stale-shared.exe');
    fs.writeFileSync(staleShared, 'stale-old-exe');
    const opts = { ...f.options, sharedPath: staleShared };
    const imported = f.manager.admitPinnedTarget(opts);
    try {
        assert.equal(imported.migration.source, 'pinned-official-download');
        assert.deepEqual(f.state.requests.map(r => r.url), [pin.url]);
        f.manager.prepareGeneration({ ...opts, ...imported, rules, title: false, compileHubSource: require('../hub_loader').compileHubSource });
        const beforeReuse = f.state.requests.length;
        const reused = f.manager.admitPinnedTarget(opts);
        assert.equal(reused.migration.source, 'pinned-local-reuse');
        assert.equal(f.state.requests.length, beforeReuse);
        f.state.signatureFor = () => { throw Object.assign(new Error('native verifier unavailable'), { code: 'windows-security-failed' }); };
        assert.throws(() => f.manager.admitPinnedTarget(opts), error => error.code === 'windows-security-failed');
        assert.equal(f.state.requests.length, beforeReuse);
    } finally {
        imported.cleanup?.();
    }
});

test('dynamic admission fixture rejects mirror URLs, wrong storage products, wrong platform and contradictory digests', windowsOnly, t => {
    const f = admissionFixture(t), url = f.state.manifest.url;
    for (const bad of [url.replace('https:', 'http:'), url.replace('storage.googleapis.com', 'mirror.example'), url.replace('antigravity-public', 'other-bucket'),
        url.replace('windows-x64', 'darwin-arm64'), url.replace('99.0.0-fixture', '1.0.0-wrong'), url + '?other=1', url + '#fragment']) {
        f.state.manifest.url = bad; assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-asset-url');
    }
    f.state.manifest.url = url; f.state.manifest.platform = 'darwin';
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-manifest');
    delete f.state.manifest.platform; f.state.manifest.sha256 = '0'.repeat(64);
    assert.throws(() => f.manager.findOfficialSource(f.options), error => error.code === 'official-product-identity');
    assert.equal(f.state.signatureCalls, 0);
});

test('dynamic admission fixture rejects forged tokens and profiles and retains unknown frontend as original bytes', windowsOnly, t => {
    const f = admissionFixture(t);
    Object.assign(f.state.manifest, { sourceSha256: m.MANAGED_PROFILES[1].sourceSha256, rulesModule: 'agy_hub_web', frontendMode: 'translated', verified: true });
    const imported = f.manager.findOfficialSource(f.options);
    assert.equal(imported.sourceProfile.frontendMode, 'original'); assert.equal(imported.sourceProfile.rulesModule, null);
    assert.throws(() => f.manager.runtimeConfig({ ...f.options, admittedProfiles: [imported.sourceProfile] }), error => error.code === 'profile-unadmitted');
    assert.throws(() => f.manager.prepareGeneration({ ...f.options, admissionToken: {}, verified: true, sourceProfile: imported.sourceProfile, rules: [], title: false }), error => error.code === 'source-unadmitted');
    assert.throws(() => f.manager.prepareGeneration({ ...f.options, ...imported, rules: [{ arbitrary: true }], title: false }), error => error.code === 'rules-identity');
    const selected = f.manager.prepareGeneration({ ...f.options, ...imported, rules: [], title: false, compileHubSource() { throw Error('unknown source must never invoke translation'); } });
    assert.equal(selected.manifest.frontendMode, 'original'); assert.equal(selected.profile.rulesSha256, null);
    assert.equal(selected.profile.cacheSha256, selected.profile.sourceSha256); assert.deepEqual(fs.readFileSync(selected.cachePath), f.sourceJS);
    const config = f.manager.runtimeConfig({ ...f.options, admittedProfiles: [selected.profile] });
    assert.ok(config.profiles.includes(selected.profile)); assert.equal(config.officialManifestURL, m.officialManifestURL(f.options.binding));
    assert.throws(() => f.manager.runtimeConfig({ ...f.options, admittedProfiles: [JSON.parse(JSON.stringify(selected.profile))] }), error => error.code === 'profile-unadmitted');
    const trustedConfig = JSON.parse(JSON.stringify(config));
    const offline = f.manager.findOfficialSource({ ...f.options, trustedConfig }); assert.equal(offline.profileID, selected.profile.id);
    assert.equal(f.state.requests.length, 1, 'an installed trusted tuple permits offline reimport');
    assert.throws(() => f.manager.runtimeConfig({ ...f.options, trustedConfig: { ...trustedConfig, root: trustedConfig.root + '-other' } }), error => error.code === 'trusted-config-binding');
    const forgedConfig = JSON.parse(JSON.stringify(config)), forged = forgedConfig.profiles.at(-1);
    forged.frontendMode = 'translated'; forged.rulesModule = 'agy_hub_web'; forged.rulesSha256 = m.MANAGED_PROFILES[1].rulesSha256; forged.cacheSha256 = m.MANAGED_PROFILES[1].cacheSha256;
    const { id, ...identity } = forged; forged.id = 'win32-x64-admitted-' + m.sha(Buffer.from(JSON.stringify(identity, null, 2) + '\n'));
    assert.throws(() => f.manager.runtimeConfig({ ...f.options, trustedConfig: forgedConfig }), error => error.code === 'frontend-identity');
});

test('dynamic admission fixture rejects corrupt or non-JavaScript ZIP content and preserves the active generation', windowsOnly, t => {
    const f = admissionFixture(t), imported = f.manager.findOfficialSource(f.options), selected = f.manager.prepareGeneration({ ...f.options, ...imported, rules: [], title: false });
    const common = { ...f.options, admittedProfiles: [selected.profile] }, transaction = f.manager.beginTransaction({ ...common, files: [], generationID: selected.generationID });
    f.manager.activateTransaction(transaction); f.manager.finishTransaction(transaction); const pointer = fs.readFileSync(path.join(f.options.root, 'active.json'));
    const badSource = Buffer.from('function incomplete('), badJS = zip(badSource, { crc: true }), badCRC = zip(Buffer.from('globalThis.valid=true;'));
    for (const bytes of [badJS, badCRC]) {
        f.state.bytes = bytes; f.state.manifest.sha512 = m.sha(bytes, 'sha512'); fs.writeFileSync(f.options.sourcePath, bytes);
        assert.throws(() => f.manager.findOfficialSource(f.options), error => error instanceof SyntaxError || error.code === 'zip-crc');
        assert.deepEqual(fs.readFileSync(path.join(f.options.root, 'active.json')), pointer);
    }
});

test('dynamic admission fixture download uses the same provenance gate and old trusted tuples remain selectable', windowsOnly, t => {
    const f = admissionFixture(t), imported = f.manager.downloadSupportedOriginal(f.options); t.after(imported.cleanup);
    const first = f.manager.prepareGeneration({ ...f.options, ...imported, rules: [], title: false }), firstConfig = f.manager.runtimeConfig({ ...f.options, admittedProfiles: [first.profile] });
    f.state.bytes = zip(Buffer.from('globalThis.secondFixture=true;'), { crc: true }); f.state.manifest.version = '99.0.1';
    f.state.manifest.url = f.state.manifest.url.replace(/99\.0\.0/g, '99.0.1'); f.state.manifest.sha512 = m.sha(f.state.bytes, 'sha512'); fs.writeFileSync(f.options.sourcePath, f.state.bytes);
    const nextImport = f.manager.findOfficialSource({ ...f.options, trustedConfig: firstConfig });
    const second = f.manager.prepareGeneration({ ...f.options, ...nextImport, trustedConfig: firstConfig, rules: [], title: false });
    const trustedConfig = JSON.parse(JSON.stringify(f.manager.runtimeConfig({ ...f.options, trustedConfig: firstConfig, admittedProfiles: [second.profile] })));
    for (const selected of [first, second, first]) {
        const transaction = f.manager.beginTransaction({ ...f.options, trustedConfig, files: [], generationID: selected.generationID });
        f.manager.activateTransaction(transaction); f.manager.finishTransaction(transaction);
        assert.equal(f.manager.inspectManaged({ ...f.options, trustedConfig }).active.generationID, selected.generationID);
    }
});

test('historical dynamic frontend tuples refresh offline without changing their admitted backend or old generations', windowsOnly, t => {
    const source = Buffer.from('globalThis.frontendMessage = "Original display value";');
    const oldRules = [['"Original display value"', '"Historical display value"']], rules = [['"Original display value"', '"Current display value"']];
    const oldCache = Buffer.from('globalThis.frontendMessage = "Historical display value";'), cache = Buffer.from('globalThis.frontendMessage = "Current display value";');
    const frontends = [frontendRevision(source, oldRules, oldCache)], f = admissionFixture(t, source, frontends), manager = f.manager;
    f.state.bytes = Buffer.concat([Buffer.from(require('../title_prompt_patch').CONVERSATION_TITLE_PROMPT_PLAIN), f.state.bytes]);
    f.state.manifest.sha512 = m.sha(f.state.bytes, 'sha512'); fs.writeFileSync(f.options.sourcePath, f.state.bytes);
    f.state.signatureFor = target => ({ ...f.state.signature, status: fs.readFileSync(target).equals(f.state.bytes) ? 'Valid' : 'HashMismatch' });
    const imported = manager.findOfficialSource(f.options), compileHubSource = require('../hub_loader').compileHubSource;
    const old = manager.prepareGeneration({ ...f.options, ...imported, rules: oldRules, compileHubSource });
    assert.equal(old.manifest.title.status, 'applied');
    const trustedConfig = JSON.parse(JSON.stringify(manager.runtimeConfig({ ...f.options, admittedProfiles: [old.profile] })));
    const before = ['original.bin', 'agy.exe', 'main.js', 'manifest.json'].map(name => fs.readFileSync(path.join(path.dirname(old.path), name)));
    frontends.unshift(frontendRevision(source, rules, cache));
    assert.equal(manager.verifyGeneration({ ...f.options, trustedConfig, generationID: old.generationID }).profile.id, old.profile.id);
    const options = { ...f.options, sourcePath: path.join(path.dirname(old.path), 'original.bin'), trustedConfig, reuseRuntimeGenerationID: old.generationID };
    const nextImport = manager.findOfficialSource({ ...options, sourceProfile: { ...old.profile, rulesModule: 'arbitrary-caller-map' } });
    assert.notEqual(nextImport.profileID, old.profile.id); assert.equal(nextImport.sourceProfile.rulesSha256, frontends[0].rulesSha256);
    assert.throws(() => manager.runtimeConfig({ ...options, admittedProfiles: [nextImport.sourceProfile] }), error => error.code === 'profile-unadmitted');
    assert.throws(() => manager.prepareGeneration({ ...options, ...nextImport, rules: oldRules, compileHubSource }), error => error.code === 'rules-identity');
    assert.throws(() => manager.prepareGeneration({ ...options, ...nextImport, rules, compileHubSource: () => oldCache }), error => error.code === 'cache-identity');
    const next = manager.prepareGeneration({ ...options, ...nextImport, rules, compileHubSource });
    assert.deepEqual(fs.readFileSync(next.cachePath), cache); assert.notEqual(next.generationID, old.generationID);
    assert.equal(next.manifest.version, old.manifest.version); assert.equal(next.manifest.originalSha512, old.manifest.originalSha512);
    assert.equal(next.manifest.runtimeSha512, old.manifest.runtimeSha512); assert.deepEqual(next.profile.runtimeSha512, old.profile.runtimeSha512);
    assert.deepEqual(next.manifest.title, old.manifest.title);
    assert.deepEqual(fs.readFileSync(next.path), before[1]); assert.deepEqual(fs.readFileSync(path.join(path.dirname(next.path), 'original.bin')), before[0]);
    assert.equal(f.state.requests.length, 1, 'the trusted original must not require a current upstream manifest');
    const combined = JSON.parse(JSON.stringify(manager.runtimeConfig({ ...options, admittedProfiles: [next.profile] })));
    for (const selected of [old, next, old]) {
        const transaction = manager.beginTransaction({ ...f.options, trustedConfig: combined, files: [], generationID: selected.generationID });
        manager.activateTransaction(transaction); manager.finishTransaction(transaction);
        assert.equal(manager.inspectManaged({ ...f.options, trustedConfig: combined }).active.generationID, selected.generationID);
    }
    assert.deepEqual(['original.bin', 'agy.exe', 'main.js', 'manifest.json'].map(name => fs.readFileSync(path.join(path.dirname(old.path), name))), before);
    for (const changes of [{ sourceSha256: 'f'.repeat(64) }, { rulesModule: 'agy_hub_web_macos150' },
        { rulesSha256: frontends[0].rulesSha256 }, { cacheSha256: frontends[0].cacheSha256 }]) {
        const forgedConfig = JSON.parse(JSON.stringify(trustedConfig)), forged = forgedConfig.profiles.at(-1);
        Object.assign(forged, changes); const { id, ...identity } = forged;
        forged.id = 'win32-x64-admitted-' + m.sha(Buffer.from(JSON.stringify(identity, null, 2) + '\n'));
        assert.throws(() => manager.runtimeConfig({ ...f.options, trustedConfig: forgedConfig }), error => error.code === 'frontend-identity');
    }
});

for (const title of [false, true]) test(`frontend-only runtime reuse preserves ${title ? 'applied' : 'not_applied'} bytes and title metadata`, windowsOnly, t => {
    const source = Buffer.from('globalThis.frontendMessage = "Original display value";'), rules = [['"Original display value"', '"Current display value"']];
    const cache = Buffer.from('globalThis.frontendMessage = "Current display value";'), frontends = [], f = admissionFixture(t, source, frontends), manager = f.manager;
    f.state.bytes = Buffer.concat([Buffer.from(require('../title_prompt_patch').CONVERSATION_TITLE_PROMPT_PLAIN), f.state.bytes]);
    f.state.manifest.sha512 = m.sha(f.state.bytes, 'sha512'); fs.writeFileSync(f.options.sourcePath, f.state.bytes);
    f.state.signatureFor = target => ({ ...f.state.signature, status: fs.readFileSync(target).equals(f.state.bytes) ? 'Valid' : 'HashMismatch' });
    const old = manager.prepareGeneration({ ...f.options, ...manager.findOfficialSource(f.options), rules: [], title });
    assert.equal(old.manifest.title.status, title ? 'applied' : 'not_applied');
    const before = ['original.bin', 'agy.exe', 'main.js', 'manifest.json'].map(name => fs.readFileSync(path.join(path.dirname(old.path), name)));
    const trustedConfig = JSON.parse(JSON.stringify(manager.runtimeConfig({ ...f.options, admittedProfiles: [old.profile] })));
    frontends.push(frontendRevision(source, rules, cache));
    const options = { ...f.options, trustedConfig, rules, compileHubSource: require('../hub_loader').compileHubSource };
    const next = manager.prepareGeneration({ ...options, title: !title, reuseRuntimeGenerationID: old.generationID });
    assert.notEqual(next.generationID, old.generationID); assert.deepEqual(fs.readFileSync(next.path), before[1]);
    assert.equal(next.manifest.runtimeSha512, old.manifest.runtimeSha512); assert.deepEqual(next.manifest.title, old.manifest.title);
    assert.deepEqual(fs.readFileSync(next.cachePath), cache);
    assert.deepEqual(['original.bin', 'agy.exe', 'main.js', 'manifest.json'].map(name => fs.readFileSync(path.join(path.dirname(old.path), name))), before);
    const manifestPath = path.join(path.dirname(next.path), 'manifest.json'), manifestBefore = fs.readFileSync(manifestPath), conflict = JSON.parse(manifestBefore);
    conflict.title.reason = 'another historical optional title outcome'; const conflictBytes = Buffer.from(JSON.stringify(conflict));
    fs.writeFileSync(manifestPath, conflictBytes);
    assert.throws(() => manager.prepareGeneration({ ...options, reuseRuntimeGenerationID: old.generationID }), error => error.code === 'runtime-reuse-identity');
    assert.deepEqual(fs.readFileSync(manifestPath), conflictBytes); fs.writeFileSync(manifestPath, manifestBefore);
    assert.throws(() => manager.prepareGeneration({ ...options, reuseRuntimeGenerationID: '../outside' }), error => error.code === 'generation-id');
    fs.writeFileSync(old.path, 'foreign runtime');
    assert.throws(() => manager.prepareGeneration({ ...options, reuseRuntimeGenerationID: old.generationID }), error => error.code === 'generation-content');
    fs.writeFileSync(old.path, before[1]);
    if (title) {
        const narrow = manager.prepareGeneration({ ...options, title: false });
        const narrowConfig = manager.runtimeConfig({ ...options, admittedProfiles: [narrow.profile] });
        assert.throws(() => manager.prepareGeneration({ ...options, trustedConfig: narrowConfig, reuseRuntimeGenerationID: old.generationID }), error => error.code === 'runtime-reuse-identity');
    } else {
        const other = admissionFixture(t), otherOptions = { ...f.options, sourcePath: other.options.sourcePath, trustedConfig };
        const imported = other.manager.findOfficialSource(otherOptions);
        assert.throws(() => other.manager.prepareGeneration({ ...otherOptions, ...imported, rules: [], title: false, reuseRuntimeGenerationID: old.generationID }), error => error.code === 'runtime-reuse-identity');
    }
});

test('a formerly unknown trusted frontend can gain a source-authorized translation while its original tuple remains valid', windowsOnly, t => {
    const source = Buffer.from('globalThis.frontendMessage = "Original display value";'), frontends = [], f = admissionFixture(t, source, frontends), manager = f.manager;
    const imported = manager.findOfficialSource(f.options), old = manager.prepareGeneration({ ...f.options, ...imported, rules: [], title: false });
    const trustedConfig = JSON.parse(JSON.stringify(manager.runtimeConfig({ ...f.options, admittedProfiles: [old.profile] })));
    const rules = [['"Original display value"', '"Current display value"']], cache = Buffer.from('globalThis.frontendMessage = "Current display value";');
    frontends.unshift(frontendRevision(source, rules, cache));
    assert.equal(manager.verifyGeneration({ ...f.options, trustedConfig, generationID: old.generationID }).manifest.frontendMode, 'original');
    const nextImport = manager.findOfficialSource({ ...f.options, trustedConfig });
    assert.equal(nextImport.sourceProfile.frontendMode, 'translated'); assert.equal(nextImport.sourceProfile.rulesModule, 'agy_hub_web_165');
    assert.notEqual(nextImport.profileID, old.profile.id);
    const next = manager.prepareGeneration({ ...f.options, ...nextImport, trustedConfig, rules, title: false, compileHubSource: require('../hub_loader').compileHubSource });
    const combined = manager.runtimeConfig({ ...f.options, trustedConfig, admittedProfiles: [next.profile] });
    assert.equal(manager.verifyGeneration({ ...f.options, trustedConfig: combined, generationID: old.generationID }).manifest.frontendMode, 'original');
    assert.equal(manager.verifyGeneration({ ...f.options, trustedConfig: combined, generationID: next.generationID }).manifest.frontendMode, 'translated');
    assert.deepEqual(fs.readFileSync(old.cachePath), source); assert.deepEqual(fs.readFileSync(next.cachePath), cache); assert.equal(f.state.requests.length, 1);
});

test('synthetic macOS catalog selects the current frontend for fixed raw pins and retains the old catalog identity', windowsOnly, t => {
    const source = Buffer.from('globalThis.frontendMessage = "Original display value";'), frontends = [], profiles = [];
    const f = admissionFixture(t, source, frontends, profiles), rules = [['"Original display value"', '"Current display value"']];
    const oldMap = frontendRevision(source, [['"Original display value"', '"Historical display value"']], Buffer.from('globalThis.frontendMessage = "Historical display value";'));
    const currentMap = frontendRevision(source, rules, Buffer.from('globalThis.frontendMessage = "Current display value";'));
    const legacy = { ...m.MANAGED_PROFILES[0], ...oldMap, id: 'darwin-fixture-legacy', officialSha256: m.sha(f.state.bytes), officialSha512: m.sha(f.state.bytes, 'sha512') };
    const current = { ...legacy, ...currentMap, id: 'darwin-fixture-current' };
    frontends.push(currentMap, oldMap); profiles.push(legacy, current);
    const options = { ...f.options, binding: { ...f.options.binding, platform: 'darwin', arch: 'arm64' } };
    const config = f.manager.runtimeConfig(options), imported = f.manager.findOfficialSource(options);
    assert.equal(imported.profileID, current.id); assert.equal(imported.sourceProfile.rulesSha256, currentMap.rulesSha256);
    assert.deepEqual(f.manager.runtimeConfig({ ...options, trustedConfig: { ...config, profiles: [legacy] } }).profiles, [legacy, current]);
    assert.equal(f.state.requests.length, 0, 'macOS fixed raw admission must not use the Windows upstream manifest gate');
    fs.appendFileSync(f.options.sourcePath, 'unknown raw');
    assert.throws(() => f.manager.findOfficialSource(options), error => error.code === 'update-check-error');
    assert.deepEqual(f.state.requests.map(request => request.url), [m.officialManifestURL(options.binding)]);
});

test('dynamic admission fixture reuses an authorized frontend map across backend versions', windowsOnly, t => {
    const sample = process.env.ANTIGRAVITY_MANAGED_WINDOWS_AGY_SOURCE_150;
    if (!sample) { t.skip('explicit real frontend sample path required; backend signatures remain synthetic unit fixtures'); return; }
    const source = m.extractMainJS(fs.readFileSync(sample)), f = admissionFixture(t, source), imported = f.manager.findOfficialSource(f.options);
    assert.equal(imported.sourceProfile.frontendMode, 'translated'); assert.equal(imported.sourceProfile.rulesModule, 'agy_hub_web_macos150');
    const rules = require('../rules_loader').loadRuleSet(path.resolve(__dirname, '..')).rules[imported.sourceProfile.rulesModule];
    const selected = f.manager.prepareGeneration({ ...f.options, ...imported, rules, title: false, compileHubSource: require('../hub_loader').compileHubSource });
    assert.equal(selected.profile.version, '99.0.0');
    assert.equal(selected.profile.cacheSha256, m.FRONTEND_PROFILES.find(p => p.sourceSha256 === m.MANAGED_PROFILES[0].sourceSha256).cacheSha256);
    assert.equal(selected.manifest.frontendMode, 'translated');
});

test('dynamic admission fixture only degrades unsupported optional titles and propagates native security errors', windowsOnly, t => {
    const f = admissionFixture(t), imported = f.manager.findOfficialSource(f.options);
    const selected = f.manager.prepareGeneration({ ...f.options, ...imported, rules: [] });
    assert.equal(selected.manifest.title.status, 'not_applied'); assert.equal(selected.manifest.runtimeSha512, selected.profile.officialSha512);
    const g = admissionFixture(t);
    g.state.bytes = Buffer.concat([Buffer.from(require('../title_prompt_patch').CONVERSATION_TITLE_PROMPT_PLAIN), g.state.bytes]);
    g.state.manifest.sha512 = m.sha(g.state.bytes, 'sha512'); fs.writeFileSync(g.options.sourcePath, g.state.bytes);
    const next = g.manager.findOfficialSource(g.options);
    g.state.signatureFor = target => {
        if (path.basename(target) === 'agy.exe') throw Object.assign(new Error('native verifier unavailable'), { code: 'windows-security-failed' });
        return { ...g.state.signature };
    };
    assert.throws(() => g.manager.prepareGeneration({ ...g.options, ...next, rules: [] }), error => error.code === 'windows-security-failed');
    assert.equal(fs.existsSync(path.join(g.options.root, 'active.json')), false);
});

test('archived frontend profiles degrade cleanly on fresh admission while remaining valid for offline rollback', t => {
    const archived1532 = m.FRONTEND_PROFILES.find(p => p.rulesModule === 'agy_hub_web_1532');
    assert.ok(archived1532);
    assert.equal(m.activeFrontendFor(archived1532.sourceSha256), null);
    const active165 = m.FRONTEND_PROFILES.find(p => p.rulesModule === 'agy_hub_web_165');
    assert.equal(m.activeFrontendFor(active165.sourceSha256)?.rulesModule, 'agy_hub_web_165');

    // Fresh admission of an archived profile degrades cleanly when its rules module is unavailable
    const syntheticI18n = Buffer.from('let da=!h,ia=A.enableI18n;');
    const syntheticHash = m.sha(syntheticI18n);
    const f = macAdmissionFixture(t, syntheticI18n, [{
        sourceSha256: syntheticHash, rulesModule: 'agy_hub_web_1532',
        rulesSha256: archived1532.rulesSha256, cacheSha256: archived1532.cacheSha256,
    }]);
    assert.equal(f.manager.activeFrontendFor(syntheticHash), null);
    const degraded = f.manager.frontendFor(syntheticHash, syntheticI18n, { enableDomFallback: true });
    assert.equal(degraded.frontendMode, 'fallback_dom');
    assert.equal(degraded.rulesModule, 'dom_fallback');
    const original = f.manager.frontendFor(syntheticHash, syntheticI18n, { enableDomFallback: false });
    assert.equal(original.frontendMode, 'original');
    assert.equal(original.rulesModule, null);

    // Existing installed 1.5.32 generation tuple in trustedConfig remains accepted offline
    const opts = fixture(t);
    opts.binding = { ...upgradedIDE, platform: 'darwin', arch: 'arm64' };
    const base = m.runtimeConfig(opts);
    const raw512 = 'a'.repeat(128);
    const identity = {
        platform: 'darwin', arch: 'arm64', ideVersion: upgradedIDE.ideVersion, commit: upgradedIDE.commit,
        version: '1.5.32', executableName: 'agy', officialSha512: raw512, officialSha256: 'b'.repeat(64),
        maxRawBytes: 1024, runtimeSha512: [raw512], frontendMode: 'translated', ...archived1532,
    };
    const historicalProfile = { ...identity, id: 'darwin-arm64-admitted-' + m.sha(Buffer.from(JSON.stringify(identity, null, 2) + '\n')) };
    const config = m.runtimeConfig({ ...opts, trustedConfig: { ...base, profiles: [historicalProfile] } });
    assert.ok(config.profiles.some(p => p.id === historicalProfile.id && p.rulesModule === 'agy_hub_web_1532'));
});
