'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { writeAtomic, HUB_IDENTITY } = require('./patch_core');
const { inspectTitlePromptBytes, createTitlePromptCandidate, restoreTitlePromptOriginal } = require('./title_prompt_patch');

const [WINDOWS_ORIGINAL, WINDOWS_LOCAL, ...WINDOWS_LEGACY_LOCAL] = HUB_IDENTITY.expectedAgySha512.win32;
const WINDOWS_SIGNER = '607A3EDAA64933E94422FC8F0C80388E0590986C';
const MAC_REQUIREMENT = 'anchor apple generic and certificate leaf[subject.O] = "Google LLC" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';
const plans = new WeakMap();
const sha = (bytes, algorithm = 'sha512') => crypto.createHash(algorithm).update(bytes).digest('hex');
function refuse(code, reason) { throw Object.assign(new Error(reason), { code }); }
function failure(error, extra = {}) { return { ok: false, changed: false, code: error.code || 'transaction-failed', reason: error.message, ...extra }; }
function noLinks(target) {
    for (let current = path.resolve(target); ; current = path.dirname(current)) {
        if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) refuse('linked-path', 'linked external agy transaction paths are not allowed');
        if (path.dirname(current) === current) break;
    }
}
function regularFile(target) {
    noLinks(target);
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || stat.nlink !== 1) refuse('invalid-file', 'external agy transaction requires regular files without hard links');
    return stat;
}
function powerShell(script, target) {
    const result = cp.spawnSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, timeout: 30000,
            env: { ...process.env, AGY_TRANSACTION_TARGET: target } });
    if (result.error || result.status !== 0) refuse('system-query-failed', 'external agy signature or process query failed');
    try { return JSON.parse(result.stdout.replace(/^\uFEFF/, '').trim()); }
    catch { refuse('system-query-unknown', 'external agy signature or process query returned an unknown result'); }
}
function certificateDigest(bytes) {
    if (bytes.length < 64 || bytes.toString('ascii', 0, 2) !== 'MZ') refuse('invalid-pe', 'external agy is not a PE image');
    const pe = bytes.readUInt32LE(0x3c), optional = pe + 24;
    if (pe + 26 > bytes.length || bytes.toString('ascii', pe, pe + 4) !== 'PE\0\0') refuse('invalid-pe', 'invalid external agy PE header');
    const magic = bytes.readUInt16LE(optional), size = bytes.readUInt16LE(pe + 20);
    const entry = optional + (magic === 0x20b ? 112 : magic === 0x10b ? 96 : bytes.length) + 32;
    if (entry + 8 > bytes.length || entry + 8 > optional + size) refuse('invalid-pe', 'missing external agy certificate directory');
    const start = bytes.readUInt32LE(entry), length = bytes.readUInt32LE(entry + 4);
    if (start < optional + size || start % 8 || length < 8 || start + length > bytes.length) refuse('invalid-pe', 'invalid external agy certificate table');
    return sha(bytes.subarray(start, start + length), 'sha256');
}
function signature(target, original) {
    if (process.platform === 'win32') {
        const result = powerShell(`$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1')
$s=Get-AuthenticodeSignature -LiteralPath $env:AGY_TRANSACTION_TARGET
[pscustomobject]@{status=[string]$s.Status;kind=[string]$s.SignatureType;signer=[string]$s.SignerCertificate.Thumbprint}|ConvertTo-Json -Compress`, target);
        if (result.status !== (original ? 'Valid' : 'HashMismatch') || result.kind !== 'Authenticode' || result.signer !== WINDOWS_SIGNER) {
            refuse('signature-invalid', original ? 'official agy signature is not valid or its publisher changed' : 'local agy signature state or original certificate changed');
        }
        return { ...result, certificateSha256: certificateDigest(fs.readFileSync(target)) };
    }
    const args = ['--verify', '--strict', '--verbose=2'];
    if (original) args.push('-R', '=' + MAC_REQUIREMENT);
    const checked = cp.spawnSync('/usr/bin/codesign', [...args, target], { encoding: 'utf8', timeout: 30000 });
    if (checked.error || checked.status !== 0) refuse('signature-invalid', 'external agy codesign strict verification failed');
    if (!original) {
        const shown = cp.spawnSync('/usr/bin/codesign', ['--display', '--verbose=4', target], { encoding: 'utf8', timeout: 30000 });
        if (shown.error || shown.status !== 0 || !/^Signature=adhoc$/m.test(`${shown.stdout}\n${shown.stderr}`)) refuse('signature-invalid', 'external agy candidate must have a local ad-hoc signature');
    }
    return { status: 'Valid', kind: 'codesign', signer: original ? MAC_REQUIREMENT : 'local-adhoc' };
}
function stopped(target) {
    let running;
    if (process.platform === 'win32') {
        running = powerShell(`$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSHOME 'Modules/CimCmdlets/CimCmdlets.psd1')
$running=$false
foreach($p in @(Get-CimInstance Win32_Process)) {
 if($p.Name -ieq [IO.Path]::GetFileName($env:AGY_TRANSACTION_TARGET)) {
  if(!$p.ExecutablePath){throw 'unknown executable path'}
  if([IO.Path]::GetFullPath($p.ExecutablePath) -ieq $env:AGY_TRANSACTION_TARGET){$running=$true}
 }
}
$running|ConvertTo-Json -Compress`, target);
    } else {
        const result = cp.spawnSync('/bin/ps', ['-ww', '-axo', 'pid=,comm='], { encoding: 'utf8', timeout: 30000 });
        if (result.error || result.status !== 0 || !result.stdout.trim()) refuse('process-unknown', 'external agy process state is unknown');
        running = result.stdout.trim().split('\n').some(line => {
            const match = line.trim().match(/^\d+\s+(.+)$/);
            if (!match || match[1] === path.basename(target)) refuse('process-unknown', 'external agy executable path is unknown');
            return match[1] === target;
        });
    }
    if (running !== false) refuse(running === true ? 'process-running' : 'process-unknown', 'external agy must be confirmed stopped');
}
function targetUnchanged(state, expected) {
    regularFile(state.target);
    if (fs.realpathSync(state.target) !== state.target || sha(fs.readFileSync(state.target)) !== expected) refuse('target-changed', 'external agy changed since preparation');
}
function durableFile(target, bytes, mode) {
    const fd = fs.openSync(target, 'wx', mode);
    let complete = false;
    try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); complete = true; }
    finally { fs.closeSync(fd); if (!complete) fs.unlinkSync(target); }
}
function atomicBinary(state, bytes) {
    noLinks(state.target);
    if (!state.stageDir) state.stageDir = fs.mkdtempSync(path.join(path.dirname(state.target), '.agy-title-'));
    const temporary = path.join(state.stageDir, 'replace.exe');
    try { durableFile(temporary, bytes, state.mode); fs.renameSync(temporary, state.target); }
    finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
}
function readManifest(state) {
    if (!fs.existsSync(state.manifestPath)) return null;
    regularFile(state.manifestPath);
    try { return JSON.parse(fs.readFileSync(state.manifestPath, 'utf8')); }
    catch { refuse('manifest-invalid', 'external agy backup manifest is invalid'); }
}
function validManifest(state, manifest) {
    if (manifest?.schemaVersion !== 1 || manifest.target !== state.target || JSON.stringify(manifest.binding) !== JSON.stringify(state.binding)
        || !['installing', 'reverting', 'installed', 'restored'].includes(manifest.state)
        || manifest.originalSha512 !== state.originalSha || !(process.platform === 'win32' ? [state.candidateSha, ...WINDOWS_LEGACY_LOCAL] : [state.candidateSha]).includes(manifest.candidateSha512)
        || manifest.backup !== 'original.bin' || !/^[a-f0-9]{32}$/.test(manifest.id || '')) refuse('manifest-mismatch', 'external agy backup does not match this path, version, or exact transformation');
    regularFile(state.backupPath);
    if (sha(fs.readFileSync(state.backupPath)) !== state.originalSha || JSON.stringify(signature(state.backupPath, true)) !== JSON.stringify(manifest.originalSignature)) {
        refuse('backup-invalid', 'external agy original backup bytes or signature changed');
    }
}
function journal(state, status) {
    return { schemaVersion: 1, target: state.target, binding: state.binding, originalSha512: state.originalSha,
        candidateSha512: state.candidateSha, originalSignature: state.originalSignature, backup: 'original.bin', id: state.id, state: status };
}
function saveManifest(state, manifest) {
    noLinks(state.manifestPath);
    writeAtomic(fs, state.manifestPath, Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
    const fd = fs.openSync(state.manifestPath, 'r+');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function cleanup(state) {
    if (state.stageDir) { for (const name of new Set(['original.exe', 'replace.exe', path.basename(state.target)])) { const file = path.join(state.stageDir, name); if (fs.existsSync(file)) fs.unlinkSync(file); } fs.rmdirSync(state.stageDir); state.stageDir = null; }
}

function prepareExternalTitlePromptTransaction({ action, binding, backupRoot } = {}) {
    let state;
    try {
        if (!['install', 'revert'].includes(action)) refuse('action-invalid', 'external agy action is invalid');
        if (!['win32', 'darwin'].includes(process.platform)) refuse('unsupported-platform', 'external agy transaction is supported only on Windows and macOS');
        const name = process.platform === 'win32' ? 'agy.exe' : 'agy';
        // The bundled IDE extension resolves macOS agy directly under .gemini/bin.
        const candidates = [path.join(os.homedir(), '.gemini', 'bin', name)];
        if (process.platform === 'win32') candidates.push(path.join(os.homedir(), '.local', 'bin', name));
        const targets = candidates.filter(target => fs.existsSync(target));
        if (targets.length > 1) refuse('target-ambiguous', 'multiple external agy targets found; automatic rewriting is blocked');
        if (!targets.length) return { ok: true, changed: false, absent: true };
        const stat = regularFile(targets[0]), target = fs.realpathSync(targets[0]);
        const version = {};
        for (const key of ['ideVersion', 'commit', 'patchVersion']) {
            if (typeof binding?.[key] !== 'string' || !binding[key]) refuse('binding-missing', 'external agy IDE version binding is missing');
            version[key] = binding[key];
        }
        if (!path.isAbsolute(backupRoot || '')) refuse('backup-root-invalid', 'absolute external backup root is required');
        noLinks(backupRoot);
        const relative = path.relative(path.dirname(target), path.resolve(backupRoot));
        if (!relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))) refuse('backup-root-invalid', 'external agy backup must be outside its installation directory');
        const root = path.join(path.resolve(backupRoot), `agy-title-${sha(Buffer.from(process.platform === 'win32' ? target.toLowerCase() : target), 'sha256')}`);
        noLinks(root);
        state = { target, action, binding: version, root, manifestPath: path.join(root, 'manifest.json'), backupPath: path.join(root, 'original.bin'),
            lockPath: path.join(root, 'transaction.lock'), mode: stat.mode, id: crypto.randomBytes(16).toString('hex'), before: fs.readFileSync(target) };
        stopped(target);
        state.beforeSha = sha(state.before);
        state.previousManifest = readManifest(state);
        let original = state.before;
        if (state.previousManifest) { regularFile(state.backupPath); original = fs.readFileSync(state.backupPath); }
        else if (inspectTitlePromptBytes(original).isPatched) {
            if (process.platform !== 'win32') refuse('legacy-without-backup', 'modified macOS agy requires its exact original signed backup');
            original = restoreTitlePromptOriginal(original);
            state.reconstructedOriginal = true;
        }
        state.originalSha = sha(original);
        const accepted = process.platform === 'win32' ? [WINDOWS_ORIGINAL] : HUB_IDENTITY.expectedAgySha512.darwin;
        if (!accepted.includes(state.originalSha) || !inspectTitlePromptBytes(original).ok || inspectTitlePromptBytes(original).isPatched) refuse('identity-unrecognized', 'external agy original bytes are not an accepted official identity');
        if (action === 'revert' && state.beforeSha === state.originalSha && !state.previousManifest) {
            signature(target, true);
            return { ok: true, changed: false, alreadyOriginal: true };
        }
        state.stageDir = fs.mkdtempSync(path.join(path.dirname(target), '.agy-title-'));
        const originalPath = path.join(state.stageDir, 'original.exe'), candidatePath = path.join(state.stageDir, path.basename(target));
        durableFile(originalPath, original, stat.mode);
        state.originalSignature = signature(originalPath, true);
        state.original = original;
        let candidate;
        if (process.platform === 'darwin' && state.previousManifest && state.beforeSha !== state.originalSha) {
            state.candidateSha = state.previousManifest.candidateSha512;
            if (!accepted.includes(state.candidateSha)) refuse('candidate-identity-invalid', 'macOS candidate is outside the accepted fixed identity set');
            candidate = state.beforeSha === state.candidateSha ? state.before : null;
        } else {
            candidate = createTitlePromptCandidate(original);
            durableFile(candidatePath, candidate, stat.mode);
            if (process.platform === 'darwin') {
                const result = cp.spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', candidatePath], { encoding: 'utf8', timeout: 30000 });
                if (result.error || result.status !== 0) refuse('signing-failed', 'macOS local ad-hoc signing failed');
                candidate = fs.readFileSync(candidatePath);
            }
            state.candidateSha = sha(candidate);
            if (process.platform === 'win32' && state.candidateSha !== WINDOWS_LOCAL) refuse('candidate-identity-invalid', 'Windows local title candidate differs from the accepted Hub identity');
            if (process.platform === 'darwin' && !accepted.includes(state.candidateSha)) refuse('candidate-identity-invalid', 'macOS local ad-hoc candidate has not been accepted for this fixed version');
            if (process.platform === 'darwin' && state.previousManifest && state.candidateSha !== state.previousManifest.candidateSha512) refuse('candidate-identity-invalid', 'macOS local ad-hoc candidate differs from the accepted transaction');
            const candidateSignature = signature(candidatePath, false);
            if (process.platform === 'win32' && candidateSignature.certificateSha256 !== state.originalSignature.certificateSha256) refuse('signature-invalid', 'local title transformation changed original signature bytes');
        }
        const allowedBeforeShas = process.platform === 'win32'
            ? [state.originalSha, state.candidateSha, ...WINDOWS_LEGACY_LOCAL]
            : [state.originalSha, state.candidateSha];
        if (!allowedBeforeShas.includes(state.beforeSha)) refuse('identity-unrecognized', 'external agy differs from the official original and exact local title transformation');
        if (state.beforeSha !== state.originalSha && state.beforeSha !== state.candidateSha) {
            const currentInspection = inspectTitlePromptBytes(state.before);
            if (!currentInspection.ok || !currentInspection.isPatched || !createTitlePromptCandidate(state.before).equals(candidate)) {
                refuse('identity-unrecognized', 'external agy partial modification does not upgrade to the accepted candidate');
            }
        }
        if (state.previousManifest) validManifest(state, state.previousManifest);
        if (action === 'install' && state.previousManifest && !['installed', 'restored'].includes(state.previousManifest.state)) refuse('recovery-required', 'interrupted external agy transaction must be restored first');
        if (state.beforeSha !== state.originalSha) signature(target, false);
        if ((action === 'install' && state.previousManifest?.state === 'installed' && state.beforeSha === state.candidateSha)
            || (action === 'revert' && state.previousManifest?.state === 'restored' && state.beforeSha === state.originalSha)) {
            cleanup(state);
            return { ok: true, changed: false, alreadyPatched: action === 'install', alreadyOriginal: action === 'revert', signatureStatus: action === 'install' && process.platform === 'win32' ? 'HashMismatch' : 'Valid' };
        }
        state.next = action === 'install' ? candidate : original;
        if (!state.next) refuse('candidate-unavailable', 'a matching macOS local candidate must be prepared from its verified original');
        state.afterSha = action === 'install' ? state.candidateSha : state.originalSha;
        targetUnchanged(state, state.beforeSha);
        stopped(target);
        cleanup(state);
        const plan = Object.freeze({ action, target, manifestPath: state.manifestPath });
        plans.set(plan, state);
        return { ok: true, changed: false, plan, reconstructedOriginal: !!state.reconstructedOriginal,
            signatureStatus: action === 'install' && process.platform === 'win32' ? 'HashMismatch' : 'Valid' };
    } catch (error) { if (state?.stageDir) cleanup(state); return failure(error); }
}

function lock(state) {
    if (state.locked) return;
    if (fs.existsSync(state.lockPath)) {
        regularFile(state.lockPath);
        let previous;
        try { previous = JSON.parse(fs.readFileSync(state.lockPath, 'utf8')); } catch { refuse('transaction-locked', 'external agy transaction lock is unknown'); }
        if (state.action !== 'revert' || previous.id !== state.previousManifest?.id || !Number.isSafeInteger(previous.pid) || previous.pid < 1) refuse('transaction-locked', 'external agy transaction is locked');
        try { process.kill(previous.pid, 0); refuse('transaction-locked', 'external agy transaction owner is still running'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
        fs.unlinkSync(state.lockPath);
    }
    durableFile(state.lockPath, Buffer.from(JSON.stringify({ id: state.id, pid: process.pid })), 0o600);
    state.locked = true;
}
function unlock(state) { if (state.locked) { fs.unlinkSync(state.lockPath); state.locked = false; } }
function restoreBefore(state) {
    if (readManifest(state)?.id !== state.id) refuse('manifest-changed', 'external agy transaction ownership changed during rollback');
    stopped(state.target);
    const current = sha(fs.readFileSync(state.target));
    if (![state.beforeSha, state.afterSha].includes(current)) refuse('rollback-target-changed', 'refusing to overwrite unknown external agy bytes during rollback');
    targetUnchanged(state, current);
    if (current !== state.beforeSha) atomicBinary(state, state.before);
    targetUnchanged(state, state.beforeSha);
    signature(state.target, state.beforeSha === state.originalSha);
    if (state.previousManifest) saveManifest(state, state.previousManifest);
    else {
        fs.unlinkSync(state.manifestPath);
        if (state.createdBackup) {
            regularFile(state.backupPath);
            if (sha(fs.readFileSync(state.backupPath)) !== state.originalSha) refuse('backup-invalid', 'external agy backup changed during rollback');
            fs.unlinkSync(state.backupPath);
        }
    }
}
function executeTitlePromptTransaction(plan) {
    const state = plans.get(plan);
    if (!state || state.finished || state.executed) return failure(Object.assign(new Error('external agy plan is invalid or already used'), { code: 'plan-invalid' }));
    try {
        noLinks(state.root);
        targetUnchanged(state, state.beforeSha);
        stopped(state.target);
        if (JSON.stringify(readManifest(state)) !== JSON.stringify(state.previousManifest)) refuse('manifest-changed', 'external agy manifest changed since preparation');
        if (state.previousManifest) validManifest(state, state.previousManifest);
        fs.mkdirSync(state.root, { recursive: true });
        lock(state);
        targetUnchanged(state, state.beforeSha);
        stopped(state.target);
        if (JSON.stringify(readManifest(state)) !== JSON.stringify(state.previousManifest)) refuse('manifest-changed', 'external agy manifest changed while acquiring its transaction lock');
        if (state.previousManifest) validManifest(state, state.previousManifest);
        if (!fs.existsSync(state.backupPath)) { durableFile(state.backupPath, state.original, state.mode); state.createdBackup = true; }
        regularFile(state.backupPath);
        if (sha(fs.readFileSync(state.backupPath)) !== state.originalSha || JSON.stringify(signature(state.backupPath, true)) !== JSON.stringify(state.originalSignature)) refuse('backup-invalid', 'external agy original backup is not exact and valid');
        saveManifest(state, journal(state, state.action === 'install' ? 'installing' : 'reverting'));
        state.journaled = true;
        stopped(state.target);
        targetUnchanged(state, state.beforeSha);
        if (state.beforeSha !== state.afterSha) atomicBinary(state, state.next);
        targetUnchanged(state, state.afterSha);
        signature(state.target, state.action !== 'install');
        saveManifest(state, journal(state, state.action === 'install' ? 'installed' : 'restored'));
        unlock(state);
        state.executed = true;
        cleanup(state);
        return { ok: true, changed: true, manifestPath: state.manifestPath,
            signatureStatus: state.action === 'install' && process.platform === 'win32' ? 'HashMismatch' : 'Valid' };
    } catch (error) {
        let partial = false;
        if (state.journaled) { try { restoreBefore(state); } catch { partial = true; } }
        else if (state.createdBackup) {
            try {
                regularFile(state.backupPath);
                if (sha(fs.readFileSync(state.backupPath)) !== state.originalSha) refuse('backup-invalid', 'new external agy backup changed before rollback');
                fs.unlinkSync(state.backupPath);
            } catch { partial = true; }
        }
        if (!partial) { unlock(state); cleanup(state); state.finished = true; }
        else cleanup(state);
        return failure(error, { partial, rolledBack: !!state.journaled && !partial });
    }
}
function rollbackTitlePromptTransaction(plan) {
    const state = plans.get(plan);
    if (!state || state.finished) return failure(Object.assign(new Error('external agy plan is invalid or already used'), { code: 'plan-invalid' }));
    let began = false;
    try {
        if (state.executed || state.journaled) {
            noLinks(state.root);
            targetUnchanged(state, state.executed ? state.afterSha : sha(fs.readFileSync(state.target)));
            validManifest(state, readManifest(state));
            lock(state);
            if (readManifest(state)?.id !== state.id) refuse('manifest-changed', 'external agy transaction ownership changed while acquiring its rollback lock');
            validManifest(state, readManifest(state));
            targetUnchanged(state, state.executed ? state.afterSha : sha(fs.readFileSync(state.target)));
            began = true;
            restoreBefore(state);
            unlock(state);
        }
        cleanup(state);
        state.finished = true;
        return { ok: true, changed: !!state.executed };
    } catch (error) { if (!began) unlock(state); cleanup(state); return failure(error, { partial: began }); }
}

module.exports = { prepareExternalTitlePromptTransaction, executeTitlePromptTransaction, rollbackTitlePromptTransaction };
