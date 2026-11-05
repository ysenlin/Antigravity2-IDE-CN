'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const vm = require('node:vm');
const { MANAGED_PROFILES } = require('./managed_agy_profiles');
const { createTitlePromptCandidate } = require('./title_prompt_patch');

const ID = /^[a-f0-9]{64}$/;
const MAC_REQUIREMENT = 'anchor apple generic and certificate leaf[subject.O] = "Google LLC" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';
const sha = (bytes, algorithm = 'sha256') => crypto.createHash(algorithm).update(bytes).digest('hex');
function refuse(code, message) { throw Object.assign(new Error(message), { code }); }
function noLinks(target) {
    for (let current = path.resolve(target); ; current = path.dirname(current)) {
        let stat;
        try { stat = fs.lstatSync(current); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (stat?.isSymbolicLink()) refuse('linked-path', 'managed agy paths must not contain symbolic links');
        if (path.dirname(current) === current) break;
    }
}
function regular(target) {
    noLinks(target);
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || stat.nlink !== 1) refuse('invalid-file', 'managed agy requires ordinary files without hard links');
    return stat;
}
const owned = stat => typeof process.getuid !== 'function' || stat.uid === process.getuid();
function privateDirectory(target, allowMissing = false) {
    noLinks(target);
    let stat;
    try { stat = fs.lstatSync(target); }
    catch (error) { if (allowMissing && error.code === 'ENOENT') return false; throw error; }
    if (!stat.isDirectory() || !owned(stat) || (stat.mode & 0o077) !== 0 || fs.realpathSync(target) !== target) refuse('managed-directory-permissions', 'managed directory must be canonical, user-owned and private');
    return true;
}
function ensurePrivateDirectory(target) {
    if (!privateDirectory(target, true)) fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    privateDirectory(target);
}
function managedFile(target, executable = false) {
    const stat = regular(target);
    if (!owned(stat) || (stat.mode & 0o022) !== 0 || executable && (stat.mode & 0o100) === 0 || fs.realpathSync(target) !== target) refuse('managed-file-permissions', 'managed file must be user-owned, protected from group/world writes and executable when required');
    return stat;
}
function read(target) { regular(target); return fs.readFileSync(target); }
function managedRead(target, executable = false) { managedFile(target, executable); return fs.readFileSync(target); }
function readJSON(target) {
    try { return JSON.parse(read(target).toString('utf8')); }
    catch (error) { refuse(error.code || 'invalid-json', `invalid managed JSON: ${error.message}`); }
}
function managedJSON(target) { managedFile(target); return readJSON(target); }
function syncDir(dir) { const fd = fs.openSync(dir, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }
function durable(target, content, mode = 0o600) {
    noLinks(target); const fd = fs.openSync(target, 'wx', mode);
    // Callers provide either the one-time creation mode or an exact journal
    // mode. A recovery process's umask must not filter that decision again.
    try { fs.writeFileSync(fd, content); fs.fchmodSync(fd, mode); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function atomic(target, content, mode = 0o600, beforeAtomicReplace) {
    noLinks(target); fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    if (fs.existsSync(target)) regular(target);
    const temp = `${target}.tmp-${crypto.randomBytes(8).toString('hex')}`;
    try {
        if (process.platform === 'darwin' && fs.existsSync(target)) {
            cp.execFileSync('/bin/cp', ['-p', target, temp], { stdio: 'pipe' });
            fs.chmodSync(temp, 0o600);
            const fd = fs.openSync(temp, 'w');
            try { fs.writeFileSync(fd, content); fs.fchmodSync(fd, mode); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        } else durable(temp, content, mode);
        noLinks(target); beforeAtomicReplace?.(target, content); fs.renameSync(temp, target); syncDir(path.dirname(target));
    }
    finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
function bindingFor({ installDir, binding = {} }) {
    const result = { installDir: path.resolve(installDir), ideVersion: binding.ideVersion, commit: binding.commit,
        platform: binding.platform || process.platform, arch: binding.arch || process.arch };
    if (!MANAGED_PROFILES.some(p => p.ideVersion === result.ideVersion && p.commit === result.commit && p.platform === result.platform && p.arch === result.arch)) {
        refuse('binding-unsupported', 'managed agy does not support this IDE/platform binding');
    }
    noLinks(result.installDir); return result;
}
function managedRoot(options) {
    const binding = bindingFor(options);
    const base = options.managedBase || path.join(options.homeDir || os.homedir(), 'Library', 'Application Support', 'Antigravity IDE Chinese Patch', 'managed-agy');
    const root = options.root || path.join(base, sha(Buffer.from(JSON.stringify(binding))));
    if (!path.isAbsolute(root)) refuse('root-invalid', 'managed root must be absolute');
    noLinks(root);
    const resolved = path.resolve(root);
    privateDirectory(resolved, true); privateDirectory(path.join(resolved, 'generations'), true);
    return resolved;
}
function runtimeConfig(options) {
    return { schemaVersion: 1, root: managedRoot(options), binding: bindingFor(options), profiles: MANAGED_PROFILES };
}
function profileFor(binding, id) {
    const profile = MANAGED_PROFILES.find(p => p.id === id && p.platform === binding.platform && p.arch === binding.arch
        && p.ideVersion === binding.ideVersion && p.commit === binding.commit);
    if (!profile) refuse('profile-unsupported', 'generation profile is not supported');
    return profile;
}
function verifySignature(target, official) {
    const args = ['--verify', '--strict', '--verbose=2'];
    if (official) args.push('-R', '=' + MAC_REQUIREMENT);
    const checked = cp.spawnSync('/usr/bin/codesign', [...args, target], { encoding: 'utf8', timeout: 30000 });
    if (checked.error || checked.status !== 0) refuse('signature-invalid', 'managed agy codesign strict verification failed');
    if (!official) {
        const shown = cp.spawnSync('/usr/bin/codesign', ['--display', '--verbose=4', target], { encoding: 'utf8', timeout: 30000 });
        if (shown.error || shown.status !== 0 || !/^Signature=adhoc$/m.test(`${shown.stdout}\n${shown.stderr}`)) refuse('signature-invalid', 'managed title candidate must have a local ad-hoc signature');
    }
}

// The executable contains a prefixed ZIP followed by Mach-O signature data. Never
// expand paths; only the unique bounded main.js entry is decompressed in memory.
function extractMainJS(binary, expectedSha256) {
    if (!Buffer.isBuffer(binary) || binary.length > 512 * 1024 * 1024) refuse('zip-size', 'managed binary exceeds the ZIP input limit');
    const candidates = [];
    const minimum = Math.max(0, binary.length - 64 * 1024 * 1024);
    for (let end = binary.lastIndexOf(Buffer.from('504b0506', 'hex')); end >= minimum && end >= 0;
        end = end === 0 ? -1 : binary.lastIndexOf(Buffer.from('504b0506', 'hex'), end - 1)) {
        if (end + 22 > binary.length) continue;
        const count = binary.readUInt16LE(end + 10), length = binary.readUInt32LE(end + 12), offset = binary.readUInt32LE(end + 16);
        if (binary.readUInt16LE(end + 4) || binary.readUInt16LE(end + 6) || binary.readUInt16LE(end + 8) !== count
            || count === 0xffff || count < 1 || count > 10000 || length === 0xffffffff || offset === 0xffffffff
            || length > 4 * 1024 * 1024 || end + 22 + binary.readUInt16LE(end + 20) > binary.length) continue;
        const start = end - length, prefix = start - offset;
        if (prefix < 0 || start < 0) continue;
        let cursor = start, entry, valid = true;
        for (let index = 0; index < count; index++) {
            if (cursor + 46 > end || binary.readUInt32LE(cursor) !== 0x02014b50) { valid = false; break; }
            const flags = binary.readUInt16LE(cursor + 8), method = binary.readUInt16LE(cursor + 10);
            const compressed = binary.readUInt32LE(cursor + 20), size = binary.readUInt32LE(cursor + 24);
            const nameLength = binary.readUInt16LE(cursor + 28), extraLength = binary.readUInt16LE(cursor + 30), commentLength = binary.readUInt16LE(cursor + 32);
            const next = cursor + 46 + nameLength + extraLength + commentLength;
            if (next > end || binary.readUInt16LE(cursor + 34) || compressed === 0xffffffff || size === 0xffffffff) { valid = false; break; }
            const name = binary.toString('utf8', cursor + 46, cursor + 46 + nameLength);
            if (name === 'main.js') {
                if (entry) refuse('zip-ambiguous', 'multiple main.js entries are not allowed');
                entry = { flags, method, compressed, size, local: prefix + binary.readUInt32LE(cursor + 42), crc: binary.readUInt32LE(cursor + 16) };
            }
            cursor = next;
        }
        if (!valid || cursor !== end || !entry) continue;
        const e = entry, local = e.local;
        if (e.flags & ~0x0808 || ![0, 8].includes(e.method) || e.compressed > 16 * 1024 * 1024 || e.size > 32 * 1024 * 1024
            || local < prefix || local + 30 > start || binary.readUInt32LE(local) !== 0x04034b50
            || binary.readUInt16LE(local + 6) !== e.flags || binary.readUInt16LE(local + 8) !== e.method) refuse('zip-entry-invalid', 'unsupported or invalid main.js ZIP entry');
        const nameLength = binary.readUInt16LE(local + 26), extraLength = binary.readUInt16LE(local + 28);
        const data = local + 30 + nameLength + extraLength;
        if (binary.toString('utf8', local + 30, local + 30 + nameLength) !== 'main.js' || data + e.compressed > start) refuse('zip-entry-invalid', 'main.js ZIP bounds do not match');
        if (!(e.flags & 8) && (binary.readUInt32LE(local + 18) !== e.compressed || binary.readUInt32LE(local + 22) !== e.size || binary.readUInt32LE(local + 14) !== e.crc)) refuse('zip-entry-invalid', 'main.js local ZIP metadata differs');
        let source;
        try { source = e.method === 0 ? Buffer.from(binary.subarray(data, data + e.compressed)) : zlib.inflateRawSync(binary.subarray(data, data + e.compressed), { maxOutputLength: 32 * 1024 * 1024 }); }
        catch { refuse('zip-decompression', 'main.js ZIP decompression failed'); }
        if (source.length !== e.size || sha(source) !== expectedSha256) refuse('source-identity', 'main.js does not match the supported source identity');
        candidates.push(source);
    }
    if (candidates.length !== 1) refuse('zip-ambiguous', 'managed binary must contain exactly one supported frontend ZIP');
    return candidates[0];
}
function generationID(manifest) {
    return sha(Buffer.from(JSON.stringify({ binding: manifest.binding, profileID: manifest.profileID,
        runtimeSha512: manifest.runtimeSha512, cacheSha256: manifest.cacheSha256, rulesSha256: manifest.rulesSha256, titleStatus: manifest.title.status })));
}
function generationPath(root, id) {
    if (!ID.test(id || '')) refuse('generation-id', 'invalid managed generation ID');
    return path.join(root, 'generations', id);
}
function verifyGeneration(options) {
    const config = runtimeConfig(options), dir = generationPath(config.root, options.generationID);
    privateDirectory(config.root); privateDirectory(path.join(config.root, 'generations')); privateDirectory(dir);
    const manifest = managedJSON(path.join(dir, 'manifest.json'));
    const p = profileFor(config.binding, manifest.profileID);
    if (manifest.schemaVersion !== 1 || manifest.generationID !== options.generationID || JSON.stringify(manifest.binding) !== JSON.stringify(config.binding)
        || manifest.version !== p.version || manifest.originalSha512 !== p.officialSha512 || !p.runtimeSha512.includes(manifest.runtimeSha512)
        || manifest.sourceSha256 !== p.sourceSha256 || manifest.cacheSha256 !== p.cacheSha256 || manifest.rulesSha256 !== p.rulesSha256
        || !['applied', 'not_applied'].includes(manifest.title?.status) || generationID(manifest) !== options.generationID
        || (manifest.title.status === 'not_applied') !== (manifest.runtimeSha512 === p.officialSha512)) refuse('generation-mismatch', 'managed manifest does not match the supported immutable profile or IDE binding');
    for (const name of ['original.bin', 'agy', 'main.js']) managedFile(path.join(dir, name), name === 'agy');
    if (sha(managedRead(path.join(dir, 'original.bin')), 'sha512') !== p.officialSha512 || sha(managedRead(path.join(dir, 'agy'), true), 'sha512') !== manifest.runtimeSha512
        || sha(managedRead(path.join(dir, 'main.js'))) !== p.cacheSha256) refuse('generation-content', 'managed generation contents changed');
    verifySignature(path.join(dir, 'original.bin'), true); verifySignature(path.join(dir, 'agy'), manifest.runtimeSha512 === p.officialSha512);
    return { ...config, generationID: options.generationID, manifest, path: path.join(dir, 'agy'), cachePath: path.join(dir, 'main.js') };
}
function inspectManaged(options) {
    const config = runtimeConfig(options);
    if (fs.existsSync(path.join(config.root, 'transaction.fence.json')) || fs.existsSync(path.join(config.root, 'transaction.journal.json')) || fs.existsSync(path.join(config.root, 'transaction.lock'))) refuse('recovery-required', 'managed transaction requires explicit recovery');
    const pointer = path.join(config.root, 'active.json');
    noLinks(pointer);
    if (!fs.existsSync(pointer)) return { ...config, active: null };
    const active = managedJSON(pointer);
    if (active.schemaVersion !== 1 || Object.keys(active).sort().join(',') !== 'generationID,schemaVersion') refuse('active-invalid', 'invalid managed active pointer');
    return { ...config, active: verifyGeneration({ ...options, generationID: active.generationID }) };
}
function prepareGeneration(options) {
    const config = runtimeConfig(options), source = read(options.sourcePath);
    const p = MANAGED_PROFILES.find(profile => profile.officialSha512 === sha(source, 'sha512'));
    if (!p) refuse('official-identity', 'imported agy is not a supported official original');
    profileFor(config.binding, p.id); verifySignature(options.sourcePath, true);
    if (sha(Buffer.from(JSON.stringify(options.rules))) !== p.rulesSha256) refuse('rules-identity', 'managed frontend rules differ from the supported profile');
    const sourceJS = extractMainJS(source, p.sourceSha256);
    const cache = options.compileHubSource(sourceJS, options.rules, p.sourceSha256);
    if (!Buffer.isBuffer(cache) || sha(cache) !== p.cacheSha256) refuse('cache-identity', 'compiled managed frontend differs from the supported cache');
    new vm.Script(cache.toString('utf8'));
    ensurePrivateDirectory(config.root); ensurePrivateDirectory(path.join(config.root, 'generations'));
    syncDir(config.root);
    const staging = fs.mkdtempSync(path.join(config.root, '.prepare-'));
    try {
        durable(path.join(staging, 'original.bin'), source, 0o700);
        let runtime = source, title = { status: 'not_applied', reason: 'title patch disabled' };
        if (options.title !== false) {
            try {
                runtime = createTitlePromptCandidate(source); durable(path.join(staging, 'agy'), runtime, 0o700);
                const signed = cp.spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', path.join(staging, 'agy')], { encoding: 'utf8', timeout: 30000 });
                if (signed.error || signed.status !== 0) refuse('title-signing', 'title candidate ad-hoc signing failed');
                runtime = read(path.join(staging, 'agy'));
                if (!p.runtimeSha512.includes(sha(runtime, 'sha512'))) refuse('title-identity', 'title candidate differs from the supported signed identity');
                verifySignature(path.join(staging, 'agy'), false); title = { status: 'applied', reason: null };
            } catch (error) {
                if (error.code && !['title-signing', 'title-identity', 'signature-invalid'].includes(error.code)) throw error;
                runtime = source; title = { status: 'not_applied', reason: error.code || 'title-transform-failed' };
            }
        }
        if (fs.existsSync(path.join(staging, 'agy'))) fs.unlinkSync(path.join(staging, 'agy'));
        durable(path.join(staging, 'agy'), runtime, 0o700); durable(path.join(staging, 'main.js'), cache);
        const manifest = { schemaVersion: 1, profileID: p.id, binding: config.binding, version: p.version, originalSha512: p.officialSha512,
            runtimeSha512: sha(runtime, 'sha512'), sourceSha256: p.sourceSha256, cacheSha256: p.cacheSha256, rulesSha256: p.rulesSha256,
            title, migration: options.migration || { source: 'official-import' } };
        manifest.generationID = generationID(manifest); durable(path.join(staging, 'manifest.json'), json(manifest)); syncDir(staging);
        const target = generationPath(config.root, manifest.generationID);
        noLinks(target);
        privateDirectory(config.root); privateDirectory(path.join(config.root, 'generations')); privateDirectory(staging);
        for (const name of ['original.bin', 'manifest.json', 'main.js', 'agy']) managedFile(path.join(staging, name), name === 'agy');
        if (fs.existsSync(target)) verifyGeneration({ ...options, generationID: manifest.generationID });
        else { fs.renameSync(staging, target); syncDir(path.dirname(target)); }
        return verifyGeneration({ ...options, generationID: manifest.generationID });
    } finally { if (fs.existsSync(staging)) fs.rmSync(staging, { recursive: true }); }
}

function assertStopped(options) {
    if (typeof options.isProcessRunning !== 'function' || options.isProcessRunning() !== false) refuse('process-running', 'IDE and related managed processes must be confirmed stopped');
}
function inRoot(target, root) { return target.startsWith(path.resolve(root) + path.sep); }
function permittedTarget(target, options) {
    const app = path.resolve(options.installDir, '../../..');
    return target === app || inRoot(target, app) || (options.allowedTargets || []).includes(target);
}
function fileState(target) { noLinks(target); return fs.existsSync(target) ? { hash: sha(read(target)), mode: fs.statSync(target).mode & 0o777 } : { hash: null, mode: 0o600 }; }
function compareState(target, hash) { return fileState(target).hash === hash; }
function journalPaths(root) { return { lock: path.join(root, 'transaction.lock'), fence: path.join(root, 'transaction.fence.json'), journal: path.join(root, 'transaction.journal.json') }; }
function quarantineValue(target) {
    noLinks(target);
    const result = cp.spawnSync('/usr/bin/xattr', ['-px', 'com.apple.quarantine', target], { encoding: 'utf8', timeout: 30000, maxBuffer: 65536 });
    if (result.error || (result.status !== 0 && !result.stderr.trim().endsWith('No such xattr: com.apple.quarantine'))) refuse('metadata-query', 'quarantine metadata state is unknown');
    if (result.status !== 0) return null;
    const value = result.stdout.replace(/\s/g, '').toLowerCase();
    if (!/^(?:[a-f0-9]{2}){1,32768}$/.test(value)) refuse('metadata-query', 'invalid quarantine metadata');
    return value;
}
function assertMetadataState(record) {
    const current = quarantineValue(record.target);
    if (current !== record.before && current !== record.after) refuse('recovery-conflict', 'external quarantine changes block managed recovery');
}
function writeMetadata(record, phase) {
    const value = record[phase], current = quarantineValue(record.target);
    if (current !== record.before && current !== record.after) refuse('recovery-conflict', 'external quarantine changes block managed publication');
    if (current === value) return;
    const args = value === null ? ['-d', 'com.apple.quarantine', record.target] : ['-wx', 'com.apple.quarantine', value, record.target];
    const result = cp.spawnSync('/usr/bin/xattr', args, { encoding: 'utf8', timeout: 30000 });
    if (result.error || result.status !== 0) refuse('metadata-write', 'quarantine metadata publication failed');
    const fd = fs.openSync(record.target, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function beginTransaction(options) {
    const config = runtimeConfig(options), root = config.root, paths = journalPaths(root);
    assertStopped(options); ensurePrivateDirectory(root);
    ensurePrivateDirectory(path.join(root, 'transactions'));
    if (fs.existsSync(paths.fence) || fs.existsSync(paths.journal)) refuse('recovery-required', 'unfinished managed transaction must be recovered first');
    const id = crypto.randomBytes(16).toString('hex');
    try { durable(paths.lock, json({ schemaVersion: 1, id, pid: process.pid })); }
    catch (error) { refuse(error.code === 'EEXIST' ? 'transaction-locked' : error.code, 'managed transaction lock is held; use explicit recovery for a dead owner'); }
    const dir = path.join(root, 'transactions', id); ensurePrivateDirectory(dir);
    syncDir(path.dirname(dir)); syncDir(root);
    try {
        const activePath = path.join(root, 'active.json'), beforeActive = fs.existsSync(activePath) ? managedRead(activePath) : null;
        const activeMode = beforeActive ? fs.statSync(activePath).mode & 0o777 : 0o600;
        const records = (options.files || []).map((entry, index) => {
            const target = path.resolve(entry.target);
            if (!permittedTarget(target, options)) refuse('transaction-target', 'journal target is outside the known installation files');
            const before = fileState(target), after = entry.after === null ? null : Buffer.from(entry.after);
            if (entry.beforeSha256 !== undefined && entry.beforeSha256 !== before.hash) refuse('target-changed', 'transaction source changed since candidate preparation');
            if (before.hash !== null) durable(path.join(dir, `${index}.before`), read(target));
            if (after !== null) durable(path.join(dir, `${index}.after`), after);
            return { target, beforeSha256: before.hash, afterSha256: after === null ? null : sha(after), beforeMode: before.mode, mode: entry.mode ?? before.mode, index };
        });
        if (beforeActive) durable(path.join(dir, 'active.before'), beforeActive);
        const next = options.generationID ? json({ schemaVersion: 1, generationID: options.generationID }) : null;
        if (options.generationID) verifyGeneration({ ...options, generationID: options.generationID });
        if (next) durable(path.join(dir, 'active.after'), next);
        syncDir(dir);
        const metadata = (options.metadata || []).map(record => {
            if (!permittedTarget(record.target, options) || quarantineValue(record.target) !== record.before
                || ![record.before, record.after].every(value => value === null || /^(?:[a-f0-9]{2}){1,32768}$/.test(value))) refuse('metadata-changed', 'candidate quarantine metadata changed');
            return { target: record.target, before: record.before, after: record.after };
        });
        const journal = { schemaVersion: 1, id, binding: config.binding, state: 'prepared', records, metadata,
            activeBeforeSha256: beforeActive ? sha(beforeActive) : null, activeAfterSha256: next ? sha(next) : null,
            activeBeforeMode: activeMode, activeAfterMode: activeMode };
        atomic(paths.journal, json(journal)); atomic(paths.fence, json({ schemaVersion: 1, id })); assertStopped(options);
        return { ...options, root, id, journal };
    } catch (error) {
        if (!fs.existsSync(paths.fence) && !fs.existsSync(paths.journal)) fs.unlinkSync(paths.lock);
        throw error;
    }
}
function loadTransaction(options) {
    const config = runtimeConfig(options), paths = journalPaths(config.root), journal = managedJSON(paths.journal);
    const fence = fs.existsSync(paths.fence) ? managedJSON(paths.fence) : { schemaVersion: 1, id: journal.id };
    if (journal.schemaVersion !== 1 || !/^[a-f0-9]{32}$/.test(journal.id || '') || fence.schemaVersion !== 1 || fence.id !== journal.id
        || JSON.stringify(journal.binding) !== JSON.stringify(config.binding) || !['prepared', 'committed', 'restored'].includes(journal.state)
        || !Array.isArray(journal.records) || !Array.isArray(journal.metadata)) refuse('journal-invalid', 'managed recovery journal/fence is invalid');
    const seen = new Set();
    for (const [index, record] of journal.records.entries()) {
        if (record.index !== index || !path.isAbsolute(record.target || '') || !permittedTarget(record.target, options) || seen.has(record.target)
            || ![record.beforeSha256, record.afterSha256].every(h => h === null || ID.test(h)) || ![record.mode, record.beforeMode].every(mode => Number.isInteger(mode) && mode >= 0 && mode <= 0o777)) refuse('journal-invalid', 'invalid managed journal record');
        seen.add(record.target);
    }
    for (const record of journal.metadata) if (!path.isAbsolute(record.target || '') || !permittedTarget(record.target, options)
        || ![record.before, record.after].every(value => value === null || /^(?:[a-f0-9]{2}){1,32768}$/.test(value))) refuse('journal-invalid', 'invalid quarantine journal');
    if (![journal.activeBeforeSha256, journal.activeAfterSha256].every(h => h === null || ID.test(h))) refuse('journal-invalid', 'invalid managed pointer journal');
    if (![journal.activeBeforeMode, journal.activeAfterMode].every(mode => Number.isInteger(mode) && mode >= 0 && mode <= 0o777)) refuse('journal-invalid', 'invalid managed pointer mode journal');
    privateDirectory(path.join(config.root, 'transactions')); privateDirectory(path.join(config.root, 'transactions', journal.id));
    if (!fs.existsSync(paths.fence)) atomic(paths.fence, json(fence));
    return { ...options, root: config.root, id: journal.id, journal };
}
function assertRecordState(record) {
    const state = fileState(record.target);
    if (!(state.hash === record.beforeSha256 && (state.hash === null || record.beforeMode === undefined || state.mode === record.beforeMode))
        && !(state.hash === record.afterSha256 && (state.hash === null || record.mode === undefined || state.mode === record.mode))) refuse('recovery-conflict', `external changes block managed recovery: ${record.target}`);
}
function assertTransactionControl(transaction) {
    privateDirectory(transaction.root);
    const paths = journalPaths(transaction.root), journal = managedJSON(paths.journal), fence = managedJSON(paths.fence), lock = managedJSON(paths.lock);
    if (JSON.stringify(journal) !== JSON.stringify(transaction.journal) || fence.schemaVersion !== 1 || fence.id !== transaction.id
        || lock.schemaVersion !== 1 || lock.id !== transaction.id || lock.pid !== process.pid) refuse('transaction-control-changed', 'managed transaction control files changed externally');
}
function writeState(target, hash, payload, mode, beforeAtomicReplace) {
    noLinks(target);
    if (hash === null) { beforeAtomicReplace?.(target, null); if (fs.existsSync(target)) { regular(target); fs.unlinkSync(target); syncDir(path.dirname(target)); } return; }
    if (sha(managedRead(payload)) !== hash) refuse('journal-content', 'managed recovery payload was modified');
    atomic(target, managedRead(payload), mode, beforeAtomicReplace);
}
function assertJournalImage(record, target, content, phase) {
    const expected = phase === 'before' ? record?.beforeSha256 : record?.afterSha256;
    if (!record || record.target !== target || (content === null ? null : sha(Buffer.from(content))) !== expected) refuse('transaction-write-undeclared', 'atomic replacement does not match a declared journal image');
    assertRecordState(record);
}
function assertTransactionWrite(transaction, target, content) {
    assertTransactionControl(transaction);
    assertJournalImage(transaction.journal.records.find(entry => entry.target === target), target, content, 'after');
}
function publishTransactionFiles(transaction, targets) {
    assertStopped(transaction); assertTransactionControl(transaction);
    const chosen = targets ? new Set(targets) : null;
    const records = transaction.journal.records.filter(record => !chosen || chosen.has(record.target));
    records.forEach(assertRecordState);
    for (const record of records) {
        writeState(record.target, record.afterSha256, path.join(transaction.root, 'transactions', transaction.id, `${record.index}.after`), record.mode,
            (target, content) => assertTransactionWrite(transaction, target, content));
    }
}
function publishTransactionMetadata(transaction) {
    assertStopped(transaction); assertTransactionControl(transaction); transaction.journal.metadata.forEach(assertMetadataState);
    transaction.journal.metadata.forEach(record => writeMetadata(record, 'after'));
}
function activateTransaction(transaction) {
    assertStopped(transaction); assertTransactionControl(transaction);
    runtimeConfig(transaction);
    if (transaction.journal.activeAfterSha256 !== null) {
        const next = managedJSON(path.join(transaction.root, 'transactions', transaction.id, 'active.after'));
        verifyGeneration({ ...transaction, generationID: next.generationID });
    }
    for (const record of transaction.journal.records) {
        const state = fileState(record.target);
        if (state.hash !== record.afterSha256 || (state.hash !== null && state.mode !== record.mode)) refuse('transaction-incomplete', 'app files are not the verified candidate');
    }
    for (const record of transaction.journal.metadata) if (quarantineValue(record.target) !== record.after) refuse('transaction-incomplete', 'candidate quarantine metadata was not published');
    const target = path.join(transaction.root, 'active.json');
    if (fs.existsSync(target)) managedFile(target);
    const pointer = { target, beforeSha256: transaction.journal.activeBeforeSha256, afterSha256: transaction.journal.activeAfterSha256,
        beforeMode: transaction.journal.activeBeforeMode, mode: transaction.journal.activeAfterMode };
    assertRecordState(pointer);
    writeState(target, transaction.journal.activeAfterSha256, path.join(transaction.root, 'transactions', transaction.id, 'active.after'), transaction.journal.activeAfterMode,
        (file, content) => assertJournalImage(pointer, file, content, 'after'));
    transaction.journal.state = 'committed'; atomic(journalPaths(transaction.root).journal, json(transaction.journal));
}
function finishTransaction(transaction) {
    const paths = journalPaths(transaction.root);
    if (!['committed', 'restored'].includes(transaction.journal.state)) refuse('transaction-incomplete', 'managed transaction has not reached a terminal state');
    const diskJournal = managedJSON(paths.journal), fence = managedJSON(paths.fence), lock = managedJSON(paths.lock);
    if (JSON.stringify(diskJournal) !== JSON.stringify(transaction.journal) || fence.id !== transaction.id || lock.id !== transaction.id) refuse('transaction-control-changed', 'managed transaction control files changed before cleanup');
    // Keep the durable journal/payload as audit evidence; remove the startup fence last.
    const history = path.join(transaction.root, 'transactions', transaction.id, 'journal.json');
    if (fs.existsSync(history)) managedFile(history);
    atomic(history, json(transaction.journal));
    fs.unlinkSync(paths.journal); fs.unlinkSync(paths.lock); syncDir(transaction.root);
    fs.unlinkSync(paths.fence); syncDir(transaction.root);
}
function recoverTransactionLocked(options) {
    assertStopped(options); const root = managedRoot(options), paths = journalPaths(root);
    if (!fs.existsSync(paths.journal)) {
        if (fs.existsSync(paths.fence)) {
            const fence = managedJSON(paths.fence);
            if (fence.schemaVersion !== 1 || !/^[a-f0-9]{32}$/.test(fence.id || '')) refuse('journal-missing', 'managed fence has no valid recovery journal');
            privateDirectory(path.join(root, 'transactions')); privateDirectory(path.join(root, 'transactions', fence.id));
            const history = managedJSON(path.join(root, 'transactions', fence.id, 'journal.json'));
            if (history.id !== fence.id || !['committed', 'restored'].includes(history.state)) refuse('journal-missing', 'managed fence has no terminal recovery journal');
            atomic(paths.journal, json(history));
            if (!fs.existsSync(paths.lock)) durable(paths.lock, json({ schemaVersion: 1, id: history.id, pid: process.pid }));
            return recoverTransactionLocked(options);
        }
        if (!fs.existsSync(paths.lock)) return { ok: true, changed: false };
        const lock = managedJSON(paths.lock);
        if (lock.schemaVersion !== 1 || !Number.isInteger(lock.pid) || lock.pid < 1) refuse('lock-invalid', 'managed lock is invalid');
        try { process.kill(lock.pid, 0); refuse('transaction-locked', 'managed transaction owner is still running'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
        fs.unlinkSync(paths.lock); syncDir(root); return { ok: true, changed: true, state: 'orphan-lock-removed' };
    }
    const transaction = loadTransaction(options), journal = transaction.journal;
    const lock = managedJSON(paths.lock);
    if (lock.schemaVersion !== 1 || lock.id !== transaction.id || !Number.isInteger(lock.pid) || lock.pid < 1) refuse('lock-invalid', 'managed recovery lock is invalid');
    if (lock.pid !== process.pid) {
        try { process.kill(lock.pid, 0); refuse('transaction-locked', 'managed transaction owner is still running'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    const pointer = { target: path.join(root, 'active.json'), beforeSha256: journal.activeBeforeSha256, afterSha256: journal.activeAfterSha256,
        beforeMode: journal.activeBeforeMode, mode: journal.activeAfterMode };
    if (fs.existsSync(pointer.target)) managedFile(pointer.target);
    journal.records.forEach(assertRecordState); assertRecordState(pointer); journal.metadata.forEach(assertMetadataState);
    if (journal.state !== 'committed') {
        // Validate all payloads before the first recovery write.
        for (const r of journal.records) if (r.beforeSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, `${r.index}.before`))) !== r.beforeSha256) refuse('journal-content', 'managed rollback payload changed');
        if (pointer.beforeSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, 'active.before'))) !== pointer.beforeSha256) refuse('journal-content', 'managed pointer rollback payload changed');
        for (const r of [...journal.records].reverse()) writeState(r.target, r.beforeSha256, path.join(root, 'transactions', transaction.id, `${r.index}.before`), r.beforeMode,
            (target, content) => assertJournalImage(r, target, content, 'before'));
        writeState(pointer.target, pointer.beforeSha256, path.join(root, 'transactions', transaction.id, 'active.before'), pointer.beforeMode,
            (target, content) => assertJournalImage(pointer, target, content, 'before'));
        journal.metadata.forEach(record => writeMetadata(record, 'before'));
        journal.state = 'restored'; atomic(paths.journal, json(journal));
    } else {
        // A commit may have reached the pointer before a core error rolled back a
        // subset of files. All targets were preflighted above; complete the known
        // signed after image rather than exposing a mixed generation.
        for (const r of journal.records) if (r.afterSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, `${r.index}.after`))) !== r.afterSha256) refuse('journal-content', 'managed completion payload changed');
        if (pointer.afterSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, 'active.after'))) !== pointer.afterSha256) refuse('journal-content', 'managed completion pointer changed');
        for (const r of journal.records) writeState(r.target, r.afterSha256, path.join(root, 'transactions', transaction.id, `${r.index}.after`), r.mode,
            (target, content) => assertJournalImage(r, target, content, 'after'));
        writeState(pointer.target, pointer.afterSha256, path.join(root, 'transactions', transaction.id, 'active.after'), pointer.mode,
            (target, content) => assertJournalImage(pointer, target, content, 'after'));
        journal.metadata.forEach(record => writeMetadata(record, 'after'));
    }
    for (const record of [...journal.records, pointer]) {
        const expectedHash = journal.state === 'committed' ? record.afterSha256 : record.beforeSha256;
        const expectedMode = journal.state === 'committed' ? record.mode : record.beforeMode;
        const actual = fileState(record.target);
        if (actual.hash !== expectedHash || actual.hash !== null && actual.mode !== expectedMode) refuse('recovery-incomplete', 'managed recovery did not reproduce the exact journaled state');
    }
    options.verifyRecoveredFileSet?.();
    finishTransaction(transaction); return { ok: true, changed: true, state: journal.state };
}
function recoverTransaction(options) {
    assertStopped(options);
    const root = managedRoot(options);
    if (!fs.existsSync(root)) return { ok: true, changed: false };
    const guard = path.join(root, 'recovery.guard');
    noLinks(guard); if (fs.existsSync(guard)) managedFile(guard);
    if (process.platform === 'darwin') {
        // macOS provides an atomic PID dot-lock with dead-owner detection. Keep
        // this separate from the durable transaction lock so crash evidence is
        // never discarded merely to claim recovery ownership.
        const claimed = cp.spawnSync('/usr/bin/shlock', ['-p', String(process.pid), '-f', guard], { encoding: 'utf8', timeout: 5000 });
        if (claimed.error || claimed.status !== 0) refuse('recovery-locked', 'another managed recovery owns the recovery lock');
        fs.chmodSync(guard, 0o600); syncDir(root);
    } else {
        try { durable(guard, Buffer.from(String(process.pid) + '\n')); }
        catch { refuse('recovery-locked', 'another managed recovery owns the recovery lock'); }
    }
    const guardIdentity = managedFile(guard);
    try { return recoverTransactionLocked(options); }
    finally {
        const currentIdentity = managedFile(guard);
        if (currentIdentity.dev !== guardIdentity.dev || currentIdentity.ino !== guardIdentity.ino
            || read(guard).toString('utf8').trim() !== String(process.pid)) refuse('recovery-lock-changed', 'managed recovery ownership changed externally');
        fs.unlinkSync(guard); syncDir(root);
    }
}

function findOfficialSource(options) {
    const config = runtimeConfig(options);
    const shared = options.sharedPath || path.join(options.homeDir || os.homedir(), '.gemini', 'bin', 'agy');
    if (options.sourcePath) return { sourcePath: options.sourcePath, migration: { source: 'official-import' } };
    if (fs.existsSync(shared) && MANAGED_PROFILES.some(p => p.officialSha512 === sha(read(shared), 'sha512'))) return { sourcePath: shared, migration: { source: 'official-import' } };
    const legacyRoot = path.join(options.backupRoot, 'agy-title-' + sha(Buffer.from(shared)));
    const manifestPath = path.join(legacyRoot, 'manifest.json');
    if (!fs.existsSync(manifestPath)) refuse('official-source-missing', 'no supported official agy original is available; use --managed-source with --update-managed');
    const manifestBytes = read(manifestPath), manifest = readJSON(manifestPath);
    const p = MANAGED_PROFILES.find(profile => profile.officialSha512 === manifest.originalSha512);
    if (manifest.schemaVersion !== 1 || manifest.target !== shared || manifest.backup !== 'original.bin'
        || manifest.binding?.ideVersion !== config.binding.ideVersion || manifest.binding?.commit !== config.binding.commit || manifest.binding?.patchVersion !== '2.6.0.1'
        || !['installed', 'restored'].includes(manifest.state) || !p || !p.runtimeSha512.includes(manifest.candidateSha512)) refuse('legacy-binding', 'legacy official backup does not match the supported target and IDE binding');
    const originalPath = path.join(legacyRoot, 'original.bin');
    if (sha(read(originalPath), 'sha512') !== p.officialSha512) refuse('legacy-content', 'legacy official original content changed');
    verifySignature(originalPath, true);
    return { sourcePath: originalPath, migration: { source: 'legacy-backup', legacyManifestSha256: sha(manifestBytes) } };
}

function resolvePlatformBinary(manifest, platform = 'darwin', arch = 'arm64') {
    if (manifest?.url) return { url: manifest.url, sha512: manifest.sha512, sha256: manifest.sha256 };
    const exact = manifest?.binaries?.[`${platform}-${arch}`];
    if (exact) return exact;
    const key = `${platform === 'win32' ? 'windows' : platform}-${['arm64', 'aarch64'].includes(arch) ? 'arm' : arch}`;
    return manifest?.platforms?.[key] ?? manifest?.binaries?.[key];
}
function matchesPinnedDigests(binary, pins) {
    let supplied = false;
    for (const [algorithm, length] of [['sha512', 128], ['sha256', 64]]) {
        const value = binary?.[algorithm];
        if (value === undefined || value === null) continue;
        supplied = true;
        if (typeof value !== 'string' || !new RegExp(`^[a-f0-9]{${length}}$`).test(value) || value !== pins[algorithm]) return false;
    }
    return supplied;
}
function resolveSupportedAsset(manifest, binding) {
    const binary = resolvePlatformBinary(manifest, binding.platform, binding.arch);
    for (const profile of MANAGED_PROFILES) {
        if (profile.version !== manifest?.version || profile.platform !== binding.platform || profile.arch !== binding.arch
            || profile.ideVersion !== binding.ideVersion || profile.commit !== binding.commit) continue;
        if (matchesPinnedDigests(binary, { sha512: profile.officialSha512, sha256: profile.officialSha256 })) return { profile, binary, kind: 'raw' };
        if (profile.transport && matchesPinnedDigests(binary, profile.transport)) return { profile, binary, kind: 'transport' };
    }
    refuse('available_unsupported', `official version ${typeof manifest?.version === 'string' ? manifest.version : 'unknown'} is available but unsupported; active generation is retained`);
}
function validateTransportListing(listing, transport) {
    const lines = listing.trim().split(/\r?\n/);
    const entry = transport.entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ordinary = new RegExp(`^-[rwxstST-]{9}\\s+\\d+\\s+\\S+\\s+\\S+\\s+(\\d+)\\s+.+\\s+${entry}$`).exec(lines[0]);
    if (lines.length !== 1 || !ordinary || Number(ordinary[1]) !== transport.maxRawBytes) refuse('transport-entry', 'official archive must contain only its unique fixed ordinary-file entry');
}
function extractSupportedTransport(archivePath, profile) {
    if (!MANAGED_PROFILES.includes(profile) || profile.transport?.format !== 'tar.gz') refuse('transport-profile', 'transport extraction requires a source-maintained supported profile');
    const transport = profile.transport, stat = regular(archivePath);
    if (stat.size > transport.maxArchiveBytes) refuse('transport-size', 'official archive exceeds its fixed size limit');
    const archive = read(archivePath);
    if (sha(archive, 'sha512') !== transport.sha512 || sha(archive) !== transport.sha256) refuse('transport-identity', 'official archive does not match its pinned transport identity');
    let listing;
    try { listing = cp.execFileSync('/usr/bin/tar', ['-tzvf', archivePath], { encoding: 'utf8', timeout: 30000, maxBuffer: 65536 }); }
    catch { refuse('transport-list', 'official archive listing failed or exceeded its bound'); }
    validateTransportListing(listing, transport);
    let raw;
    try { raw = cp.execFileSync('/usr/bin/tar', ['-xOf', archivePath, '--', transport.entry], { timeout: 30000, maxBuffer: transport.maxRawBytes + 1 }); }
    catch { refuse('transport-extract', 'official archive extraction failed or exceeded its output bound'); }
    if (raw.length !== transport.maxRawBytes || sha(raw, 'sha512') !== profile.officialSha512 || sha(raw) !== profile.officialSha256) refuse('transport-raw-identity', 'extracted agy does not match the supported official raw identity');
    return raw;
}
function downloadSupportedOriginal(options) {
    const config = runtimeConfig(options);
    const fetchScript = `const fs=require('node:fs');(async()=>{const r=await fetch(process.argv[1],{signal:AbortSignal.timeout(30000),redirect:'error'});if(r.status!==200)throw Error('HTTP '+r.status);const limit=Number(process.argv[3]);let n=0;const chunks=[];for await(const b of r.body){n+=b.length;if(n>limit)throw Error('response limit');chunks.push(b)}const bytes=Buffer.concat(chunks);if(process.argv[2]==='-')process.stdout.write(bytes);else{const fd=fs.openSync(process.argv[2],'wx',0o700);try{fs.writeFileSync(fd,bytes);fs.fchmodSync(fd,0o700);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}})().catch(e=>{console.error(e.message);process.exitCode=1});`;
    const base = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app';
    const endpoint = base + '/manifests/darwin_arm64.json';
    let manifest, asset;
    if (options.transportSourcePath) {
        const limit = Math.max(...MANAGED_PROFILES.filter(p => p.platform === config.binding.platform && p.arch === config.binding.arch).map(p => p.transport?.maxArchiveBytes || 0));
        if (regular(options.transportSourcePath).size > limit) refuse('transport-size', 'local official archive exceeds the supported transport size limit');
        const digest = sha(read(options.transportSourcePath), 'sha512');
        const profile = MANAGED_PROFILES.find(p => p.transport?.sha512 === digest && p.platform === config.binding.platform && p.arch === config.binding.arch);
        if (!profile) refuse('transport-identity', 'local archive is not a pinned supported transport');
        asset = { profile, kind: 'transport' };
    } else {
        try { manifest = JSON.parse(cp.execFileSync(process.execPath, ['-e', fetchScript, endpoint, '-', String(1024 * 1024)], { encoding: 'utf8', timeout: 35000, maxBuffer: 1024 * 1024, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })); }
        catch { refuse('update-check-error', 'official managed manifest query failed'); }
        asset = resolveSupportedAsset(manifest, config.binding);
    }
    const { profile: p, binary, kind } = asset;
    let url;
    if (!options.transportSourcePath) {
        try { url = new URL(binary.url); } catch { refuse('update-url', 'official manifest binary URL is invalid'); }
        if (url.protocol !== 'https:' || url.username || url.password) refuse('update-url', 'official binary download requires HTTPS');
    }
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-download-'))), sourcePath = path.join(directory, 'agy');
    try {
        const downloaded = path.join(directory, kind === 'transport' ? 'official.tar.gz' : 'official.bin');
        if (!options.transportSourcePath) cp.execFileSync(process.execPath, ['-e', fetchScript, url.href, downloaded, String(kind === 'transport' ? p.transport.maxArchiveBytes : p.transport.maxRawBytes)],
            { timeout: 35000, stdio: 'pipe', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
        const raw = kind === 'transport' ? extractSupportedTransport(options.transportSourcePath || downloaded, p) : read(downloaded);
        if (sha(raw, 'sha512') !== p.officialSha512 || sha(raw) !== p.officialSha256) refuse('download-identity', 'downloaded agy does not match the supported official raw identity');
        durable(sourcePath, raw, 0o700); verifySignature(sourcePath, true);
        return { sourcePath, migration: { source: options.transportSourcePath ? 'official-archive-import' : 'official-download' }, cleanup: () => fs.rmSync(directory, { recursive: true }) };
    } catch (error) { fs.rmSync(directory, { recursive: true }); throw error; }
}

module.exports = { MANAGED_PROFILES, bindingFor, managedRoot, runtimeConfig, extractMainJS, prepareGeneration, verifyGeneration, inspectManaged,
    beginTransaction, publishTransactionFiles, publishTransactionMetadata, assertTransactionWrite, activateTransaction, finishTransaction, recoverTransaction, findOfficialSource,
    resolvePlatformBinary, matchesPinnedDigests, resolveSupportedAsset, validateTransportListing, extractSupportedTransport, downloadSupportedOriginal, sha };
