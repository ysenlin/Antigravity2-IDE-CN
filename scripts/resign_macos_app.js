'use strict';

const cp = require('child_process');
const fs = require('fs');
const path = require('path');

function run(cmd, args) {
    try {
        const res = cp.spawnSync(cmd, args, { encoding: 'utf8' });
        return { ok: res.status === 0, stdout: res.stdout, stderr: res.stderr, status: res.status };
    } catch (e) {
        return { ok: false, error: e.message };
    }
}

function resignMacApp(appPath) {
    if (process.platform !== 'darwin') {
        return { ok: true, skipped: true, reason: 'not macOS' };
    }

    if (!fs.existsSync(appPath)) {
        return { ok: false, reason: `App not found: ${appPath}` };
    }

    console.log(`[macOS 签名] 开始对 ${appPath} 执行深度净化与重签名...`);

    // 1. 递归清除所有扩展属性（包括 com.apple.quarantine 和 com.apple.provenance）
    run('/usr/bin/xattr', ['-cr', appPath]);
    console.log('[macOS 签名] 隔离标记与扩展属性已递归清除。');

    const frameworksDir = path.join(appPath, 'Contents', 'Frameworks');
    if (fs.existsSync(frameworksDir)) {
        const entries = fs.readdirSync(frameworksDir);

        // 2. 自内而外：先签 frameworks 内部的 dylib 和 helpers
        for (const entry of entries) {
            const entryPath = path.join(frameworksDir, entry);
            if (entry.endsWith('.framework')) {
                const libsDir = path.join(entryPath, 'Versions', 'Current', 'Libraries');
                if (fs.existsSync(libsDir)) {
                    for (const lib of fs.readdirSync(libsDir)) {
                        if (lib.endsWith('.dylib')) {
                            run('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', path.join(libsDir, lib)]);
                        }
                    }
                }
                const helpersDir = path.join(entryPath, 'Versions', 'Current', 'Helpers');
                if (fs.existsSync(helpersDir)) {
                    for (const h of fs.readdirSync(helpersDir)) {
                        run('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', path.join(helpersDir, h)]);
                    }
                }
                // 签 framework 本身
                run('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', entryPath]);
            } else if (entry.endsWith('.app')) {
                // 签 Helper.app
                run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', entryPath]);
            }
        }
    }

    // 3. 签主可执行文件
    const macOSDir = path.join(appPath, 'Contents', 'MacOS');
    if (fs.existsSync(macOSDir)) {
        for (const exe of fs.readdirSync(macOSDir)) {
            run('/usr/bin/codesign', ['--force', '--sign', '-', '--timestamp=none', path.join(macOSDir, exe)]);
        }
    }

    // 4. 签整包
    const outerRes = run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', appPath]);
    if (!outerRes.ok) {
        console.error('[macOS 签名] 外层重签名失败:', outerRes.stderr);
        return { ok: false, reason: outerRes.stderr };
    }
    console.log('[macOS 签名] 本地 ad-hoc 签名已成功封印。');

    // 5. 校验签名完整性
    const verifyRes = run('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath]);
    console.log(`[macOS 签名] 严格验签状态: ${verifyRes.ok ? '通过 (Valid)' : '未通过'}`);

    // 6. 刷新 LaunchServices 缓存
    const lsregister = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';
    if (fs.existsSync(lsregister)) {
        run(lsregister, ['-f', appPath]);
    }

    return { ok: true, verified: verifyRes.ok };
}

if (require.main === module) {
    const target = process.argv[2] || '/Applications/Antigravity IDE.app';
    const result = resignMacApp(target);
    process.exit(result.ok ? 0 : 1);
}

module.exports = { resignMacApp };
