'use strict';

function compileHubSource(bytes, rules, expectedSourceSha256, expectedCounts) {
    if (require('node:crypto').createHash('sha256').update(bytes).digest('hex') !== expectedSourceSha256) throw Error('source identity');
    const source = bytes.toString('utf8');
    if (!Array.isArray(rules) || !rules.length) throw Error('rules');
    if (expectedCounts !== undefined && (!Array.isArray(expectedCounts) ||
        expectedCounts.length !== rules.length)) throw Error('rules');
    const replacements = new Map();
    for (let index = 0; index < rules.length; index++) {
        const rule = rules[index];
        if (!Array.isArray(rule) || rule.length !== 2 || typeof rule[0] !== 'string' || rule[0].length < 16 ||
            typeof rule[1] !== 'string' || !rule[1] || rule[0] === rule[1]) throw Error('rules');
        const count = expectedCounts === undefined ? 0 : expectedCounts[index];
        if (replacements.has(rule[0])) throw Error('duplicate rules');
        replacements.set(rule[0], { target: rule[1], expected: count, consumed: 0, nextEnd: 0 });
    }
    const literals = [...replacements.keys()].sort((a, b) => b.length - a.length);
    const pattern = new RegExp(literals.map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    if (expectedCounts === undefined) {
        const prefixes = new Map();
        // Look ahead at every start, including matches hidden by another rule's replacement.
        for (const match of source.matchAll(new RegExp('(?=(' + pattern.source + '))', 'g'))) {
            if (!prefixes.has(match[1])) {
                prefixes.set(match[1], literals.filter(literal => match[1].startsWith(literal)));
            }
            for (const literal of prefixes.get(match[1])) {
                const rule = replacements.get(literal);
                // String.split counts non-overlapping occurrences independently for each literal.
                if (match.index >= rule.nextEnd) {
                    rule.expected++;
                    rule.nextEnd = match.index + literal.length;
                }
            }
        }
    }
    for (const rule of replacements.values()) {
        if (!Number.isSafeInteger(rule.expected) || rule.expected < 1) throw Error('rules count');
    }
    const candidate = source.replace(pattern, match => {
        const rule = replacements.get(match);
        rule.consumed++;
        return rule.target;
    });
    for (const rule of replacements.values()) if (rule.consumed !== rule.expected) throw Error('rules count');
    if (/\b__agFrontendText\b/.test(candidate)) {
        const { buildFrontendTextPrelude } = require('./dom_fallback');
        return Buffer.from(buildFrontendTextPrelude() + candidate, 'utf8');
    }
    return Buffer.from(candidate);
}

// Kept self-contained: patch_core embeds this function in the ESM main process.
function createHubLoader(config, requireFn, testAdapters) {
    const http = requireFn('node:http');
    const fs = requireFn('node:fs');
    const path = requireFn('node:path');
    const os = requireFn('node:os');
    const crypto = requireFn('node:crypto');
    const cp = requireFn('node:child_process');
    const adapters = testAdapters || {};
    const managed = config.managedRuntime ? config.managedRuntime : undefined;
    const timeout = adapters.timeoutMs || 12000;
    const loopbackHost = adapters.loopbackHost || (process.platform === 'win32' ? '127.0.0.2' : '127.0.0.1');
    const jobs = new Map();
    const routes = new Map();
    let server, starting, disposed = false, announced = false;
    let hookActiveReported = false;
    let wmiScriptPath, wmiScriptPromise;
    const reportStages = new Set(['hook_active', 'target_seen', 'eligible_ok', 'eligible_rejected', 'frame_ok', 'frame_missing',
        'frame_url_invalid', 'frame_origin_mismatch',
        'acquire_ok', 'acquire_rejected', 'owner_before_ok', 'owner_before_rejected', 'revalidate_ok', 'revalidate_rejected',
        'owner_after_ok', 'owner_after_rejected', 'timeout', 'decision_redirect', 'decision_native', 'served_200', 'served_503']);
    const reportStage = (report, stage, ms) => {
        if (typeof report !== 'function' || !reportStages.has(stage)) return;
        const duration = Number.isFinite(ms) ? Math.max(0, Math.floor(ms)) : 0;
        try { report(stage, duration); } catch {}
    };
    const elapsedMs = started => started === undefined ? 0 : Number((process.hrtime.bigint() - started) / 1000000n);
    async function measured(report, stage, work) {
        if (typeof report !== 'function') return work();
        const startedAt = process.hrtime.bigint();
        try {
            const result = await work();
            reportStage(report, stage + '_ok', elapsedMs(startedAt));
            return result;
        } catch (error) {
            reportStage(report, stage + '_rejected', elapsedMs(startedAt));
            throw error;
        }
    }
    const diagnostic = code => {
        if (config.report !== false) console.warn('[Antigravity Chinese hub] ' + code);
    };
    const sha = (bytes, algorithm) => crypto.createHash(algorithm).update(bytes).digest('hex');
    const wmiScriptText = [
        'var args = WScript.Arguments;',
        'if (args.length < 4) { WScript.Echo(\'{"error":"arguments"}\'); WScript.Quit(1); }',
        'var childPid = parseInt(args(0), 10);',
        'var rootPid = parseInt(args(1), 10);',
        'var expectedBinary = args(2);',
        'var expectedIdeExe = args(3);',
        'function parseDate(cimDate) {',
        ' if (!cimDate) return null;',
        ' var match = /^([0-9]{4})([0-9]{2})([0-9]{2})([0-9]{2})([0-9]{2})([0-9]{2})[.]([0-9]{6})([+-])([0-9]{3})$/.exec(cimDate);',
        ' if (!match) return null;',
        ' var y = parseInt(match[1], 10), m = parseInt(match[2], 10), d = parseInt(match[3], 10);',
        ' var H = parseInt(match[4], 10), M = parseInt(match[5], 10), S = parseInt(match[6], 10);',
        ' var micro = parseInt(match[7], 10);',
        ' var sign = match[8] === \'-\' ? -1 : 1, off = parseInt(match[9], 10);',
        ' var utcMs = Date.UTC(y, m - 1, d, H, M, S);',
        ' var sec = (utcMs - (sign * off * 60 * 1000) + 62135596800000) / 1000;',
        ' var tf = String(micro * 10);',
        ' while (tf.length < 7) tf = "0" + tf;',
        ' return { sec: sec, micro: micro, ticks: String(sec) + tf };',
        '}',
        'try {',
        ' var locator = new ActiveXObject("WbemScripting.SWbemLocator");',
        ' var service = locator.ConnectServer(".", "root\\\\cimv2");',
        ' var current = null;',
        ' try { current = service.Get("Win32_Process.Handle=" + childPid); } catch(e) { current = null; }',
        ' if (!current || !current.ExecutablePath || current.ExecutablePath.toLowerCase() !== expectedBinary.toLowerCase()) {',
        '  WScript.Echo(\'{"error":"executable"}\'); WScript.Quit(1);',
        ' }',
        ' var childParsed = parseDate(current.CreationDate);',
        ' if (!childParsed) { WScript.Echo(\'{"error":"date"}\'); WScript.Quit(1); }',
        ' var chain = [current.ProcessId + ":" + childParsed.ticks];',
        ' var seen = {}, ok = false;',
        ' for (var i = 0; i < 8; i++) {',
        '  var pidKey = String(current.ProcessId);',
        '  if (seen[pidKey]) { WScript.Echo(\'{"error":"cycle"}\'); WScript.Quit(1); }',
        '  seen[pidKey] = true;',
        '  var ppid = current.ParentProcessId;',
        '  var parent = null;',
        '  try { parent = service.Get("Win32_Process.Handle=" + ppid); } catch(e) { parent = null; }',
        '  if (!parent || !parent.ExecutablePath || parent.ExecutablePath.toLowerCase() !== expectedIdeExe.toLowerCase()) {',
        '   WScript.Echo(\'{"error":"ancestry"}\'); WScript.Quit(1);',
        '  }',
        '  var parentParsed = parseDate(parent.CreationDate);',
        '  if (!parentParsed) { WScript.Echo(\'{"error":"date"}\'); WScript.Quit(1); }',
        '  if (parentParsed.sec > childParsed.sec || (parentParsed.sec === childParsed.sec && parentParsed.micro > childParsed.micro)) {',
        '   WScript.Echo(\'{"error":"reused parent pid"}\'); WScript.Quit(1);',
        '  }',
        '  childParsed = parentParsed;',
        '  current = parent;',
        '  chain.push(current.ProcessId + ":" + parentParsed.ticks);',
        '  if (parseInt(current.ProcessId, 10) === rootPid) { ok = true; break; }',
        ' }',
        ' if (!ok) { WScript.Echo(\'{"error":"root"}\'); WScript.Quit(1); }',
        ' WScript.Echo(\'{"identity":"\' + chain.join(\'/\') + \'"}\');',
        '} catch(err) {',
        ' WScript.Echo(\'{"error":"wmi"}\'); WScript.Quit(1);',
        '}'
    ].join('\n');
    function ensureWmiScript() {
        if (wmiScriptPromise) return wmiScriptPromise;
        wmiScriptPromise = (async () => {
            if (wmiScriptPath) {
                try {
                    if (typeof fs.existsSync === 'function' && fs.existsSync(wmiScriptPath)) return wmiScriptPath;
                } catch {}
            }
            const tempDir = typeof os.tmpdir === 'function' ? os.tmpdir() : (process.env.TEMP || process.env.TMP || '.');
            const candidate = path.join(tempDir, 'agy_wmi_' + process.pid + '_' + crypto.randomBytes(6).toString('hex') + '.js');
            if (fs.promises && typeof fs.promises.writeFile === 'function') {
                await fs.promises.writeFile(candidate, wmiScriptText, { encoding: 'utf8', flag: 'wx' });
            } else if (typeof fs.writeFileSync === 'function') {
                fs.writeFileSync(candidate, wmiScriptText, { encoding: 'utf8', flag: 'wx' });
            }
            wmiScriptPath = candidate;
            return wmiScriptPath;
        })().catch(err => {
            wmiScriptPromise = undefined;
            throw err;
        });
        return wmiScriptPromise;
    }
    if (adapters.getWmiScript) adapters.getWmiScript(wmiScriptText, ensureWmiScript);
    function queryOwnerFast(port, binaryPath) {
        return new Promise((resolve, reject) => {
            if (!process.env.SystemRoot) return reject(Error('system_root'));
            const targetPort = parseInt(port, 10);
            if (!Number.isSafeInteger(targetPort) || targetPort < 1 || targetPort > 65535) return reject(Error('port'));
            const rootPid = process.pid;
            if (!Number.isSafeInteger(rootPid) || rootPid < 1) return reject(Error('root_pid'));

            const netstatExe = path.join(process.env.SystemRoot, 'System32', 'netstat.exe');
            const cscriptExe = path.join(process.env.SystemRoot, 'System32', 'cscript.exe');

            cp.execFile(netstatExe, ['-ano'], { windowsHide: true, timeout: 3000, maxBuffer: 1024 * 1024 }, (nsErr, stdout) => {
                if (nsErr) {
                    if (typeof nsErr.code === 'number' && nsErr.code !== 0) {
                        const rej = Error('owner_rejected'); rej.code = 'listener_query'; return reject(rej);
                    }
                    return reject(nsErr);
                }
                if (!stdout) return reject(Error('listener query'));
                const lines = stdout.split(/\r?\n/);
                const listeners = [];
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i];
                    const match = line.match(/^\s*TCP\s+(\S+):(\d+)\s+\S+\s+LISTENING(.*)$/);
                    if (match && parseInt(match[2], 10) === targetPort) {
                        const address = match[1];
                        const listenerPidStr = match[3].trim();
                        if (!/^\d+$/.test(listenerPidStr)) {
                            const rej = Error('owner_rejected'); rej.code = 'listener_pid'; return reject(rej);
                        }
                        listeners.push({ address, pid: parseInt(listenerPidStr, 10) });
                    }
                }
                if (listeners.length !== 1 || listeners[0].address !== '127.0.0.1') {
                    const rej = Error('owner_rejected'); rej.code = 'listener'; return reject(rej);
                }
                const listenerPid = listeners[0].pid;
                if (!Number.isSafeInteger(listenerPid) || listenerPid < 1) {
                    const rej = Error('owner_rejected'); rej.code = 'listener_pid'; return reject(rej);
                }

                ensureWmiScript().then(scriptPath => {
                    cp.execFile(cscriptExe, ['//nologo', scriptPath, String(listenerPid), String(rootPid), binaryPath, process.execPath], {
                        windowsHide: true, timeout: 3000, maxBuffer: 65536,
                    }, (csErr, csStdout) => {
                        // Check csStdout first even if csErr exists (cscript exits with code 1 on explicit error)
                        if (csStdout) {
                            try {
                                const result = JSON.parse(csStdout.trim());
                                if (result && typeof result.identity === 'string' && result.identity) {
                                    return resolve(result.identity);
                                }
                                if (result && typeof result.error === 'string') {
                                    if (result.error === 'wmi') {
                                        return reject(Error('wmi_unavailable'));
                                    }
                                    const rej = Error('owner_rejected');
                                    rej.code = result.error;
                                    return reject(rej);
                                }
                            } catch {}
                        }
                        if (csErr) return reject(csErr);
                        reject(Error('invalid_output'));
                    });
                }, () => reject(Error('script_write')));
            });
        });
    }
    function checkOwner(origin, binaryPath) {
        if (adapters.checkOwner) return adapters.checkOwner(origin, binaryPath);
        return new Promise((resolve, reject) => {
            const parsedUrl = new URL(origin);
            if (parsedUrl.hostname !== '127.0.0.1' && parsedUrl.hostname !== 'localhost') return reject(Error('owner'));
            const port = parsedUrl.port;
            if (!port) return reject(Error('owner'));

            if (process.platform === 'win32') {
                if (!process.env.SystemRoot) return reject(Error('owner'));
                queryOwnerFast(port, binaryPath).then(resolve, err => {
                    if (err && err.message === 'owner_rejected') {
                        diagnostic('owner rejected: ' + (err.code || 'explicit'));
                        return reject(Error('owner'));
                    }
                    diagnostic('managed owner probe unavailable');
                    reject(Error('owner'));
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

                        cp.execFile('/bin/ps', ['-ww', '-p', String(currentPid), '-o', 'ppid=,lstart=,comm='], {
                            timeout: 2000,
                            env: { ...(process.env || {}), LC_ALL: 'C', LANG: 'C' },
                        }, (psErr, psStdout) => {
                            if (psErr || !psStdout) return reject(Error('owner'));
                            const match = psStdout.trim().match(/^(\d+)\s+([A-Za-z]{3}\s+[A-Za-z]{3}\s+\d+\s+\d+:\d+:\d+\s+\d{4})\s+(.+)$/);
                            if (!match) return reject(Error('owner'));
                            const ppid = parseInt(match[1], 10);
                            const lstart = match[2];
                            const command = match[3];

                            if (isFirst) {
                                if (command !== binaryPath) return reject(Error('owner'));
                                isFirst = false;
                            } else {
                                const helperRoot = appBundle + '/Contents/Frameworks/';
                                const helper = command.startsWith(helperRoot) && /^([^/]+)\.app\/Contents\/MacOS\/([^/]+)$/.exec(command.slice(helperRoot.length));
                                const helperNames = [path.basename(appBundle, '.app') + ' Helper', 'Antigravity Helper'];
                                const helperName = helper && helper[1].replace(/ \((?:Plugin|Renderer|GPU)\)$/, '');
                                if (currentPid === rootPid ? command !== execPath :
                                    !helper || helper[1] !== helper[2] || !helperNames.includes(helperName)) {
                                    return reject(Error('owner'));
                                }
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
    async function validate(origin, expectedOwner, report) {
        const active = await measured(report, 'acquire', () => {
            if (!managed) throw Error('managed runtime unavailable');
            return managed.acquire();
        });
        const owner = await measured(report, 'owner_before', async () => {
            const value = await checkOwner(origin, active.path);
            if (!value || expectedOwner !== undefined && value !== expectedOwner) throw Error('owner changed');
            return value;
        });
        await measured(report, 'revalidate', () => managed.revalidate(active.path));
        await measured(report, 'owner_after', async () => {
            if (await checkOwner(origin, active.path) !== owner) throw Error('owner changed');
        });
        return { owner, candidate: active.candidate };
    }

    function bounded(work, report, timeoutState) {
        const startedAt = typeof report === 'function' ? process.hrtime.bigint() : undefined;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                if (typeof report === 'function' && !timeoutState.reported) {
                    timeoutState.reported = true;
                    reportStage(report, 'timeout', elapsedMs(startedAt));
                }
                reject(Error('validation timeout'));
            }, timeout);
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
                const report = route.report;
                const startedAt = typeof route.report === 'function' ? process.hrtime.bigint() : undefined;
                try {
                    const fresh = await bounded(() => validate(route.origin, route.owner, report), report, { reported: false });
                    if (disposed || response.destroyed) throw Error('disposed');
                    response.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8',
                        'content-length': fresh.candidate.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
                    response.end(fresh.candidate, () => reportStage(report, 'served_200', elapsedMs(startedAt)));
                    if (!announced && config.report !== false) {
                        announced = true;
                        console.info('[Antigravity Chinese hub] active ' + JSON.stringify({
                            candidate: sha(fresh.candidate, 'sha256'), rules: 'precompiled',
                        }));
                    }
                } catch {
                    diagnostic('static validation rejected; backend unavailable or identity changed');
                    response.writeHead(503, { 'cache-control': 'no-store' });
                    response.end(() => reportStage(report, 'served_503', elapsedMs(startedAt)));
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
    async function target(origin, report, timeoutState) {
        const result = await bounded(() => validate(origin, undefined, report), report, timeoutState);
        if (disposed) throw Error('disposed');
        await ensureServer();
        if (disposed) throw Error('disposed');
        for (const [key, route] of routes) if (route.expires < Date.now()) routes.delete(key);
        const endpoint = '/' + crypto.randomBytes(24).toString('hex') + '/main.js';
        routes.set(endpoint, { origin, owner: result.owner, report, expires: Date.now() + 30000 });
        return 'http://' + loopbackHost + ':' + server.address().port + endpoint;
    }
    function redirect(details, callback, report) {
        if (typeof report === 'function' && !hookActiveReported) {
            hookActiveReported = true;
            reportStage(report, 'hook_active', 0);
        }
        let url;
        try { url = new URL(details.url); } catch { callback({ cancel: false }); return; }
        const validSearch = !url.search || /^\?v=[0-9a-f]{8,64}$/.test(url.search);
        const canonical = url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port && url.pathname === '/main.js' &&
            validSearch && !url.hash && !url.username && !url.password && details.url === url.origin + '/main.js' + url.search;
        if (!canonical) { callback({ cancel: false }); return; }
        reportStage(report, 'target_seen', 0);
        if (details.method !== 'GET' || details.resourceType !== 'script') {
            reportStage(report, 'eligible_rejected', 0);
            reportStage(report, 'decision_native', 0);
            callback({ cancel: false }); return;
        }
        reportStage(report, 'eligible_ok', 0);
        let frameReason;
        try {
            const frame = details.frame;
            if (!frame) frameReason = 'frame_missing';
            else if (new URL(frame.url).origin !== url.origin) frameReason = 'frame_origin_mismatch';
        } catch { frameReason = 'frame_url_invalid'; }
        if (frameReason) {
            reportStage(report, frameReason, 0);
            diagnostic('frame rejected; native resource retained');
            reportStage(report, 'decision_native', 0);
            callback({ cancel: false }); return;
        }
        reportStage(report, 'frame_ok', 0);
        if (disposed) { reportStage(report, 'decision_native', 0); callback({ cancel: false }); return; }
        const requestStartedAt = typeof report === 'function' ? process.hrtime.bigint() : undefined;
        if (!jobs.has(url.origin)) {
            const timeoutState = { reported: false };
            const job = { timeoutState };
            job.promise = target(url.origin, report, timeoutState).finally(() => jobs.delete(url.origin));
            jobs.set(url.origin, job);
        }
        let done = false;
        const job = jobs.get(url.origin);
        const finish = result => {
            if (done) return;
            done = true; clearTimeout(timer);
            reportStage(report, result.redirectURL ? 'decision_redirect' : 'decision_native', elapsedMs(requestStartedAt));
            callback(result);
        };
        const timer = setTimeout(() => {
            if (typeof report === 'function' && !job.timeoutState.reported) {
                job.timeoutState.reported = true;
                reportStage(report, 'timeout', elapsedMs(requestStartedAt));
            }
            diagnostic('validation timeout; native resource retained'); finish({ cancel: false });
        }, timeout);
        job.promise.then(redirectURL => {
            finish(disposed ? { cancel: false } : { redirectURL });
        }, () => { diagnostic('validation rejected; native resource retained'); finish({ cancel: false }); });
    }
    async function dispose() {
        disposed = true; routes.clear();
        wmiScriptPromise = undefined;
        if (wmiScriptPath) {
            const fileToRemove = wmiScriptPath;
            wmiScriptPath = undefined;
            try {
                if (fs.promises && typeof fs.promises.unlink === 'function') await fs.promises.unlink(fileToRemove);
                else if (typeof fs.unlinkSync === 'function') fs.unlinkSync(fileToRemove);
            } catch {}
        }
        if (starting) await starting.catch(() => {});
        if (server) {
            const service = server; server = undefined;
            await new Promise(resolve => { service.close(resolve); if (service.closeAllConnections) service.closeAllConnections(); });
        }
    }
    return { redirect, dispose };
}

module.exports = { createHubLoader, compileHubSource };
