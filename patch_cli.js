'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
    applyPatch,
    inspectInstallation,
    revertPatch,
} = require('./patch_core');
const { resignMacApp } = require('./scripts/resign_macos_app');
const {
    inspectBinaryTitlePrompt,
    patchBinaryTitlePrompt,
    revertBinaryTitlePrompt
} = require('./title_prompt_patch');

function ensureLocaleConfigured() {
    const candidateDirs = [
        path.join(os.homedir(), '.antigravity-ide'),
        process.platform === 'darwin'
            ? path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity IDE')
            : (process.env.APPDATA ? path.join(process.env.APPDATA, 'Antigravity IDE') : null)
    ].filter(Boolean);

    for (const dir of candidateDirs) {
        try {
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const argvPath = path.join(dir, 'argv.json');
            let content = {};
            if (fs.existsSync(argvPath)) {
                try {
                    const raw = fs.readFileSync(argvPath, 'utf8');
                    const stripped = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
                    content = JSON.parse(stripped);
                } catch {}
            }
            if (content.locale !== 'zh-cn') {
                content.locale = 'zh-cn';
                fs.writeFileSync(argvPath, JSON.stringify(content, null, '\t') + '\n', 'utf8');
                console.log(`[语言配置] 已在 ${argvPath} 中配置 "locale": "zh-cn"`);
            }
        } catch {}
    }
}

function parseArgs(argv) {
    let command = 'install';
    let modeSeen = false;
    let installDir = null;
    let stopRunning = false;
    for (let index = 0; index < argv.length; index++) {
        const argument = argv[index];
        if (argument === '--check' || argument === '--revert') {
            if (modeSeen) throw new Error('Only one of --check and --revert may be used');
            command = argument.slice(2);
            modeSeen = true;
        } else if (argument === '--install-dir') {
            if (!argv[index + 1] || argv[index + 1].startsWith('--')) {
                throw new Error('--install-dir requires a path');
            }
            installDir = path.resolve(argv[++index]);
        } else if (argument === '--stop-running') {
            stopRunning = true;
        } else {
            throw new Error(`Unknown argument: ${argument}`);
        }
    }
    return { command, installDir, stopRunning };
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
    const script = [
        '& {',
        '$expectedPath = $env:AG_PATCH_EXPECTED_PATH;',
        '$excludedPid = [int]$env:AG_PATCH_EXCLUDED_PID;',
        'try {',
        '$processes = @(Get-CimInstance Win32_Process -Filter "Name = \'Antigravity IDE.exe\'" -ErrorAction Stop |',
        'Where-Object { $_.ProcessId -ne [int]$excludedPid });',
        'if ($processes.Count -eq 0) { Write-Output "NONE"; return };',
        'if ($processes | Where-Object { -not $_.ExecutablePath }) { Write-Output "UNKNOWN"; return };',
        '$match = $processes | Where-Object {',
        '[string]::Equals($_.ExecutablePath, $expectedPath, [System.StringComparison]::OrdinalIgnoreCase) };',
        'if ($match) { Write-Output "RUNNING" } else { Write-Output "NONE" }',
        '} catch { Write-Output "UNKNOWN" }',
        '}',
    ].join('\n');
    try {
        const output = execFileSync('powershell.exe', [
            '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script,
        ], {
            encoding: 'utf8',
            env: { ...process.env, AG_PATCH_EXPECTED_PATH: expected, AG_PATCH_EXCLUDED_PID: String(process.pid) },
            windowsHide: true,
        }).trim();
        if (output === 'RUNNING') return true;
        if (output === 'NONE') return false;
        throw new Error(`indeterminate process state: ${output || 'empty result'}`);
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
    const script = [
        '& {',
        '$expectedPath = $env:AG_PATCH_EXPECTED_PATH;',
        '$excludedPid = [int]$env:AG_PATCH_EXCLUDED_PID;',
        'function Get-TargetProcesses {',
        '$all = @(Get-CimInstance Win32_Process -Filter "Name = \'Antigravity IDE.exe\'" -ErrorAction Stop |',
        'Where-Object { $_.ProcessId -ne $excludedPid });',
        'if ($all | Where-Object { -not $_.ExecutablePath }) { throw "indeterminate process path" };',
        '@($all | Where-Object { [string]::Equals($_.ExecutablePath, $expectedPath, [System.StringComparison]::OrdinalIgnoreCase) })',
        '}',
        'try {',
        '$targets = @(Get-TargetProcesses);',
        'if ($targets.Count -eq 0) { Write-Output "NONE"; return };',
        'foreach ($target in $targets) {',
        'try { $process = [System.Diagnostics.Process]::GetProcessById([int]$target.ProcessId);',
        'if ($process.MainWindowHandle -ne 0) { $null = $process.CloseMainWindow() } } catch {}',
        '}',
        'Start-Sleep -Milliseconds 1500;',
        '$targets = @(Get-TargetProcesses);',
        'if ($targets.Count -gt 0) { $targets | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } };',
        'Start-Sleep -Milliseconds 500;',
        'if (@(Get-TargetProcesses).Count -gt 0) { Write-Output "RUNNING" } else { Write-Output "STOPPED" }',
        '} catch { Write-Output "UNKNOWN" }',
        '}',
    ].join('\n');
    try {
        const output = execFileSync('powershell.exe', [
            '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script,
        ], {
            encoding: 'utf8',
            env: { ...process.env, AG_PATCH_EXPECTED_PATH: expected, AG_PATCH_EXCLUDED_PID: String(process.pid) },
            windowsHide: true,
        }).trim();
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
        return;
    }
    if (command === 'check') {
        console.log(`\n[校验] 目标版本校验通过：Antigravity IDE ${result.ideVersion} (${result.commit.slice(0, 10)})`);
        console.log(result.patched ? '[状态] 当前已应用中文补丁。' : '[状态] 当前未应用中文补丁。');
    } else if (!result.changed) {
        console.log(command === 'revert' ? '\n[√] 无需恢复，当前未应用中文补丁。' : '\n[√] 中文补丁已是当前最新版本。');
        if (result.manifestPath) console.log(`[说明] 备份清单：${result.manifestPath}`);
    } else {
        console.log(command === 'revert' ? '\n[√] Antigravity IDE 官方英文恢复完成！' : '\n[√] Antigravity IDE 汉化部署完成！');
        if (result.manifestPath) console.log(`[说明] 备份清单：${result.manifestPath}`);
        console.log('[提示] 请重新启动 Antigravity IDE。');
    }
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
    };
    let result;
    try {
        result = args.command === 'check'
            ? inspectInstallation(options)
            : args.command === 'revert'
                ? revertPatch(options)
                : applyPatch(options);
    } catch (error) {
        result = { ok: false, reason: error.message, partial: true };
    }
    printResult(args.command, result);

    if (result.ok && args.command === 'install') {
        ensureLocaleConfigured();
        if (process.platform === 'darwin') {
            const appIndex = installDir.indexOf('.app');
            if (appIndex !== -1) {
                const appPath = installDir.slice(0, appIndex + 4);
                resignMacApp(appPath);
            }
        }
        // 自动探测并补丁 agy 会话标题 Prompt
        const candidateAgyPaths = [
            path.join(os.homedir(), '.gemini', 'bin', process.platform === 'win32' ? 'agy.exe' : 'agy'),
            path.join(os.homedir(), '.local', 'bin', 'agy'),
        ];
        for (const agyP of candidateAgyPaths) {
            if (fs.existsSync(agyP)) {
                const pRes = patchBinaryTitlePrompt(agyP);
                if (pRes.ok) {
                    console.log(`[会话标题] 成功对 ${agyP} 应用中文会话命名提示词补丁！`);
                    if (process.platform === 'darwin') {
                        childProcess.spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', agyP]);
                    }
                }
            }
        }
    } else if (result.ok && args.command === 'revert') {
        const candidateAgyPaths = [
            path.join(os.homedir(), '.gemini', 'bin', process.platform === 'win32' ? 'agy.exe' : 'agy'),
            path.join(os.homedir(), '.local', 'bin', 'agy'),
        ];
        for (const agyP of candidateAgyPaths) {
            if (fs.existsSync(agyP)) {
                revertBinaryTitlePrompt(agyP);
                if (process.platform === 'darwin') {
                    childProcess.spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', agyP]);
                }
            }
        }
    }

    return result.ok ? 0 : result.partial ? 2 : 1;
}

if (require.main === module) process.exitCode = main();

module.exports = {
    defaultInstallCandidates,
    executablePath,
    findInstallDir,
    isTargetProcessRunning,
    macBundleExecutable,
    main,
    normalizeInstallDir,
    parseArgs,
    stopTargetProcesses,
};
