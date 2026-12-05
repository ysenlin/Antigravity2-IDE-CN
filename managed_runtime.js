'use strict';

// This function is embedded verbatim in both the ESM main process and CJS extension.
// Its trusted configuration is emitted by the installer, never read from the manifest.
function createManagedRuntime(config, requireFn, windowsSecurityFactory) {
    const fs = requireFn('node:fs');
    const path = requireFn('node:path');
    const crypto = requireFn('node:crypto');
    const http = requireFn('node:http');
    const https = requireFn('node:https');
    const fail = code => { throw Error('managed agy: ' + code); };
    const hex = (value, length) => typeof value === 'string' && new RegExp('^[a-f0-9]{' + length + '}$').test(value);
    const digest = (bytes, algorithm) => crypto.createHash(algorithm).update(bytes).digest('hex');
    const binding = config && config.binding;
    if (!config || config.schemaVersion !== 1 || !binding || binding.platform !== process.platform ||
        binding.arch !== process.arch || !path.isAbsolute(config.root || '') ||
        !path.isAbsolute(binding.installDir || '') || !binding.ideVersion || !binding.commit ||
        !Array.isArray(config.profiles) || !config.profiles.length) fail('configuration');
    const root = path.resolve(config.root);
    if (root !== config.root || path.resolve(binding.installDir) !== binding.installDir) fail('canonical configuration');
    const windows = binding.platform === 'win32';
    const productHints = windows || config.officialManifestURL !== undefined;
    if (windows) {
        const appRoot = path.resolve(binding.installDir, '../..');
        if (binding.arch !== 'x64' || binding.installDir !== path.join(appRoot, 'resources', 'app') ||
            process.execPath !== path.join(appRoot, 'Antigravity IDE.exe') || typeof windowsSecurityFactory !== 'function') fail('host installation identity');
        if (config.officialManifestURL !== 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/windows_amd64.json') fail('official manifest configuration');
    } else {
        if (productHints && config.officialManifestURL !== 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/darwin_arm64.json') fail('official manifest configuration');
        const appRoot = path.resolve(binding.installDir, '../../..');
        const helperRoot = path.join(appRoot, 'Contents', 'Frameworks') + path.sep;
        const helper = process.execPath.startsWith(helperRoot) && /^([^/\\]+)\.app[/\\]Contents[/\\]MacOS[/\\]([^/\\]+)$/.exec(process.execPath.slice(helperRoot.length));
        const helperName = helper && helper[1].replace(/ \((?:Plugin|Renderer|GPU)\)$/, '');
        if (binding.platform !== 'darwin' || binding.arch !== 'arm64' || !appRoot.endsWith('.app') ||
            binding.installDir !== path.join(appRoot, 'Contents', 'Resources', 'app') ||
            process.execPath !== path.join(appRoot, 'Contents', 'MacOS', 'Electron') &&
            !(helper && helper[1] === helper[2] && [path.basename(appRoot, '.app') + ' Helper', 'Antigravity Helper'].includes(helperName))) fail('host installation identity');
    }
    const security = windows ? windowsSecurityFactory(requireFn) : undefined;
    if (windows && (!security || typeof security.validatePathsAsync !== 'function')) fail('Windows security configuration');
    const privatePaths = entries => windows ? security.validatePathsAsync(entries) : Promise.resolve();
    let cached, pending, selected;
    const catalogSha256 = digest(JSON.stringify({ policyVersion: productHints ? 3 : 2, profiles: config.profiles,
        officialManifestURL: productHints ? config.officialManifestURL : undefined }), 'sha256');
    let updateTask, updateTaskKey, lastUpdateAttempt, lastUpdateKey;
    let updateStatus = { status: 'not_checked' };
    const fingerprint = stat => [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs, stat.mode, stat.nlink].join(':');
    const owned = stat => typeof process.getuid !== 'function' || stat.uid === process.getuid();
    async function directory(file, privateDirectory = false) {
        const stat = await fs.promises.lstat(file);
        if (!stat.isDirectory() || stat.isSymbolicLink() || !windows && (!owned(stat) ||
            privateDirectory && (stat.mode & 0o077) !== 0) || await fs.promises.realpath(file) !== file) fail('directory identity');
    }
    async function regular(file, executable = false) {
        const stat = await fs.promises.lstat(file);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || !windows && (!owned(stat) ||
            (stat.mode & 0o022) !== 0 || executable && (stat.mode & 0o100) === 0) ||
            await fs.promises.realpath(file) !== file) fail('file identity');
        return stat;
    }
    async function json(file, maxBytes) {
        const before = await regular(file);
        if (before.size > maxBytes) fail('metadata size');
        const bytes = await fs.promises.readFile(file);
        const after = await regular(file);
        if (fingerprint(before) !== fingerprint(after)) fail('metadata changed');
        return JSON.parse(bytes.toString('utf8'));
    }
    async function noFence() {
        for (const name of ['transaction.fence.json', 'transaction.journal.json', 'transaction.lock']) {
            try { await fs.promises.lstat(path.join(root, name)); }
            catch (error) { if (error.code === 'ENOENT') continue; throw error; }
            fail('transaction recovery required');
        }
    }
    async function hashFile(file, algorithms = ['sha512']) {
        return new Promise((resolve, reject) => {
            const hashes = algorithms.map(algorithm => crypto.createHash(algorithm));
            const stream = fs.createReadStream(file);
            stream.on('error', reject);
            stream.on('data', chunk => { for (const hash of hashes) hash.update(chunk); });
            stream.on('end', () => resolve(hashes.map(hash => hash.digest('hex'))));
        });
    }
    async function validate() {
        await directory(root, true);
        await noFence();
        const pointerPath = path.join(root, 'active.json');
        const pointer = await json(pointerPath, 1024);
        if (pointer.schemaVersion !== 1 || !hex(pointer.generationID, 64) ||
            Object.keys(pointer).some(key => !['schemaVersion', 'generationID'].includes(key))) fail('active pointer');
        const generations = path.join(root, 'generations');
        const generation = path.join(generations, pointer.generationID);
        await directory(generations, true);
        await directory(generation, true);
        const manifestPath = path.join(generation, 'manifest.json');
        const manifest = await json(manifestPath, 16384);
        const profile = config.profiles.find(item => item.id === manifest.profileID);
        const frontendMode = profile?.frontendMode === undefined ? 'translated' : profile.frontendMode;
        if (!profile || manifest.schemaVersion !== 1 || manifest.generationID !== pointer.generationID ||
            profile.platform !== binding.platform || profile.arch !== binding.arch ||
            profile.ideVersion !== binding.ideVersion || profile.commit !== binding.commit ||
            JSON.stringify(manifest.binding) !== JSON.stringify(binding) || manifest.version !== profile.version ||
            manifest.originalSha512 !== profile.officialSha512 || manifest.sourceSha256 !== profile.sourceSha256 ||
            manifest.cacheSha256 !== profile.cacheSha256 || manifest.rulesSha256 !== profile.rulesSha256 ||
            !hex(profile.officialSha512, 128) || !hex(profile.officialSha256, 64) || !hex(profile.sourceSha256, 64) ||
            (manifest.frontendMode === undefined ? 'translated' : manifest.frontendMode) !== frontendMode ||
            !['translated', 'original', 'fallback_dom'].includes(frontendMode) ||
            (frontendMode === 'original' ? profile.rulesModule !== null || profile.rulesSha256 !== null ||
                profile.cacheSha256 !== profile.sourceSha256
                : frontendMode === 'fallback_dom' ? profile.rulesModule !== 'dom_fallback' || !hex(profile.rulesSha256, 64) ||
                    profile.cacheSha256 === profile.sourceSha256
                : !hex(profile.rulesSha256, 64)) ||
            !Array.isArray(profile.runtimeSha512) || !profile.runtimeSha512.includes(manifest.runtimeSha512) ||
            !hex(manifest.runtimeSha512, 128) || !hex(manifest.cacheSha256, 64) ||
            profile.executableName !== undefined && profile.executableName !== (windows ? 'agy.exe' : 'agy') ||
            !manifest.title || !['applied', 'not_applied'].includes(manifest.title.status) ||
            (manifest.title.status === 'not_applied') !== (manifest.runtimeSha512 === profile.officialSha512)) fail('manifest identity');
        const generationID = digest(JSON.stringify({ binding, profileID: manifest.profileID,
            runtimeSha512: manifest.runtimeSha512, cacheSha256: manifest.cacheSha256,
            rulesSha256: manifest.rulesSha256, titleStatus: manifest.title.status }), 'sha256');
        if (generationID !== pointer.generationID) fail('generation identity');
        await directory(binding.installDir);
        const productPath = path.join(binding.installDir, 'product.json');
        const product = await json(productPath, 1024 * 1024);
        if (product.ideVersion !== binding.ideVersion || product.commit !== binding.commit) fail('IDE identity');
        const binaryPath = path.join(generation, windows ? 'agy.exe' : 'agy');
        const originalPath = path.join(generation, 'original.bin');
        const cachePath = path.join(generation, 'main.js');
        const stats = await Promise.all([regular(binaryPath, true), regular(originalPath), regular(cachePath)]);
        const key = pointer.generationID + ':' + stats.map(fingerprint).join('|');
        let candidate;
        if (cached && cached.key === key) candidate = cached.candidate;
        else {
            const [binaryHashes, originalHashes, bytes] = await Promise.all([
                hashFile(binaryPath), hashFile(originalPath, ['sha512', 'sha256']), fs.promises.readFile(cachePath),
            ]);
            if (binaryHashes[0] !== manifest.runtimeSha512 || originalHashes[0] !== profile.officialSha512 ||
                originalHashes[1] !== profile.officialSha256 ||
                Buffer.from(await crypto.webcrypto.subtle.digest('SHA-256', bytes)).toString('hex') !== profile.cacheSha256) fail('content identity');
            candidate = bytes;
        }
        await privatePaths([
            ...[root, generations, generation].map(file => ({ path: file, kind: 'directory', private: true })),
            ...[pointerPath, manifestPath, binaryPath, originalPath, cachePath].map(file => ({ path: file, kind: 'file', private: true })),
            { path: binding.installDir, kind: 'directory', private: false },
            ...[productPath, process.execPath].map(file => ({ path: file, kind: 'file', private: false })),
        ]);
        const after = await Promise.all([regular(binaryPath, true), regular(originalPath), regular(cachePath)]);
        if (stats.some((stat, index) => fingerprint(stat) !== fingerprint(after[index]))) fail('content changed');
        await noFence();
        if (JSON.stringify(await json(pointerPath, 1024)) !== JSON.stringify(pointer)) fail('active changed');
        if (JSON.stringify(await json(manifestPath, 16384)) !== JSON.stringify(manifest)) fail('manifest changed');
        cached = { key, candidate };
        selected = { path: binaryPath, cachePath, candidate, version: profile.version, frontendMode, generationID, manifest };
        return selected;
    }
    function acquire() {
        if (!pending) pending = validate().finally(() => { pending = undefined; });
        return pending;
    }
    function owns(file) { return !!selected && file === selected.path; }
    async function revalidate(file) {
        const value = await acquire();
        if (value.path !== file) fail('selected path changed');
        return value.path;
    }
    // One platform endpoint, one request and one cancellation budget. The official
    // updater's legacy fallback/download protocol intentionally stays outside startup.
    function probe(url) {
        return new Promise((resolve, reject) => {
            let settled = false;
            let timer;
            const finish = (error, value) => {
                if (settled) return;
                settled = true; clearTimeout(timer);
                error ? reject(error) : resolve(value);
            };
            const request = (url.protocol === 'https:' ? https : http).get(url, { agent: false }, response => {
                if (response.statusCode !== 200) { response.resume(); finish(Error('http_status')); request.destroy(); return; }
                const chunks = []; let size = 0;
                response.on('data', chunk => {
                    size += chunk.length;
                    if (size > 256 * 1024) { finish(Error('manifest_size')); request.destroy(); }
                    else chunks.push(chunk);
                });
                response.on('error', error => finish(error));
                response.on('aborted', () => finish(Error('aborted')));
                response.on('end', () => {
                    try { finish(null, JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
                    catch { finish(Error('manifest_json')); }
                });
            });
            timer = setTimeout(() => { finish(Error('timeout')); request.destroy(); }, 5000);
            if (timer.unref) timer.unref();
            request.on('error', error => finish(error));
        });
    }
    async function updateLease(now) {
        const leasePath = path.join(root, 'update-check.lease');
        const token = crypto.randomBytes(16).toString('hex');
        async function create() {
            const handle = await fs.promises.open(leasePath, 'wx', 0o600);
            try { await handle.writeFile(JSON.stringify({ schemaVersion: 1, attemptedAt: now, token })); }
            finally { await handle.close(); }
            return async () => {
                try {
                    const lease = await json(leasePath, 1024);
                    if (lease.token === token) await fs.promises.unlink(leasePath);
                } catch {}
            };
        }
        try { return await create(); }
        catch (error) {
            if (error.code !== 'EEXIST') throw error;
            const stat = await regular(leasePath);
            await privatePaths([{ path: leasePath, kind: 'file', private: true }]);
            const lease = await json(leasePath, 1024);
            if (lease.schemaVersion !== 1 || !Number.isSafeInteger(lease.attemptedAt) ||
                !hex(lease.token, 32) || lease.attemptedAt > now + 60000) throw Error('status_lease');
            if (now - lease.attemptedAt < 60000) return undefined;
            if (fingerprint(await regular(leasePath)) !== fingerprint(stat)) return undefined;
            await fs.promises.unlink(leasePath);
            try { return await create(); } catch (retryError) { if (retryError.code === 'EEXIST') return undefined; throw retryError; }
        }
    }
    async function readUpdateStatus(now, context) {
        try {
            await privatePaths([{ path: path.join(root, 'update-check.json'), kind: 'file', private: true }]);
            const status = await json(path.join(root, 'update-check.json'), 4096);
            if (status.schemaVersion !== 1 || !Number.isSafeInteger(status.attemptedAt) || status.attemptedAt > now + 60000 ||
                !['checking', 'up_to_date', 'available', 'available_unsupported', 'available_unverified', 'error'].includes(status.status)) throw Error('status_cache');
            const value = { schemaVersion: 1, attemptedAt: status.attemptedAt, status: status.status };
            if (status.status === 'error') {
                if (typeof status.code !== 'string' || !/^[a-z_]{1,32}$/.test(status.code)) throw Error('status_cache');
                value.code = status.code;
            }
            const result = ['up_to_date', 'available', 'available_unsupported', 'available_unverified'].includes(status.status);
            if (result) {
                if (![status.activeVersion, status.availableVersion].every(version => typeof version === 'string' &&
                    /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version) && version.length <= 128)) throw Error('status_cache');
                value.activeVersion = status.activeVersion;
                value.availableVersion = status.availableVersion;
                if (productHints && status.verification === 'not_performed') {
                    if (typeof status.artifactKnown !== 'boolean' || status.supported !== undefined ||
                        (status.status === 'available_unverified') !== !status.artifactKnown || status.status === 'available_unsupported') throw Error('status_cache');
                    value.verification = status.verification; value.artifactKnown = status.artifactKnown;
                } else {
                    if (typeof status.supported !== 'boolean' || status.status === 'available_unverified') throw Error('status_cache');
                    value.supported = status.supported;
                }
            }
            // A well-formed pre-catalog hint is stale, including the old false
            // "unsupported" result. Broken metadata remains an explicit error.
            if (status.catalogSha256 === undefined && status.generationID === undefined) return undefined;
            if (!hex(status.catalogSha256, 64) || !hex(status.generationID, 64)) throw Error('status_cache');
            if (status.catalogSha256 !== context.catalogSha256 || status.generationID !== context.generationID) return undefined;
            if (productHints && result && status.verification !== 'not_performed') throw Error('status_cache');
            value.catalogSha256 = status.catalogSha256;
            value.generationID = status.generationID;
            return value;
        } catch (error) { if (error.code === 'ENOENT') return undefined; throw Error('status_cache'); }
    }
    async function writeUpdateStatus(status) {
        const file = path.join(root, 'update-check.json');
        const temporary = file + '.' + crypto.randomBytes(8).toString('hex');
        try {
            await fs.promises.writeFile(temporary, JSON.stringify(status), { flag: 'wx', mode: 0o600 });
            await privatePaths([{ path: temporary, kind: 'file', private: true }]);
            await fs.promises.rename(temporary, file);
        } finally { try { await fs.promises.unlink(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
    }
    function knownAsset(version, binary) {
        if (!binary || typeof binary !== 'object') return;
        const provided = [['sha512', 128], ['sha256', 64]].filter(([name]) => binary[name] !== undefined && binary[name] !== null);
        if (!provided.length || provided.some(([name, length]) => !hex(binary[name], length))) return;
        return config.profiles.find(profile => profile.version === version && profile.platform === binding.platform &&
            profile.arch === binding.arch && profile.ideVersion === binding.ideVersion && profile.commit === binding.commit &&
            [{ sha512: profile.officialSha512, sha256: profile.officialSha256 },
                ...(profile.transport?.format === 'tar.gz' ? [profile.transport] : [])].some(identity =>
                provided.every(([name, length]) => hex(identity[name], length) && binary[name] === identity[name])));
    }
    function checkUpdates(base, output) {
        if (!selected) return Promise.resolve({ status: 'not_ready' });
        const selection = selected;
        const context = { catalogSha256, generationID: selection.generationID };
        const key = catalogSha256 + ':' + selection.generationID;
        if (updateTask) return updateTaskKey === key ? updateTask : updateTask.then(() => checkUpdates(base, output));
        if (lastUpdateKey === key && lastUpdateAttempt !== undefined && Date.now() - lastUpdateAttempt < 6 * 60 * 60 * 1000) return Promise.resolve(updateStatus);
        lastUpdateAttempt = Date.now();
        lastUpdateKey = updateTaskKey = key;
        const attemptedAt = lastUpdateAttempt;
        let releaseLease;
        updateTask = Promise.resolve().then(async () => {
            await directory(root, true);
            await privatePaths([{ path: root, kind: 'directory', private: true }]);
            releaseLease = await updateLease(attemptedAt);
            if (!releaseLease) return updateStatus = { status: 'checking_elsewhere' };
            const previous = await readUpdateStatus(attemptedAt, context);
            if (previous && attemptedAt - previous.attemptedAt < 6 * 60 * 60 * 1000) {
                lastUpdateAttempt = previous.attemptedAt;
                return updateStatus = previous;
            }
            await writeUpdateStatus({ schemaVersion: 1, status: 'checking', attemptedAt, ...context });
            const url = new URL(productHints ? config.officialManifestURL : typeof base === 'function' ? base() : base);
            if (url.username || url.password || url.hash || url.search ||
                !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) throw Error('release_url');
            if (!url.pathname.endsWith('.json')) url.pathname = url.pathname.replace(/\/+$/, '') + '/manifests/' +
                (process.platform === 'win32' ? 'windows' : process.platform) + '_' + (process.arch === 'x64' ? 'amd64' : process.arch) + '.json';
            const manifest = await probe(url);
            if (!manifest || typeof manifest.version !== 'string' || manifest.version.length > 128 ||
                !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(manifest.version) ||
                !(typeof manifest.url === 'string' || manifest.binaries && typeof manifest.binaries === 'object' ||
                    manifest.platforms && typeof manifest.platforms === 'object')) throw Error('manifest_shape');
            const fallback = (process.platform === 'win32' ? 'windows' : process.platform) + '-' +
                (['arm64', 'aarch64'].includes(process.arch) ? 'arm' : process.arch);
            const binary = manifest.url ? manifest : manifest.binaries?.[process.platform + '-' + process.arch] ||
                manifest.platforms?.[fallback] || manifest.binaries?.[fallback];
            const knownProfile = knownAsset(manifest.version, binary);
            const supported = !!knownProfile;
            const current = manifest.version === selection.version && (!productHints || knownProfile?.officialSha512 === selection.manifest.originalSha512);
            updateStatus = { schemaVersion: 1, attemptedAt, ...context,
                status: !supported ? productHints ? 'available_unverified' : 'available_unsupported' : current ? 'up_to_date' : 'available',
                ...(productHints ? { artifactKnown: supported, verification: 'not_performed' } : { supported }),
                activeVersion: selection.version, availableVersion: manifest.version, checkedAt: new Date().toISOString() };
            await writeUpdateStatus(updateStatus);
            return updateStatus;
        }).catch(async error => {
            updateStatus = { schemaVersion: 1, attemptedAt, ...context, status: 'error', code: /^(timeout|http_status|manifest_size|manifest_json|manifest_shape|release_url|aborted|status_cache|status_lease)$/.test(error.message)
                ? error.message : 'network', checkedAt: new Date().toISOString() };
            if (releaseLease && !['status_cache', 'status_lease'].includes(updateStatus.code)) {
                try { await writeUpdateStatus(updateStatus); } catch { updateStatus.code = 'status_write'; }
            }
            return updateStatus;
        }).then(status => {
            try { output?.appendLine('[MANAGED AGY UPDATE] ' + JSON.stringify(status)); } catch {}
            return status;
        }).finally(async () => { if (releaseLease) await releaseLease(); updateTask = updateTaskKey = undefined; });
        return updateTask;
    }
    return { acquire, revalidate, owns, checkUpdates, getUpdateStatus: () => updateStatus };
}

module.exports = { createManagedRuntime };
