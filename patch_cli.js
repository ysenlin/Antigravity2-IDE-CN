'use strict';

// Installer operations address physical app files, including .asar archives.
if (process.versions.electron) process.noAsar = true;

const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
    applyPatch,
    backupRoot,
    buildCandidates,
    inspectInstallation,
    managedRecoveryTargets,
    PATCH_VERSION,
    prepareRestore,
    TARGET_IDE_VERSION,
    TARGET_COMMIT,
    revertPatch,
    verifyCurrentPatch,
    writeAtomic,
} = require('./patch_core');
const { resignMacApp, verifyMacApp } = require('./scripts/resign_macos_app');
const managed = require('./managed_agy');
const { compileHubSource } = require('./hub_loader');
const { currentDomFallbackSha256 } = require('./dom_fallback');
const { loadRuleSet } = require('./rules_loader');

function ensureLocaleConfigured(installDir, candidateDirs = [
        path.join(os.homedir(), '.antigravity-ide'),
        process.platform === 'darwin'
            ? path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity IDE')
            : (process.env.APPDATA ? path.join(process.env.APPDATA, 'Antigravity IDE') : null)
    ].filter(Boolean)) {
    for (const dir of candidateDirs) {
        const argvPath = path.join(dir, 'argv.json');
        try {
            fs.mkdirSync(dir, { recursive: true });
            try {
                fs.writeFileSync(argvPath, '{\n\t"locale": "zh-cn"\n}\n', { flag: 'wx' });
            } catch (error) {
                if (error.code !== 'EEXIST') throw error;
                if (!fs.lstatSync(argvPath).isFile()) throw new Error('配置目标不是普通文件');
                const jsonc = require(path.join(installDir, 'node_modules', 'jsonc-parser'));
                const raw = fs.readFileSync(argvPath, 'utf8');
                const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
                const source = raw.slice(bom.length);
                const errors = [];
                const root = jsonc.parseTree(source, errors, { allowTrailingComma: true });
                if (errors.length || root?.type !== 'object') throw new Error('JSONC 内容无效');
                const locales = root.children.filter(p => p.children[0].value === 'locale');
                if (locales.length > 1) throw new Error('locale 重复');
                if (locales[0]?.children[1].value === 'zh-cn') continue;
                const edits = jsonc.modify(source, ['locale'], 'zh-cn', {});
                if (fs.readFileSync(argvPath, 'utf8') !== raw) throw new Error('配置已被其他程序修改');
                writeAtomic(fs, argvPath, bom + jsonc.applyEdits(source, edits));
            }
            console.log(`[语言配置] 已在 ${argvPath} 中配置 "locale": "zh-cn"`);
        } catch (error) {
            console.warn(`[语言配置] 未设置 ${argvPath}；可手动设置 locale 为 zh-cn（${error.message}）。`);
        }
    }
}

function parseArgs(argv) {
    let command = 'install';
    let modeSeen = false;
    let installDir = null;
    let stopRunning = false;
    for (let index = 0; index < argv.length; index++) {
        const argument = argv[index];
        if (['--check', '--revert', '--update-managed', '--recover-managed', '--rollback-managed'].includes(argument)) {
            if (modeSeen) throw new Error('Only one operation mode may be used');
            command = argument.slice(2);
            modeSeen = true;
            if (argument === '--rollback-managed') {
                if (!/^[a-f0-9]{64}$/.test(argv[index + 1] || '')) throw new Error('--rollback-managed requires a generation ID');
                index++;
            }
        } else if (argument === '--install-dir') {
            if (!argv[index + 1] || argv[index + 1].startsWith('--')) {
                throw new Error('--install-dir requires a path');
            }
            installDir = path.resolve(argv[++index]);
        } else if (argument === '--stop-running') {
            stopRunning = true;
        } else if (argument === '--managed-source') {
            if (!argv[index + 1] || argv[index + 1].startsWith('--')) throw new Error('--managed-source requires a path');
            // Collected below so legacy parseArgs callers retain their exact result shape.
            index++;
        } else {
            throw new Error(`Unknown argument: ${argument}`);
        }
    }
    const result = { command, installDir, stopRunning };
    const sourceIndex = argv.indexOf('--managed-source');
    if (sourceIndex >= 0) result.managedSource = path.resolve(argv[sourceIndex + 1]);
    const rollbackIndex = argv.indexOf('--rollback-managed');
    if (rollbackIndex >= 0) result.generationID = argv[rollbackIndex + 1];
    return result;
}

function normalizeInstallDir(candidate) {
    if (!candidate) return null;
    if (fs.existsSync(candidate)) candidate = fs.realpathSync(candidate);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        candidate = path.dirname(candidate);
    }
    if (fs.existsSync(path.join(candidate, 'product.json'))) return candidate;
    for (const appDir of [
        path.join(candidate, 'resources', 'app'),
        path.join(candidate, 'Contents', 'Resources', 'app'),
    ]) {
        if (fs.existsSync(path.join(appDir, 'product.json'))) return appDir;
    }
    return candidate;
}

function defaultInstallCandidates(platform = process.platform, homeDir = os.homedir()) {
    if (platform === 'darwin') {
        return [
            '/Applications/Antigravity IDE.app',
            '/Applications/Antigravity.app',
            path.posix.join(homeDir, 'Applications', 'Antigravity IDE.app'),
            path.posix.join(homeDir, 'Applications', 'Antigravity.app'),
        ];
    }
    return [
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity IDE'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Antigravity IDE'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Antigravity'),
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Antigravity IDE'),
    ];
}

function findInstallDir(candidates = defaultInstallCandidates()) {
    const matches = [];
    for (const candidate of candidates) {
        const installDir = normalizeInstallDir(candidate);
        if (!installDir || !fs.existsSync(path.join(installDir, 'product.json'))) continue;
        if (!matches.some(match => match.toLowerCase() === installDir.toLowerCase())) matches.push(installDir);
    }
    if (matches.length > 1) throw new Error(`找到多个 Antigravity IDE 安装目录，请使用 --install-dir 指定：${matches.join(', ')}`);
    return matches[0] || null;
}

function macBundleExecutable(appBundle, execFileSync = childProcess.execFileSync) {
    let executable;
    try {
        executable = execFileSync('/usr/bin/plutil', [
            '-extract', 'CFBundleExecutable', 'raw', '-o', '-',
            path.posix.join(appBundle, 'Contents', 'Info.plist'),
        ], { encoding: 'utf8' }).trim();
    } catch (error) {
        throw new Error(`macOS executable lookup failed: ${error.message}`);
    }
    if (!executable || executable === '.' || executable === '..' || executable.includes('/') || executable.includes('\0')) {
        throw new Error('macOS Info.plist has an invalid CFBundleExecutable');
    }
    return executable;
}

function executablePath(installDir, platform = process.platform, resolveMacExecutable = macBundleExecutable) {
    if (platform === 'darwin') {
        const appBundle = path.posix.dirname(path.posix.dirname(path.posix.dirname(installDir)));
        return path.posix.join(appBundle, 'Contents', 'MacOS', resolveMacExecutable(appBundle));
    }
    return path.join(path.dirname(path.dirname(installDir)), 'Antigravity IDE.exe');
}

function isTargetProcessRunning(
    installDir,
    execFileSync = childProcess.execFileSync,
    platform = process.platform,
    resolveMacExecutable = macBundleExecutable,
) {
    let expected;
    try {
        expected = executablePath(installDir, platform, resolveMacExecutable);
    } catch (error) {
        throw new Error(`process check failed: ${error.message}`);
    }
    if (platform === 'darwin') {
        try {
            const output = execFileSync('/bin/ps', ['-axo', 'pid=,command='], { encoding: 'utf8' });
            if (!output || !output.trim()) throw new Error('empty process query result');
            const nonEmptyLines = output.split(/\r?\n/).filter(line => line.trim());
            const processes = nonEmptyLines.map(line => {
                const match = line.match(/^\s*(\d+)\s+(.+)$/);
                return match ? { pid: Number(match[1]), command: match[2].trim() } : null;
            });
            if (!processes.length || processes.some(entry => !entry)) throw new Error('invalid process query result');
            return processes.some(entry => entry.pid !== process.pid
                && (entry.command === expected || entry.command.startsWith(`${expected} `)));
        } catch (error) {
            throw new Error(`process check failed: ${error.message}`);
        }
    }
    if (platform !== 'win32') throw new Error(`unsupported platform: ${platform}`);
    try {
        const entries = nativeWindowsSecurity().processes(['Antigravity IDE.exe'], execFileSync);
        if (!Array.isArray(entries) || entries.some(entry => !Number.isInteger(entry.pid) || entry.pid < 1
            || !entry.path || !path.isAbsolute(entry.path) || typeof entry.created !== 'string' || !entry.created)) {
            throw Error('indeterminate process identity');
        }
        return entries.some(entry => entry.pid !== process.pid && entry.path.toLowerCase() === expected.toLowerCase());
    } catch (error) {
        throw new Error(`process check failed: ${error.message}`);
    }
}

function stopTargetProcesses(
    installDir,
    execFileSync = childProcess.execFileSync,
    platform = process.platform,
    resolveMacExecutable = macBundleExecutable,
) {
    let expected;
    try {
        expected = executablePath(installDir, platform, resolveMacExecutable);
    } catch (error) {
        throw new Error(`process stop failed: ${error.message}`);
    }
    if (platform === 'darwin') {
        const query = () => {
            const output = execFileSync('/bin/ps', ['-axo', 'pid=,command='], { encoding: 'utf8' });
            if (!output || !output.trim()) throw new Error('empty process query result');
            const entries = output.split(/\r?\n/).filter(line => line.trim()).map(line => {
                const match = line.match(/^\s*(\d+)\s+(.+)$/);
                return match ? { pid: Number(match[1]), command: match[2].trim() } : null;
            });
            if (!entries.length || entries.some(entry => !entry)) throw new Error('invalid process query result');
            return entries.filter(entry => entry.pid !== process.pid
                && (entry.command === expected || entry.command.startsWith(`${expected} `)))
                .map(entry => entry.pid);
        };
        try {
            let pids = query();
            if (!pids.length) return false;
            execFileSync('/bin/kill', ['-TERM', ...pids.map(String)]);
            execFileSync('/bin/sleep', ['2']);
            pids = query();
            if (pids.length) {
                execFileSync('/bin/kill', ['-KILL', ...pids.map(String)]);
                execFileSync('/bin/sleep', ['1']);
            }
            if (query().length) throw new Error('target processes are still running');
            return true;
        } catch (error) {
            throw new Error(`process stop failed: ${error.message}`);
        }
    }
    if (platform !== 'win32') throw new Error(`unsupported platform: ${platform}`);
    try {
        const output = nativeWindowsSecurity().stopProcesses(expected, process.pid, execFileSync);
        if (output === 'STOPPED') return true;
        if (output === 'NONE') return false;
        throw new Error(`indeterminate stop result: ${output || 'empty result'}`);
    } catch (error) {
        throw new Error(`process stop failed: ${error.message}`);
    }
}

const STAGE_PREFIXES = {
    detect: '[探测]',
    process: '[进程]',
    verify: '[校验]',
    modify: '[修改]',
    backup: '[备份]',
    restore: '[还原]',
    write: '[写入]',
    clean: '[清理]',
    info: '[说明]',
    tip: '[提示]',
    done: '[√]',
    error: '[错误]',
};

function printResult(command, result) {
    if (!result.ok) {
        console.error(`\n[错误] 失败：${result.reason}`);
        if (process.platform === 'darwin' && /Operation not permitted|EPERM/.test(result.reason || '')) {
            console.error('[提示] macOS 阻止了当前终端修改 /Applications/ 下的应用。请在“系统设置 → 隐私与安全性 → App 管理”允许当前终端，或直接打开 macOS“终端.app”运行脚本。');
        }
        return;
    }
    if (result.osMetadata?.transitions.length) {
        const describe = value => value.present ? `${value.bytes} bytes / SHA-256 ${value.sha256}` : '不存在';
        console.log('[元数据] com.apple.provenance 由 macOS 维护；不承诺该属性原值恢复。');
        for (const change of result.osMetadata.transitions) console.log(`[元数据] ${change.count} 项，示例 ${change.exampleRelativePath || '.'}：${describe(change.before)} → ${describe(change.after)}`);
    }
    if (command !== 'revert' && (result.managed?.active?.manifest || result.managed)?.frontendMode === 'original') {
        console.log('[受管界面] 当前前端暂未识别，保留官方原文；可显式回退到此前的中文受管代。');
    }
    if (command === 'recover-managed') {
        console.log(result.changed ? `\n[√] 受管事务恢复完成（${result.state}）。` : '\n[√] 没有待恢复的受管事务。');
        return;
    }
    if (command === 'update-managed' || command === 'rollback-managed') {
        console.log(result.changed ? '\n[√] 受管 agy 切换完成。' : '\n[√] 当前已使用所选受管 agy。');
        if (result.managed) console.log(`[受管 agy] ${result.managed.version} / ${result.managed.generationID}`);
        if (result.managed?.title?.status === 'not_applied') console.log(`[会话标题] 未应用可选标题组件：${result.managed.title.reason}`);
        return;
    }
    if (command === 'check') {
        console.log(`\n[校验] 目标版本校验通过：Antigravity IDE ${result.ideVersion} (${result.commit.slice(0, 10)})`);
        console.log(result.patched ? '[状态] 当前已应用中文补丁。' : '[状态] 当前未应用中文补丁。');
        if (result.managed) console.log(`[受管 agy] ${result.managed.active
            ? result.managed.active.manifest.version + ' / ' + result.managed.active.generationID
            : result.managed.orphanedActive
                ? '尚未配置（检测到原版重装前遗留的旧受管指针，重新安装时将自动替换）'
                : '尚未配置'}`);
        else console.log('[说明] 此检查仅核对 IDE 版本与标记。外部 agy 在安装或恢复时单独校验。');
    } else if (!result.changed) {
        console.log(command === 'revert' ? '\n[√] 无需恢复，当前未应用中文补丁。' : '\n[√] 中文补丁已是当前最新版本。');
        if (result.manifestPath) console.log(`[说明] 备份清单：${result.manifestPath}`);
    } else {
        console.log(command === 'revert' ? '\n[√] Antigravity IDE 官方英文恢复完成！' : '\n[√] Antigravity IDE 汉化部署完成！');
        if (result.manifestPath) console.log(`[说明] 备份清单：${result.manifestPath}`);
        console.log('[提示] 请重新启动 Antigravity IDE。');
    }
    if (result.managed?.title?.status === 'not_applied') console.log(`[会话标题] 未应用可选标题组件：${result.managed.title.reason}`);
}

function managedOptions(options, inspection) {
    return { ...options, backupRoot: backupRoot(options), binding: { ideVersion: inspection.ideVersion, commit: inspection.commit,
        platform: options.platform || process.platform, arch: options.arch || process.arch } };
}

function readInstalledManagedConfig(options, inspection) {
    const main = path.join(inspection.installDir, 'out/main.js');
    const mainBytes = fs.readFileSync(main), source = mainBytes.toString('utf8');
    const declarations = [...source.matchAll(/^const zhManagedConfig = (\{[^\r\n]*\});\r?$/gm)];
    const extension = path.join(inspection.installDir, 'extensions/agy/vscode/extension.js');
    const extensionBytes = fs.readFileSync(extension);
    const extensionConfig = [...extensionBytes.toString('utf8').matchAll(/^const zhManagedConfig = (\{[^\r\n]*\});\r?$/gm)];
    if (!declarations.length && !extensionConfig.length) return undefined;
    if (declarations.length !== 1 || declarations[0][1].length > 1024 * 1024
        || !inspection.patched || inspection.partiallyPatched) throw Error('installed managed configuration is ambiguous');
    if (extensionConfig.length !== 1 || extensionConfig[0][1] !== declarations[0][1]) throw Error('installed managed configurations disagree');
    const manifestPath = path.join(backupRoot(options), `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`, 'manifest.json');
    if ((options.platform || process.platform) === 'win32') nativeWindowsSecurity().validatePaths([main, extension, manifestPath].map(target => ({ path: target, directory: false, private: false })));
    else for (const target of [main, extension, manifestPath]) {
        const stat = fs.lstatSync(target);
        if (!stat.isFile() || stat.nlink !== 1 || fs.realpathSync(target) !== target
            || stat.uid !== process.getuid() || (stat.mode & 0o022) !== 0) throw Error('installed managed code path integrity changed');
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.schemaVersion !== 1 || manifest.ideVersion !== TARGET_IDE_VERSION || manifest.commit !== TARGET_COMMIT
        || manifest.patchVersion !== PATCH_VERSION) throw Error('installed managed backup binding changed');
    // Installed IDE code is the existing trust boundary; hashes check consistency, not authorship.
    for (const [relative, target, bytes] of [['out/main.js', main, mainBytes], ['extensions/agy/vscode/extension.js', extension, extensionBytes]]) {
        const record = manifest.files?.[relative];
        if (record?.target !== target || record.backup !== `files/${relative}`
            || record.patchedSha256 !== managed.sha(bytes) || !fs.readFileSync(target).equals(bytes)) throw Error('installed managed code integrity changed');
    }
    const config = JSON.parse(declarations[0][1]);
    if (config.schemaVersion !== 1 || JSON.stringify(config.binding) !== JSON.stringify(managed.bindingFor(options))
        || config.root !== managed.managedRoot(options)) throw Error('installed managed configuration binding changed');
    return config;
}

function applicationInventory(appPath) {
    const result = {};
    const visit = relative => {
        const target = path.join(appPath, relative), stat = fs.lstatSync(target);
        if (stat.isSymbolicLink()) result[relative] = { kind: 'link', value: fs.readlinkSync(target), mode: stat.mode & 0o777 };
        else if (stat.isDirectory()) {
            result[relative] = { kind: 'directory', mode: stat.mode & 0o777 };
            for (const name of fs.readdirSync(target).sort()) visit(path.join(relative, name));
        } else if (stat.isFile() && stat.nlink === 1) result[relative] = { kind: 'file', sha256: managed.sha(fs.readFileSync(target)), mode: stat.mode & 0o777 };
        else throw new Error('application inventory contains unsupported or hard-linked objects');
    };
    visit(''); return result;
}

function applicationAttributes(appPath) {
    const output = childProcess.execFileSync('/usr/bin/xattr', ['-lr', '-x', appPath], { encoding: 'utf8', timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
    const result = {};
    let target, name;
    for (const line of output.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const header = line.match(/^(.+): ([^:]+):$/);
        if (header) {
            target = header[1]; name = header[2];
            if (target !== appPath && !target.startsWith(appPath + path.sep)) throw new Error('application xattr path escaped bundle');
            const relative = path.relative(appPath, target);
            result[relative] ||= {};
            if (Object.hasOwn(result[relative], name)) throw new Error('duplicate application xattr');
            result[relative][name] = '';
        } else if (/^[a-f0-9]{8}$/i.test(line.trim())) continue;
        else {
            const match = line.match(/^[a-f0-9]{8}\s+([a-f0-9 ]+)(?:\|.*)?$/i);
            if (!match || !target || !name) throw new Error('application xattr inventory could not be parsed');
            const value = match[1].replace(/\s/g, '').toLowerCase();
            if (!/^(?:[a-f0-9]{2})+$/.test(value)) throw new Error('application xattr bytes are invalid');
            result[path.relative(appPath, target)][name] += value;
        }
    }
    return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b))
        .map(([relative, attrs]) => [relative, Object.fromEntries(Object.entries(attrs).sort(([a], [b]) => a.localeCompare(b)))]));
}

function hasSymbolicLink(target) {
    for (let current = path.resolve(target); ; current = path.dirname(current)) {
        let stat;
        try { stat = fs.lstatSync(current); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (stat?.isSymbolicLink()) return true;
        if (path.dirname(current) === current) break;
    }
    return false;
}

function compareCandidateAttributes(before, after, appPath) {
    const metadata = [], transitions = new Map();
    const summarize = value => value === undefined ? { present: false } : {
        present: true, bytes: value.length / 2, sha256: managed.sha(Buffer.from(value, 'hex')),
    };
    for (const relative of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const beforeAttrs = { ...before[relative] }, afterAttrs = { ...after[relative] };
        const quarantineBefore = beforeAttrs['com.apple.quarantine'] ?? null, quarantineAfter = afterAttrs['com.apple.quarantine'] ?? null;
        delete beforeAttrs['com.apple.quarantine']; delete afterAttrs['com.apple.quarantine'];
        // macOS regenerates this exact key during copying and rejects attempts
        // to restore its old bytes. Never write, delete or normalize it here.
        // This exception applies only to candidate equivalence; source baseline
        // checks below continue to compare every raw attribute strictly.
        if (beforeAttrs['com.apple.provenance'] !== afterAttrs['com.apple.provenance']) {
            const transition = { before: summarize(beforeAttrs['com.apple.provenance']), after: summarize(afterAttrs['com.apple.provenance']) };
            const key = JSON.stringify(transition);
            if (!transitions.has(key)) transitions.set(key, { ...transition, count: 0, exampleRelativePath: relative });
            transitions.get(key).count++;
        }
        delete beforeAttrs['com.apple.provenance']; delete afterAttrs['com.apple.provenance'];
        if (JSON.stringify(beforeAttrs) !== JSON.stringify(afterAttrs)) throw new Error('candidate changed unsupported extended attributes');
        const target = path.join(appPath, relative);
        if (quarantineBefore !== quarantineAfter && !hasSymbolicLink(target)) metadata.push({ target, before: quarantineBefore, after: quarantineAfter });
    }
    return { metadata, osMetadata: { key: 'com.apple.provenance', policy: 'os-managed-no-byte-restoration', transitions: [...transitions.values()] } };
}

function cloneSignedCandidate(appPath, files, signApp = resignMacApp) {
    const baseline = applicationInventory(appPath);
    const attributes = applicationAttributes(appPath);
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-app-'));
    const candidate = path.join(temporary, path.basename(appPath));
    try {
        // Native cp clone preserves the bundle's symlinks and extended attributes.
        childProcess.execFileSync('/bin/cp', ['-cRp', appPath, candidate], { stdio: 'pipe' });
        const candidateInstall = path.join(candidate, 'Contents', 'Resources', 'app');
        for (const [relative, bytes] of Object.entries(files)) writeAtomic(fs, path.join(candidateInstall, relative), bytes);
        signApp(candidate);
        verifyMacApp(candidate);
        const after = applicationInventory(candidate), nextAttributes = applicationAttributes(candidate), changes = [];
        const { metadata, osMetadata } = compareCandidateAttributes(attributes, nextAttributes, appPath);
        for (const relative of [...new Set([...Object.keys(baseline), ...Object.keys(after)])].sort()) {
            const before = baseline[relative], next = after[relative];
            if (JSON.stringify(before) === JSON.stringify(next)) continue;
            if ((before && before.kind !== 'file') || (next && next.kind !== 'file')) throw new Error('candidate changed application directories or links; refusing unsupported publication');
            changes.push({ target: path.join(appPath, relative), beforeSha256: before?.sha256 || null,
                after: next ? fs.readFileSync(path.join(candidate, relative)) : null, mode: next?.mode || before.mode });
        }
        return { baseline, attributes, changes, metadata, osMetadata, temporary, candidate, cleanup: () => fs.rmSync(temporary, { recursive: true }) };
    } catch (error) { fs.rmSync(temporary, { recursive: true }); throw error; }
}

function cloneWindowsCandidate(installDir, files) {
    const inventory = () => Object.fromEntries(Object.keys(files).sort().map(relative => {
        const target = path.join(installDir, relative);
        let stat;
        try { stat = fs.lstatSync(target); } catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (!stat) return [relative, { sha256: null, mode: publicationMode(target) }];
        if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw Error('unsafe Windows candidate source');
        return [relative, { sha256: managed.sha(fs.readFileSync(target)), mode: stat.mode & 0o777 }];
    }));
    const baseline = inventory();
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-managed-windows-'));
    const candidate = path.join(temporary, 'resources', 'app');
    try {
        const changes = [];
        for (const [relative, bytes] of Object.entries(files)) {
            const copy = path.join(candidate, relative), target = path.join(installDir, relative);
            fs.mkdirSync(path.dirname(copy), { recursive: true });
            fs.writeFileSync(copy, bytes);
            if (!fs.readFileSync(copy).equals(bytes)) throw Error('Windows candidate copy changed');
            if (relative.endsWith('.json')) JSON.parse(bytes.toString('utf8'));
            if (relative.endsWith('.js')) childProcess.execFileSync(process.execPath, ['--check', copy], {
                env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'pipe', windowsHide: true,
            });
            if (managed.sha(bytes) !== baseline[relative].sha256) changes.push({ target,
                beforeSha256: baseline[relative].sha256, after: bytes, mode: baseline[relative].mode });
        }
        return { baseline, changes, metadata: [], temporary, candidate,
            sourceUnchanged: () => JSON.stringify(inventory()) === JSON.stringify(baseline),
            cleanup: () => fs.rmSync(temporary, { recursive: true }) };
    } catch (error) { fs.rmSync(temporary, { recursive: true }); throw error; }
}

function verifyWindowsApplication(installDir) {
    const result = inspectInstallation({ installDir });
    if (!result.ok || result.partiallyPatched) throw Error('Windows application identity or marker set changed');
}

let windowsSecurity;
function nativeWindowsSecurity() {
    return windowsSecurity ||= require('./managed_windows').createWindowsSecurity(require);
}

function publicationMode(target) { return fs.existsSync(target) ? fs.statSync(target).mode & 0o777 : 0o666 & ~process.umask(); }

function coreBackupPlan(options, candidates) {
    const directory = path.join(backupRoot(options), `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`);
    const manifestPath = path.join(directory, 'manifest.json');
    const current = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null;
    const manifest = { schemaVersion: 1, ideVersion: TARGET_IDE_VERSION, commit: TARGET_COMMIT, patchVersion: PATCH_VERSION, files: {} };
    const entries = Object.entries(candidates.files).map(([key, after]) => ({ key, target: path.join(options.installDir, key), after }));
    for (const [target, after] of Object.entries(candidates.externalFiles)) entries.push({ key: '@active-language-pack', target, after });
    const files = [];
    for (const entry of entries) {
        const backup = entry.key === '@active-language-pack' ? 'external/active-language-pack.json' : `files/${entry.key}`;
        const backupPath = path.join(directory, backup);
        const original = fs.existsSync(backupPath) ? fs.readFileSync(backupPath) : (fs.existsSync(entry.target) ? fs.readFileSync(entry.target) : Buffer.alloc(0));
        if (current?.files?.[entry.key] && managed.sha(original) !== current.files[entry.key].originalSha256) throw new Error('core backup content changed');
        manifest.files[entry.key] = { target: entry.target, backup, originalSha256: managed.sha(original), patchedSha256: managed.sha(entry.after) };
        if (!fs.existsSync(backupPath)) files.push({ target: backupPath, after: original, mode: publicationMode(backupPath) });
    }
    const after = Buffer.from(JSON.stringify(manifest, null, '\t') + '\n');
    files.push({ target: manifestPath, after, mode: publicationMode(manifestPath) });
    return { directory, manifestPath, files, entries };
}

function isManagedProcessRunning(options, root) {
    const probe = options.isProcessRunning || (() => isTargetProcessRunning(options.installDir));
    if (probe() !== false) return true;
    if ((options.platform || process.platform) === 'win32') {
        const generations = path.join(root, 'generations');
        const paths = new Set(fs.existsSync(generations) ? fs.readdirSync(generations)
            .filter(id => /^[a-f0-9]{64}$/.test(id)).map(id => path.join(generations, id, 'agy.exe').toLowerCase()) : []);
        return nativeWindowsSecurity().processes(['agy.exe']).some(entry => {
            if (!entry.path || !path.isAbsolute(entry.path)) throw Error('managed executable process identity is unknown');
            return paths.has(path.resolve(entry.path).toLowerCase());
        });
    }
    const queried = childProcess.spawnSync('/bin/ps', ['-ww', '-axo', 'pid=,comm='], { encoding: 'utf8', timeout: 30000 });
    if (queried.error || queried.status !== 0 || !queried.stdout.trim()) throw new Error('managed process state is unknown');
    const paths = new Set();
    const generations = path.join(root, 'generations');
    if (fs.existsSync(generations)) for (const id of fs.readdirSync(generations)) if (/^[a-f0-9]{64}$/.test(id)) paths.add(path.join(generations, id, 'agy'));
    for (const line of queried.stdout.trim().split('\n')) {
        const match = line.trim().match(/^\d+\s+(.+)$/);
        if (!match || match[1] === 'agy') throw new Error('managed executable process identity is unknown');
        if (paths.has(match[1])) return true;
    }
    return false;
}

function inspectManagedState(common, config, inspection) {
    try {
        return managed.inspectManaged(common);
    } catch (error) {
        // Reinstalling the same official IDE version strips embedded zhManagedConfig
        // while leaving the external active.json behind; treat only that orphaned
        // profile-unsupported pointer as inactive without trusting or reusing it.
        if (error?.code === 'profile-unsupported' && !inspection.patched && !inspection.partiallyPatched && !common.trustedConfig) {
            return { ...config, active: null, orphanedActive: true };
        }
        throw error;
    }
}

function resolvePinnedInstallPolicy(command, options, config, status) {
    const pinnedTarget = command === 'install' && !options.managedSource && options.usePinnedTarget !== false
        ? managed.pinnedTargetFor(config.binding) : null;
    const activeMatchesPinned = Boolean(
        status.active && pinnedTarget
        && status.active.manifest.originalSha512 === pinnedTarget.rawSha512
        && status.active.manifest.sourceSha256 === pinnedTarget.sourceSha256
    );
    return { pinnedTarget, activeMatchesPinned, needsPinnedSwitch: Boolean(pinnedTarget && !activeMatchesPinned) };
}

function runManagedInstallation(command, options, inspection) {
    const windows = (options.platform || process.platform) === 'win32';
    const appPath = path.resolve(inspection.installDir, windows ? '../..' : '../../..');
    const verifyApp = () => windows ? verifyWindowsApplication(inspection.installDir) : verifyMacApp(appPath);
    let selected, clone, transaction, download, config, stopped, common;
    const configOptions = managedOptions(options, inspection);
    try {
        const preparationPaths = [path.join(inspection.installDir, 'out/main.js'),
            path.join(inspection.installDir, 'extensions/agy/vscode/extension.js'),
            path.join(backupRoot(options), `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`, 'manifest.json'),
            path.join(managed.managedRoot(configOptions), 'active.json')];
        const preparationState = () => JSON.stringify(preparationPaths.map(target =>
            fs.existsSync(target) ? managed.sha(fs.readFileSync(target)) : null));
        const beforePreparation = command === 'recover-managed' ? null : preparationState();
        const assertPreparationUnchanged = () => {
            if (beforePreparation !== null && preparationState() !== beforePreparation) {
                throw Error('managed preparation inputs changed; retry against the current installed configuration');
            }
        };
        delete configOptions.admittedProfiles;
        delete configOptions.trustedConfig;
        if (command !== 'recover-managed') configOptions.trustedConfig = readInstalledManagedConfig(configOptions, inspection);
        config = managed.runtimeConfig(configOptions);
        stopped = () => isManagedProcessRunning(options, config.root);
        const enableDomFallback = options.enableDomFallback !== false;
        common = { ...configOptions, enableDomFallback, isProcessRunning: stopped, verifyRecoveredFileSet: verifyApp };
        // Recovery does not require a valid active pointer or the shared agy slot.
        if (command === 'recover-managed') {
            return managed.recoverTransaction({ ...common, allowedTargets: managedRecoveryTargets(options) });
        }
        const status = inspectManagedState(common, config, inspection);
        if (command === 'check') return { ...inspection, managed: status };
        if (stopped() !== false) throw new Error('IDE and related managed agy processes must be stopped');
        const { needsPinnedSwitch } = resolvePinnedInstallPolicy(command, options, config, status);
        const activeRuleSet = command === 'revert' ? null : loadRuleSet(options.packageDir || __dirname).rules;
        const admissionOptions = activeRuleSet ? { ...common, availableRuleModules: activeRuleSet } : common;
        const activeFrontend = status.active && activeRuleSet
            ? managed.activeFrontendFor(status.active.manifest.sourceSha256, admissionOptions) : null;
        const refreshToExact = command === 'install' && !needsPinnedSwitch && activeFrontend
            && activeFrontend.cacheSha256 !== status.active.manifest.cacheSha256;
        const refreshFallback = command === 'install' && !needsPinnedSwitch && enableDomFallback && status.active && !activeFrontend
            && (status.active.manifest.frontendMode === 'original'
                || (status.active.manifest.frontendMode === 'fallback_dom' && status.active.manifest.rulesSha256 !== currentDomFallbackSha256()));
        const refreshFrontend = Boolean(refreshToExact || refreshFallback);
        if (command === 'rollback-managed') selected = managed.verifyGeneration({ ...common, generationID: options.generationID });
        else if (command === 'install' && status.active && !refreshFrontend && !needsPinnedSwitch) selected = status.active;
        else if (command !== 'revert') {
            let imported;
            const sourcePath = refreshFrontend ? path.join(path.dirname(status.active.path), 'original.bin') : options.managedSource;
            if (command === 'update-managed' && !sourcePath) { download = managed.downloadSupportedOriginal(admissionOptions); imported = download; }
            else if (needsPinnedSwitch) { download = managed.admitPinnedTarget(admissionOptions); imported = download; }
            else { imported = managed.findOfficialSource({ ...admissionOptions, sourcePath }); download = imported; }
            const profile = imported.sourceProfile || config.profiles.find(p => p.id === imported.profileID);
            if (!profile) throw Error('managed source did not select a supported profile');
            const rules = (profile.frontendMode === 'original' || profile.frontendMode === 'fallback_dom') ? []
                : activeRuleSet[profile.rulesModule];
            if (!rules) throw Error('managed profile rule module is unavailable');
            selected = managed.prepareGeneration({ ...admissionOptions, ...imported, rules, compileHubSource,
                reuseRuntimeGenerationID: refreshFrontend ? status.active.generationID : undefined });
        } else selected = status.active;

        assertPreparationUnchanged();
        if (selected?.profile && !config.profiles.some(profile => profile.id === selected.profile.id)) {
            configOptions.admittedProfiles = [selected.profile];
            config = managed.runtimeConfig(configOptions);
            common = { ...common, ...configOptions };
        }
        const coreOptions = { ...options, managedRuntime: config };
        let candidates, files, plan, restoreEntries;
        if (command === 'revert') {
            const restoration = prepareRestore(coreOptions);
            if (!restoration.ok) return restoration;
            if (!restoration.changed) return { ...restoration, managed: selected?.manifest };
            restoreEntries = restoration.restoreEntries;
            files = Object.fromEntries(restoreEntries.filter(entry => entry.key !== '@active-language-pack')
                .map(({ key, content }) => [key, content]));
        } else {
            candidates = buildCandidates(coreOptions);
            if (!candidates.ok) return candidates;
            files = candidates.files;
            plan = coreBackupPlan(options, candidates);
            const same = [...Object.entries(files).map(([relative, bytes]) => [path.join(options.installDir, relative), bytes]), ...Object.entries(candidates.externalFiles)]
                .every(([target, bytes]) => fs.existsSync(target) && fs.readFileSync(target).equals(bytes));
            if (same) {
                const integrity = verifyCurrentPatch(coreOptions, candidates);
                if (!integrity.ok) return integrity;
                verifyApp();
                assertPreparationUnchanged();
                if (status.active?.generationID === selected?.generationID) return { ok: true, changed: false,
                    manifestPath: plan.manifestPath, managed: selected.manifest };
                transaction = managed.beginTransaction({ ...common, files: [], generationID: selected.generationID });
                assertPreparationUnchanged();
                managed.activateTransaction(transaction); managed.finishTransaction(transaction);
                return { ok: true, changed: true, manifestPath: plan.manifestPath, managed: selected.manifest };
            }
        }
        clone = windows ? cloneWindowsCandidate(inspection.installDir, files)
            : cloneSignedCandidate(appPath, files, options.signCandidateApp || resignMacApp);
        const coreTargets = new Set(Object.keys(files).map(relative => path.join(options.installDir, relative)));
        const extraTargets = clone.changes.filter(entry => !coreTargets.has(entry.target)).map(entry => entry.target);
        const journalFiles = [...clone.changes];
        if (command !== 'revert') {
            for (const [target, after] of Object.entries(candidates.externalFiles)) journalFiles.push({ target, after, mode: publicationMode(target) });
            journalFiles.push(...plan.files);
        } else {
            const external = restoreEntries.find(entry => entry.key === '@active-language-pack');
            if (external) journalFiles.push({ target: external.target, after: external.content, mode: publicationMode(external.target) });
        }
        const sourceUnchanged = clone.sourceUnchanged || (() => JSON.stringify(applicationInventory(appPath)) === JSON.stringify(clone.baseline)
            && JSON.stringify(applicationAttributes(appPath)) === JSON.stringify(clone.attributes));
        if (!sourceUnchanged()) throw new Error('application changed while preparing the candidate');
        assertPreparationUnchanged();
        const allowedTargets = journalFiles.filter(f => !f.target.startsWith(appPath + path.sep)).map(f => f.target);
        transaction = managed.beginTransaction({ ...common, files: journalFiles, metadata: clone.metadata,
            generationID: command === 'revert' ? null : selected?.generationID, allowedTargets });
        const beforeWrite = () => {
            assertPreparationUnchanged();
            if (stopped() !== false || !sourceUnchanged()) throw new Error('application or process changed before publication');
        };
        const verifyWrittenFiles = () => {
            managed.publishTransactionFiles(transaction, extraTargets);
            managed.publishTransactionMetadata(transaction);
            verifyApp();
        };
        const transactionOptions = { ...coreOptions, preparedCandidates: candidates, beforeWrite, verifyWrittenFiles,
            isProcessRunning: stopped, deferManagedRollback: true,
            beforeAtomicReplace: (target, content) => managed.assertTransactionWrite(transaction, target, content),
            replaceAtomic: (temporary, target) => managed.writeTransactionFile(transaction, target, fs.readFileSync(temporary)) };
        let result = command === 'revert' ? revertPatch(transactionOptions) : applyPatch(transactionOptions);
        // Active is committed after the core backup manifest and signature file set.
        if (result.ok) {
            if (!result.changed) { beforeWrite(); managed.publishTransactionFiles(transaction); managed.publishTransactionMetadata(transaction); verifyApp(); }
            managed.activateTransaction(transaction); managed.finishTransaction(transaction);
        }
        if (!result.ok) {
            try { managed.recoverTransaction({ ...common, allowedTargets }); result = { ...result, partial: false, rollbackDeferred: false }; }
            catch (error) { result = { ...result, partial: true, reason: result.reason + '；受管恢复保留现场：' + error.message }; }
        } else {
            result.managed = selected?.manifest;
            result.osMetadata = clone.osMetadata;
            if (command !== 'revert') ensureLocaleConfigured(inspection.installDir, options.localeDirs);
        }
        return result;
    } catch (error) {
        let partial = !!transaction;
        if (transaction) {
            try { managed.recoverTransaction({ ...common, allowedTargets: transaction.allowedTargets }); partial = false; }
            catch (recovery) { return { ok: false, partial: true, code: error.code, reason: error.message + '；恢复被拒绝：' + recovery.message }; }
        }
        return { ok: false, partial, code: error.code, reason: error.message };
    } finally {
        clone?.cleanup();
        // A verified local pin borrows the existing original and owns no temporary download.
        download?.cleanup?.();
    }
}

function runInstallation(command, options) {
    const inspection = inspectInstallation(options);
    if (!inspection.ok) return inspection;
    const platform = options.platform || process.platform;
    const appPath = path.resolve(inspection.installDir, '../../..');
    const isMacApp = appPath.endsWith('.app') && path.join(appPath, 'Contents', 'Resources', 'app') === inspection.installDir;
    if (platform === 'darwin' && !isMacApp) {
        if (command === 'check') return inspection;
        return { ok: false, reason: 'invalid macOS application bundle path' };
    }
    if (['darwin', 'win32'].includes(platform)) return runManagedInstallation(command, options, inspection);
    if (command === 'check') return inspection;
    return { ok: false, reason: 'managed agy is not supported on this platform' };
}

function main(argv = process.argv.slice(2)) {
    let args;
    try {
        args = parseArgs(argv);
    } catch (error) {
        console.error(`[错误] 参数错误：${error.message}`);
        return 1;
    }
    let installDir;
    try {
        installDir = normalizeInstallDir(args.installDir) || findInstallDir();
    } catch (error) {
        console.error(`[错误] 探测失败：${error.message}`);
        return 1;
    }
    if (!installDir) {
        console.error('[错误] 未找到 Antigravity IDE 安装目录，请使用 --install-dir 指定。');
        return 1;
    }

    console.log(`[探测] 成功自动识别到 Antigravity 安装目录: ${installDir}`);
    if (args.command === 'install') {
        console.log('====== 正在安装 Antigravity 中文汉化 ======');
    } else if (args.command === 'revert') {
        console.log('====== 正在恢复 Antigravity 官方英文 ======');
    } else if (args.command === 'check') {
        console.log('====== 正在检查 Antigravity 汉化状态 ======');
    }

    if (args.command !== 'check') {
        console.log('[进程] 正在检查 Antigravity 运行进程以解除文件锁...');
        if (args.stopRunning) {
            try {
                if (stopTargetProcesses(installDir)) {
                    console.log('[进程] 已成功结束运行中的 Antigravity IDE 进程。');
                } else {
                    console.log('[进程] 未检测到运行中的 Antigravity IDE 进程。');
                }
            } catch (error) {
                console.error(`[错误] 结束进程失败：${error.message}`);
                return 1;
            }
        }
    }

    const onProgress = ({ stage, message }) => {
        const prefix = STAGE_PREFIXES[stage] || '[进度]';
        console.log(`${prefix} ${message}`);
    };

    const options = {
        installDir,
        packageDir: __dirname,
        isProcessRunning: () => isTargetProcessRunning(installDir),
        onProgress,
        managedSource: args.managedSource,
        generationID: args.generationID,
    };
    let result;
    try {
        result = runInstallation(args.command, options);
    } catch (error) {
        result = { ok: false, reason: error.message, partial: true };
    }
    printResult(args.command, result);

    return result.ok ? 0 : result.partial ? 2 : 1;
}

if (require.main === module) process.exitCode = main();

module.exports = {
    ensureLocaleConfigured,
    defaultInstallCandidates,
    executablePath,
    findInstallDir,
    isTargetProcessRunning,
    macBundleExecutable,
    main,
    normalizeInstallDir,
    parseArgs,
    printResult,
    runInstallation,
    runManagedInstallation,
    applicationInventory,
    applicationAttributes,
    compareCandidateAttributes,
    cloneSignedCandidate,
    cloneWindowsCandidate,
    inspectManagedState,
    readInstalledManagedConfig,
    resolvePinnedInstallPolicy,
    coreBackupPlan,
    publicationMode,
    stopTargetProcesses,
};
