'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { applyPatch, buildCandidates, revertPatch } = require('../patch_core');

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
    for (const relative of REQUIRED_FILES) copyFile(sourceRoot, installDir, relative);
    copyTranslatedExtensionManifests(sourceRoot, installDir);

    const options = {
        installDir,
        packageDir: PROJECT_ROOT,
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
