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

test('explicit 2.6.0 clean sample completes install, idempotency, syntax, and exact revert in a temporary copy', (t) => {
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
    assert.equal(product.ideVersion, '2.6.0', 'sample version');
    assert.equal(product.commit, '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd', 'sample commit');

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
    const tracked = Object.keys(candidates.files);
    const originalHashes = Object.fromEntries(tracked.map(relative => [relative, digest(path.join(installDir, relative))]));

    const first = applyPatch(options);
    assert.equal(first.ok, true, first.reason);
    assert.equal(first.changed, true);
    const installedMain = fs.readFileSync(path.join(installDir, 'out/main.js'), 'utf8');
    const indexed = require('../rules_loader').loadRuleSet(packageDir).rules;
    const identity = require('../patch_core').HUB_IDENTITY;
    const config = { ...identity, rules: indexed.agy_hub_web };
    if (indexed.agy_hub_web_macos150) config.platforms = { darwin: {
        expectedSourceSha256: identity.macos150SourceSha256,
        rules: indexed.agy_hub_web_macos150,
    } };
    const embeddedConfig = JSON.stringify(config);
    const bootstrapPrefix = PATCH_MARKER + '\n'
        + 'import { createRequire as zhHubCreateRequire } from "node:module";\n'
        + 'const zhHubRequire = zhHubCreateRequire(import.meta.url);\n'
        + 'const zhHubRuntime = (';
    const bootstrapEnd = `)(${embeddedConfig}, zhHubRequire);\n`;
    assert.equal(installedMain.startsWith(bootstrapPrefix), true, 'installed bootstrap creates its own ESM require');
    assert.equal(installedMain.split(bootstrapEnd).length, 2, 'installed bootstrap binds the exact version pins and ordered rules once');
    const embeddedFactory = installedMain.slice(bootstrapPrefix.length, installedMain.indexOf(bootstrapEnd, bootstrapPrefix.length));
    assert.equal(embeddedFactory, require('../hub_loader').createHubLoader.toString(),
        'installed bootstrap embeds the complete loader and its single exact compiler');
    const factory = vm.runInNewContext('(' + embeddedFactory + ')', { process, Buffer, URL, setTimeout, clearTimeout });
    const [source, target] = indexed.agy_hub_web[0];
    const sourceHash = crypto.createHash('sha256').update(source).digest('hex');
    const compiler = factory({ rules: [[source, target]], expectedSourceSha256: sourceHash, report: false }, require);
    assert.equal(compiler.compile(Buffer.from(source)).toString(), target,
        'the installed compiler consumes an exact rule without a module closure');
    assert.throws(() => compiler.compile(Buffer.from(source + ' drift')), /source identity/,
        'embedded compilation rejects an unpinned source');
    const wrongCount = factory({ rules: [[source, target]], expectedSourceSha256: sourceHash, expectedCounts: [2], report: false }, require);
    assert.throws(() => wrongCount.compile(Buffer.from(source)), /rules count/,
        'embedded compilation preserves exact rule consumption checks');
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
