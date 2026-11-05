'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const prompts = require('../title_prompt_patch');
const core = require('../patch_core');
const SOURCE = path.resolve(__dirname, '../external_agy_transaction.js');
const OFFICIAL = '6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082';
const SIGNER = '607A3EDAA64933E94422FC8F0C80388E0590986C';
const MAC_REQUIREMENT = 'anchor apple generic and certificate leaf[subject.O] = "Google LLC" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';
const binding = { ideVersion: '2.6.0', commit: core.TARGET_COMMIT, patchVersion: core.PATCH_VERSION };
const sha = bytes => crypto.createHash('sha512').update(bytes).digest('hex');

function syntheticPE() {
    const bytes = Buffer.alloc(4096);
    bytes.write('MZ'); bytes.writeUInt32LE(64, 0x3c); bytes.write('PE\0\0', 64);
    bytes.writeUInt16LE(240, 84); bytes.writeUInt16LE(0x20b, 88);
    bytes.writeUInt32LE(4080, 232); bytes.writeUInt32LE(16, 236);
    Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS).copy(bytes, 512);
    Buffer.from(prompts.SUBAGENT_ROLE_DESCRIPTION).copy(bytes, 1100);
    Buffer.from(prompts.TOOL_SUMMARY_DESCRIPTION).copy(bytes, 1400);
    Buffer.from(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION).copy(bytes, 1650);
    bytes.fill(0x53, 4080);
    return bytes;
}

function syntheticPartialTitleOnlyPE(original = syntheticPE()) {
    const partial = Buffer.from(original);
    prompts.padTarget(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS, prompts.LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS).copy(partial, 512);
    return partial;
}

// Dependency substitution is confined to this VM; production exposes no hash or signer override.
function loadTransaction(fixture, { live = false, platform = 'win32', fsApi = fs } = {}) {
    const fakeCrypto = { ...crypto, createHash(algorithm) {
        const chunks = [];
        return { update(chunk) { chunks.push(Buffer.from(chunk)); return this; }, digest(format) {
            const data = Buffer.concat(chunks);
            return algorithm === 'sha512' && data.equals(fixture.original) ? OFFICIAL : crypto.createHash(algorithm).update(data).digest(format);
        } };
    } };
    const nativeRun = cp.spawnSync;
    const fakeCP = { ...cp, spawnSync(executable, args, options) {
        fixture.calls.push({ executable, args, options });
        if (platform === 'darwin') {
            if (executable === '/bin/ps') return { status: 0, stdout: '1 /sbin/launchd\n', stderr: '' };
            if (args.includes('--sign')) { fs.writeFileSync(args.at(-1), fixture.macCandidate); return { status: 0, stdout: '', stderr: '' }; }
            if (args.includes('--verify')) {
                const original = fs.readFileSync(args.at(-1)).equals(fixture.original);
                const requirementIndex = args.indexOf('-R');
                const requirement = requirementIndex < 0 ? undefined : args[requirementIndex + 1];
                if (original && requirement !== `=${MAC_REQUIREMENT}`) {
                    return { status: 1, stdout: '', stderr: 'original Developer ID requirement missing or invalid' };
                }
                if (!original && requirementIndex >= 0) {
                    return { status: 1, stdout: '', stderr: 'candidate must not use original Developer ID requirement' };
                }
            }
            return { status: fixture.badSignature ? 1 : 0, stdout: '', stderr: args.includes('--display') ? 'Signature=adhoc\n' : '' };
        }
        if (args.at(-1).includes('Get-CimInstance')) return fixture.processError
            ? { status: 1, stdout: '', stderr: 'query failed' }
            : { status: 0, stdout: JSON.stringify(fixture.running), stderr: '' };
        const bytes = fs.readFileSync(options.env.AGY_TRANSACTION_TARGET);
        return { status: 0, stderr: '', stdout: JSON.stringify({ kind: 'Authenticode', signer: SIGNER,
            status: fixture.badSignature ? 'UnknownError' : bytes.equals(fixture.original) ? 'Valid' : 'HashMismatch' }) };
    } };
    const overrides = { 'node:os': { ...os, homedir: () => fixture.home }, 'node:fs': fsApi,
        'node:crypto': live ? crypto : fakeCrypto, 'node:child_process': live ? { ...cp, spawnSync: nativeRun } : fakeCP,
        './title_prompt_patch': prompts, './patch_core': { ...core,
            HUB_IDENTITY: live ? core.HUB_IDENTITY : { expectedAgySha512: { win32: [OFFICIAL, sha(fixture.candidate), sha(fixture.partialCandidate)], darwin: [OFFICIAL, sha(fixture.macCandidate)] } } } };
    const module = { exports: {} };
    new vm.Script(`(function(require,module,__dirname){${fs.readFileSync(SOURCE, 'utf8')}\n})`, { filename: SOURCE })
        .runInNewContext({ Buffer, process: platform === process.platform ? process : { ...process, platform }, console })
        (name => overrides[name] || require(name), module, path.dirname(SOURCE));
    return module.exports;
}

function fixture(t, { original = syntheticPE(), platform = 'win32', live = false, fsApi } = {}) {
    const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'ag-title-test-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const home = path.join(root, '用户 空格'), target = path.join(home, '.gemini', 'bin', platform === 'win32' ? 'agy.exe' : 'agy');
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, original);
    const partialCandidate = Buffer.from(original);
    prompts.padTarget(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS, prompts.LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS)
        .copy(partialCandidate, original.indexOf(Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS)));
    const f = { root, home, target, original, candidate: prompts.createTitlePromptCandidate(original), partialCandidate,
        calls: [], running: false, processError: false, badSignature: false,
        options: { action: 'install', binding, backupRoot: path.join(root, 'backups') } };
    f.macCandidate = Buffer.from(f.candidate); f.macCandidate[f.macCandidate.length - 1] = 0x61;
    f.api = loadTransaction(f, { live, platform, fsApi });
    return f;
}

function install(f) {
    const prepared = f.api.prepareExternalTitlePromptTransaction(f.options);
    assert.equal(prepared.ok, true, prepared.reason);
    assert.ok(prepared.plan);
    const result = f.api.executeTitlePromptTransaction(prepared.plan);
    assert.equal(result.ok, true, result.reason);
    return { prepared, result };
}

function noStage(f) { assert.deepEqual(fs.readdirSync(path.dirname(f.target)).filter(name => name.startsWith('.agy-title-')), []); }

test('exact equal-length pure transform patches all 4 prompts, preserves surrounding bytes, upgrades partial patches, and rejects ambiguous templates', () => {
    for (const [orig, loc] of prompts.PROMPT_PAIRS) {
        const padded = prompts.padTarget(orig, loc);
        assert.equal(padded.length, Buffer.byteLength(orig, 'utf8'));
    }
    const original = syntheticPE(), candidate = prompts.createTitlePromptCandidate(original);
    assert.equal(candidate.length, original.length);
    assert.deepEqual(prompts.restoreTitlePromptOriginal(candidate), original);
    assert.deepEqual(candidate.subarray(0, 512), original.subarray(0, 512));
    assert.deepEqual(candidate.subarray(512 + Buffer.byteLength(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS), 1100),
        original.subarray(512 + Buffer.byteLength(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS), 1100));
    assert.deepEqual(candidate.subarray(1100 + Buffer.byteLength(prompts.SUBAGENT_ROLE_DESCRIPTION), 1400),
        original.subarray(1100 + Buffer.byteLength(prompts.SUBAGENT_ROLE_DESCRIPTION), 1400));
    assert.deepEqual(candidate.subarray(1400 + Buffer.byteLength(prompts.TOOL_SUMMARY_DESCRIPTION), 1650),
        original.subarray(1400 + Buffer.byteLength(prompts.TOOL_SUMMARY_DESCRIPTION), 1650));
    assert.deepEqual(candidate.subarray(1650 + Buffer.byteLength(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION)),
        original.subarray(1650 + Buffer.byteLength(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_SUBAGENT_ROLE_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_TOOL_SUMMARY_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.LOCALIZED_COMMAND_TOOL_SUMMARY_DESCRIPTION)));

    const candidateInspection = prompts.inspectTitlePromptBytes(candidate);
    assert.equal(candidateInspection.ok, true);
    assert.equal(candidateInspection.isPatched, true);
    assert.equal(candidateInspection.isFullyPatched, true);
    assert.equal(candidateInspection.isPartiallyPatched, false);

    // Partial binary with only prompt 1 patched
    const partial = syntheticPartialTitleOnlyPE(original);
    const partialInspection = prompts.inspectTitlePromptBytes(partial);
    assert.equal(partialInspection.ok, true);
    assert.equal(partialInspection.isPatched, true);
    assert.equal(partialInspection.isFullyPatched, false);
    assert.equal(partialInspection.isPartiallyPatched, true);
    assert.deepEqual(prompts.createTitlePromptCandidate(partial), candidate);
    assert.deepEqual(prompts.restoreTitlePromptOriginal(partial), original);

    // Ambiguous / unknown sibling templates rejected
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, original])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, candidate])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from('You are a conversation title generator. Unknown template.')])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from("A 2-5 word description of the subagent's role. Unknown role variant.")])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS + '\0json:"Role" jsonschema:"required" jsonschema_description:"Unknown Role."')).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from('Brief 2-5 word noun phrase describing the specific task. Unknown summary.')])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from(prompts.COMMAND_TOOL_SUMMARY_FIELD + 'Unknown command summary.')])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.from('unknown')).ok, false);
    assert.throws(() => prompts.createTitlePromptCandidate(candidate), /already modified/);
    assert.throws(() => prompts.padTarget('a', 'longer'), /exceeds/);
});

test('prepare is isolated; install discloses HashMismatch and backs up every original signature byte; restore is exact', t => {
    const f = fixture(t);
    const p = f.api.prepareExternalTitlePromptTransaction(f.options);
    assert.equal(p.ok, true, p.reason); noStage(f);
    assert.deepEqual(fs.readFileSync(f.target), f.original); assert.equal(fs.existsSync(f.options.backupRoot), false);
    const result = f.api.executeTitlePromptTransaction(p.plan);
    assert.equal(result.ok, true, result.reason); assert.equal(result.signatureStatus, 'HashMismatch'); noStage(f);
    const manifest = JSON.parse(fs.readFileSync(p.plan.manifestPath));
    assert.equal(manifest.state, 'installed'); assert.equal(manifest.originalSignature.status, 'Valid');
    assert.deepEqual(fs.readFileSync(path.join(path.dirname(p.plan.manifestPath), manifest.backup)), f.original);
    assert.deepEqual(fs.readFileSync(f.target), f.candidate);
    const repeated = f.api.prepareExternalTitlePromptTransaction(f.options);
    assert.equal(repeated.ok, true, repeated.reason); assert.equal(repeated.alreadyPatched, true); assert.equal(repeated.plan, undefined); noStage(f);
    const revert = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(revert.ok, true, revert.reason); assert.equal(f.api.executeTitlePromptTransaction(revert.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), f.original); noStage(f);
    assert.equal(f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' }).alreadyOriginal, true);
});

test('ordinary restore of an already official original succeeds without creating a backup', t => {
    const f = fixture(t), result = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(result.ok, true, result.reason); assert.equal(result.alreadyOriginal, true);
    assert.equal(fs.existsSync(f.options.backupRoot), false); noStage(f);
});

test('legacy local modification (both full and 1-prompt partial) can adopt an exact reconstructed SHA or upgrade from official backup and restore cleanly', t => {
    // 1. Legacy full candidate without backup
    const f = fixture(t); fs.writeFileSync(f.target, f.candidate);
    const { prepared, result } = install(f);
    assert.equal(prepared.reconstructedOriginal, true); assert.equal(result.changed, true);
    assert.deepEqual(fs.readFileSync(path.join(path.dirname(result.manifestPath), 'original.bin')), f.original);
    assert.equal(f.api.rollbackTitlePromptTransaction(prepared.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), f.candidate);
    assert.equal(fs.existsSync(result.manifestPath), false); noStage(f);

    // 2. Legacy 1-prompt partial binary without backup upgrades to full 4-prompt candidate and reverts to official
    const f2 = fixture(t); fs.writeFileSync(f2.target, f2.partialCandidate);
    const upgraded = install(f2);
    assert.equal(upgraded.prepared.reconstructedOriginal, true); assert.equal(upgraded.result.changed, true);
    assert.deepEqual(fs.readFileSync(f2.target), f2.candidate);
    assert.deepEqual(fs.readFileSync(path.join(path.dirname(upgraded.result.manifestPath), 'original.bin')), f2.original);
    const revert2 = f2.api.prepareExternalTitlePromptTransaction({ ...f2.options, action: 'revert' });
    assert.equal(revert2.ok, true, revert2.reason); assert.equal(f2.api.executeTitlePromptTransaction(revert2.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f2.target), f2.original); noStage(f2);

    // 3. Legacy 1-prompt partial binary WITH existing official backup and old manifest upgrades smoothly to full 4-prompt candidate
    const f3 = fixture(t);
    const initial = install(f3);
    const oldManifest = JSON.parse(fs.readFileSync(initial.result.manifestPath, 'utf8'));
    oldManifest.candidateSha512 = sha(f3.partialCandidate);
    fs.writeFileSync(initial.result.manifestPath, JSON.stringify(oldManifest, null, 2));
    fs.writeFileSync(f3.target, f3.partialCandidate);
    const upgradeWithBackup = install(f3);
    assert.equal(upgradeWithBackup.result.changed, true);
    assert.deepEqual(fs.readFileSync(f3.target), f3.candidate);
    assert.equal(JSON.parse(fs.readFileSync(upgradeWithBackup.result.manifestPath, 'utf8')).candidateSha512, sha(f3.candidate));
    const revert3 = f3.api.prepareExternalTitlePromptTransaction({ ...f3.options, action: 'revert' });
    assert.equal(revert3.ok, true, revert3.reason); assert.equal(f3.api.executeTitlePromptTransaction(revert3.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f3.target), f3.original); noStage(f3);
});

for (const mode of ['unknown-bytes', 'unknown-patched-bytes', 'invalid-signature', 'running', 'unknown-process']) {
    test(`prepare refuses ${mode} without target or backup writes`, t => {
        const f = fixture(t);
        if (mode === 'unknown-bytes') { const bytes = Buffer.from(f.original); bytes[400] = 1; fs.writeFileSync(f.target, bytes); }
        if (mode === 'unknown-patched-bytes') { const bytes = Buffer.from(f.candidate); bytes[400] = 1; fs.writeFileSync(f.target, bytes); }
        if (mode === 'invalid-signature') f.badSignature = true;
        if (mode === 'running') f.running = true;
        if (mode === 'unknown-process') f.processError = true;
        const before = fs.readFileSync(f.target), result = f.api.prepareExternalTitlePromptTransaction(f.options);
        assert.equal(result.ok, false); assert.deepEqual(fs.readFileSync(f.target), before);
        assert.equal(fs.existsSync(f.options.backupRoot), false); noStage(f);
    });
}

test('discovery rejects ambiguous and linked paths', t => {
    const f = fixture(t), second = path.join(f.home, '.local', 'bin', 'agy.exe');
    fs.mkdirSync(path.dirname(second), { recursive: true }); fs.writeFileSync(second, f.original);
    assert.equal(f.api.prepareExternalTitlePromptTransaction(f.options).code, 'target-ambiguous');
    fs.unlinkSync(second); fs.linkSync(f.target, second);
    fs.unlinkSync(second);
    const hard = path.join(f.root, 'hard.exe'); fs.linkSync(f.target, hard);
    assert.equal(f.api.prepareExternalTitlePromptTransaction(f.options).code, 'invalid-file');
});

test('backup tampering, version drift, and foreign manifest targets never restore over the target', t => {
    const f = fixture(t), { result } = install(f), saved = fs.readFileSync(result.manifestPath);
    const wrongBinding = { ...binding, commit: 'official-upgrade' };
    assert.equal(f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert', binding: wrongBinding }).code, 'manifest-mismatch');
    const manifest = JSON.parse(saved); manifest.target = path.join(f.root, 'foreign.exe'); fs.writeFileSync(result.manifestPath, JSON.stringify(manifest));
    assert.equal(f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' }).code, 'manifest-mismatch');
    fs.writeFileSync(result.manifestPath, saved);
    fs.appendFileSync(path.join(path.dirname(result.manifestPath), 'original.bin'), '!');
    assert.equal(f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' }).ok, false);
    assert.deepEqual(fs.readFileSync(f.target), f.candidate); noStage(f);
});

test('execute rechecks current target, process state, and manifest before its first persistent write', t => {
    const f = fixture(t), prepared = f.api.prepareExternalTitlePromptTransaction(f.options);
    const modified = Buffer.from(f.original); modified[400] = 1; fs.writeFileSync(f.target, modified);
    assert.equal(f.api.executeTitlePromptTransaction(prepared.plan).code, 'target-changed');
    assert.deepEqual(fs.readFileSync(f.target), modified); assert.equal(fs.existsSync(f.options.backupRoot), false); noStage(f);
    fs.writeFileSync(f.target, f.original);
    const again = f.api.prepareExternalTitlePromptTransaction(f.options); f.running = true;
    assert.equal(f.api.executeTitlePromptTransaction(again.plan).code, 'process-running');
    assert.equal(fs.existsSync(f.options.backupRoot), false); noStage(f);
});

for (const failurePoint of ['target-rename', 'final-manifest']) {
    test(`failure at ${failurePoint} restores exact pre-transaction bytes and removes only its metadata`, t => {
        let armed = true, f;
        const fsApi = { ...fs, renameSync(from, to) {
            const isFinal = path.basename(to) === 'manifest.json' && JSON.parse(fs.readFileSync(from)).state === 'installed';
            if (armed && ((failurePoint === 'target-rename' && to === f?.target) || (failurePoint === 'final-manifest' && isFinal))) {
                armed = false; throw new Error('injected atomic write failure');
            }
            return fs.renameSync(from, to);
        } };
        f = fixture(t, { fsApi });
        const p = f.api.prepareExternalTitlePromptTransaction(f.options), result = f.api.executeTitlePromptTransaction(p.plan);
        assert.equal(result.ok, false); assert.equal(result.partial, false); assert.equal(result.rolledBack, true);
        assert.deepEqual(fs.readFileSync(f.target), f.original); assert.equal(fs.existsSync(p.plan.manifestPath), false); noStage(f);
    });
}

test('external install and revert can each be reversed if the enclosing IDE transaction fails', t => {
    const f = fixture(t), first = install(f);
    assert.equal(f.api.rollbackTitlePromptTransaction(first.prepared.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), f.original);
    install(f);
    const revert = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(f.api.executeTitlePromptTransaction(revert.plan).ok, true);
    assert.equal(f.api.rollbackTitlePromptTransaction(revert.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), f.candidate); noStage(f);
});

test('interrupted journal refuses reinstall but ordinary restore recovers from its exact signed backup', t => {
    const f = fixture(t), { result } = install(f), manifest = JSON.parse(fs.readFileSync(result.manifestPath));
    manifest.state = 'installing'; fs.writeFileSync(result.manifestPath, JSON.stringify(manifest));
    assert.equal(f.api.prepareExternalTitlePromptTransaction(f.options).code, 'recovery-required');
    const p = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(p.ok, true, p.reason); assert.equal(f.api.executeTitlePromptTransaction(p.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), f.original); noStage(f);
});

test('restore refuses a live transaction lock and recovers the exact journal after its owner exits', t => {
    const f = fixture(t), { result } = install(f), manifest = JSON.parse(fs.readFileSync(result.manifestPath));
    manifest.state = 'installing'; fs.writeFileSync(result.manifestPath, JSON.stringify(manifest));
    const lock = path.join(path.dirname(result.manifestPath), 'transaction.lock');
    fs.writeFileSync(lock, JSON.stringify({ id: manifest.id, pid: process.pid }));
    const blocked = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(f.api.executeTitlePromptTransaction(blocked.plan).code, 'transaction-locked');
    assert.deepEqual(fs.readFileSync(f.target), f.candidate);
    const exited = cp.spawnSync(process.execPath, ['-e', ''], { windowsHide: true });
    assert.equal(exited.status, 0); assert.ok(exited.pid > 0);
    fs.writeFileSync(lock, JSON.stringify({ id: manifest.id, pid: exited.pid }));
    const recovery = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    const restored = f.api.executeTitlePromptTransaction(recovery.plan);
    assert.equal(restored.ok, true, restored.reason); assert.deepEqual(fs.readFileSync(f.target), f.original);
    assert.equal(fs.existsSync(lock), false); noStage(f);
});

test('unknown bytes appearing after replacement preserve the recovery journal and are never overwritten by rollback', t => {
    let armed = true, f;
    const fsApi = { ...fs, renameSync(from, to) {
        if (armed && path.basename(to) === 'manifest.json' && JSON.parse(fs.readFileSync(from)).state === 'installed') {
            armed = false;
            const foreign = Buffer.from(f.candidate); foreign[400] = 0x42; fs.writeFileSync(f.target, foreign);
            throw new Error('external bytes appeared before commit');
        }
        return fs.renameSync(from, to);
    } };
    f = fixture(t, { fsApi });
    const prepared = f.api.prepareExternalTitlePromptTransaction(f.options), result = f.api.executeTitlePromptTransaction(prepared.plan);
    assert.equal(result.ok, false); assert.equal(result.partial, true); assert.equal(result.rolledBack, false);
    assert.equal(fs.readFileSync(f.target)[400], 0x42);
    assert.equal(JSON.parse(fs.readFileSync(prepared.plan.manifestPath)).state, 'installing');
    assert.deepEqual(fs.readFileSync(path.join(path.dirname(prepared.plan.manifestPath), 'original.bin')), f.original);
    assert.equal(f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' }).code, 'identity-unrecognized');
    noStage(f);
});

test('a waiting installer rechecks its snapshot under the lock and preserves the installer that completed first', t => {
    const f = fixture(t), first = f.api.prepareExternalTitlePromptTransaction(f.options);
    let armed = true, firstResult;
    const secondAPI = loadTransaction(f, { fsApi: { ...fs, openSync(file, flags, mode) {
        if (armed && path.basename(file) === 'transaction.lock' && flags === 'wx') {
            armed = false;
            firstResult = f.api.executeTitlePromptTransaction(first.plan);
        }
        return fs.openSync(file, flags, mode);
    } } });
    const second = secondAPI.prepareExternalTitlePromptTransaction(f.options);
    const secondResult = secondAPI.executeTitlePromptTransaction(second.plan);
    assert.equal(firstResult.ok, true, firstResult.reason);
    assert.equal(secondResult.ok, false); assert.equal(secondResult.code, 'target-changed'); assert.equal(secondResult.partial, false);
    assert.deepEqual(fs.readFileSync(f.target), f.candidate);
    assert.equal(JSON.parse(fs.readFileSync(firstResult.manifestPath)).state, 'installed');
    assert.deepEqual(fs.readFileSync(path.join(path.dirname(firstResult.manifestPath), 'original.bin')), f.original);
    assert.equal(f.api.prepareExternalTitlePromptTransaction(f.options).alreadyPatched, true); noStage(f);
});

test('rollback rechecks ownership under the lock and cannot undo a later successful transaction', t => {
    let armed = false, f, laterResult;
    const fsApi = { ...fs, openSync(file, flags, mode) {
        if (armed && path.basename(file) === 'transaction.lock' && flags === 'wx') {
            armed = false;
            const laterAPI = loadTransaction(f), revert = laterAPI.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
            assert.equal(laterAPI.executeTitlePromptTransaction(revert.plan).ok, true);
            const prepared = laterAPI.prepareExternalTitlePromptTransaction(f.options);
            laterResult = laterAPI.executeTitlePromptTransaction(prepared.plan);
            assert.equal(laterResult.ok, true, laterResult.reason);
        }
        return fs.openSync(file, flags, mode);
    } };
    f = fixture(t, { fsApi });
    const first = install(f), oldId = JSON.parse(fs.readFileSync(first.result.manifestPath)).id;
    armed = true;
    const result = f.api.rollbackTitlePromptTransaction(first.prepared.plan);
    assert.equal(result.ok, false); assert.equal(result.code, 'manifest-changed'); assert.equal(result.partial, false);
    assert.deepEqual(fs.readFileSync(f.target), f.candidate);
    assert.notEqual(JSON.parse(fs.readFileSync(laterResult.manifestPath)).id, oldId);
    assert.equal(fs.existsSync(path.join(path.dirname(laterResult.manifestPath), 'transaction.lock')), false); noStage(f);
});

test('macOS local signing requires strict Developer ID original verification and a fixed accepted candidate SHA', t => {
    const f = fixture(t, { platform: 'darwin' }), { result } = install(f);
    assert.equal(result.signatureStatus, 'Valid'); assert.deepEqual(fs.readFileSync(f.target), f.macCandidate);
    const originalVerification = f.calls.find(c => c.executable === '/usr/bin/codesign' && c.args.includes('--verify') && c.args.includes('-R'));
    assert.ok(originalVerification, 'official agy verification must use the Developer ID requirement');
    const requirementIndex = originalVerification.args.indexOf('-R');
    assert.equal(originalVerification.args[requirementIndex + 1], `=${MAC_REQUIREMENT}`);
    assert.ok(originalVerification.args.includes('--strict'));
    assert.ok(f.calls.some(c => c.executable === '/usr/bin/codesign' && c.args.includes('--sign') && c.args.includes('--timestamp=none')));
    const revert = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(revert.ok, true, revert.reason); assert.equal(f.api.executeTitlePromptTransaction(revert.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), f.original);
    install(f); noStage(f);
});

test('macOS strict local signing cannot register an unknown new candidate SHA', t => {
    const f = fixture(t, { platform: 'darwin' }); f.macCandidate[400] = 1;
    const result = f.api.prepareExternalTitlePromptTransaction(f.options);
    assert.equal(result.ok, false); assert.equal(result.code, 'candidate-identity-invalid');
    assert.deepEqual(fs.readFileSync(f.target), f.original); assert.equal(fs.existsSync(f.options.backupRoot), false); noStage(f);
});

test('macOS resolves the IDE .gemini target and preserves an unrelated .local binary', t => {
    const f = fixture(t, { platform: 'darwin' });
    const unrelated = path.join(f.home, '.local', 'bin', 'agy');
    fs.mkdirSync(path.dirname(unrelated), { recursive: true });
    fs.writeFileSync(unrelated, 'unrelated CLI installation');
    install(f);
    assert.deepEqual(fs.readFileSync(f.target), f.macCandidate);
    assert.equal(fs.readFileSync(unrelated, 'utf8'), 'unrelated CLI installation');
    noStage(f);
});

test('macOS real original uses system signing, is idempotent and restores exact Developer ID bytes', {
    skip: process.platform !== 'darwin' || !process.env.AGY_TITLE_SAMPLE,
}, t => {
    const source = fs.readFileSync(process.env.AGY_TITLE_SAMPLE);
    const inspection = prompts.inspectTitlePromptBytes(source);
    assert.equal(inspection.ok, true);
    assert.equal(inspection.isPatched, false, 'provide the signed original, not a reconstructed executable');
    const f = fixture(t, { original: source, live: true, platform: 'darwin' });
    fs.chmodSync(f.target, 0o755);
    const { result } = install(f);
    assert.equal(result.signatureStatus, 'Valid');
    assert.ok(core.HUB_IDENTITY.expectedAgySha512.darwin.includes(sha(fs.readFileSync(f.target))));
    assert.equal(prompts.inspectTitlePromptBytes(fs.readFileSync(f.target)).isFullyPatched, true);
    const second = f.api.prepareExternalTitlePromptTransaction(f.options);
    assert.equal(second.ok, true, second.reason);
    assert.equal(second.alreadyPatched, true);
    const revert = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(revert.ok, true, revert.reason);
    assert.equal(f.api.executeTitlePromptTransaction(revert.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), source);
    cp.execFileSync('/usr/bin/codesign', ['--verify', '--strict', '-R', `=${MAC_REQUIREMENT}`, f.target]);
    assert.deepEqual(fs.readFileSync(process.env.AGY_TITLE_SAMPLE), source);
    noStage(f);
});

test('Windows real sample copy proves Authenticode degradation and exact signed restore', { skip: process.platform !== 'win32' || !process.env.AGY_TITLE_SAMPLE }, t => {
    const source = fs.readFileSync(process.env.AGY_TITLE_SAMPLE), inspection = prompts.inspectTitlePromptBytes(source);
    assert.equal(inspection.ok, true);
    const original = inspection.isPatched ? prompts.restoreTitlePromptOriginal(source) : source;
    assert.equal(sha(original), OFFICIAL);
    const f = fixture(t, { original, live: true });
    const { result } = install(f);
    assert.equal(result.signatureStatus, 'HashMismatch');
    const revert = f.api.prepareExternalTitlePromptTransaction({ ...f.options, action: 'revert' });
    assert.equal(revert.ok, true, revert.reason); assert.equal(f.api.executeTitlePromptTransaction(revert.plan).ok, true);
    assert.deepEqual(fs.readFileSync(f.target), original);
    const probe = cp.spawnSync(path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-Command',
        "Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1'); [string](Get-AuthenticodeSignature -LiteralPath $env:AGY_RESTORED_COPY).Status"],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, AGY_RESTORED_COPY: f.target } });
    assert.equal(probe.status, 0); assert.equal(probe.stdout.trim(), 'Valid');
    assert.deepEqual(fs.readFileSync(process.env.AGY_TITLE_SAMPLE), source); noStage(f);
});
