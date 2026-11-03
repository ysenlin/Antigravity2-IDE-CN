'use strict';

const cp = require('child_process');
const fs = require('fs');
const path = require('path');

function verifyMacApp(appPath, run = cp.execFileSync) {
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
}

function resignMacApp(appPath, run = cp.execFileSync) {
    run('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', appPath]);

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
    run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', appPath]);
    verifyMacApp(appPath, run);
}

if (require.main === module) {
    const target = process.argv[2] || '/Applications/Antigravity IDE.app';
    if (process.platform !== 'darwin') throw new Error('requires macOS codesign');
    resignMacApp(target);
}

module.exports = { resignMacApp, verifyMacApp };
