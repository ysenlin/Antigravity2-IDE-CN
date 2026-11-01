'use strict';

// Kept self-contained: patch_core embeds this function in the ESM main process.
function createHubLoader(config, requireFn, testAdapters) {
    const http = requireFn('node:http');
    const fs = requireFn('node:fs');
    const path = requireFn('node:path');
    const os = requireFn('node:os');
    const crypto = requireFn('node:crypto');
    const cp = requireFn('node:child_process');
    const adapters = testAdapters || {};
    const timeout = adapters.timeoutMs || 12000;
    const loopbackHost = adapters.loopbackHost || (process.platform === 'win32' ? '127.0.0.2' : '127.0.0.1');
    const defaultAgyName = process.platform === 'win32' ? 'agy.exe' : 'agy';
    const agyCandidate = path.join(os.homedir(), '.gemini', 'bin', defaultAgyName);
    const agyFallback = path.join(os.homedir(), '.local', 'bin', defaultAgyName);
    const agyPath = (typeof fs.existsSync === 'function' && fs.existsSync(agyCandidate)) || typeof fs.existsSync !== 'function'
        ? agyCandidate : agyFallback;
    const jobs = new Map();
    const routes = new Map();
    let server, starting, translated, disposed = false, announced = false;
    const diagnostic = code => {
        if (config.report !== false) console.warn('[Antigravity Chinese hub] ' + code);
    };
    const sha = (bytes, algorithm) => crypto.createHash(algorithm).update(bytes).digest('hex');
    // Direct WMI and numeric identity output avoid PowerShell module cold starts.
    const ps = `
$ErrorActionPreference='Stop'
$port=[int]$env:AGY_CN_PORT
$rootPid=[int]$env:AGY_CN_IDE_PID
$connections=@(& "$env:SystemRoot/System32/netstat.exe" -ano)
if($LASTEXITCODE -ne 0){throw 'listener query'}
$listeners=@(foreach($line in $connections){
 if($line -match '^\\s*TCP\\s+(\\S+):(\\d+)\\s+\\S+\\s+LISTENING(.*)$' -and [int]$Matches[2] -eq $port){
  $address=$Matches[1]; $listenerPid=$Matches[3].Trim()
  if($listenerPid -notmatch '^\\d+$'){throw 'listener pid'}
  [pscustomobject]@{LocalAddress=$address;OwningProcess=[int]$listenerPid}
 }
})
if($listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1'){throw 'listener'}
$owner=[wmi]('Win32_Process.Handle='+$listeners[0].OwningProcess)
if(!$owner -or $owner.ExecutablePath -ne $env:AGY_CN_BINARY){throw 'executable'}
$childTicks=[Management.ManagementDateTimeConverter]::ToDateTime($owner.CreationDate).ToUniversalTime().Ticks
$chain=@([string]$owner.ProcessId+':'+[string]$childTicks)
$seen=@{}
$ok=$false
for($i=0;$i -lt 8;$i++){
 if($seen.ContainsKey([int]$owner.ProcessId)){throw 'cycle'}
 $seen[[int]$owner.ProcessId]=$true
 $owner=[wmi]('Win32_Process.Handle='+$owner.ParentProcessId)
 if(!$owner -or $owner.ExecutablePath -ne $env:AGY_CN_IDE_EXE){throw 'ancestry'}
 $parentTicks=[Management.ManagementDateTimeConverter]::ToDateTime($owner.CreationDate).ToUniversalTime().Ticks
 if($parentTicks -gt $childTicks){throw 'reused parent pid'}
 $childTicks=$parentTicks
 $chain+=([string]$owner.ProcessId+':'+[string]$parentTicks)
 if($owner.ProcessId -eq $rootPid){$ok=$true;break}
}
if(!$ok){throw 'root'}
'{"identity":"'+($chain -join '/')+'"}'
`;
    function checkOwner(origin) {
        if (adapters.checkOwner) return adapters.checkOwner(origin);
        return new Promise((resolve, reject) => {
            const parsedUrl = new URL(origin);
            if (parsedUrl.hostname !== '127.0.0.1' && parsedUrl.hostname !== 'localhost') return reject(Error('owner'));
            const port = parsedUrl.port;
            if (!port) return reject(Error('owner'));

            if (process.platform === 'win32') {
                if (!process.env.SystemRoot) return reject(Error('owner'));
                cp.execFile(path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
                    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], {
                        windowsHide: true, timeout: 8000, maxBuffer: 65536,
                        env: { ...process.env, AGY_CN_PORT: port, AGY_CN_IDE_PID: String(process.pid),
                            AGY_CN_IDE_EXE: process.execPath, AGY_CN_BINARY: agyPath },
                    }, (error, output) => {
                        if (error) return reject(Error('owner'));
                        try {
                            const result = JSON.parse(output);
                            if (typeof result.identity !== 'string' || !result.identity) throw Error('owner');
                            resolve(result.identity);
                        } catch { reject(Error('owner')); }
                    });
            } else if (process.platform === 'darwin') {
                const rootPid = process.pid;
                const execPath = process.execPath;
                const appBundle = execPath.includes('.app/') ? execPath.slice(0, execPath.indexOf('.app/') + 4) : execPath;

                cp.execFile('/usr/sbin/lsof', ['-n', '-P', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fp'], { timeout: 3000 }, (err, stdout) => {
                    if (err || !stdout) return reject(Error('owner'));
                    const pids = stdout.trim().split('\n').filter(line => line.startsWith('p'))
                        .map(line => parseInt(line.slice(1), 10)).filter(Number.isSafeInteger);
                    if (pids.length !== 1) return reject(Error('owner'));
                    const listenerPid = pids[0];

                    let currentPid = listenerPid;
                    const chain = [];
                    const seen = new Set();
                    let isFirst = true;

                    function step(stepsLeft) {
                        if (stepsLeft <= 0 || seen.has(currentPid)) return reject(Error('owner'));
                        seen.add(currentPid);

                        cp.execFile('/bin/ps', ['-ww', '-p', String(currentPid), '-o', 'ppid=,lstart=,command='], { timeout: 2000 }, (psErr, psStdout) => {
                            if (psErr || !psStdout) return reject(Error('owner'));
                            const match = psStdout.trim().match(/^(\d+)\s+([A-Za-z]{3}\s+[A-Za-z]{3}\s+\d+\s+\d+:\d+:\d+\s+\d{4})\s+(.+)$/);
                            if (!match) return reject(Error('owner'));
                            const ppid = parseInt(match[1], 10);
                            const lstart = match[2];
                            const command = match[3];

                            if (isFirst) {
                                if (!command.startsWith(agyPath)) return reject(Error('owner'));
                                isFirst = false;
                            } else {
                                if (!command.startsWith(appBundle) && !command.startsWith(execPath)) return reject(Error('owner'));
                            }

                            chain.push(`${currentPid}:${lstart}`);

                            if (currentPid === rootPid) {
                                return resolve(chain.join('/'));
                            }
                            if (ppid <= 1) return reject(Error('owner'));
                            currentPid = ppid;
                            step(stepsLeft - 1);
                        });
                    }

                    step(8);
                });
            } else {
                return reject(Error('owner'));
            }
        });
    }
    function fetchSource(origin) {
        if (adapters.fetchSource) return adapters.fetchSource(origin);
        return new Promise((resolve, reject) => {
            let size = 0;
            const chunks = [];
            // This separate request never forwards browser headers or credentials.
            const request = http.get(origin + '/main.js', { agent: false, timeout: 3000 }, response => {
                if (response.statusCode !== 200) {
                    response.resume(); reject(Error('source response')); return;
                }
                response.on('data', chunk => {
                    size += chunk.length;
                    if (size > 12 * 1024 * 1024) response.destroy(Error('source size'));
                    else chunks.push(chunk);
                });
                response.on('end', () => resolve(Buffer.concat(chunks)));
                response.on('error', reject);
                response.on('aborted', () => reject(Error('source aborted')));
            });
            const deadline = setTimeout(() => request.destroy(Error('source timeout')), 3500);
            request.on('close', () => clearTimeout(deadline));
            request.on('timeout', () => request.destroy(Error('source timeout')));
            request.on('error', reject);
        });
    }
    function translate(bytes) {
        const source = bytes.toString('utf8');
        if (!Array.isArray(config.rules) || !config.rules.length) throw Error('rules');
        if (config.expectedCounts !== undefined && (!Array.isArray(config.expectedCounts) ||
            config.expectedCounts.length !== config.rules.length)) throw Error('rules');
        const replacements = new Map();
        for (let index = 0; index < config.rules.length; index++) {
            const rule = config.rules[index];
            if (!Array.isArray(rule) || rule.length !== 2 || typeof rule[0] !== 'string' || rule[0].length < 16 ||
                typeof rule[1] !== 'string' || !rule[1] || rule[0] === rule[1]) throw Error('rules');
            const count = config.expectedCounts === undefined ? source.split(rule[0]).length - 1 : config.expectedCounts[index];
            if (!Number.isSafeInteger(count) || count < 1) throw Error('rules count');
            if (replacements.has(rule[0])) throw Error('duplicate rules');
            replacements.set(rule[0], { target: rule[1], expected: count, consumed: 0 });
        }
        const literals = [...replacements.keys()].sort((a, b) => b.length - a.length);
        const pattern = new RegExp(literals.map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
        const candidate = source.replace(pattern, match => {
            const rule = replacements.get(match);
            rule.consumed++;
            return rule.target;
        });
        for (const rule of replacements.values()) if (rule.consumed !== rule.expected) throw Error('rules count');
        return Buffer.from(candidate);
    }
    async function validate(origin, expectedOwner) {
        if (config.expectedIdeVersion !== undefined || config.expectedIdeCommit !== undefined) {
            if (typeof config.expectedIdeVersion !== 'string' || !config.expectedIdeVersion ||
                typeof config.expectedIdeCommit !== 'string' || !config.expectedIdeCommit) throw Error('IDE configuration');
            const productPath = process.platform === 'darwin' && process.execPath.includes('.app/')
                ? path.join(path.dirname(process.execPath), '..', 'Resources', 'app', 'product.json')
                : path.join(path.dirname(process.execPath), 'resources', 'app', 'product.json');
            const product = adapters.readProduct ? await adapters.readProduct() :
                JSON.parse(await fs.promises.readFile(productPath, 'utf8'));
            if (!product || product.ideVersion !== config.expectedIdeVersion || product.commit !== config.expectedIdeCommit) {
                throw Error('IDE identity');
            }
        }
        const owner = await checkOwner(origin);
        if (!owner || (expectedOwner !== undefined && owner !== expectedOwner)) throw Error('owner changed');
        // Both pinned byte checks must finish before the final owner check and delivery.
        const [, candidate] = await Promise.all([
            (async () => {
                const binary = await (adapters.readBinary ? adapters.readBinary() : fs.promises.readFile(agyPath));
                const hash = Buffer.from(await crypto.webcrypto.subtle.digest('SHA-512', binary)).toString('hex');
                const expected = (typeof config.expectedAgySha512 === 'object' && config.expectedAgySha512 !== null)
                    ? (config.expectedAgySha512[process.platform] || config.expectedAgySha512)
                    : config.expectedAgySha512;
                const allowedShas = Array.isArray(expected) ? expected : [expected];
                if (!allowedShas.includes(hash)) throw Error('binary identity');
            })(),
            (async () => {
                const source = await fetchSource(origin);
                const sourceHash = sha(source, 'sha256');
                if (sourceHash !== config.expectedSourceSha256) throw Error('source identity');
                const rulesKey = JSON.stringify([config.rules, typeof config.expectedCounts, config.expectedCounts]);
                const candidate = translated && translated.sourceHash === sourceHash && translated.rulesKey === rulesKey ?
                    translated.candidate : translate(source);
                if (!disposed) translated = { sourceHash, rulesKey, candidate };
                return candidate;
            })(),
        ]);
        if (await checkOwner(origin) !== owner) throw Error('owner changed');
        return { owner, candidate };
    }
    function bounded(work) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('validation timeout')), timeout);
            Promise.resolve().then(work).then(resolve, reject).finally(() => clearTimeout(timer));
        });
    }
    async function ensureServer() {
        if (disposed) throw Error('disposed');
        if (server) return;
        if (!starting) starting = new Promise((resolve, reject) => {
            const service = http.createServer(async (request, response) => {
                // Do not read, record, or reflect request headers, even on rejection.
                const route = routes.get(request.url);
                if (request.method !== 'GET' || !route || route.expires < Date.now() || disposed) {
                    response.writeHead(404); response.end(); return;
                }
                try {
                    const fresh = await bounded(() => validate(route.origin, route.owner));
                    if (disposed || response.destroyed) throw Error('disposed');
                    response.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8',
                        'content-length': fresh.candidate.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
                    response.end(fresh.candidate);
                    if (!announced && config.report !== false) {
                        announced = true;
                        console.info('[Antigravity Chinese hub] active ' + JSON.stringify({
                            source: config.expectedSourceSha256, candidate: sha(fresh.candidate, 'sha256'),
                            rules: config.rules.length,
                        }));
                    }
                } catch {
                    diagnostic('static validation rejected; backend unavailable or identity changed');
                    response.writeHead(503, { 'cache-control': 'no-store' }); response.end();
                }
            });
            service.once('error', reject);
            service.listen(0, loopbackHost, () => {
                if (disposed) { service.close(); reject(Error('disposed')); return; }
                server = service; server.unref(); resolve();
            });
        });
        await starting;
    }
    async function target(origin) {
        const result = await bounded(() => validate(origin));
        if (disposed) throw Error('disposed');
        await ensureServer();
        if (disposed) throw Error('disposed');
        for (const [key, route] of routes) if (route.expires < Date.now()) routes.delete(key);
        const endpoint = '/' + crypto.randomBytes(24).toString('hex') + '/main.js';
        routes.set(endpoint, { origin, owner: result.owner, expires: Date.now() + 30000 });
        return 'http://' + loopbackHost + ':' + server.address().port + endpoint;
    }
    function redirect(details, callback) {
        let url;
        try { url = new URL(details.url); } catch { callback({ cancel: false }); return; }
        const eligible = details.method === 'GET' && details.resourceType === 'script' && url.protocol === 'http:' &&
            url.hostname === '127.0.0.1' && url.port && url.pathname === '/main.js' &&
            !url.search && !url.hash && !url.username && !url.password && details.url === url.origin + '/main.js';
        if (!eligible) { callback({ cancel: false }); return; }
        try { if (new URL(details.frame.url).origin !== url.origin) throw Error('frame'); }
        catch { diagnostic('frame rejected; native resource retained'); callback({ cancel: false }); return; }
        if (disposed) { callback({ cancel: false }); return; }
        if (!jobs.has(url.origin)) {
            const job = target(url.origin).finally(() => jobs.delete(url.origin));
            jobs.set(url.origin, job);
        }
        let done = false;
        const finish = result => { if (!done) { done = true; clearTimeout(timer); callback(result); } };
        const timer = setTimeout(() => {
            diagnostic('validation timeout; native resource retained'); finish({ cancel: false });
        }, timeout);
        jobs.get(url.origin).then(redirectURL => {
            finish(disposed ? { cancel: false } : { redirectURL });
        }, () => { diagnostic('validation rejected; native resource retained'); finish({ cancel: false }); });
    }
    async function dispose() {
        disposed = true; routes.clear(); translated = undefined;
        if (starting) await starting.catch(() => {});
        if (server) {
            const service = server; server = undefined;
            await new Promise(resolve => { service.close(resolve); if (service.closeAllConnections) service.closeAllConnections(); });
        }
    }
    return { redirect, dispose };
}

module.exports = { createHubLoader };
