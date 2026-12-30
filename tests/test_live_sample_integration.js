'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SAMPLE_DIR = process.env.ANTIGRAVITY_SAMPLE_DIR || process.env.ANTIGRAVITY_252_SAMPLE_DIR;
const REQUIRED_FILES = [
    'product.json',
    'out/main.js',
    'out/jetskiAgent/main.js',
    'out/vs/workbench/workbench.desktop.main.js',
    'out/nls.messages.json',
    'extensions/agy/dist/extension.js',
    'extensions/agy/vscode/extension.js',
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

test('explicit 2.10.0 clean sample completes install, idempotency, syntax, and exact revert in a temporary copy', (t) => {
    if (!SAMPLE_DIR) {
        t.skip('set ANTIGRAVITY_SAMPLE_DIR to run; npm test has not performed clean-sample integration');
        return;
    }
    const sourceRoot = path.resolve(SAMPLE_DIR);
    for (const relative of REQUIRED_FILES) {
        assert.ok(fs.statSync(path.join(sourceRoot, relative)).isFile(), `sample file missing: ${relative}`);
        assert.doesNotMatch(fs.readFileSync(path.join(sourceRoot, relative), 'utf8'), /zh-hans-patched/, `sample is contaminated: ${relative}`);
    }
    const product = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'product.json'), 'utf8'));
    assert.equal(product.ideVersion, '2.10.0', 'sample version');
    assert.equal(product.commit, 'e712547946e22d9e25f4b8d2c262da5f6862ac8b', 'sample commit');

    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag252-live-sample-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const installDir = path.join(root, 'resources', 'app');
    const packageDir = PROJECT_ROOT;
    const { applyPatch, buildCandidates, revertPatch, PATCH_MARKER } = require('../patch_core');
    for (const relative of REQUIRED_FILES) copyFile(sourceRoot, installDir, relative);
    copyTranslatedExtensionManifests(sourceRoot, installDir);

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
        modules: ['out_main', 'jetski_main', 'workbench', 'antigravity_extension', 'agy_vscode_extension'],
    });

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
        { out_main: 0, jetski_main: 0, workbench: 0, antigravity_extension: 0, agy_vscode_extension: 0 },
    );
    const nlsRaw = JSON.parse(fs.readFileSync(path.join(installDir, 'out/nls.messages.json'), 'utf8'));
    const nlsPatched = JSON.parse(candidates.files['out/nls.messages.json']);
    assert.equal(nlsPatched.length, nlsRaw.length);
    const settingsMessage = 'Open {0} User Settings';
    assert.ok(nlsRaw.includes(settingsMessage));
    for (const [i, message] of nlsRaw.entries()) {
        if (message === settingsMessage) assert.equal(nlsPatched[i], '打开 {0} 用户设置');
    }
    const agyManifest = 'extensions/agy/package.json';
    const originalManifest = JSON.parse(fs.readFileSync(path.join(installDir, agyManifest), 'utf8'));
    const translatedManifest = JSON.parse(candidates.files[agyManifest]);
    const originalCommands = originalManifest.contributes.commands;
    const translatedCommands = translatedManifest.contributes.commands;
    assert.deepEqual(translatedCommands.map(({ title, category, ...command }) => command),
        originalCommands.map(({ title, category, ...command }) => command));
    assert.equal(translatedCommands.find(({ command }) => command === 'antigravity.inlineDiff.acceptAll').title, '接受当前文件中的更改');
    assert.equal(translatedCommands.find(({ command }) => command === 'antigravity.signOut').title, '退出登录');

    const candidateProduct = JSON.parse(candidates.files['product.json']);
    const { checksums: originalChecksums, ...originalProduct } = product;
    const { checksums: candidateChecksums, ...unchangedProduct } = candidateProduct;
    assert.deepEqual(unchangedProduct, originalProduct);
    assert.deepEqual(Object.keys(candidateChecksums), Object.keys(originalChecksums));
    for (const [key, checksum] of Object.entries(candidateChecksums)) {
        const bytes = candidates.files[`out/${key}`];
        assert.equal(checksum, bytes ? crypto.createHash('sha256').update(bytes).digest('base64').replace(/=+$/, '') : originalChecksums[key], key);
    }
    const tracked = Object.keys(candidates.files);
    const originalHashes = Object.fromEntries(tracked.map(relative => [relative, digest(path.join(installDir, relative))]));

    const first = applyPatch(options);
    assert.equal(first.ok, true, first.reason);
    assert.equal(first.changed, true);
    const installedMain = fs.readFileSync(path.join(installDir, 'out/main.js'), 'utf8');
    const indexed = require('../rules_loader').loadRuleSet(packageDir).rules;
    assert.equal(installedMain.includes('const zhHubRuntime = ('), false,
        'offline native candidates do not embed an unmanaged Hub runtime');
    const compile = require('../hub_loader').compileHubSource;
    const hubModule = Object.keys(indexed).find(name => name.startsWith('agy_hub_web'));
    assert.ok(hubModule, 'expected an active agy_hub_web rule module');
    const [source, target] = indexed[hubModule][0];
    const sourceHash = crypto.createHash('sha256').update(source).digest('hex');
    assert.equal(compile(Buffer.from(source), [[source, target]], sourceHash).toString(), target);
    assert.throws(() => compile(Buffer.from(source + ' drift'), [[source, target]], sourceHash), /source identity/);
    assert.throws(() => compile(Buffer.from(source), [[source, target]], sourceHash, [2]), /rules count/);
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
