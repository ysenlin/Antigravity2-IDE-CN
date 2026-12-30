'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const vm = require('node:vm');
const { MANAGED_IDE_RELEASES, MANAGED_PROFILES, FRONTEND_PROFILES, PINNED_TARGET_AGY } = require('./managed_agy_profiles');
const { MODULE_PATHS } = require('./rules_loader');
const { createTitlePromptCandidate } = require('./title_prompt_patch');
const { compileDomFallbackSource, currentDomFallbackSha256 } = require('./dom_fallback');
const { createWindowsSecurity } = require('./managed_windows');
const windows = process.platform === 'win32' ? createWindowsSecurity(require) : null;

const ID = /^[a-f0-9]{64}$/;
const MAC_REQUIREMENT = 'anchor apple generic and certificate leaf[subject.O] = "Google LLC" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';
const admissions = new WeakMap(), admittedProfiles = new WeakSet();
const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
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
    if (!stat.isDirectory() || fs.realpathSync(target) !== target || !windows && (!owned(stat) || (stat.mode & 0o077) !== 0)) refuse('managed-directory-permissions', 'managed directory must be canonical, user-owned and private');
    if (windows) windows.validatePaths([{ path: target, directory: true }]);
    return true;
}
function ensurePrivateDirectory(target) {
    windows?.noReparsePaths([target]);
    if (!privateDirectory(target, true)) { fs.mkdirSync(target, { recursive: true, mode: 0o700 }); windows?.protect(target, true); }
    privateDirectory(target);
}
function managedFile(target, executable = false) {
    const stat = regular(target);
    if (fs.realpathSync(target) !== target || !windows && (!owned(stat) || (stat.mode & 0o022) !== 0 || executable && (stat.mode & 0o100) === 0)) refuse('managed-file-permissions', 'managed file must be user-owned, protected from group/world writes and executable when required');
    if (windows) windows.validatePaths([{ path: target, directory: false }]);
    return stat;
}
function read(target) { regular(target); return fs.readFileSync(target); }
function managedRead(target, executable = false) { managedFile(target, executable); return fs.readFileSync(target); }
function readJSON(target) {
    try { return JSON.parse(read(target).toString('utf8')); }
    catch (error) { refuse(error.code || 'invalid-json', `invalid managed JSON: ${error.message}`); }
}
function managedJSON(target) { managedFile(target); return readJSON(target); }
function syncDir(dir) {
    // Windows has no directory fsync. File fsync plus MoveFileEx WRITE_THROUGH
    // publishes every journal image and generation; do not swallow fsync errors.
    if (windows) { noLinks(dir); if (!fs.lstatSync(dir).isDirectory()) refuse('invalid-directory', 'durability target must be a directory'); return; }
    const fd = fs.openSync(dir, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function durable(target, content, mode = 0o600) {
    noLinks(target); windows?.noReparsePaths([target]); const fd = fs.openSync(target, 'wx', mode);
    // Callers provide either the one-time creation mode or an exact journal
    // mode. A recovery process's umask must not filter that decision again.
    try { fs.writeFileSync(fd, content); if (!windows) fs.fchmodSync(fd, mode); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (windows) { windows.protect(target); fs.chmodSync(target, mode); }
}
function atomic(target, content, mode = 0o600, beforeAtomicReplace, acl) {
    noLinks(target); windows?.noReparsePaths([target]); fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    if (fs.existsSync(target)) regular(target);
    const quarantine = process.platform === 'darwin' && fs.existsSync(target) ? quarantineValue(target) : undefined;
    const temp = `${target}.tmp-${crypto.randomBytes(8).toString('hex')}`;
    try {
        if (quarantine !== undefined) {
            cp.execFileSync('/bin/cp', ['-p', target, temp], { stdio: 'pipe' });
            fs.chmodSync(temp, 0o600);
            const fd = fs.openSync(temp, 'w');
            try {
                fs.writeFileSync(fd, content); fs.fchmodSync(fd, mode);
                // copyfile can regenerate quarantine fields even with cp -p.
                // Preserve this intermediate image until the journal's metadata phase.
                if (quarantineValue(temp) !== quarantine) setQuarantine(temp, quarantine);
                fs.fsyncSync(fd);
            } finally { fs.closeSync(fd); }
        } else durable(temp, content, mode);
        if (windows) windows.restore(temp, acl || (fs.existsSync(target) ? windows.snapshot(target) : windows.snapshot(temp)));
        noLinks(target); beforeAtomicReplace?.(target, content);
        if (quarantine !== undefined && quarantineValue(target) !== quarantine) refuse('recovery-conflict', 'quarantine changed during atomic replacement');
        if (windows) windows.replace(temp, target); else fs.renameSync(temp, target);
        syncDir(path.dirname(target));
    }
    finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const sameIDERelease = (release, binding) => release.ideVersion === binding.ideVersion && release.commit === binding.commit;
const samePlatform = (profile, binding) => profile.platform === binding.platform && profile.arch === binding.arch;
function bindingFor({ installDir, binding = {} }) {
    const result = { installDir: path.resolve(installDir), ideVersion: binding.ideVersion, commit: binding.commit,
        platform: binding.platform || process.platform, arch: binding.arch || process.arch };
    if (!MANAGED_IDE_RELEASES.some(release => sameIDERelease(release, result))
        || !(result.platform === 'darwin' && result.arch === 'arm64' || result.platform === 'win32' && result.arch === 'x64')) {
        refuse('binding-unsupported', 'managed agy does not support this IDE/platform binding');
    }
    noLinks(result.installDir);
    if (result.platform === 'win32' && fs.existsSync(result.installDir)) result.installDir = fs.realpathSync(result.installDir);
    return result;
}
function managedRoot(options) {
    const binding = bindingFor(options);
    const home = options.homeDir || os.homedir();
    const base = options.managedBase || path.join(...(binding.platform === 'win32'
        ? [options.localAppData || path.join(home, 'AppData', 'Local')]
        : [home, 'Library', 'Application Support']), 'Antigravity IDE Chinese Patch', 'managed-agy');
    const root = options.root || path.join(base, sha(Buffer.from(JSON.stringify(binding))));
    if (!path.isAbsolute(root)) refuse('root-invalid', 'managed root must be absolute');
    noLinks(root);
    const resolved = path.resolve(root);
    privateDirectory(resolved, true); privateDirectory(path.join(resolved, 'generations'), true);
    return resolved;
}
function runtimeConfig(options) {
    const root = managedRoot(options), binding = bindingFor(options);
    const profiles = MANAGED_PROFILES.filter(profile => sameIDERelease(profile, binding));
    // The CLI reads this from the existing trusted IDE code, never a generation manifest.
    const previous = options.trustedConfig;
    if (previous && (previous.schemaVersion !== 1 || previous.root !== root || JSON.stringify(previous.binding) !== JSON.stringify(binding) || !Array.isArray(previous.profiles))) refuse('trusted-config-binding', 'trusted installed configuration belongs to another root or IDE binding');
    for (const raw of [...(previous?.profiles || []), ...(options.admittedProfiles || [])]) {
        if ((options.admittedProfiles || []).includes(raw) && !admittedProfiles.has(raw) && !MANAGED_PROFILES.includes(raw)) refuse('profile-unadmitted', 'a caller-supplied profile cannot authorize a new managed runtime');
        const existing = profiles.find(p => p.id === raw?.id);
        if (existing) { if (JSON.stringify(existing) !== JSON.stringify(raw)) refuse('profile-conflict', 'trusted profile identity changed'); continue; }
        validateAdmittedProfile(raw, binding); Object.freeze(raw.runtimeSha512); if (raw.transport) Object.freeze(raw.transport); profiles.push(Object.freeze(raw));
        if (previous?.profiles.includes(raw)) admittedProfiles.add(raw);
    }
    return { schemaVersion: 1, root, binding, profiles, officialManifestURL: officialManifestURL(binding) };
}
function profileFor(binding, id, profiles = MANAGED_PROFILES) {
    const profile = profiles.find(p => p.id === id && p.platform === binding.platform && p.arch === binding.arch
        && p.ideVersion === binding.ideVersion && p.commit === binding.commit);
    if (!profile) refuse('profile-unsupported', 'generation profile is not supported');
    return profile;
}
function hasAvailableRuleModule(rulesModule, options) {
    if (typeof rulesModule !== 'string' || !rulesModule) return false;
    const available = options?.availableRuleModules;
    if (available) {
        if (available instanceof Set) return available.has(rulesModule);
        if (Array.isArray(available)) return available.includes(rulesModule);
        return Object.hasOwn(available, rulesModule);
    }
    return Object.hasOwn(MODULE_PATHS, rulesModule);
}
function activeFrontendFor(sourceSha256, options = {}) {
    return FRONTEND_PROFILES.find(p => p.sourceSha256 === sourceSha256 && hasAvailableRuleModule(p.rulesModule, options)) || null;
}
function frontendFor(sourceSha256, sourceJS = null, options = {}) {
    const exact = activeFrontendFor(sourceSha256, options);
    if (exact) return { ...exact, frontendMode: 'translated' };
    if (options?.enableDomFallback === true && Buffer.isBuffer(sourceJS)) {
        const built = compileDomFallbackSource(sourceJS, sourceSha256);
        return { sourceSha256, rulesModule: 'dom_fallback', rulesSha256: built.rulesSha256, cacheSha256: built.cacheSha256, frontendMode: 'fallback_dom' };
    }
    return { sourceSha256, rulesModule: null, rulesSha256: null, cacheSha256: sourceSha256, frontendMode: 'original' };
}
function admittedID(profile) {
    const { id, ...identity } = profile;
    return `${profile.platform}-${profile.arch}-admitted-` + sha(json(identity));
}
function validateAdmittedProfile(p, binding) {
    const mac = p?.platform === 'darwin' && p?.arch === 'arm64';
    if (!p || !(mac || p.platform === 'win32' && p.arch === 'x64') || p.platform !== binding.platform || p.arch !== binding.arch || p.ideVersion !== binding.ideVersion || p.commit !== binding.commit
        || p.executableName !== (mac ? 'agy' : 'agy.exe') || typeof p.version !== 'string' || p.version.length > 128 || !VERSION.test(p.version)
        || !ID.test(p.officialSha256) || !/^[a-f0-9]{128}$/.test(p.officialSha512 || '') || (!mac && !/^[A-F0-9]{40}$/.test(p.signerThumbprint || ''))
        || !Array.isArray(p.runtimeSha512) || p.runtimeSha512.length < 1 || p.runtimeSha512.length > 2 || !p.runtimeSha512.includes(p.officialSha512)
        || new Set(p.runtimeSha512).size !== p.runtimeSha512.length || p.runtimeSha512.some(h => !/^[a-f0-9]{128}$/.test(h)) || !ID.test(p.sourceSha256)
        || !Number.isInteger(p.maxRawBytes) || p.maxRawBytes < 1 || p.maxRawBytes > 512 * 1024 * 1024 || p.id !== admittedID(p)) refuse('profile-invalid', 'invalid admitted product profile');
    if (mac && p.transport !== undefined && (p.transport.format !== 'tar.gz' || p.transport.entry !== 'antigravity'
        || !ID.test(p.transport.sha256) || !/^[a-f0-9]{128}$/.test(p.transport.sha512 || '')
        || !Number.isInteger(p.transport.maxArchiveBytes) || p.transport.maxArchiveBytes < 1 || p.transport.maxArchiveBytes > 128 * 1024 * 1024
        || p.transport.maxRawBytes !== p.maxRawBytes)) refuse('profile-invalid', 'invalid admitted product transport');
    const original = p.frontendMode === 'original' && p.rulesModule === null && p.rulesSha256 === null && p.cacheSha256 === p.sourceSha256;
    const translated = p.frontendMode === 'translated' && FRONTEND_PROFILES.some(frontend => p.sourceSha256 === frontend.sourceSha256
        && p.rulesModule === frontend.rulesModule && p.rulesSha256 === frontend.rulesSha256 && p.cacheSha256 === frontend.cacheSha256);
    const fallbackDom = p.frontendMode === 'fallback_dom' && p.rulesModule === 'dom_fallback'
        && ID.test(p.rulesSha256 || '') && ID.test(p.cacheSha256 || '') && p.cacheSha256 !== p.sourceSha256;
    if (!original && !translated && !fallbackDom) refuse('frontend-identity', 'an admitted backend cannot authorize a new frontend translation');
}
function verifySignature(target, official, profile) {
    if (windows) {
        const result = windows.signature(target);
        if (!profile || result.status !== (official ? 'Valid' : 'HashMismatch') || result.kind !== 'Authenticode'
            || result.signer !== profile.signerThumbprint) refuse('signature-invalid', 'managed Windows agy publisher or Authenticode state differs from its fixed identity');
        return;
    }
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
        if (source.length !== e.size || expectedSha256 && sha(source) !== expectedSha256) refuse('source-identity', 'main.js does not match the supported source identity');
        if (!expectedSha256 && crc32(source) !== e.crc) refuse('zip-crc', 'main.js ZIP checksum differs');
        candidates.push(source);
    }
    if (candidates.length !== 1) refuse('zip-ambiguous', 'managed binary must contain exactly one supported frontend ZIP');
    return candidates[0];
}
function crc32(bytes) {
    const table = Array.from({ length: 256 }, (_, initial) => { let value = initial; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1; return value >>> 0; });
    let value = 0xffffffff; for (const byte of bytes) value = table[(value ^ byte) & 255] ^ value >>> 8;
    return (value ^ 0xffffffff) >>> 0;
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
    const executableName = config.binding.platform === 'win32' ? 'agy.exe' : 'agy';
    if (windows) windows.validatePaths([
        ...[config.root, path.join(config.root, 'generations'), dir].map(target => ({ path: target, directory: true })),
        ...['manifest.json', 'original.bin', executableName, 'main.js'].map(name => ({ path: path.join(dir, name), directory: false })),
    ]);
    else { privateDirectory(config.root); privateDirectory(path.join(config.root, 'generations')); privateDirectory(dir); }
    const manifest = windows ? readJSON(path.join(dir, 'manifest.json')) : managedJSON(path.join(dir, 'manifest.json'));
    const p = profileFor(config.binding, manifest.profileID, config.profiles);
    if (manifest.schemaVersion !== 1 || manifest.generationID !== options.generationID || JSON.stringify(manifest.binding) !== JSON.stringify(config.binding)
        || manifest.version !== p.version || manifest.originalSha512 !== p.officialSha512 || !p.runtimeSha512.includes(manifest.runtimeSha512)
        || manifest.sourceSha256 !== p.sourceSha256 || manifest.cacheSha256 !== p.cacheSha256 || manifest.rulesSha256 !== p.rulesSha256 || (manifest.frontendMode || 'translated') !== (p.frontendMode || 'translated')
        || !['applied', 'not_applied'].includes(manifest.title?.status) || generationID(manifest) !== options.generationID
        || (manifest.title.status === 'not_applied') !== (manifest.runtimeSha512 === p.officialSha512)) refuse('generation-mismatch', 'managed manifest does not match the supported immutable profile or IDE binding');
    if (!windows) for (const name of ['original.bin', executableName, 'main.js']) managedFile(path.join(dir, name), name === executableName);
    if (sha(read(path.join(dir, 'original.bin')), 'sha512') !== p.officialSha512 || sha(read(path.join(dir, executableName)), 'sha512') !== manifest.runtimeSha512
        || sha(read(path.join(dir, 'main.js'))) !== p.cacheSha256) refuse('generation-content', 'managed generation contents changed');
    verifySignature(path.join(dir, 'original.bin'), true, p); verifySignature(path.join(dir, executableName), manifest.runtimeSha512 === p.officialSha512, p);
    return { ...config, generationID: options.generationID, manifest, profile: p, path: path.join(dir, executableName), cachePath: path.join(dir, 'main.js') };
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
    let p = sourceProfile(source, config.binding, config.profiles, false, options);
    const admission = p ? null : admissions.get(options.admissionToken);
    if (!p && (!admission || admission.binding !== JSON.stringify(config.binding) || admission.sourceProfile.officialSha512 !== sha(source, 'sha512') || admission.sourceProfile.officialSha256 !== sha(source))) refuse('source-unadmitted', 'new backend requires an official product admission from this installer');
    const dynamic = !p || !config.profiles.includes(p); p ||= admission.sourceProfile;
    windows?.noReparsePaths([options.sourcePath]); verifySignature(options.sourcePath, true, p);
    if (!read(options.sourcePath).equals(source)) refuse('source-changed', 'official source changed during signature verification');
    const sourceJS = extractMainJS(source, p.sourceSha256), frontendMode = p.frontendMode || 'translated';
    let cache;
    if (frontendMode === 'original') {
        if (!Array.isArray(options.rules) || options.rules.length) refuse('rules-identity', 'unknown frontend must retain its original source without translation rules');
        cache = sourceJS;
    } else if (frontendMode === 'fallback_dom') {
        if (p.rulesModule !== 'dom_fallback' || p.rulesSha256 !== currentDomFallbackSha256()) refuse('rules-identity', 'managed DOM fallback engine differs from the trusted source bundle');
        const built = compileDomFallbackSource(sourceJS, p.sourceSha256);
        if (built.rulesSha256 !== p.rulesSha256) refuse('rules-identity', 'managed DOM fallback engine differs from the trusted source bundle');
        cache = built.compiled;
    } else {
        if (sha(Buffer.from(JSON.stringify(options.rules))) !== p.rulesSha256) refuse('rules-identity', 'managed frontend rules differ from the supported profile');
        cache = options.compileHubSource(sourceJS, options.rules, p.sourceSha256);
    }
    if (!Buffer.isBuffer(cache) || sha(cache) !== p.cacheSha256) refuse('cache-identity', 'compiled managed frontend differs from the supported cache');
    new vm.Script(cache.toString('utf8'));
    let reuse;
    if (options.reuseRuntimeGenerationID !== undefined) {
        const previous = verifyGeneration({ ...options, generationID: options.reuseRuntimeGenerationID });
        const original = managedRead(path.join(path.dirname(previous.path), 'original.bin'), true), runtime = managedRead(previous.path, true);
        const runtimeSha512 = sha(runtime, 'sha512');
        if (sha(original, 'sha512') !== p.officialSha512 || sha(original) !== p.officialSha256 || previous.profile.officialSha256 !== p.officialSha256
            || previous.manifest.version !== p.version || previous.manifest.sourceSha256 !== p.sourceSha256
            || runtimeSha512 !== previous.manifest.runtimeSha512 || !p.runtimeSha512.includes(runtimeSha512)) refuse('runtime-reuse-identity', 'frontend refresh requires the same admitted backend and runtime');
        reuse = { runtime, title: previous.manifest.title };
    }
    ensurePrivateDirectory(config.root); ensurePrivateDirectory(path.join(config.root, 'generations'));
    syncDir(config.root);
    const staging = fs.mkdtempSync(path.join(config.root, '.prepare-'));
    const executableName = p.executableName || 'agy', runtimePath = path.join(staging, executableName);
    try {
        durable(path.join(staging, 'original.bin'), source, 0o700);
        let runtime = reuse ? reuse.runtime : source, title = reuse ? reuse.title : { status: 'not_applied', reason: 'title patch disabled' };
        if (!reuse && options.title !== false) {
            try {
                runtime = createTitlePromptCandidate(source); durable(runtimePath, runtime, 0o700);
                if (!windows) {
                    const signed = cp.spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', runtimePath], { encoding: 'utf8', timeout: 30000 });
                    if (signed.error || signed.status !== 0) refuse('title-signing', 'title candidate ad-hoc signing failed');
                    runtime = read(runtimePath);
                }
                if (dynamic) {
                    try { extractMainJS(runtime, p.sourceSha256); }
                    catch { refuse('title-identity', 'optional title transformation changed the verified frontend'); }
                }
                if (!dynamic && !p.runtimeSha512.includes(sha(runtime, 'sha512'))) refuse('title-identity', 'title candidate differs from the supported signed identity');
                verifySignature(runtimePath, false, p); title = { status: 'applied', reason: null };
            } catch (error) {
                if (error.code && !['title-signing', 'title-identity', 'signature-invalid'].includes(error.code)) throw error;
                if (!error.code && !/^(?:title prompt template (?:is ambiguous|not found in binary)|cannot create a candidate from an already modified binary|Localized prompt exceeds original byte length)/.test(error.message)) throw error;
                runtime = source; title = { status: 'not_applied', reason: error.code || 'title-transform-failed' };
            }
        }
        if (fs.existsSync(runtimePath)) fs.unlinkSync(runtimePath);
        durable(runtimePath, runtime, 0o700); durable(path.join(staging, 'main.js'), cache);
        if (dynamic) {
            p = { ...p, runtimeSha512: [...new Set([p.officialSha512, sha(runtime, 'sha512')])] };
            p.id = admittedID(p); Object.freeze(p.runtimeSha512); Object.freeze(p); validateAdmittedProfile(p, config.binding); admittedProfiles.add(p);
        }
        const generationOptions = dynamic ? { ...options, admittedProfiles: [...(options.admittedProfiles || []), p] } : options;
        const manifest = { schemaVersion: 1, profileID: p.id, binding: config.binding, version: p.version, originalSha512: p.officialSha512,
            runtimeSha512: sha(runtime, 'sha512'), sourceSha256: p.sourceSha256, cacheSha256: p.cacheSha256, rulesSha256: p.rulesSha256,
            frontendMode, title, migration: options.migration || { source: 'official-import' } };
        manifest.generationID = generationID(manifest); durable(path.join(staging, 'manifest.json'), json(manifest)); syncDir(staging);
        const target = generationPath(config.root, manifest.generationID);
        noLinks(target);
        privateDirectory(config.root); privateDirectory(path.join(config.root, 'generations')); privateDirectory(staging);
        for (const name of ['original.bin', 'manifest.json', 'main.js', executableName]) managedFile(path.join(staging, name), name === executableName);
        if (fs.existsSync(target)) verifyGeneration({ ...generationOptions, generationID: manifest.generationID });
        else { if (windows) windows.replace(staging, target); else fs.renameSync(staging, target); syncDir(path.dirname(target)); }
        const prepared = verifyGeneration({ ...generationOptions, generationID: manifest.generationID });
        if (reuse && JSON.stringify(prepared.manifest.title) !== JSON.stringify(title)) refuse('runtime-reuse-identity', 'existing generation has different title metadata');
        return prepared;
    } finally { if (fs.existsSync(staging)) fs.rmSync(staging, { recursive: true }); }
}

function assertStopped(options) {
    if (typeof options.isProcessRunning !== 'function' || options.isProcessRunning() !== false) refuse('process-running', 'IDE and related managed processes must be confirmed stopped');
}
function inRoot(target, root) { return target.startsWith(path.resolve(root) + path.sep); }
function permittedTarget(target, options) {
    const app = path.resolve(options.installDir, bindingFor(options).platform === 'win32' ? '../..' : '../../..');
    return target === app || inRoot(target, app) || (options.allowedTargets || []).includes(target);
}
function fileState(target) {
    noLinks(target);
    const acl = windows && fs.existsSync(target) ? windows.snapshot(target) : null;
    return fs.existsSync(target) ? { hash: sha(read(target)), mode: fs.statSync(target).mode & 0o777, ...(windows ? { acl } : {}) }
        : { hash: null, mode: windows ? 0o666 : 0o600, ...(windows ? { acl: null } : {}) };
}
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
function quarantineValues(targets) {
    const map = new Map();
    if (!targets.length) return map;
    const unique = [...new Set(targets)];
    for (const target of unique) noLinks(target);
    if (unique.length === 1 || unique.some(target => /[\r\n]/.test(target))) {
        for (const target of unique) map.set(target, quarantineValue(target));
        return map;
    }
    const CHUNK = 400;
    for (let offset = 0; offset < unique.length; offset += CHUNK) {
        const chunk = unique.slice(offset, offset + CHUNK);
        if (chunk.length === 1) { map.set(chunk[0], quarantineValue(chunk[0])); continue; }
        const result = cp.spawnSync('/usr/bin/xattr', ['-px', 'com.apple.quarantine', ...chunk], { encoding: 'utf8', timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
        if (result.error || (result.status !== 0 && result.status !== 1)) refuse('metadata-query', 'quarantine metadata state is unknown');
        const chunkSet = new Set(chunk);
        let current = null;
        for (const line of result.stdout.split(/\r?\n/)) {
            if (!line.trim()) continue;
            const candidate = (line.endsWith(':') || line.endsWith(': ')) ? line.replace(/:\s*$/, '') : null;
            if (candidate !== null && chunkSet.has(candidate)) {
                if (map.has(candidate)) refuse('metadata-query', 'duplicate quarantine metadata');
                current = candidate; map.set(current, ''); continue;
            }
            if (!current) refuse('metadata-query', 'invalid quarantine metadata');
            const hex = line.replace(/\s/g, '').toLowerCase();
            if (!/^(?:[a-f0-9]{2})+$/.test(hex)) refuse('metadata-query', 'invalid quarantine metadata');
            map.set(current, map.get(current) + hex);
        }
        for (const target of chunk) {
            if (map.has(target) && !/^(?:[a-f0-9]{2}){1,32768}$/.test(map.get(target))) refuse('metadata-query', 'invalid quarantine metadata');
        }
        const missingSuffix = ': No such xattr: com.apple.quarantine';
        for (const line of result.stderr.split(/\r?\n/)) {
            if (!line.trim()) continue;
            if (!line.startsWith('xattr: ') || !line.endsWith(missingSuffix)) refuse('metadata-query', 'quarantine metadata state is unknown');
            const missing = line.slice('xattr: '.length, -missingSuffix.length);
            if (!chunkSet.has(missing) || map.has(missing)) refuse('metadata-query', 'quarantine metadata state is unknown');
            map.set(missing, null);
        }
        for (const target of chunk) {
            if (!map.has(target)) refuse('metadata-query', 'quarantine metadata state is unknown');
        }
    }
    return map;
}
function assertMetadataStates(records) {
    if (!records.length) return new Map();
    const values = quarantineValues(records.map(record => record.target));
    for (const record of records) {
        const current = values.get(record.target);
        if (current !== record.before && current !== record.after) refuse('recovery-conflict', 'external quarantine changes block managed recovery');
    }
    return values;
}
function writeMetadataBatch(records, phase, options) {
    if (!records.length) return;
    const values = assertMetadataStates(records);
    const pending = records.filter(record => values.get(record.target) !== record[phase]);
    if (!pending.length) return;
    const groups = new Map();
    for (const record of pending) {
        const value = record[phase];
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value).push(record.target);
    }
    const CHUNK = 400;
    for (const [value, groupTargets] of groups) {
        for (let offset = 0; offset < groupTargets.length; offset += CHUNK) {
            const chunk = groupTargets.slice(offset, offset + CHUNK);
            assertStopped(options);
            const args = value === null ? ['-d', 'com.apple.quarantine', ...chunk] : ['-wx', 'com.apple.quarantine', value, ...chunk];
            const result = cp.spawnSync('/usr/bin/xattr', args, { encoding: 'utf8', timeout: 60000 });
            if (result.error || result.status !== 0) refuse('metadata-write', 'quarantine metadata publication failed');
            const verified = quarantineValues(chunk);
            for (const target of chunk) {
                if (verified.get(target) !== value) refuse('metadata-write', 'quarantine metadata publication failed');
                const fd = fs.openSync(target, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
            }
        }
    }
}
function assertMetadataState(record) {
    const current = quarantineValue(record.target);
    if (current !== record.before && current !== record.after) refuse('recovery-conflict', 'external quarantine changes block managed recovery');
}
function setQuarantine(target, value) {
    const args = value === null ? ['-d', 'com.apple.quarantine', target] : ['-wx', 'com.apple.quarantine', value, target];
    const result = cp.spawnSync('/usr/bin/xattr', args, { encoding: 'utf8', timeout: 30000 });
    if (result.error || result.status !== 0 || quarantineValue(target) !== value) refuse('metadata-write', 'quarantine metadata publication failed');
}
function writeMetadata(record, phase, options) {
    const value = record[phase], current = quarantineValue(record.target);
    if (current !== record.before && current !== record.after) refuse('recovery-conflict', 'external quarantine changes block managed publication');
    if (current === value) return;
    assertStopped(options);
    setQuarantine(record.target, value);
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
        const activeBeforeAcl = windows && beforeActive ? windows.snapshot(activePath) : null;
        const records = (options.files || []).map((entry, index) => {
            const target = path.resolve(entry.target);
            if (!permittedTarget(target, options)) refuse('transaction-target', 'journal target is outside the known installation files');
            const before = fileState(target), after = entry.after === null ? null : Buffer.from(entry.after);
            if (entry.beforeSha256 !== undefined && entry.beforeSha256 !== before.hash) refuse('target-changed', 'transaction source changed since candidate preparation');
            if (before.hash !== null) durable(path.join(dir, `${index}.before`), read(target));
            if (after !== null) durable(path.join(dir, `${index}.after`), after);
            return { target, beforeSha256: before.hash, afterSha256: after === null ? null : sha(after), beforeMode: before.mode,
                mode: windows ? (entry.mode === undefined ? before.mode : entry.mode & 0o200 ? 0o666 : 0o444) : entry.mode ?? before.mode, index,
                ...(windows ? { beforeAcl: before.acl, afterAcl: after === null ? null : before.acl || windows.snapshot(path.join(dir, `${index}.after`)) } : {}) };
        });
        if (beforeActive) durable(path.join(dir, 'active.before'), beforeActive);
        const next = options.generationID ? json({ schemaVersion: 1, generationID: options.generationID }) : null;
        if (options.generationID) verifyGeneration({ ...options, generationID: options.generationID });
        if (next) durable(path.join(dir, 'active.after'), next);
        syncDir(dir);
        const rawMetadata = options.metadata || [];
        const beforeQuarantine = rawMetadata.length ? quarantineValues(rawMetadata.map(record => record.target)) : new Map();
        const metadata = rawMetadata.map(record => {
            if (!permittedTarget(record.target, options) || beforeQuarantine.get(record.target) !== record.before
                || ![record.before, record.after].every(value => value === null || /^(?:[a-f0-9]{2}){1,32768}$/.test(value))) refuse('metadata-changed', 'candidate quarantine metadata changed');
            return { target: record.target, before: record.before, after: record.after };
        });
        const journal = { schemaVersion: 1, id, binding: config.binding, state: 'prepared', records, metadata,
            activeBeforeSha256: beforeActive ? sha(beforeActive) : null, activeAfterSha256: next ? sha(next) : null,
            activeBeforeMode: windows ? (beforeActive ? activeMode : 0o666) : activeMode, activeAfterMode: windows ? (beforeActive ? activeMode : 0o666) : activeMode,
            ...(windows ? { activeBeforeAcl, activeAfterAcl: next ? activeBeforeAcl || windows.snapshot(path.join(dir, 'active.after')) : null } : {}) };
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
        if (windows && ![record.beforeAcl, record.afterAcl].every((acl, i) => (i ? record.afterSha256 : record.beforeSha256) === null ? acl === null : validAcl(acl))) refuse('journal-invalid', 'invalid Windows ACL journal');
    }
    for (const record of journal.metadata) if (!path.isAbsolute(record.target || '') || !permittedTarget(record.target, options)
        || ![record.before, record.after].every(value => value === null || /^(?:[a-f0-9]{2}){1,32768}$/.test(value))) refuse('journal-invalid', 'invalid quarantine journal');
    if (![journal.activeBeforeSha256, journal.activeAfterSha256].every(h => h === null || ID.test(h))) refuse('journal-invalid', 'invalid managed pointer journal');
    if (![journal.activeBeforeMode, journal.activeAfterMode].every(mode => Number.isInteger(mode) && mode >= 0 && mode <= 0o777)) refuse('journal-invalid', 'invalid managed pointer mode journal');
    if (windows && ![journal.activeBeforeAcl, journal.activeAfterAcl].every((acl, i) => (i ? journal.activeAfterSha256 : journal.activeBeforeSha256) === null ? acl === null : validAcl(acl))) refuse('journal-invalid', 'invalid Windows pointer ACL journal');
    privateDirectory(path.join(config.root, 'transactions')); privateDirectory(path.join(config.root, 'transactions', journal.id));
    if (!fs.existsSync(paths.fence)) atomic(paths.fence, json(fence));
    return { ...options, root: config.root, id: journal.id, journal };
}
function validAcl(acl) { return typeof acl === 'string' && acl.length > 0 && acl.length <= 65536 && /^O:/.test(acl) && acl.includes('D:'); }
function recordStateMatches(state, record, phase) {
    return state.hash === record[`${phase}Sha256`] && (state.hash === null || (state.mode === (phase === 'before' ? record.beforeMode : record.mode)
        && (!windows || state.acl === record[`${phase}Acl`])));
}
function assertRecordState(record) {
    const state = fileState(record.target);
    if (!recordStateMatches(state, record, 'before') && !recordStateMatches(state, record, 'after')) refuse('recovery-conflict', `external changes block managed recovery: ${record.target}`);
}
function assertTransactionControl(transaction) {
    const paths = journalPaths(transaction.root);
    if (windows) windows.validatePaths([{ path: transaction.root, directory: true }, ...Object.values(paths).map(target => ({ path: target, directory: false }))]);
    else privateDirectory(transaction.root);
    const load = windows ? readJSON : managedJSON, journal = load(paths.journal), fence = load(paths.fence), lock = load(paths.lock);
    if (JSON.stringify(journal) !== JSON.stringify(transaction.journal) || fence.schemaVersion !== 1 || fence.id !== transaction.id
        || lock.schemaVersion !== 1 || lock.id !== transaction.id || lock.pid !== process.pid) refuse('transaction-control-changed', 'managed transaction control files changed externally');
}
function writeState(target, hash, payload, mode, beforeAtomicReplace, acl) {
    noLinks(target);
    if (hash === null) { beforeAtomicReplace?.(target, null); if (fs.existsSync(target)) { regular(target); fs.unlinkSync(target); syncDir(path.dirname(target)); } return; }
    if (sha(managedRead(payload)) !== hash) refuse('journal-content', 'managed recovery payload was modified');
    atomic(target, managedRead(payload), mode, beforeAtomicReplace, acl);
}
function assertJournalImage(record, target, content, phase, options) {
    const expected = phase === 'before' ? record?.beforeSha256 : record?.afterSha256;
    if (!record || record.target !== target || (content === null ? null : sha(Buffer.from(content))) !== expected) refuse('transaction-write-undeclared', 'atomic replacement does not match a declared journal image');
    assertRecordState(record);
    const metadata = options.journal?.metadata.find(entry => entry.target === target);
    if (metadata) assertMetadataState(metadata);
    assertStopped(options);
}
function assertTransactionWrite(transaction, target, content) {
    assertTransactionControl(transaction);
    assertJournalImage(transaction.journal.records.find(entry => entry.target === target), target, content, 'after', transaction);
}
function writeTransactionFile(transaction, target, content) {
    assertStopped(transaction); assertTransactionWrite(transaction, target, content);
    const record = transaction.journal.records.find(entry => entry.target === target);
    writeState(target, record.afterSha256, path.join(transaction.root, 'transactions', transaction.id, `${record.index}.after`), record.mode,
        (file, bytes) => assertTransactionWrite(transaction, file, bytes), record.afterAcl);
}
function publishTransactionFiles(transaction, targets) {
    assertStopped(transaction); assertTransactionControl(transaction);
    const chosen = targets ? new Set(targets) : null;
    const records = transaction.journal.records.filter(record => !chosen || chosen.has(record.target));
    transaction.journal.records.forEach(assertRecordState);
    for (const record of records) {
        writeState(record.target, record.afterSha256, path.join(transaction.root, 'transactions', transaction.id, `${record.index}.after`), record.mode,
            (target, content) => assertTransactionWrite(transaction, target, content), record.afterAcl);
    }
}
function publishTransactionMetadata(transaction) {
    assertStopped(transaction); assertTransactionControl(transaction);
    writeMetadataBatch(transaction.journal.metadata, 'after', transaction);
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
        if (!recordStateMatches(state, record, 'after')) refuse('transaction-incomplete', 'app files are not the verified candidate');
    }
    const afterQuarantine = transaction.journal.metadata.length ? quarantineValues(transaction.journal.metadata.map(record => record.target)) : new Map();
    for (const record of transaction.journal.metadata) if (afterQuarantine.get(record.target) !== record.after) refuse('transaction-incomplete', 'candidate quarantine metadata was not published');
    const target = path.join(transaction.root, 'active.json');
    if (fs.existsSync(target)) managedFile(target);
    const pointer = { target, beforeSha256: transaction.journal.activeBeforeSha256, afterSha256: transaction.journal.activeAfterSha256,
        beforeMode: transaction.journal.activeBeforeMode, mode: transaction.journal.activeAfterMode,
        beforeAcl: transaction.journal.activeBeforeAcl, afterAcl: transaction.journal.activeAfterAcl };
    assertRecordState(pointer);
    writeState(target, transaction.journal.activeAfterSha256, path.join(transaction.root, 'transactions', transaction.id, 'active.after'), transaction.journal.activeAfterMode,
        (file, content) => assertJournalImage(pointer, file, content, 'after', transaction), pointer.afterAcl);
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
        beforeMode: journal.activeBeforeMode, mode: journal.activeAfterMode, beforeAcl: journal.activeBeforeAcl, afterAcl: journal.activeAfterAcl };
    if (fs.existsSync(pointer.target)) managedFile(pointer.target);
    journal.records.forEach(assertRecordState); assertRecordState(pointer); assertMetadataStates(journal.metadata);
    if (journal.state !== 'committed') {
        // Validate all payloads before the first recovery write.
        for (const r of journal.records) if (r.beforeSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, `${r.index}.before`))) !== r.beforeSha256) refuse('journal-content', 'managed rollback payload changed');
        if (pointer.beforeSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, 'active.before'))) !== pointer.beforeSha256) refuse('journal-content', 'managed pointer rollback payload changed');
        assertStopped(options);
        for (const r of [...journal.records].reverse()) if (!recordStateMatches(fileState(r.target), r, 'before')) writeState(r.target, r.beforeSha256, path.join(root, 'transactions', transaction.id, `${r.index}.before`), r.beforeMode,
            (target, content) => assertJournalImage(r, target, content, 'before', transaction), r.beforeAcl);
        if (!recordStateMatches(fileState(pointer.target), pointer, 'before')) writeState(pointer.target, pointer.beforeSha256, path.join(root, 'transactions', transaction.id, 'active.before'), pointer.beforeMode,
            (target, content) => assertJournalImage(pointer, target, content, 'before', options), pointer.beforeAcl);
        writeMetadataBatch(journal.metadata, 'before', options);
        journal.state = 'restored'; atomic(paths.journal, json(journal));
    } else {
        // A commit may have reached the pointer before a core error rolled back a
        // subset of files. All targets were preflighted above; complete the known
        // signed after image rather than exposing a mixed generation.
        for (const r of journal.records) if (r.afterSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, `${r.index}.after`))) !== r.afterSha256) refuse('journal-content', 'managed completion payload changed');
        if (pointer.afterSha256 !== null && sha(managedRead(path.join(root, 'transactions', transaction.id, 'active.after'))) !== pointer.afterSha256) refuse('journal-content', 'managed completion pointer changed');
        assertStopped(options);
        for (const r of journal.records) if (!recordStateMatches(fileState(r.target), r, 'after')) writeState(r.target, r.afterSha256, path.join(root, 'transactions', transaction.id, `${r.index}.after`), r.mode,
            (target, content) => assertJournalImage(r, target, content, 'after', transaction), r.afterAcl);
        if (!recordStateMatches(fileState(pointer.target), pointer, 'after')) writeState(pointer.target, pointer.afterSha256, path.join(root, 'transactions', transaction.id, 'active.after'), pointer.mode,
            (target, content) => assertJournalImage(pointer, target, content, 'after', options), pointer.afterAcl);
        writeMetadataBatch(journal.metadata, 'after', options);
    }
    for (const record of [...journal.records, pointer]) {
        const expectedHash = journal.state === 'committed' ? record.afterSha256 : record.beforeSha256;
        const expectedMode = journal.state === 'committed' ? record.mode : record.beforeMode;
        const actual = fileState(record.target);
        if (actual.hash !== expectedHash || actual.hash !== null && (actual.mode !== expectedMode || windows && actual.acl !== record[journal.state === 'committed' ? 'afterAcl' : 'beforeAcl'])) refuse('recovery-incomplete', 'managed recovery did not reproduce the exact journaled state');
    }
    options.verifyRecoveredFileSet?.();
    finishTransaction(transaction); return { ok: true, changed: true, state: journal.state };
}
function recoverTransaction(options) {
    assertStopped(options);
    const root = managedRoot(options);
    if (!fs.existsSync(root)) return { ok: true, changed: false };
    return windows ? windows.withRecoveryLock(root, () => recoverTransactionClaimed(options, root)) : recoverTransactionClaimed(options, root);
}
function recoverTransactionClaimed(options, root) {
    const guard = path.join(root, 'recovery.guard');
    noLinks(guard); if (fs.existsSync(guard)) managedFile(guard);
    if (windows && fs.existsSync(guard)) {
        const owner = Number(read(guard).toString('utf8').trim());
        if (!Number.isInteger(owner) || owner < 1) refuse('recovery-locked', 'recovery guard owner is unknown');
        try { process.kill(owner, 0); refuse('recovery-locked', 'another managed recovery owns the recovery lock'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
        fs.unlinkSync(guard); syncDir(root);
    }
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
    const shared = options.sharedPath || path.join(options.homeDir || os.homedir(), '.gemini', 'bin', config.binding.platform === 'win32' ? 'agy.exe' : 'agy');
    if (options.sourcePath) {
        if (regular(options.sourcePath).size > 512 * 1024 * 1024) refuse('source-size', 'official raw exceeds its size limit');
        windows?.noReparsePaths([options.sourcePath]); const bytes = read(options.sourcePath), p = sourceProfile(bytes, config.binding, config.profiles, false, options);
        if (p) return { sourcePath: options.sourcePath, profileID: p.id, sourceProfile: p, migration: { source: 'official-import' } };
        const pin = pinnedTargetFor(config.binding);
        if (pin) {
            const digest512 = sha(bytes, 'sha512'), digest256 = sha(bytes);
            if (digest512 === pin.rawSha512 && digest256 === pin.rawSha256) {
                return admitPinnedTarget({ ...options, sharedPath: options.sourcePath });
            }
            if (config.binding.platform === 'darwin' && digest512 === pin.sha512 && digest256 === pin.sha256) {
                return admitPinnedTarget({ ...options, transportSourcePath: options.sourcePath });
            }
        }
        if (config.binding.platform === 'win32') return admittedSource(options, bytes, readOfficialManifest(config.binding));
        return macOfficialSource(options, bytes);
    }
    windows?.noReparsePaths([shared]);
    if (fs.existsSync(shared)) {
        if (regular(shared).size > 512 * 1024 * 1024) refuse('source-size', 'official raw exceeds its size limit');
        const bytes = read(shared), p = sourceProfile(bytes, config.binding, config.profiles, false, options);
        if (p) return { sourcePath: shared, profileID: p.id, sourceProfile: p, migration: { source: 'official-import' } };
    }
    const legacyPatch = MANAGED_IDE_RELEASES.find(release => sameIDERelease(release, config.binding)).legacyTitlePatchVersion;
    const legacyRoot = legacyPatch && path.join(options.backupRoot, 'agy-title-' + sha(Buffer.from(config.binding.platform === 'win32' ? shared.toLowerCase() : shared)));
    const manifestPath = legacyRoot && path.join(legacyRoot, 'manifest.json');
    if (!manifestPath || !fs.existsSync(manifestPath)) {
        if (fs.existsSync(shared)) {
            const bytes = read(shared), sourceOptions = { ...options, sourcePath: shared };
            try {
                return config.binding.platform === 'win32'
                    ? admittedSource(sourceOptions, bytes, readOfficialManifest(config.binding))
                    : macOfficialSource(sourceOptions, bytes);
            } catch (error) {
                if (error.code === 'official-product-identity') refuse(error.code, `${error.message}; use --update-managed to select the official product`);
                throw error;
            }
        }
        refuse('official-source-missing', 'no supported official agy original is available; use --managed-source with --update-managed');
    }
    const manifestBytes = read(manifestPath), manifest = readJSON(manifestPath);
    const p = config.profiles.find(profile => samePlatform(profile, config.binding) && profile.officialSha512 === manifest.originalSha512);
    if (manifest.schemaVersion !== 1 || manifest.target !== shared || manifest.backup !== 'original.bin'
        || !manifest.binding || !sameIDERelease(manifest.binding, config.binding) || manifest.binding.patchVersion !== legacyPatch
        || !['installed', 'restored'].includes(manifest.state) || !p || !p.runtimeSha512.includes(manifest.candidateSha512)) refuse('legacy-binding', 'legacy official backup does not match the supported target and IDE binding');
    const originalPath = path.join(legacyRoot, 'original.bin');
    if (sha(read(originalPath), 'sha512') !== p.officialSha512 || sha(read(originalPath)) !== p.officialSha256) refuse('legacy-content', 'legacy official original content changed');
    profileFor(config.binding, p.id, config.profiles); verifySignature(originalPath, true, p);
    const current = sourceProfile(read(originalPath), config.binding, config.profiles, true, options);
    return { sourcePath: originalPath, profileID: current.id, sourceProfile: current, migration: { source: 'legacy-backup', legacyManifestSha256: sha(manifestBytes) } };
}
function sourceProfile(source, binding, profiles = MANAGED_PROFILES, required = true, options = {}) {
    const digest512 = sha(source, 'sha512'), digest256 = sha(source);
    const matches = profiles.filter(profile => samePlatform(profile, binding) && sameIDERelease(profile, binding)
        && profile.officialSha512 === digest512 && profile.officialSha256 === digest256);
    const p = matches[0];
    if (!p && required) refuse('official-identity', 'imported agy is not a supported official original');
    if (!p) return p;
    const exactKnown = Boolean(activeFrontendFor(p.sourceSha256, options));
    const sourceJS = !exactKnown && options?.enableDomFallback === true ? extractMainJS(source, p.sourceSha256) : null;
    const frontend = frontendFor(p.sourceSha256, sourceJS, options);
    const current = matches.find(profile => profile.rulesModule === frontend.rulesModule
        && profile.rulesSha256 === frontend.rulesSha256 && profile.cacheSha256 === frontend.cacheSha256
        && (profile.frontendMode || 'translated') === (frontend.frontendMode || 'translated'));
    if (current) return current;
    const revision = { ...p, ...frontend };
    revision.id = admittedID(revision);
    return Object.freeze(revision);
}

function officialManifestURL(binding) {
    return 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/'
        + `${binding.platform === 'win32' ? 'windows' : binding.platform}_${binding.arch === 'x64' ? 'amd64' : binding.arch}.json`;
}
function fetchOfficial(url, destination, limit) {
    const timeoutMs = destination === '-' ? 30000 : 480000;
    const script = `const fs=require('node:fs');(async()=>{const r=await fetch(process.argv[1],{signal:AbortSignal.timeout(Number(process.argv[4])),redirect:'error'});if(r.status!==200)throw Error('HTTP '+r.status);const limit=Number(process.argv[3]);let n=0;const chunks=[];for await(const b of r.body){n+=b.length;if(n>limit)throw Error('response limit');chunks.push(b)}const bytes=Buffer.concat(chunks);if(process.argv[2]==='-')process.stdout.write(bytes);else{const fd=fs.openSync(process.argv[2],'wx',0o600);try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}})().catch(e=>{console.error(e.message);process.exitCode=1});`;
    return cp.execFileSync(process.execPath, ['-e', script, url, destination, String(limit), String(timeoutMs)], { timeout: timeoutMs + 10000, maxBuffer: destination === '-' ? limit : 65536, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
}
function readOfficialManifest(binding) {
    try { return JSON.parse(fetchOfficial(officialManifestURL(binding), '-', 256 * 1024).toString('utf8')); }
    catch { refuse('update-check-error', 'fixed official product manifest could not be read'); }
}
function windowsProductAsset(manifest, binding) {
    if (binding.platform !== 'win32' || binding.arch !== 'x64' || typeof manifest?.version !== 'string' || manifest.version.length > 128 || !VERSION.test(manifest.version)
        || manifest.platform !== undefined && !['windows', 'win32'].includes(manifest.platform) || manifest.arch !== undefined && !['x64', 'amd64'].includes(manifest.arch)) refuse('official-manifest', 'official product manifest has the wrong version or platform');
    const binary = resolvePlatformBinary(manifest, binding.platform, binding.arch);
    if (!binary || !['sha512', 'sha256'].some(key => binary[key] !== undefined) || ['sha512', 'sha256'].some(key => binary[key] !== undefined && !new RegExp(`^[a-f0-9]{${key === 'sha512' ? 128 : 64}}$`).test(binary[key]))) refuse('official-manifest', 'official product manifest has no valid raw digest');
    let url; try { url = new URL(binary.url); } catch { refuse('official-asset-url', 'official asset URL is invalid'); }
    const match = /^\/antigravity-public\/antigravity-cli\/([A-Za-z0-9._+-]+)\/windows-x64\/cli_windows_x64\.exe$/.exec(url.pathname);
    if (url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com' || url.port || url.username || url.password || url.search || url.hash || !match
        || !(match[1] === manifest.version || match[1].startsWith(manifest.version + '-'))) refuse('official-asset-url', 'asset is outside the fixed official Windows product location');
    return { ...binary, url: url.href };
}
function macProductAsset(manifest, binding) {
    if (binding.platform !== 'darwin' || binding.arch !== 'arm64' || typeof manifest?.version !== 'string' || manifest.version.length > 128 || !VERSION.test(manifest.version)
        || manifest.platform !== undefined && manifest.platform !== 'darwin' || manifest.arch !== undefined && !['arm64', 'arm', 'aarch64'].includes(manifest.arch)) refuse('official-manifest', 'official product manifest has the wrong version or platform');
    const binary = resolvePlatformBinary(manifest, binding.platform, binding.arch);
    if (!binary || binary.platform !== undefined && binary.platform !== 'darwin' || binary.arch !== undefined && !['arm64', 'arm', 'aarch64'].includes(binary.arch)
        || !['sha512', 'sha256'].some(key => binary[key] !== undefined) || ['sha512', 'sha256'].some(key => binary[key] !== undefined && !new RegExp(`^[a-f0-9]{${key === 'sha512' ? 128 : 64}}$`).test(binary[key]))) refuse('official-manifest', 'official product manifest has no valid archive identity');
    let url; try { url = new URL(binary.url); } catch { refuse('official-asset-url', 'official asset URL is invalid'); }
    const match = /^\/antigravity-public\/antigravity-cli\/([A-Za-z0-9._+-]+)\/darwin-arm\/cli_mac_arm64\.tar\.gz$/.exec(url.pathname);
    if (url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com' || url.port || url.username || url.password || url.search || url.hash || !match
        || !(match[1] === manifest.version || match[1].startsWith(manifest.version + '-'))) refuse('official-asset-url', 'asset is outside the fixed official macOS product location');
    return { ...binary, url: url.href };
}
// Decode only the single product entry in memory; no archive pathname ever reaches
// the filesystem. PAX/GNU extensions, links, duplicate entries and hidden trailers
// are rejected rather than delegated to tar's path/metadata interpretation.
function extractMacProduct(archivePath, binary) {
    if (regular(archivePath).size > 128 * 1024 * 1024) refuse('transport-size', 'official archive exceeds its size limit');
    const archive = read(archivePath);
    const sha512 = sha(archive, 'sha512'), sha256 = sha(archive);
    if (!matchesPinnedDigests(binary, { sha512, sha256 })) refuse('transport-identity', 'official archive differs from the product manifest');
    let tar;
    try { tar = zlib.gunzipSync(archive, { maxOutputLength: 512 * 1024 * 1024 + 10240 }); }
    catch { refuse('transport-extract', 'official archive decompression failed or exceeded its output bound'); }
    const header = tar.subarray(0, 512), text = (start, size) => header.toString('latin1', start, start + size);
    const sizeField = text(124, 12), checksumField = text(148, 8);
    if (header.length !== 512 || !/^0*[0-7]+\0? ?$/.test(sizeField) || !/^[0-7]+\0? *$/.test(checksumField)) refuse('transport-entry', 'official archive has invalid ordinary-file metadata');
    const size = parseInt(sizeField, 8), end = 512 + Math.ceil(size / 512) * 512;
    let checksum = 0; for (let index = 0; index < 512; index++) checksum += index >= 148 && index < 156 ? 32 : header[index];
    if (text(0, 100) !== 'antigravity' + '\0'.repeat(89) || !['0', '\0'].includes(text(156, 1))
        || header.subarray(157, 257).some(byte => byte !== 0) || header.subarray(345).some(byte => byte !== 0)
        || !['ustar\0', 'ustar '].includes(text(257, 6)) || checksum !== parseInt(checksumField, 8)
        || size < 1 || size > 512 * 1024 * 1024 || tar.length % 512 || end + 1024 > tar.length
        || tar.subarray(512 + size).some(byte => byte !== 0)) refuse('transport-entry', 'official archive must contain only its unique bounded ordinary antigravity entry');
    return { raw: Buffer.from(tar.subarray(512, 512 + size)), transport: Object.freeze({ format: 'tar.gz', entry: 'antigravity',
        maxArchiveBytes: archive.length, maxRawBytes: size, sha512, sha256 }) };
}
function macOfficialSource(options, localSource) {
    const config = runtimeConfig(options), manifest = readOfficialManifest(config.binding), binary = macProductAsset(manifest, config.binding);
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-download-'))), sourcePath = path.join(directory, 'agy');
    try {
        const archive = options.transportSourcePath || path.join(directory, 'official.tar.gz');
        if (!options.transportSourcePath) fetchOfficial(binary.url, archive, 128 * 1024 * 1024);
        const { raw, transport } = extractMacProduct(archive, binary);
        if (localSource && !raw.equals(localSource)) refuse('official-product-identity', 'local executable is not the raw product selected by the official archive');
        durable(sourcePath, raw, 0o700); verifySignature(sourcePath, true);
        if (localSource && !read(options.sourcePath).equals(localSource)) refuse('source-changed', 'official source changed during admission');
        const known = sourceProfile(raw, config.binding, config.profiles, false, options);
        let imported;
        if (known) imported = { sourcePath, profileID: known.id, sourceProfile: known, migration: { source: 'official-download' } };
        else {
            const sourceJS = extractMainJS(raw); new vm.Script(sourceJS.toString('utf8'));
            const frontend = frontendFor(sha(sourceJS), sourceJS, options), sha512 = sha(raw, 'sha512');
            const sourceProfile = Object.freeze({ id: 'darwin-arm64-pending-' + sha(raw), platform: 'darwin', arch: 'arm64',
                ideVersion: config.binding.ideVersion, commit: config.binding.commit, version: manifest.version, executableName: 'agy',
                officialSha512: sha512, officialSha256: sha(raw), maxRawBytes: raw.length, transport,
                runtimeSha512: Object.freeze([sha512]), ...frontend });
            const admissionToken = Object.freeze({}); admissions.set(admissionToken, { binding: JSON.stringify(config.binding), sourceProfile });
            imported = { sourcePath, profileID: sourceProfile.id, sourceProfile, admissionToken,
                migration: { source: 'official-product-manifest', manifestSha256: sha(json(manifest)), assetURL: binary.url } };
        }
        // Imports keep their caller-owned file; downloads keep the isolated raw
        // until generation preparation completes and its owner calls cleanup.
        if (localSource) { fs.rmSync(directory, { recursive: true }); return { ...imported, sourcePath: options.sourcePath }; }
        return { ...imported, cleanup: () => fs.rmSync(directory, { recursive: true }) };
    } catch (error) { fs.rmSync(directory, { recursive: true, force: true }); throw error; }
}
function admittedSource(options, source, manifest) {
    const config = runtimeConfig(options), binary = windowsProductAsset(manifest, config.binding);
    const sha512 = sha(source, 'sha512'), sha256 = sha(source);
    if (['sha512', 'sha256'].some(key => binary[key] !== undefined && binary[key] !== (key === 'sha512' ? sha512 : sha256))) refuse('official-product-identity', 'signed executable is not the raw product selected by the official manifest');
    const signature = windows.signature(options.sourcePath);
    if (signature.status !== 'Valid' || signature.kind !== 'Authenticode' || signature.publisher !== 'Google LLC' || !/(?:^|,\s*)O=Google LLC(?:,|$)/.test(signature.subject || '') || !/^[A-F0-9]{40}$/.test(signature.signer || '')) refuse('signature-invalid', 'new official backend requires a valid native Google LLC signature');
    if (!read(options.sourcePath).equals(source)) refuse('source-changed', 'official source changed during admission');
    const sourceJS = extractMainJS(source); new vm.Script(sourceJS.toString('utf8'));
    const frontend = frontendFor(sha(sourceJS), sourceJS, options), sourceProfile = Object.freeze({ id: 'win32-x64-pending-' + sha256,
        platform: 'win32', arch: 'x64', ideVersion: config.binding.ideVersion, commit: config.binding.commit, version: manifest.version, executableName: 'agy.exe',
        officialSha512: sha512, officialSha256: sha256, maxRawBytes: source.length, signerThumbprint: signature.signer,
        runtimeSha512: Object.freeze([sha512]), ...frontend });
    const admissionToken = Object.freeze({}); admissions.set(admissionToken, { binding: JSON.stringify(config.binding), sourceProfile });
    return { sourcePath: options.sourcePath, profileID: sourceProfile.id, sourceProfile, admissionToken, migration: { source: 'official-product-manifest', manifestSha256: sha(json(manifest)), assetURL: binary.url } };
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
    const fixedProfiles = MANAGED_PROFILES.filter(profile => sameIDERelease(profile, config.binding) && samePlatform(profile, config.binding));
    if (config.binding.platform === 'darwin') {
        if (!options.transportSourcePath) return macOfficialSource(options);
        if (regular(options.transportSourcePath).size > 128 * 1024 * 1024) refuse('transport-size', 'official archive exceeds its size limit');
        const digest = sha(read(options.transportSourcePath), 'sha512');
        if (!fixedProfiles.some(p => p.transport?.sha512 === digest)) return macOfficialSource(options);
    }
    if (config.binding.platform === 'win32' && !options.transportSourcePath) {
        const manifest = readOfficialManifest(config.binding), asset = windowsProductAsset(manifest, config.binding);
        const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-download-'))), sourcePath = path.join(directory, 'agy.exe');
        try {
            windows.protect(directory, true); fetchOfficial(asset.url, sourcePath, 512 * 1024 * 1024);
            const bytes = read(sourcePath), known = sourceProfile(bytes, config.binding, config.profiles, false, options);
            if (['sha512', 'sha256'].some(key => asset[key] !== undefined && asset[key] !== sha(bytes, key))) refuse('download-identity', 'downloaded raw product differs from the official manifest');
            let imported;
            if (known) { verifySignature(sourcePath, true, known); imported = { sourcePath, profileID: known.id, sourceProfile: known, migration: { source: 'official-download' } }; }
            else imported = admittedSource({ ...options, sourcePath }, bytes, manifest);
            return { ...imported, cleanup: () => fs.rmSync(directory, { recursive: true }) };
        } catch (error) { fs.rmSync(directory, { recursive: true, force: true }); throw error; }
    }
    let manifest, asset;
    if (options.transportSourcePath) {
        const limit = Math.max(0, ...fixedProfiles.map(p => p.transport?.maxArchiveBytes || 0));
        if (regular(options.transportSourcePath).size > limit) refuse('transport-size', 'local official archive exceeds the supported transport size limit');
        const digest = sha(read(options.transportSourcePath), 'sha512');
        const profile = fixedProfiles.find(p => p.transport?.sha512 === digest);
        if (!profile) refuse('transport-identity', 'local archive is not a pinned supported transport');
        asset = { profile, kind: 'transport' };
    } else {
        manifest = readOfficialManifest(config.binding);
        asset = resolveSupportedAsset(manifest, config.binding);
    }
    const { profile: p, binary, kind } = asset;
    let url;
    if (!options.transportSourcePath) {
        try { url = new URL(binary.url); } catch { refuse('update-url', 'official manifest binary URL is invalid'); }
        if (url.protocol !== 'https:' || url.username || url.password) refuse('update-url', 'official binary download requires HTTPS');
    }
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-download-'))), sourcePath = path.join(directory, p.executableName || 'agy');
    try {
        windows?.protect(directory, true);
        const downloaded = path.join(directory, kind === 'transport' ? 'official.tar.gz' : 'official.bin');
        if (!options.transportSourcePath) fetchOfficial(url.href, downloaded, kind === 'transport' ? p.transport.maxArchiveBytes : p.maxRawBytes || p.transport.maxRawBytes);
        const raw = kind === 'transport' ? extractSupportedTransport(options.transportSourcePath || downloaded, p) : read(downloaded);
        if (sha(raw, 'sha512') !== p.officialSha512 || sha(raw) !== p.officialSha256) refuse('download-identity', 'downloaded agy does not match the supported official raw identity');
        durable(sourcePath, raw, 0o700); verifySignature(sourcePath, true, p);
        const current = sourceProfile(raw, config.binding, config.profiles);
        return { sourcePath, profileID: current.id, sourceProfile: current, migration: { source: options.transportSourcePath ? 'official-archive-import' : 'official-download' }, cleanup: () => fs.rmSync(directory, { recursive: true }) };
    } catch (error) { fs.rmSync(directory, { recursive: true }); throw error; }
}

function pinnedTargetFor(binding) {
    return (PINNED_TARGET_AGY || []).find(entry => sameIDERelease(entry, binding) && samePlatform(entry, binding)) || null;
}
function pinnedLocalCandidates(options, config) {
    const candidates = [];
    const shared = options.sharedPath || path.join(options.homeDir || os.homedir(), '.gemini', 'bin', config.binding.platform === 'win32' ? 'agy.exe' : 'agy');
    if (shared && fs.existsSync(shared)) candidates.push(shared);
    const generations = path.join(config.root, 'generations');
    if (fs.existsSync(generations)) {
        for (const id of fs.readdirSync(generations).sort()) {
            if (!ID.test(id)) continue;
            const original = path.join(generations, id, 'original.bin');
            if (fs.existsSync(original)) candidates.push(original);
        }
    }
    return candidates;
}
function admitPinnedTarget(options) {
    const config = runtimeConfig(options);
    const pin = pinnedTargetFor(config.binding);
    if (!pin) refuse('pinned-target-missing', 'no source-pinned official agy target is defined for this IDE release');
    const manifest = {
        version: pin.version,
        platform: pin.platform === 'win32' ? 'windows' : pin.platform,
        arch: pin.arch === 'x64' ? 'amd64' : pin.arch,
        url: pin.url,
        sha256: pin.sha256,
        sha512: pin.sha512,
    };
    const asset = config.binding.platform === 'win32' ? windowsProductAsset(manifest, config.binding) : macProductAsset(manifest, config.binding);
    let matchedLocal = null;
    for (const candidatePath of pinnedLocalCandidates(options, config)) {
        try {
            if (regular(candidatePath).size > pin.maxRawBytes) continue;
            windows?.noReparsePaths([candidatePath]);
            const raw = read(candidatePath);
            if (sha(raw, 'sha512') !== pin.rawSha512 || sha(raw) !== pin.rawSha256) continue;
            matchedLocal = { candidatePath, raw };
            break;
        } catch {
            // Skip unreadable or non-matching local candidates before digest match.
        }
    }
    if (matchedLocal) {
        // Once digests match the exact pin, all signature, TOCTOU, ZIP and syntax checks fail closed without swallowing any error.
        const { candidatePath, raw } = matchedLocal;
        const known = sourceProfile(raw, config.binding, config.profiles, false, options);
        if (config.binding.platform === 'win32') {
            if (known) {
                verifySignature(candidatePath, true, known);
                if (!read(candidatePath).equals(raw)) refuse('source-changed', 'official source changed during signature verification');
                return { sourcePath: candidatePath, profileID: known.id, sourceProfile: known, migration: { source: 'pinned-local-reuse', assetURL: asset.url } };
            }
            const admitted = admittedSource({ ...options, sourcePath: candidatePath }, raw, manifest);
            if (admitted.sourceProfile.sourceSha256 !== pin.sourceSha256) refuse('source-identity', 'pinned local agy frontend differs from the pinned source identity');
            return { ...admitted, migration: { source: 'pinned-local-reuse', assetURL: asset.url } };
        }
        verifySignature(candidatePath, true);
        if (!read(candidatePath).equals(raw)) refuse('source-changed', 'official source changed during signature verification');
        if (known) return { sourcePath: candidatePath, profileID: known.id, sourceProfile: known, migration: { source: 'pinned-local-reuse', assetURL: asset.url } };
        const sourceJS = extractMainJS(raw, pin.sourceSha256); new vm.Script(sourceJS.toString('utf8'));
        const frontend = frontendFor(sha(sourceJS), sourceJS, options);
        const sourceProfileObj = Object.freeze({ id: 'darwin-arm64-pending-' + sha(raw), platform: 'darwin', arch: 'arm64',
            ideVersion: config.binding.ideVersion, commit: config.binding.commit, version: pin.version, executableName: 'agy',
            officialSha512: pin.rawSha512, officialSha256: pin.rawSha256, maxRawBytes: raw.length,
            runtimeSha512: Object.freeze([pin.rawSha512]), ...frontend });
        const admissionToken = Object.freeze({}); admissions.set(admissionToken, { binding: JSON.stringify(config.binding), sourceProfile: sourceProfileObj });
        return { sourcePath: candidatePath, profileID: sourceProfileObj.id, sourceProfile: sourceProfileObj, admissionToken,
            migration: { source: 'pinned-local-reuse', assetURL: asset.url } };
    }
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-download-')));
    const executableName = config.binding.platform === 'win32' ? 'agy.exe' : 'agy';
    const sourcePath = path.join(directory, executableName);
    try {
        windows?.protect(directory, true);
        if (config.binding.platform === 'win32') {
            fetchOfficial(asset.url, sourcePath, pin.maxRawBytes);
            const raw = read(sourcePath);
            if (sha(raw, 'sha512') !== pin.rawSha512 || sha(raw) !== pin.rawSha256) refuse('download-identity', 'downloaded pinned agy differs from the pinned raw digests');
            const known = sourceProfile(raw, config.binding, config.profiles, false, options);
            let imported;
            if (known) {
                verifySignature(sourcePath, true, known);
                if (!read(sourcePath).equals(raw)) refuse('source-changed', 'official source changed during signature verification');
                imported = { sourcePath, profileID: known.id, sourceProfile: known, migration: { source: 'pinned-official-download', assetURL: asset.url } };
            } else {
                imported = admittedSource({ ...options, sourcePath }, raw, manifest);
                if (imported.sourceProfile.sourceSha256 !== pin.sourceSha256) refuse('source-identity', 'downloaded pinned agy frontend differs from the pinned source identity');
                imported = { ...imported, migration: { source: 'pinned-official-download', assetURL: asset.url } };
            }
            return { ...imported, cleanup: () => fs.rmSync(directory, { recursive: true }) };
        }
        const archive = options.transportSourcePath || path.join(directory, 'official.tar.gz');
        if (!options.transportSourcePath) fetchOfficial(asset.url, archive, pin.maxArchiveBytes || 128 * 1024 * 1024);
        const { raw, transport } = extractMacProduct(archive, asset);
        if (raw.length > pin.maxRawBytes || sha(raw, 'sha512') !== pin.rawSha512 || sha(raw) !== pin.rawSha256) refuse('download-identity', 'extracted pinned agy differs from the pinned raw digests');
        durable(sourcePath, raw, 0o700); verifySignature(sourcePath, true);
        if (!read(sourcePath).equals(raw)) refuse('source-changed', 'official source changed during signature verification');
        const known = sourceProfile(raw, config.binding, config.profiles, false, options);
        let imported;
        if (known) imported = { sourcePath, profileID: known.id, sourceProfile: known, migration: { source: 'pinned-official-download', assetURL: asset.url } };
        else {
            const sourceJS = extractMainJS(raw, pin.sourceSha256); new vm.Script(sourceJS.toString('utf8'));
            const frontend = frontendFor(sha(sourceJS), sourceJS, options);
            const sourceProfileObj = Object.freeze({ id: 'darwin-arm64-pending-' + sha(raw), platform: 'darwin', arch: 'arm64',
                ideVersion: config.binding.ideVersion, commit: config.binding.commit, version: pin.version, executableName: 'agy',
                officialSha512: pin.rawSha512, officialSha256: pin.rawSha256, maxRawBytes: raw.length, transport,
                runtimeSha512: Object.freeze([pin.rawSha512]), ...frontend });
            const admissionToken = Object.freeze({}); admissions.set(admissionToken, { binding: JSON.stringify(config.binding), sourceProfile: sourceProfileObj });
            imported = { sourcePath, profileID: sourceProfileObj.id, sourceProfile: sourceProfileObj, admissionToken,
                migration: { source: 'pinned-official-download', assetURL: asset.url } };
        }
        return { ...imported, cleanup: () => fs.rmSync(directory, { recursive: true }) };
    } catch (error) { fs.rmSync(directory, { recursive: true, force: true }); throw error; }
}

module.exports = { MANAGED_PROFILES, FRONTEND_PROFILES, PINNED_TARGET_AGY, bindingFor, managedRoot, runtimeConfig, activeFrontendFor, frontendFor, extractMainJS, prepareGeneration, verifyGeneration, inspectManaged,
    beginTransaction, publishTransactionFiles, publishTransactionMetadata, assertTransactionWrite, writeTransactionFile, activateTransaction, finishTransaction, recoverTransaction, findOfficialSource,
    pinnedTargetFor, admitPinnedTarget,
    resolvePlatformBinary, matchesPinnedDigests, resolveSupportedAsset, validateTransportListing, extractSupportedTransport, downloadSupportedOriginal, officialManifestURL, sha };
