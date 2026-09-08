'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SAMPLE_DIR = process.env.ANTIGRAVITY_SAMPLE_DIR || process.env.ANTIGRAVITY_252_SAMPLE_DIR;
const REQUIRED_FILES = [
    'product.json',
    'out/main.js',
    'out/jetskiAgent/main.js',
    'out/vs/workbench/workbench.desktop.main.js',
    'out/nls.messages.json',
    'extensions/antigravity/dist/extension.js',
];

function digest(filepath) {
    return crypto.createHash('sha256').update(fs.readFileSync(filepath)).digest('hex');
}

function copyFile(sourceRoot, targetRoot, relative) {
    const target = path.join(targetRoot, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(sourceRoot, relative), target);
}

function copyTranslatedExtensionManifests(sourceRoot, targetRoot) {
    const wanted = new Set(fs.readdirSync(path.join(PROJECT_ROOT, 'translations', 'extensions'))
        .filter(name => name.endsWith('.i18n.json'))
        .map(name => name.slice(0, -'.i18n.json'.length)));
    const extensionsRoot = path.join(sourceRoot, 'extensions');
    if (!fs.existsSync(extensionsRoot)) return;
    for (const directory of fs.readdirSync(extensionsRoot, { withFileTypes: true })) {
        if (!directory.isDirectory()) continue;
        const manifestPath = path.join(extensionsRoot, directory.name, 'package.json');
        if (!fs.existsSync(manifestPath)) continue;
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (!wanted.has(`${manifest.publisher}.${manifest.name}`)) continue;
        copyFile(sourceRoot, targetRoot, path.join('extensions', directory.name, 'package.json'));
        const nlsRelative = path.join('extensions', directory.name, 'package.nls.json');
        if (fs.existsSync(path.join(sourceRoot, nlsRelative))) copyFile(sourceRoot, targetRoot, nlsRelative);
    }
}

function extractRuntimePackage(root) {
    const zipPath = path.join(root, 'runtime-package.zip');
    childProcess.execFileSync('powershell.exe', [
        '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
        '-File', path.join(PROJECT_ROOT, 'scripts', 'package_release.ps1'),
        '-OutputPath', zipPath,
    ], { stdio: 'pipe', windowsHide: true });
    const packageDir = path.join(root, 'extracted-package');
    childProcess.execFileSync('powershell.exe', [
        '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
        'Expand-Archive -LiteralPath $env:AG_ZIP -DestinationPath $env:AG_EXTRACTED -Force',
    ], {
        env: { ...process.env, AG_ZIP: zipPath, AG_EXTRACTED: packageDir },
        stdio: 'pipe',
        windowsHide: true,
    });
    return packageDir;
}

test('explicit 2.5.5 clean sample completes install, idempotency, syntax, and exact revert in a temporary copy', (t) => {
    if (!SAMPLE_DIR) {
        t.skip('set ANTIGRAVITY_SAMPLE_DIR to run; npm test has not performed clean-sample integration');
        return;
    }
    const sourceRoot = path.resolve(SAMPLE_DIR);
    if (!REQUIRED_FILES.every(relative => fs.existsSync(path.join(sourceRoot, relative)))) {
        t.skip('ANTIGRAVITY_SAMPLE_DIR is missing required 2.5.5 files; clean-sample integration was not run');
        return;
    }
    const sourceMain = fs.readFileSync(path.join(sourceRoot, 'out/main.js'), 'utf8');
    if (sourceMain.startsWith('/* zh-hans-patched')) {
        t.skip('ANTIGRAVITY_SAMPLE_DIR is already patched; clean-sample integration was not run');
        return;
    }

    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag252-live-sample-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const installDir = path.join(root, 'resources', 'app');
    let packageDir = PROJECT_ROOT;
    let runtimeCore = require('../patch_core');
    if (process.platform === 'win32') {
        packageDir = extractRuntimePackage(root);
        runtimeCore = require(path.join(packageDir, 'patch_core.js'));
    }
    const { applyPatch, buildCandidates, revertPatch } = runtimeCore;
    for (const relative of REQUIRED_FILES) copyFile(sourceRoot, installDir, relative);
    copyTranslatedExtensionManifests(sourceRoot, installDir);

    if (process.platform === 'win32') {
        const independentCwd = path.join(root, 'independent-cwd');
        fs.mkdirSync(independentCwd, { recursive: true });
        const probeScript = [
            'const { buildCandidates } = require(process.env.AG_RUNTIME_CORE);',
            'const result = buildCandidates({',
            'installDir: process.env.AG_INSTALL_DIR,',
            'packageDir: process.env.AG_PACKAGE_DIR,',
            'backupRoot: process.env.AG_BACKUP_ROOT,',
            'languagePacksPath: process.env.AG_LANGUAGE_PACKS,',
            'isProcessRunning: () => false,',
            '});',
            'if (!result.ok) { console.error(result.reason); process.exit(1); }',
            'console.log(JSON.stringify({ ok: result.ok, modules: Object.keys(result.ruleResults) }));',
        ].join('');
        const probe = childProcess.execFileSync(process.execPath, ['-e', probeScript], {
            cwd: independentCwd,
            env: {
                ...process.env,
                AG_RUNTIME_CORE: path.join(packageDir, 'patch_core.js'),
                AG_INSTALL_DIR: installDir,
                AG_PACKAGE_DIR: packageDir,
                AG_BACKUP_ROOT: path.join(root, 'backups'),
                AG_LANGUAGE_PACKS: path.join(root, 'no-languagepacks.json'),
            },
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
        });
        assert.deepEqual(JSON.parse(probe), {
            ok: true,
            modules: ['out_main', 'jetski_main', 'workbench', 'antigravity_extension'],
        });
    }

    const options = {
        installDir,
        packageDir,
        backupRoot: path.join(root, 'backups'),
        languagePacksPath: path.join(root, 'no-languagepacks.json'),
        isProcessRunning: () => false,
    };
    const candidates = buildCandidates(options);
    assert.equal(candidates.ok, true, candidates.reason);
    assert.deepEqual(
        Object.fromEntries(Object.entries(candidates.ruleResults).map(([name, result]) => [name, result.missing.length])),
        { out_main: 0, jetski_main: 0, workbench: 0, antigravity_extension: 0 },
    );
    const tracked = Object.keys(candidates.files);
    const originalHashes = Object.fromEntries(tracked.map(relative => [relative, digest(path.join(installDir, relative))]));

    const first = applyPatch(options);
    assert.equal(first.ok, true, first.reason);
    assert.equal(first.changed, true);
    for (const relative of REQUIRED_FILES.filter(name => name.endsWith('.js'))) {
        childProcess.execFileSync(process.execPath, ['--check', path.join(installDir, relative)], { stdio: 'pipe' });
    }
    const second = applyPatch(options);
    assert.equal(second.ok, true, second.reason);
    assert.equal(second.changed, false);

    const reverted = revertPatch(options);
    assert.equal(reverted.ok, true, reverted.reason);
    assert.equal(reverted.changed, true);
    for (const [relative, hash] of Object.entries(originalHashes)) {
        assert.equal(digest(path.join(installDir, relative)), hash, relative);
    }
});
