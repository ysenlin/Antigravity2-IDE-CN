'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync, spawnSync } = require('node:child_process');

const {
    PATCH_MARKER,
    applyPatch,
    buildCandidates,
    inspectInstallation,
    revertPatch,
    verifyCurrentPatch,
} = require('../patch_core');
const { loadRuleSet, validateRuleDocument } = require('../rules_loader');
const { ensureLocaleConfigured } = require('../patch_cli');

test('locale setup creates missing settings exclusively and preserves existing settings without a parser', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-locale-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, 'argv.json');
    ensureLocaleConfigured(dir, [dir]);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).locale, 'zh-cn');
    const existing = '{"url":"https://example.invalid","locale":"en"}';
    fs.writeFileSync(file, existing);
    ensureLocaleConfigured(dir, [dir]);
    assert.equal(fs.readFileSync(file, 'utf8'), existing);
});

test('IDE JSONC editor changes only the top-level locale and refuses invalid or ambiguous settings', {
    skip: !process.env.ANTIGRAVITY_JSONC_INSTALL_DIR && 'set ANTIGRAVITY_JSONC_INSTALL_DIR to the original IDE resources/app',
}, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-locale-jsonc-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, 'argv.json');
    const original = '\uFEFF{\r\n // keep\r\n "url":"https://example.invalid/a/*b*/", "nested":{"locale":"en"}, "locale":"fr",\r\n}';
    for (const [before, expected] of [
        [original, original.replace('"fr"', '"zh-cn"')],
        ['{broken', '{broken'],
        ['[]', '[]'],
        ['{"locale":"fr", "locale":"en"}', '{"locale":"fr", "locale":"en"}'],
    ]) {
        fs.writeFileSync(file, before);
        ensureLocaleConfigured(process.env.ANTIGRAVITY_JSONC_INSTALL_DIR, [dir]);
        assert.equal(fs.readFileSync(file, 'utf8'), expected);
    }
    fs.writeFileSync(file, '{ /* preserve */ "other": 9007199254740993 }');
    ensureLocaleConfigured(process.env.ANTIGRAVITY_JSONC_INSTALL_DIR, [dir]);
    const added = fs.readFileSync(file, 'utf8');
    assert.match(added, /\/\* preserve \*\//);
    assert.match(added, /9007199254740993/);
    assert.match(added, /"locale"\s*:\s*"zh-cn"/);
});

const TARGET_IDE_VERSION = '2.10.0';
const TARGET_COMMIT = 'e712547946e22d9e25f4b8d2c262da5f6862ac8b';
const SETTINGS_MODULE = 'vs/workbench/contrib/antigravityStatusBarSettings/browser/antigravitySettingsPage.contribution';
const RULE_MODULES = ['out_main', 'jetski_main', 'workbench', 'antigravity_extension', 'agy_vscode_extension'];

test('explicit invalid clean samples fail instead of skipping in Node and Python entry points', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sample-validation-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const relatives = ['product.json', 'out/main.js', 'out/jetskiAgent/main.js',
        'out/vs/workbench/workbench.desktop.main.js', 'out/nls.messages.json',
        'extensions/agy/dist/extension.js', 'extensions/agy/vscode/extension.js'];
    for (const mode of ['unset', 'missing', 'missing-file', 'wrong-version', 'wrong-commit', 'current-marker', 'foreign-marker']) {
        const sample = path.join(root, mode);
        if (!['unset', 'missing'].includes(mode)) {
            for (const relative of relatives) {
                const filepath = path.join(sample, relative);
                fs.mkdirSync(path.dirname(filepath), { recursive: true });
                fs.writeFileSync(filepath, relative === 'product.json'
                    ? JSON.stringify({ ideVersion: mode === 'wrong-version' ? '2.5.5' : TARGET_IDE_VERSION, commit: mode === 'wrong-commit' ? 'wrong' : TARGET_COMMIT })
                    : relative.endsWith('.json') ? '[]' : 'void 0;');
            }
            if (mode === 'missing-file') fs.unlinkSync(path.join(sample, 'out/nls.messages.json'));
            if (mode.endsWith('-marker')) fs.appendFileSync(path.join(sample, 'extensions/agy/vscode/extension.js'), `\n${mode === 'current-marker' ? PATCH_MARKER : '/* zh-hans-patched-v0.0.0 */'}`);
        }
        const env = {
            ...process.env,
            ANTIGRAVITY_SAMPLE_DIR: mode === 'unset' ? '' : sample,
            ANTIGRAVITY_252_SAMPLE_DIR: '',
            ANTIGRAVITY_SAMPLE_BACKUP_DIR: root,
            PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1',
        };
        delete env.NODE_TEST_CONTEXT;
        const node = spawnSync(process.execPath, ['--test',
            path.join(__dirname, 'test_live_sample_integration.js'),
            path.join(__dirname, 'test_runtime_flow_contracts.js')], { env, encoding: 'utf8' });
        const pythonBin = (process.env.PYTHON && fs.existsSync(process.env.PYTHON)) ? process.env.PYTHON : (process.platform === 'win32' ? 'python' :
            (spawnSync('python3', ['--version']).status === 0 ? 'python3' : 'python'));
        const python = spawnSync(pythonBin, [path.join(__dirname, 'test_patch_regressions.py'),
            'PatchRegressionTests.test_mcp_server_error_expression_preserves_runtime_payload'], { env, encoding: 'utf8' });
        t.diagnostic(`sample gate ${mode}: Node exit=${node.status}, Python exit=${python.status}`);
        for (const [runtime, result] of [['Node', node], ['Python', python]]) {
            assert.ifError(result.error);
            const output = result.stdout + result.stderr;
            if (mode === 'unset') {
                assert.equal(result.status, 0, `${runtime} ${mode}: ${output}`);
                assert.match(output, /skip/i, `${runtime} must disclose missing configuration`);
            } else {
                assert.equal(result.status, 1, `${runtime} ${mode}: ${output}`);
                assert.doesNotMatch(output, /# SKIP|skipped=1/, `${runtime} invalid explicit sample cannot skip`);
            }
        }
    }
});

function digest(value) {
    return crypto.createHash('sha256').update(value).digest('hex');
}

function productChecksum(value) {
    return crypto.createHash('sha256').update(value).digest('base64').replace(/=+$/, '');
}

function writeJson(filepath, value) {
    fs.mkdirSync(path.dirname(filepath), { recursive: true });
    fs.writeFileSync(filepath, JSON.stringify(value, null, 2));
}

function writeRuleSet(packageDir, rules, options = {}) {
    const rulesRoot = path.join(packageDir, 'translations', 'rules');
    fs.rmSync(rulesRoot, { recursive: true, force: true });
    const index = {};
    for (const module of RULE_MODULES) {
        const moduleShards = options.shards?.[module] || [rules[module] || []];
        const paths = options.paths?.[module] || moduleShards.map((_, shardIndex) => (
            `${module}/${String(shardIndex + 1).padStart(2, '0')}-fixture.json`
        ));
        if (paths.length !== moduleShards.length) {
            throw new Error(`${module}: fixture shard path count does not match shard data`);
        }
        index[module] = paths.map(relative => relative.replaceAll('\\', '/'));
        for (const [shardIndex, relative] of paths.entries()) {
            writeJson(path.join(rulesRoot, relative), moduleShards[shardIndex]);
        }
    }
    writeJson(path.join(rulesRoot, 'index.json'), index);
    return index;
}

function createFixture(t, options = {}) {
    const root = fs.mkdtempSync(path.join(options.tmpdir || os.tmpdir(), 'ag-patch-core-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));

    const installDir = path.join(root, 'Antigravity IDE', 'resources', 'app');
    const packageDir = path.join(root, 'patch-package');
    const backupRoot = path.join(root, 'backups');
    const appDataDir = path.join(root, 'AppData', 'Roaming');
    const activeTranslation = path.join(root, 'language-pack', 'main.i18n.json');
    const files = {
        out_main: 'out/main.js',
        jetski_main: 'out/jetskiAgent/main.js',
        workbench: 'out/vs/workbench/workbench.desktop.main.js',
        antigravity_extension: 'extensions/agy/dist/extension.js',
        agy_vscode_extension: 'extensions/agy/vscode/extension.js',
    };
    const original = {
        'out/main.js': 'const label = "Alpha settings";\n',
        'out/jetskiAgent/main.js': 'const label = "Beta quick settings";\n',
        'out/vs/workbench/workbench.desktop.main.js': 'const label = "Gamma workbench";\n',
        'extensions/agy/dist/extension.js': 'const label = "Delta extension";\n',
        'extensions/agy/vscode/extension.js': 'const label = "Epsilon vscode extension";\n',
        'out/nls.messages.json': JSON.stringify([
            'Open {0} User Settings',
            'Provide Feedback',
            'Secondary Activity Bar Position',
            'Move Secondary Side Bar Left',
            'Hide Secondary Side Bar',
            'Editor Settings',
            'Keep me',
        ]),
        'extensions/agy/package.json': JSON.stringify({
            name: 'google-antigravity', publisher: 'google',
            contributes: { commands: [{ title: 'Original command' }] },
        }),
    };
    for (const [relative, content] of Object.entries(original)) {
        const target = path.join(installDir, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
    }

    const checksumKeys = {
        'jetskiAgent/main.js': 'old-jetski',
        'vs/workbench/workbench.desktop.main.js': 'old-workbench',
        'untouched/file.js': 'keep-this',
    };
    const product = {
        ideVersion: options.ideVersion || TARGET_IDE_VERSION,
        commit: options.commit || TARGET_COMMIT,
        customSetting: { preserved: true },
    };
    if (!options.withoutChecksums) product.checksums = checksumKeys;
    writeJson(path.join(installDir, 'product.json'), product);

    writeRuleSet(packageDir, {
        out_main: [['"Alpha settings"', '"设置"']],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });
    writeJson(path.join(packageDir, 'translations', 'main.i18n.json'), {
        contents: { workbench: { openAntigravitySettings: '打开 {0} 用户设置' } },
    });
    writeJson(path.join(packageDir, 'translations', 'extensions', 'google.google-antigravity.i18n.json'), {
        contents: { bundle: { 'Original command': '命令标题' } },
    });
    writeJson(activeTranslation, {
        contents: { existing: { key: '保留' }, [SETTINGS_MODULE]: { existingKey: '保留设置' } },
    });
    writeJson(path.join(appDataDir, 'Antigravity IDE', 'languagepacks.json'), {
        'zh-cn': { hash: 'fixture-language-pack', translations: { vscode: activeTranslation } },
    });
    const languageCache = path.join(
        appDataDir,
        'Antigravity IDE',
        'clp',
        'fixture-language-pack.zh-cn',
        TARGET_COMMIT,
    );
    fs.mkdirSync(languageCache, { recursive: true });
    fs.writeFileSync(path.join(languageCache, 'nls.messages.json'), 'stale cache');

    return {
        activeTranslation,
        appDataDir,
        backupRoot,
        files,
        installDir,
        languageCache,
        original,
        packageDir,
        options: {
            installDir,
            packageDir,
            backupRoot,
            languagePacksPath: path.join(appDataDir, 'Antigravity IDE', 'languagepacks.json'),
            isProcessRunning: () => false,
        },
    };
}

test('managed publication uses frozen candidates and runs the activation hook after durable manifest publication', t => {
    const f = createFixture(t);
    const candidates = buildCandidates(f.options);
    assert.equal(candidates.ok, true);
    fs.rmSync(path.join(f.packageDir, 'translations', 'rules'), { recursive: true, force: true });
    let called = 0;
    const result = applyPatch({ ...f.options, preparedCandidates: candidates, managedRuntime: {},
        afterManifestWrite({ manifest }) {
            called++;
            const manifestFile = path.join(f.backupRoot, `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`, 'manifest.json');
            assert.deepEqual(JSON.parse(fs.readFileSync(manifestFile, 'utf8')), manifest);
            for (const record of Object.values(manifest.files)) assert.equal(digest(fs.readFileSync(record.target)), record.patchedSha256);
        } });
    assert.equal(result.ok, true, result.reason);
    assert.equal(called, 1);
});

test('managed rollback prechecks every before/after identity and preserves third-party changes without partial restoration', t => {
    const f = createFixture(t);
    const candidates = buildCandidates(f.options);
    const target = path.join(f.installDir, 'out/jetskiAgent/main.js');
    const result = applyPatch({ ...f.options, preparedCandidates: candidates, managedRuntime: {},
        verifyWrittenFiles() { fs.writeFileSync(target, 'third-party change'); throw Error('verification failure'); } });
    assert.equal(result.ok, false);
    assert.equal(result.partial, true);
    assert.match(result.reason, /rollback was refused/);
    assert.equal(fs.readFileSync(target, 'utf8'), 'third-party change');
    assert.deepEqual(fs.readFileSync(path.join(f.installDir, 'out/main.js')), candidates.files['out/main.js']);
});

test('managed post-manifest failure restores app bytes and the previous manifest state', t => {
    const f = createFixture(t);
    const candidates = buildCandidates(f.options);
    const result = applyPatch({ ...f.options, preparedCandidates: candidates, managedRuntime: {},
        afterManifestWrite() { throw Error('activation refused'); } });
    assert.equal(result.ok, false);
    assert.equal(result.partial, false);
    for (const [relative, bytes] of Object.entries(f.original)) assert.equal(fs.readFileSync(path.join(f.installDir, relative), 'utf8'), bytes);
    assert.equal(fs.existsSync(path.join(f.backupRoot, `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`, 'manifest.json')), false);
});

test('journal-owned apply and revert leave the complete write set untouched until full recovery preflight', async t => {
    const managed = require('../managed_agy');
    for (const command of ['apply', 'revert']) await t.test(command, t => {
        const f = createFixture(t, { tmpdir: fs.realpathSync(os.tmpdir()) });
        if (command === 'revert') assert.equal(applyPatch(f.options).ok, true);
        const candidates = buildCandidates(f.options);
        assert.equal(candidates.ok, true);
        const manifestFile = path.join(f.backupRoot, `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`, 'manifest.json');
        const manifestBefore = fs.existsSync(manifestFile) ? fs.readFileSync(manifestFile) : null;
        let records;
        if (command === 'apply') {
            records = Object.entries(candidates.files).map(([relative, after]) => ({ target: path.join(f.installDir, relative), after }));
            records.push(...Object.entries(candidates.externalFiles).map(([target, after]) => ({ target, after })));
            const originals = records.map(record => ({ target: path.join(path.dirname(manifestFile),
                record.target.startsWith(f.installDir + path.sep) ? 'files/' + path.relative(f.installDir, record.target) : 'external/active-language-pack.json'),
                after: fs.readFileSync(record.target), mode: process.platform === 'win32' ? 0o666 : 0o644 }));
            records.push(...originals);
        } else {
            const manifest = JSON.parse(manifestBefore);
            records = Object.values(manifest.files).map(record => ({ target: record.target,
                after: fs.readFileSync(path.join(path.dirname(manifestFile), record.backup)) }));
        }
        records.push({ target: manifestFile, after: manifestBefore });
        const extra = path.join(path.dirname(f.backupRoot), 'signature-extra');
        fs.writeFileSync(extra, 'signature-before');
        records.push({ target: extra, after: Buffer.from('signature-after') });
        const options = { ...f.options, root: path.join(path.dirname(f.backupRoot), 'managed'),
            allowedTargets: records.map(record => record.target),
            binding: { ideVersion: TARGET_IDE_VERSION, commit: TARGET_COMMIT,
                platform: process.platform === 'win32' ? 'win32' : 'darwin', arch: process.platform === 'win32' ? 'x64' : 'arm64' } };
        const transaction = managed.beginTransaction({ ...options, files: records });
        const failed = (command === 'apply' ? applyPatch : revertPatch)({ ...f.options, managedRuntime: {},
            preparedCandidates: candidates, deferManagedRollback: true,
            replaceAtomic: process.platform === 'win32' ? (temporary, target) => managed.writeTransactionFile(transaction, target, fs.readFileSync(temporary)) : undefined,
            verifyWrittenFiles() {
                managed.publishTransactionFiles(transaction, [extra]);
                fs.writeFileSync(extra, 'foreign-signature');
                throw Error('injected final verification failure');
            } });
        assert.equal(failed.ok, false);
        assert.equal(failed.partial, true);
        assert.equal(failed.rollbackDeferred, true);
        const snapshot = () => records.map(record => fs.existsSync(record.target) ? fs.readFileSync(record.target) : null);
        const afterFailure = snapshot();
        for (const record of records.filter(record => record.target !== extra)) {
            const actual = fs.existsSync(record.target) ? fs.readFileSync(record.target) : null;
            assert.deepEqual(actual, record.after, 'core must retain every after-image for full journal preflight: ' + record.target);
        }
        assert.throws(() => managed.recoverTransaction(options), error => error.code === 'recovery-conflict');
        assert.deepEqual(snapshot(), afterFailure, 'unknown signature metadata blocks recovery before any core or manifest restoration');
        assert.equal(fs.readFileSync(extra, 'utf8'), 'foreign-signature');
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
        fs.writeFileSync(extra, 'signature-after');
        assert.equal(managed.recoverTransaction(options).state, 'restored');
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), false);
        assert.equal(fs.readFileSync(extra, 'utf8'), 'signature-before');
    });
});

test('journal-owned post-manifest failure retains the published manifest and app bytes', t => {
    const f = createFixture(t);
    const candidates = buildCandidates(f.options);
    let publishedManifest;
    const result = applyPatch({ ...f.options, preparedCandidates: candidates, managedRuntime: {}, deferManagedRollback: true,
        afterManifestWrite({ manifest }) { publishedManifest = manifest; throw Error('outer transaction must recover'); } });
    assert.equal(result.rollbackDeferred, true);
    assert.equal(result.partial, true);
    const manifestFile = path.join(f.backupRoot, `${TARGET_IDE_VERSION}-${TARGET_COMMIT}`, 'manifest.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(manifestFile)), publishedManifest);
    for (const [relative, bytes] of Object.entries(candidates.files)) assert.deepEqual(fs.readFileSync(path.join(f.installDir, relative)), bytes);
});

test('production core publication guards every journal target immediately before replacement', async t => {
    const managed = require('../managed_agy');
    const { coreBackupPlan } = require('../patch_cli');
    for (const scenario of ['apply-valid', 'backup-dangling', 'backup-regular', 'app-regular', 'app-during-temp',
        'manifest-regular', 'revert-regular', 'revert-dangling']) await t.test(scenario, t => {
        const f = createFixture(t, { tmpdir: fs.realpathSync(os.tmpdir()) });
        const revert = scenario.startsWith('revert-');
        if (revert) assert.equal(applyPatch(f.options).ok, true);
        const candidates = buildCandidates(f.options);
        const plan = coreBackupPlan(f.options, candidates);
        const records = revert ? Object.values(JSON.parse(fs.readFileSync(plan.manifestPath)).files).map(record => ({
            target: record.target, after: fs.readFileSync(path.join(path.dirname(plan.manifestPath), record.backup)),
        })) : [...Object.entries(candidates.files).map(([relative, after]) => ({ target: path.join(f.installDir, relative), after })),
            ...Object.entries(candidates.externalFiles).map(([target, after]) => ({ target, after })), ...plan.files];
        if (revert) records.push({ target: plan.manifestPath, after: fs.readFileSync(plan.manifestPath) });
        const options = { ...f.options, root: path.join(path.dirname(f.backupRoot), 'managed'),
            allowedTargets: records.map(record => record.target),
            binding: { ideVersion: TARGET_IDE_VERSION, commit: TARGET_COMMIT,
                platform: process.platform === 'win32' ? 'win32' : 'darwin', arch: process.platform === 'win32' ? 'x64' : 'arm64' } };
        const transaction = managed.beginTransaction({ ...options, files: records });
        const backup = plan.files.find(record => record.target !== plan.manifestPath)?.target;
        const target = scenario.startsWith('backup-') ? backup : scenario === 'manifest-regular' ? plan.manifestPath : path.join(f.installDir, 'out/main.js');
        const missing = path.join(path.dirname(f.backupRoot), 'foreign-future-target');
        let injected = false;
        const inject = () => {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            if (scenario.endsWith('-dangling')) {
                if (fs.existsSync(target)) fs.unlinkSync(target);
                fs.symlinkSync(missing, target, process.platform === 'win32' ? 'junction' : undefined);
            } else fs.writeFileSync(target, 'foreign file');
            injected = true;
        };
        const guarded = [];
        const fsAdapter = scenario === 'app-during-temp' ? { ...fs, writeFileSync(file, ...args) {
            const result = fs.writeFileSync(file, ...args);
            if (!injected && file.startsWith(target + '.ag-patch-')) inject();
            return result;
        } } : fs;
        const result = (revert ? revertPatch : applyPatch)({ ...f.options, fs: fsAdapter, managedRuntime: {},
            preparedCandidates: candidates, deferManagedRollback: true,
            beforeAtomicReplace(file, content) { guarded.push(file); managed.assertTransactionWrite(transaction, file, content); },
            replaceAtomic: process.platform === 'win32' ? (temporary, target) => managed.writeTransactionFile(transaction, target, fs.readFileSync(temporary)) : undefined,
            beforeWrite() { if (scenario.startsWith('backup-')) inject(); },
            onProgress(event) {
                if (!injected && (scenario === 'app-regular' && event.stage === 'write' && event.message.startsWith('正在安全写入') ||
                    revert && event.stage === 'restore' && event.file === 'out/main.js')) inject();
            },
            verifyWrittenFiles() { if (scenario === 'manifest-regular') inject(); },
        });
        if (scenario === 'apply-valid') {
            assert.equal(result.ok, true, result.reason);
            assert.ok(guarded.includes(plan.manifestPath));
            assert.ok(guarded.includes(backup));
            assert.ok(guarded.includes(path.join(f.installDir, 'out/main.js')));
            managed.activateTransaction(transaction); managed.finishTransaction(transaction);
            return;
        }
        assert.equal(injected, true);
        assert.equal(result.ok, false, result.reason);
        assert.equal(result.rollbackDeferred, true);
        assert.ok(guarded.includes(target), 'production core must use the journal guard at the affected target');
        const snapshot = () => records.map(record => {
            try { return fs.lstatSync(record.target).isSymbolicLink() ? { link: fs.readlinkSync(record.target) } : fs.readFileSync(record.target); }
            catch (error) { if (error.code === 'ENOENT') return null; throw error; }
        });
        const preserved = snapshot();
        if (scenario.endsWith('-dangling')) {
            assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
            assert.equal(fs.readlinkSync(target), missing);
            assert.equal(fs.existsSync(missing), false);
        } else assert.equal(fs.readFileSync(target, 'utf8'), 'foreign file');
        assert.equal(fs.readdirSync(path.dirname(target)).filter(file => file.startsWith(path.basename(target) + '.ag-patch-')).length, 0);
        assert.throws(() => managed.activateTransaction(transaction));
        assert.throws(() => managed.recoverTransaction(options));
        assert.deepEqual(snapshot(), preserved, 'failed full preflight must preserve unknowns and the complete file set');
        assert.equal(fs.existsSync(path.join(options.root, 'transaction.fence.json')), true);
    });
});

test('macOS atomic publication retains unrelated extended attributes and executable mode', t => {
    if (process.platform !== 'darwin') return t.skip('macOS extended attributes');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-atomic-xattr-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const file = path.join(root, 'script.js');
    fs.writeFileSync(file, 'original', { mode: 0o755 });
    execFileSync('/usr/bin/xattr', ['-w', 'com.antigravity.test-preserved', 'fixture metadata', file]);
    require('../patch_core').writeAtomic(fs, file, Buffer.from('candidate'));
    assert.equal(fs.readFileSync(file, 'utf8'), 'candidate');
    assert.equal(execFileSync('/usr/bin/xattr', ['-p', 'com.antigravity.test-preserved', file], { encoding: 'utf8' }).trim(), 'fixture metadata');
    assert.equal(fs.statSync(file).mode & 0o777, 0o755);
});

test('Windows atomic publication flushes a writable file handle without opening a directory', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-atomic-win-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const target = path.join(root, 'file.js');
    const opens = [];
    const adapter = { ...fs, openSync(file, flags) {
        assert.equal(file === root, false, 'Windows directory handles must not be opened for fsync');
        opens.push(flags); return fs.openSync(file, flags);
    } };
    const write = require('node:vm').runInNewContext('(' + require('../patch_core').writeAtomic.toString() + ')', {
        path, crypto, process: { platform: 'win32', pid: process.pid }, defaultFs: adapter,
        childProcess: { execFileSync() { throw Error('macOS copy must not run'); } },
    });
    write(adapter, target, Buffer.from('candidate'));
    assert.equal(fs.readFileSync(target, 'utf8'), 'candidate');
    assert.deepEqual(opens, ['r+']);
});

test('inspectInstallation rejects any version or commit outside the 2.10.0 target', (t) => {
    const previousCommit = '021820754b38bd33967f549fa46e3962c493e320';
    for (const [ideVersion, commit] of [
        ['2.9.0', previousCommit],
        ['2.9.0', TARGET_COMMIT],
        [TARGET_IDE_VERSION, previousCommit],
        ['2.8.0', '8dc5315afe097a21a6cb38dda76edc0835dfabfa'],
    ]) {
        const fixture = createFixture(t, { ideVersion, commit });
        const result = inspectInstallation(fixture.options);
        assert.equal(result.ok, false);
        assert.match(result.reason, /version|commit/i);
    }
});

test('CLI rejects unsupported platform writes while keeping read-only inspection', t => {
    const fixture = createFixture(t);
    const options = { ...fixture.options, platform: 'linux' };
    const { runInstallation } = require('../patch_cli');
    const files = [...Object.keys(fixture.original), 'product.json'].map(relative => path.join(fixture.installDir, relative));
    const before = files.map(file => fs.readFileSync(file));
    assert.equal(runInstallation('check', options).ok, true);
    for (const command of ['install', 'revert', 'update-managed', 'rollback-managed', 'recover-managed']) {
        const result = runInstallation(command, options);
        assert.equal(result.ok, false, command);
        assert.match(result.reason, /not supported on this platform/);
    }
    assert.equal(fs.existsSync(options.backupRoot), false);
    assert.deepEqual(files.map(file => fs.readFileSync(file)), before);
});

test('applyPatch refuses a running IDE before creating backups or writing files', (t) => {
    const fixture = createFixture(t);
    const before = fs.readFileSync(path.join(fixture.installDir, fixture.files.out_main), 'utf8');
    const result = applyPatch({ ...fixture.options, isProcessRunning: () => true });
    assert.equal(result.ok, false);
    assert.match(result.reason, /running/i);
    assert.equal(fs.existsSync(fixture.backupRoot), false);
    assert.equal(fs.readFileSync(path.join(fixture.installDir, fixture.files.out_main), 'utf8'), before);
});

test('buildCandidates patches all supported artifacts without touching the installation', (t) => {
    const fixture = createFixture(t);
    const candidates = buildCandidates(fixture.options);
    assert.equal(candidates.ok, true, candidates.reason);
    assert.match(candidates.files['out/main.js'].toString(), new RegExp(`^${PATCH_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    assert.match(candidates.files['out/main.js'].toString(), /"设置"/);
    assert.deepEqual(JSON.parse(candidates.files['out/nls.messages.json'].toString()), [
        '打开 {0} 用户设置',
        '提供反馈',
        '辅助活动栏位置',
        '将辅助侧栏移到左侧',
        '隐藏辅助侧栏',
        '编辑器设置',
        'Keep me',
    ]);
    assert.deepEqual(
        JSON.parse(candidates.files['extensions/agy/package.json'].toString()).contributes.commands,
        [{ title: '命令标题' }],
    );
    assert.equal(fs.readFileSync(path.join(fixture.installDir, 'out/main.js'), 'utf8'), fixture.original['out/main.js']);
});

test('buildCandidates translates notification settings in NLS and active language pack', (t) => {
    const fixture = createFixture(t);
    const chatDescription = 'Controls whether a chat session should present the user with an OS notification when a response is received while the window is not in focus. This includes a window badge as well as notification toast.';
    const taskDescription = 'Controls the minimum task runtime in milliseconds before showing an OS notification when the task finishes while the window is not in focus. Set to -1 to disable notifications. Set to 0 to always show notifications. This includes a window badge as well as notification toast.';
    const chatTranslation = '控制窗口未聚焦时，会话收到回复是否向用户显示操作系统通知。包括窗口徽标和通知横幅。';
    const taskTranslation = '控制窗口未聚焦时，任务完成后显示操作系统通知所需的最短任务运行时间（毫秒）。设为 -1 禁用通知；设为 0 始终显示通知。包括窗口徽标和通知横幅。';
    const nlsPath = path.join(fixture.installDir, 'out/nls.messages.json');
    const messages = JSON.parse(fs.readFileSync(nlsPath, 'utf8'));
    messages.push(chatDescription, taskDescription);
    fs.writeFileSync(nlsPath, JSON.stringify(messages));

    const candidates = buildCandidates(fixture.options);
    assert.equal(candidates.ok, true, candidates.reason);
    assert.deepEqual(
        JSON.parse(candidates.files['out/nls.messages.json'].toString('utf8')).slice(-2),
        [chatTranslation, taskTranslation],
    );
    assert.match(taskTranslation, /毫秒/);
    assert.match(taskTranslation, /-1 禁用通知/);
    assert.match(taskTranslation, /0 始终显示通知/);

    const activeLanguagePack = JSON.parse(candidates.externalFiles[fixture.activeTranslation].toString('utf8'));
    assert.deepEqual(activeLanguagePack.contents['vs/workbench/contrib/chat/browser/chat.contribution'], {
        'chat.notifyWindowOnResponseReceived': chatTranslation,
    });
    assert.deepEqual(activeLanguagePack.contents['vs/workbench/contrib/tasks/browser/task.contribution'], {
        'task.NotifyWindowOnTaskCompletion': taskTranslation,
    });
    assert.equal(Object.hasOwn(
        activeLanguagePack.contents['vs/workbench/contrib/chat/browser/chat.contribution'],
        'notifyWindowOnResponseReceived',
    ), false);
    assert.equal(Object.hasOwn(
        activeLanguagePack.contents['vs/workbench/contrib/tasks/browser/task.contribution'],
        'NotifyWindowOnTaskCompletion',
    ), false);
    assert.deepEqual(activeLanguagePack.contents.existing, { key: '保留' });
    assert.deepEqual(activeLanguagePack.contents[SETTINGS_MODULE], {
        existingKey: '保留设置',
        openAntigravitySettings: '打开 {0} 用户设置',
        antigravitySettingsError: '打开 Antigravity 设置失败：{0}',
        openAntigravitySettingsWithId: '使用设置 ID 打开 {0} 设置页面',
        showBrowserAllowlist: '显示浏览器允许列表',
        openIssueReporter: '打开问题报告工具',
    });
});

test('buildCandidates translates media and semantic search seams without altering dynamic details', (t) => {
    const fixture = createFixture(t);
    const actualRules = loadRuleSet(path.resolve(__dirname, '..')).rules;
    const seams = {
        out_main: {
            relative: 'out/main.js',
            expectedRules: [
                {
                    source: 'Lt&&h(M8e,{title:"Invalid Media",errorMessage:Lt,onDismiss:()=>pt(null)})',
                    target: 'Lt&&h(M8e,{title:"无效媒体",errorMessage:Lt,onDismiss:()=>pt(null)})',
                },
                {
                    source: 'return h(Tq,{status:t,error:n,query:o,prefixOverride:Gr(t)?"Semantic searching":"Semantic searched",numResults:e.numItemsScored})',
                    target: 'return h(Tq,{status:t,error:n,query:o,prefixOverride:Gr(t)?"语义搜索中":"已完成语义搜索",numResults:e.numItemsScored})',
                },
            ],
            dynamic: ['status:t', 'error:n', 'query:o', 'numResults:e.numItemsScored'],
        },
        jetski_main: {
            relative: 'out/jetskiAgent/main.js',
            expectedRules: [
                {
                    source: 'xt&&d(mmt,{title:"Invalid Media",errorMessage:xt,onDismiss:()=>Et(null)})',
                    target: 'xt&&d(mmt,{title:"无效媒体",errorMessage:xt,onDismiss:()=>Et(null)})',
                },
                {
                    source: 'return d(Mee,{status:t,error:r,query:s,prefixOverride:Cn(t)?"Semantic searching":"Semantic searched",numResults:e.numItemsScored})',
                    target: 'return d(Mee,{status:t,error:r,query:s,prefixOverride:Cn(t)?"语义搜索中":"已完成语义搜索",numResults:e.numItemsScored})',
                },
            ],
            dynamic: ['status:t', 'error:r', 'query:s', 'numResults:e.numItemsScored'],
        },
        workbench: {
            relative: 'out/vs/workbench/workbench.desktop.main.js',
            expectedRules: [
                {
                    source: 'We&&v(ZSn,{title:"Invalid Media",errorMessage:We,onDismiss:()=>$e(null)})',
                    target: 'We&&v(ZSn,{title:"无效媒体",errorMessage:We,onDismiss:()=>$e(null)})',
                },
                {
                    source: 'return v(pdt,{status:e,error:i,query:a,prefixOverride:To(e)?"Semantic searching":"Semantic searched",numResults:t.numItemsScored})',
                    target: 'return v(pdt,{status:e,error:i,query:a,prefixOverride:To(e)?"语义搜索中":"已完成语义搜索",numResults:t.numItemsScored})',
                },
            ],
            dynamic: ['status:e', 'error:i', 'query:a', 'numResults:t.numItemsScored'],
        },
    };
    for (const [module, seam] of Object.entries(seams)) {
        seam.rules = seam.expectedRules.map(({ source, target }) => {
            const rule = (actualRules[module] || []).find(([candidate]) => candidate === source);
            assert.ok(rule, `${module}: production rule missing for ${source}`);
            assert.equal(rule[1], target, `${module}: production rule target drifted`);
            return rule;
        });
    }
    writeRuleSet(fixture.packageDir, {
        ...Object.fromEntries(Object.entries(seams).map(([module, seam]) => [module, seam.rules])),
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });

    for (const seam of Object.values(seams)) {
        const [invalidMedia, semanticSearch] = seam.rules;
        const nearMiss = semanticSearch[0].replace('numItemsScored', 'otherCount');
        assert.notEqual(nearMiss, semanticSearch[0]);
        fs.writeFileSync(
            path.join(fixture.installDir, seam.relative),
            `${invalidMedia[0]}\n${semanticSearch[0]}\n${nearMiss}\n`,
        );
    }

    const candidates = buildCandidates(fixture.options);
    assert.equal(candidates.ok, true, candidates.reason);
    for (const [module, seam] of Object.entries(seams)) {
        const output = candidates.files[seam.relative].toString('utf8');
        const [invalidMedia, semanticSearch] = seam.rules;
        const nearMiss = semanticSearch[0].replace('numItemsScored', 'otherCount');
        assert.deepEqual(candidates.ruleResults[module], { matched: 2, total: 2, missing: [] }, module);
        assert.ok(output.includes(invalidMedia[1]), `${module}: media title should translate`);
        assert.ok(output.includes(semanticSearch[1]), `${module}: both semantic states should translate`);
        assert.ok(!output.includes(invalidMedia[0]), `${module}: matched media source should be absent`);
        assert.ok(!output.includes(semanticSearch[0]), `${module}: matched semantic source should be absent`);
        assert.ok(output.includes(nearMiss), `${module}: near miss must remain untouched`);
        for (const fragment of seam.dynamic) assert.ok(output.includes(fragment), `${module}: ${fragment}`);
        assert.doesNotThrow(() => new (require('node:vm').Script)(`function __candidate(){${output}}`), `${module}: candidate syntax`);
    }
});

test('buildCandidates fails closed when any exact translation rule is missing', (t) => {
    const fixture = createFixture(t);
    writeRuleSet(fixture.packageDir, {
        out_main: [['"missing source"', '"缺失源"']],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });
    const result = buildCandidates(fixture.options);
    assert.equal(result.ok, false);
    assert.match(result.reason, /fully match|out_main/i);
    assert.equal(fs.readFileSync(path.join(fixture.installDir, 'out/main.js'), 'utf8'), fixture.original['out/main.js']);
});

test('buildCandidates does not count a shared target as raw source coverage', (t) => {
    const fixture = createFixture(t);
    writeRuleSet(fixture.packageDir, {
        out_main: [
            ['"Alpha settings"', '"设置"'],
            ['"Missing settings"', '"设置"'],
        ],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });

    const result = buildCandidates(fixture.options);
    assert.equal(result.ok, false);
    assert.deepEqual(result.ruleResults.out_main, {
        matched: 1,
        total: 2,
        missing: ['"Missing settings"'],
    });
    assert.equal(fs.readFileSync(path.join(fixture.installDir, 'out/main.js'), 'utf8'), fixture.original['out/main.js']);
    assert.equal(fs.existsSync(fixture.backupRoot), false);
});

test('buildCandidates fails closed when the required extension manifest or translated source drifts', (t) => {
    const missingManifest = createFixture(t);
    fs.rmSync(path.join(missingManifest.installDir, 'extensions', 'agy', 'package.json'), { force: true });
    const absent = buildCandidates(missingManifest.options);
    assert.equal(absent.ok, false);
    assert.match(absent.reason, /required extension manifest/i);

    const missingSource = createFixture(t);
    writeJson(path.join(missingSource.packageDir, 'translations', 'extensions', 'google.google-antigravity.i18n.json'), {
        contents: { bundle: { 'Source no longer in manifest': '漂移文本' } },
    });
    const drifted = buildCandidates(missingSource.options);
    assert.equal(drifted.ok, false);
    assert.match(drifted.reason, /sources missing/i);
});

test('indexed rule loader preserves shard order and rejects invalid package layouts', (t) => {
    const fixture = createFixture(t);
    writeRuleSet(fixture.packageDir, {
        out_main: [
            ['"Alpha settings"', '"设置"'],
            ['"Alpha"', '"短目标"'],
        ],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    }, {
        shards: {
            out_main: [
                [['"Alpha settings"', '"设置"']],
                [['"Alpha"', '"短目标"']],
            ],
        },
        paths: {
            out_main: ['out_main/z-last-fixture.json', 'out_main/a-first-fixture.json'],
        },
    });
    const loaded = loadRuleSet(fixture.packageDir);
    assert.deepEqual(loaded.rules, {
        out_main: [
            ['"Alpha settings"', '"设置"'],
            ['"Alpha"', '"短目标"'],
        ],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });
    assert.deepEqual(validateRuleDocument(loaded.rules), []);
    assert.deepEqual(loaded.locations.out_main, [
        { file: 'translations/rules/out_main/z-last-fixture.json', ruleIndex: 1 },
        { file: 'translations/rules/out_main/a-first-fixture.json', ruleIndex: 1 },
    ]);
    assert.deepEqual(loaded.files.slice(0, 3), [
        'translations/rules/index.json',
        'translations/rules/out_main/z-last-fixture.json',
        'translations/rules/out_main/a-first-fixture.json',
    ]);

    const indexPath = path.join(fixture.packageDir, 'translations', 'rules', 'index.json');
    const rulesRoot = path.join(fixture.packageDir, 'translations', 'rules');
    const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    const outShard = path.join(rulesRoot, index.out_main[0]);
    const originalOutShard = fs.readFileSync(outShard, 'utf8');

    fs.writeFileSync(outShard, JSON.stringify([
        ['"Alpha settings"', '"设置"'],
        ['"Alpha settings"', '"重复"'],
    ]));
    assert.throws(() => loadRuleSet(fixture.packageDir), /duplicate|重复|source/i);
    fs.writeFileSync(outShard, originalOutShard);

    fs.rmSync(outShard);
    assert.throws(() => loadRuleSet(fixture.packageDir), /missing|缺少|shard|分片/i);
    fs.writeFileSync(outShard, originalOutShard);

    writeJson(path.join(fixture.packageDir, 'translations', 'patch_rules.json'), loaded.rules);
    assert.throws(() => loadRuleSet(fixture.packageDir), /aggregate|legacy|patch_rules|旧.*聚合/i);
    fs.rmSync(path.join(fixture.packageDir, 'translations', 'patch_rules.json'));

    writeJson(path.join(rulesRoot, 'out_main', '99-extra.json'), []);
    assert.throws(() => loadRuleSet(fixture.packageDir), /undeclared|extra|多余|未声明/i);
});

test('applyPatch rejects malformed indexed rule sets before writing or creating backups', (t) => {
    const cases = [
        {
            name: 'missing module',
            mutate(fixture, index) {
                delete index.workbench;
                writeJson(path.join(fixture.packageDir, 'translations', 'rules', 'index.json'), index);
            },
        },
        {
            name: 'empty shard',
            mutate(fixture, index) {
                const shardPath = path.join(fixture.packageDir, 'translations', 'rules', index.out_main[0]);
                writeJson(shardPath, []);
            },
        },
        {
            name: 'invalid pair',
            mutate(fixture, index) {
                const shardPath = path.join(fixture.packageDir, 'translations', 'rules', index.out_main[0]);
                writeJson(shardPath, [['"Alpha settings"']]);
            },
        },
        {
            name: 'empty source',
            mutate(fixture, index) {
                const shardPath = path.join(fixture.packageDir, 'translations', 'rules', index.out_main[0]);
                writeJson(shardPath, [['', '"空源"']]);
            },
        },
        {
            name: 'path traversal',
            mutate(fixture, index) {
                index.out_main = ['../outside.json'];
                writeJson(path.join(fixture.packageDir, 'translations', 'rules', 'index.json'), index);
            },
        },
        {
            name: 'case-insensitive duplicate shard path',
            mutate(fixture, index) {
                index.out_main = [index.out_main[0], 'out_main/01-Fixture.json'];
                writeJson(path.join(fixture.packageDir, 'translations', 'rules', 'index.json'), index);
            },
        },
    ];

    for (const { name, mutate } of cases) {
        const fixture = createFixture(t);
        const index = JSON.parse(fs.readFileSync(
            path.join(fixture.packageDir, 'translations', 'rules', 'index.json'),
            'utf8',
        ));
        const tracked = [
            ...Object.values(fixture.files),
            'out/nls.messages.json',
            'extensions/agy/package.json',
            'product.json',
        ];
        const before = Object.fromEntries(tracked.map(relative => [
            relative,
            fs.readFileSync(path.join(fixture.installDir, relative)),
        ]));
        mutate(fixture, index);

        const result = applyPatch(fixture.options);
        assert.equal(result.ok, false, name);
        assert.match(result.reason, /candidate generation|规则|rule|module|shard|source|path/i, name);
        assert.equal(fs.existsSync(fixture.backupRoot), false, `${name}: backup must not be created`);
        for (const relative of tracked) {
            assert.deepEqual(
                fs.readFileSync(path.join(fixture.installDir, relative)),
                before[relative],
                `${name}: ${relative} changed`,
            );
        }
    }
});

test('buildCandidates uses the longest source first without cascading replacements', (t) => {
    const fixture = createFixture(t);
    writeRuleSet(fixture.packageDir, {
        out_main: [
            ['"Alpha settings"', '"Alpha"'],
            ['"Alpha"', '"短目标"'],
        ],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });
    fs.writeFileSync(
        path.join(fixture.installDir, fixture.files.out_main),
        'const long = "Alpha settings"; const short = "Alpha";\n',
    );

    const result = buildCandidates(fixture.options);
    assert.equal(result.ok, true, result.reason);
    assert.deepEqual(result.ruleResults.out_main, { matched: 2, total: 2, missing: [] });
    const output = result.files[fixture.files.out_main].toString('utf8');
    assert.match(output, /const long = "Alpha";/);
    assert.match(output, /const short = "短目标";/);
    assert.doesNotMatch(output, /const long = "短目标";/);
});

test('buildCandidates counts nested sources from raw input while preserving longest-match replacement', (t) => {
    const fixture = createFixture(t);
    writeRuleSet(fixture.packageDir, {
        out_main: [
            ['Alpha settings', '长标签'],
            ['Alpha', '短标签'],
        ],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });
    fs.writeFileSync(path.join(fixture.installDir, fixture.files.out_main), 'const label = "Alpha settings";\n');

    const result = buildCandidates(fixture.options);
    assert.equal(result.ok, true, result.reason);
    assert.deepEqual(result.ruleResults.out_main, { matched: 2, total: 2, missing: [] });
    assert.equal(result.files[fixture.files.out_main].toString('utf8'), `${PATCH_MARKER}\nconst label = "长标签";\n`);
});

test('applyPatch creates a version-bound external backup manifest', (t) => {
    const fixture = createFixture(t);
    const result = applyPatch(fixture.options);
    assert.equal(result.ok, true);
    assert.equal(path.relative(fixture.installDir, result.manifestPath).startsWith('..'), true);
    const manifest = JSON.parse(fs.readFileSync(result.manifestPath, 'utf8'));
    assert.equal(manifest.ideVersion, TARGET_IDE_VERSION);
    assert.equal(manifest.commit, TARGET_COMMIT);
    assert.equal(manifest.patchVersion, '2.10.0.1');
    assert.equal(manifest.files['out/main.js'].originalSha256, digest(fixture.original['out/main.js']));
});

test('applyPatch rolls back every earlier write when a later replacement fails', (t) => {
    const fixture = createFixture(t);
    const realRename = fs.renameSync;
    let replacements = 0;
    const result = applyPatch({
        ...fixture.options,
        fs: {
            ...fs,
            renameSync(source, target) {
                if (String(source).includes('.ag-patch-') && ++replacements === 2) {
                    throw new Error('injected rename failure');
                }
                return realRename(source, target);
            },
        },
    });
    assert.equal(result.ok, false);
    for (const [relative, original] of Object.entries(fixture.original)) {
        assert.equal(fs.readFileSync(path.join(fixture.installDir, relative), 'utf8'), original, relative);
    }
});

test('applyPatch validates candidate syntax and marker uniqueness before any backup or install write', (t) => {
    const fixture = createFixture(t);
    let validated = 0;
    const invalid = applyPatch({
        ...fixture.options,
        validateJavaScript(content, relative) {
            validated++;
            if (relative === fixture.files.jetski_main) throw new Error('injected syntax failure');
            assert.equal(content.toString('utf8').split(PATCH_MARKER).length - 1, 1);
        },
    });
    assert.equal(invalid.ok, false);
    assert.match(invalid.reason, /candidate validation|syntax failure/i);
    assert.equal(validated, 2);
    assert.equal(fs.existsSync(fixture.backupRoot), false);
    for (const [relative, original] of Object.entries(fixture.original)) {
        assert.equal(fs.readFileSync(path.join(fixture.installDir, relative), 'utf8'), original, relative);
    }

    const duplicateMarker = createFixture(t);
    writeRuleSet(duplicateMarker.packageDir, {
        out_main: [['"Alpha settings"', `"设置 ${PATCH_MARKER}"`]],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });
    const refusedMarker = applyPatch(duplicateMarker.options);
    assert.equal(refusedMarker.ok, false);
    assert.match(refusedMarker.reason, /marker.*exactly once/i);
    assert.equal(fs.existsSync(duplicateMarker.backupRoot), false);
});

test('applyPatch is byte-idempotent on a second run', (t) => {
    const fixture = createFixture(t);
    assert.equal(applyPatch(fixture.options).ok, true);
    const tracked = [...Object.values(fixture.files), 'out/nls.messages.json', 'extensions/agy/package.json', 'product.json'];
    const afterFirst = Object.fromEntries(tracked.map(relative => [relative, fs.readFileSync(path.join(fixture.installDir, relative))]));
    const second = applyPatch(fixture.options);
    assert.equal(second.ok, true);
    assert.equal(second.changed, false);
    for (const relative of tracked) {
        assert.deepEqual(fs.readFileSync(path.join(fixture.installDir, relative)), afterFirst[relative], relative);
    }
});

test('applyPatch rejects foreign or partial markers and a patched state without its manifest', (t) => {
    const foreign = createFixture(t);
    fs.writeFileSync(path.join(foreign.installDir, foreign.files.out_main), '/* zh-hans-patched-v2.5.1.1 */\nconst x = 1;\n');
    const foreignResult = applyPatch(foreign.options);
    assert.equal(foreignResult.ok, false);
    assert.match(foreignResult.reason, /foreign|marker/i);

    const partial = createFixture(t);
    fs.writeFileSync(path.join(partial.installDir, partial.files.out_main), `${PATCH_MARKER}\n${partial.original['out/main.js']}`);
    const partialResult = applyPatch(partial.options);
    assert.equal(partialResult.ok, false);
    assert.match(partialResult.reason, /incomplete/i);

    const missingManifest = createFixture(t);
    const applied = applyPatch(missingManifest.options);
    assert.equal(applied.ok, true);
    fs.rmSync(applied.manifestPath);
    const idempotent = applyPatch(missingManifest.options);
    assert.equal(idempotent.ok, false);
    assert.match(idempotent.reason, /manifest/i);
});

test('applyPatch validates an existing manifest before reusing backups or returning idempotently', (t) => {
    for (const mutate of [
        manifest => { manifest.patchVersion = '2.10.0.0'; },
        manifest => { manifest.schemaVersion = 99; },
        manifest => { manifest.files['out/main.js'].target = path.join(os.tmpdir(), 'outside.js'); },
        manifest => { manifest.files['out/main.js'].patchedSha256 = 'wrong'; },
    ]) {
        const fixture = createFixture(t);
        const applied = applyPatch(fixture.options);
        assert.equal(applied.ok, true);
        const manifest = JSON.parse(fs.readFileSync(applied.manifestPath, 'utf8'));
        mutate(manifest);
        writeJson(applied.manifestPath, manifest);
        const refused = applyPatch(fixture.options);
        assert.equal(refused.ok, false);
        assert.match(refused.reason, /manifest/i);
    }
});

test('applyPatch refuses to reuse a stale backup after the restored installation changes', (t) => {
    const fixture = createFixture(t);
    assert.equal(applyPatch(fixture.options).ok, true);
    assert.equal(revertPatch(fixture.options).ok, true);
    const target = path.join(fixture.installDir, fixture.files.out_main);
    fs.appendFileSync(target, '// changed after the backup was created\n');
    const changed = fs.readFileSync(target, 'utf8');
    const refused = applyPatch(fixture.options);
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /backup|manifest/i);
    assert.equal(fs.readFileSync(target, 'utf8'), changed);
});

test('product checksum update preserves unrelated keys and all other product settings', (t) => {
    const fixture = createFixture(t);
    assert.equal(applyPatch(fixture.options).ok, true);
    const product = JSON.parse(fs.readFileSync(path.join(fixture.installDir, 'product.json'), 'utf8'));
    assert.deepEqual(product.customSetting, { preserved: true });
    assert.equal(product.checksums['untouched/file.js'], 'keep-this');
    assert.equal(product.checksums['main.js'], undefined);
    assert.equal(product.checksums['jetskiAgent/main.js'], productChecksum(fs.readFileSync(path.join(fixture.installDir, 'out/jetskiAgent/main.js'))));
    assert.equal(product.checksums['vs/workbench/workbench.desktop.main.js'], productChecksum(fs.readFileSync(path.join(fixture.installDir, 'out/vs/workbench/workbench.desktop.main.js'))));
});

test('product without checksums remains without checksums', (t) => {
    const fixture = createFixture(t, { withoutChecksums: true });
    assert.equal(applyPatch(fixture.options).ok, true);
    const product = JSON.parse(fs.readFileSync(path.join(fixture.installDir, 'product.json'), 'utf8'));
    assert.equal(Object.hasOwn(product, 'checksums'), false);
});

test('applyPatch overlays active language-pack contents and revert restores them', (t) => {
    const fixture = createFixture(t);
    const original = fs.readFileSync(fixture.activeTranslation, 'utf8');
    assert.equal(applyPatch(fixture.options).ok, true);
    const patched = JSON.parse(fs.readFileSync(fixture.activeTranslation, 'utf8'));
    assert.deepEqual(patched.contents.existing, { key: '保留' });
    assert.deepEqual(patched.contents[SETTINGS_MODULE], {
        existingKey: '保留设置',
        openAntigravitySettings: '打开 {0} 用户设置',
        antigravitySettingsError: '打开 Antigravity 设置失败：{0}',
        openAntigravitySettingsWithId: '使用设置 ID 打开 {0} 设置页面',
        showBrowserAllowlist: '显示浏览器允许列表',
        openIssueReporter: '打开问题报告工具',
    });
    assert.deepEqual(
        patched.contents['vs/workbench/browser/actions/helpActions'],
        { provideFeedback: '提供反馈', downloadDiagnostics: '下载诊断信息' },
    );
    assert.deepEqual(
        patched.contents['vs/workbench/browser/parts/editor/editorGroupAntigravityWelcome'],
        {
            'antigravityWelcome.openFolder': '打开文件夹',
            'show more recents': '显示所有最近使用的文件夹 {0}',
            'antigravityWelcome.cloneRepository': '克隆仓库',
            'antigravityWelcome.recentWorkspaces': '工作区列表',
            showAll: '显示更多...',
            'antigravityWelcome.googleExtensions': 'Google 扩展',
            'antigravityWelcome.googleDataCloud.cta': '下载',
        },
    );
    assert.equal(fs.existsSync(fixture.languageCache), false, '安装后必须清除旧语言包缓存');
    fs.mkdirSync(fixture.languageCache, { recursive: true });
    fs.writeFileSync(path.join(fixture.languageCache, 'nls.messages.json'), 'patched cache');
    assert.equal(revertPatch(fixture.options).ok, true);
    assert.equal(fs.readFileSync(fixture.activeTranslation, 'utf8'), original);
    assert.equal(fs.existsSync(fixture.languageCache), false, '恢复后必须清除补丁语言包缓存');
});

test('Windows keeps the active language-pack backup valid across a drive-letter case change only', {
    skip: (process.platform !== 'win32' || process.arch !== 'x64') && 'Windows x64 drive paths and managed journal contract',
}, async t => {
    const { runInstallation } = require('../patch_cli');
    for (const initiallyUpper of [true, false]) {
        await t.test(initiallyUpper ? 'uppercase to lowercase' : 'lowercase to uppercase', t => {
            const f = createFixture(t, { tmpdir: fs.realpathSync(os.tmpdir()) });
            const key = '@active-language-pack', canonical = f.activeTranslation;
            assert.match(canonical, /^[A-Za-z]:\\/);
            const upper = canonical[0].toUpperCase() + canonical.slice(1);
            const lower = canonical[0].toLowerCase() + canonical.slice(1);
            const [stored, current] = initiallyUpper ? [upper, lower] : [lower, upper];
            const configure = target => writeJson(f.options.languagePacksPath, { 'zh-cn': { translations: { vscode: target } } });
            const root = path.join(path.dirname(f.backupRoot), 'managed');
            const options = { ...f.options, root, localeDirs: [] };
            configure(stored);
            const original = fs.readFileSync(canonical);
            const installed = applyPatch(options);
            assert.equal(installed.ok, true, installed.reason);
            const manifestBytes = fs.readFileSync(installed.manifestPath), manifest = JSON.parse(manifestBytes);
            assert.equal(manifest.files[key].target, stored);
            configure(current);

            const candidates = buildCandidates(options);
            assert.equal(candidates.ok, true, candidates.reason);
            assert.deepEqual(Object.keys(candidates.externalFiles), [current]);
            const integrity = verifyCurrentPatch(options, candidates);
            assert.equal(integrity.ok, true, integrity.reason);
            const repeated = applyPatch(options);
            assert.equal(repeated.ok, true, repeated.reason);
            assert.equal(repeated.changed, false);
            assert.deepEqual(fs.readFileSync(installed.manifestPath), manifestBytes);
            const checked = runInstallation('check', options);
            assert.equal(checked.ok, true, checked.reason);
            assert.equal(checked.patched, true);

            if (initiallyUpper) {
                const patched = fs.readFileSync(canonical);
                const other = path.join(path.dirname(canonical), 'other.json');
                fs.writeFileSync(other, patched);
                const alias = path.join(path.dirname(f.backupRoot), 'pack-alias');
                fs.symlinkSync(path.dirname(canonical), alias, 'junction');
                for (const target of [other, path.dirname(canonical), path.join(alias, path.basename(canonical)),
                    current.replace('language-pack', 'Language-Pack'), (current[0].toLowerCase() === 'z' ? 'y' : 'z') + current.slice(1)]) {
                    manifest.files[key].target = target;
                    writeJson(installed.manifestPath, manifest);
                    const refused = verifyCurrentPatch(options, candidates);
                    assert.equal(refused.ok, false);
                    assert.match(refused.reason, /invalid backup manifest entry for @active-language-pack/);
                    const revert = runInstallation('revert', options);
                    assert.equal(revert.ok, false);
                    assert.match(revert.reason, /invalid restore target for @active-language-pack/);
                    assert.deepEqual(fs.readFileSync(canonical), patched);
                    assert.deepEqual(fs.readFileSync(other), patched);
                    assert.equal(fs.existsSync(root), false, 'an invalid manifest target must not enter the write journal');
                }
                fs.writeFileSync(installed.manifestPath, manifestBytes);
            }
            const restored = runInstallation('revert', options);
            assert.equal(restored.ok, true, restored.reason);
            assert.equal(restored.changed, true);
            assert.deepEqual(fs.readFileSync(canonical), original);
            assert.deepEqual(fs.readFileSync(installed.manifestPath), manifestBytes);
            for (const [relative, bytes] of Object.entries(f.original)) {
                assert.equal(fs.readFileSync(path.join(f.installDir, relative), 'utf8'), bytes, relative);
            }
        });
    }
});

test('revertPatch requires current marker and exact manifest hashes', (t) => {
    const fixture = createFixture(t);
    assert.equal(applyPatch(fixture.options).ok, true);
    const target = path.join(fixture.installDir, fixture.files.out_main);
    fs.appendFileSync(target, '// changed after patch\n');
    const refused = revertPatch(fixture.options);
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /hash|marker/i);
    assert.match(fs.readFileSync(target, 'utf8'), /changed after patch/);
});

test('revertPatch rejects manifest traversal and target tampering', async (t) => {
    await t.test('unknown manifest schema', () => {
        const fixture = createFixture(t);
        const applied = applyPatch(fixture.options);
        assert.equal(applied.ok, true);
        const manifest = JSON.parse(fs.readFileSync(applied.manifestPath, 'utf8'));
        manifest.schemaVersion = 99;
        writeJson(applied.manifestPath, manifest);
        const refused = revertPatch(fixture.options);
        assert.equal(refused.ok, false);
        assert.match(refused.reason, /manifest version/i);
    });
    await t.test('unexpected traversal key', () => {
        const fixture = createFixture(t);
        const applied = applyPatch(fixture.options);
        assert.equal(applied.ok, true);
        const manifest = JSON.parse(fs.readFileSync(applied.manifestPath, 'utf8'));
        manifest.files['../outside.txt'] = manifest.files['out/main.js'];
        writeJson(applied.manifestPath, manifest);
        const refused = revertPatch(fixture.options);
        assert.equal(refused.ok, false);
        assert.match(refused.reason, /file set|target/i);
    });
    await t.test('active language pack target mismatch', () => {
        const fixture = createFixture(t);
        const applied = applyPatch(fixture.options);
        assert.equal(applied.ok, true);
        const manifest = JSON.parse(fs.readFileSync(applied.manifestPath, 'utf8'));
        manifest.files['@active-language-pack'].target = path.join(path.dirname(fixture.activeTranslation), 'outside.json');
        writeJson(applied.manifestPath, manifest);
        const refused = revertPatch(fixture.options);
        assert.equal(refused.ok, false);
        assert.match(refused.reason, /target/i);
    });
    await t.test('redundant spelling of an installation target', () => {
        const fixture = createFixture(t);
        const applied = applyPatch(fixture.options);
        assert.equal(applied.ok, true, applied.reason);
        const manifest = JSON.parse(fs.readFileSync(applied.manifestPath, 'utf8'));
        const record = manifest.files['out/main.js'], target = record.target;
        record.target = path.dirname(target) + path.sep + '.' + path.sep + path.basename(target);
        assert.equal(path.resolve(record.target), target);
        writeJson(applied.manifestPath, manifest);
        const patched = fs.readFileSync(target);
        const options = { ...fixture.options, beforeWrite: () => assert.fail('must refuse the noncanonical target before writing') };
        assert.match(verifyCurrentPatch(options, buildCandidates(options)).reason, /invalid backup manifest entry for out\/main\.js/);
        assert.match(revertPatch(options).reason, /invalid restore target for out\/main\.js/);
        assert.deepEqual(fs.readFileSync(target), patched);
    });
});

test('CLI parses install, check, revert, and install directory without ambiguous modes', () => {
    const {
        defaultInstallCandidates,
        executablePath,
        findInstallDir,
        macBundleExecutable,
        normalizeInstallDir,
        parseArgs,
    } = require('../patch_cli');
    assert.deepEqual(parseArgs([]), { command: 'install', installDir: null, stopRunning: false });
    assert.deepEqual(parseArgs(['--check', '--install-dir', 'C:\\Antigravity']), {
        command: 'check',
        installDir: path.resolve('C:\\Antigravity'),
        stopRunning: false,
    });
    assert.deepEqual(parseArgs(['--revert']), { command: 'revert', installDir: null, stopRunning: false });
    assert.deepEqual(parseArgs(['--stop-running']), { command: 'install', installDir: null, stopRunning: true });
    assert.throws(() => parseArgs(['--check', '--revert']), /only one/i);
    assert.throws(() => parseArgs(['--install-dir']), /requires/i);
    assert.throws(() => parseArgs(['--unknown']), /unknown/i);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-install-discovery-'));
    const first = path.join(root, 'first', 'resources', 'app');
    const second = path.join(root, 'second', 'resources', 'app');
    fs.mkdirSync(first, { recursive: true });
    fs.mkdirSync(second, { recursive: true });
    fs.writeFileSync(path.join(first, 'product.json'), '{}');
    fs.writeFileSync(path.join(second, 'product.json'), '{}');
    try {
        assert.throws(() => findInstallDir([path.dirname(path.dirname(first)), path.dirname(path.dirname(second))]), /多个|--install-dir/);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }

    const macRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-mac-install-discovery-'));
    const macApp = path.join(macRoot, 'Antigravity IDE.app');
    const macInstall = path.join(macApp, 'Contents', 'Resources', 'app');
    try {
        fs.mkdirSync(macInstall, { recursive: true });
        fs.writeFileSync(path.join(macInstall, 'product.json'), '{}');
        assert.equal(normalizeInstallDir(macApp), fs.realpathSync(macInstall));
        const macLink = path.join(macRoot, 'Linked Antigravity.app');
        fs.symlinkSync(macApp, macLink, 'junction');
        assert.equal(normalizeInstallDir(macLink), fs.realpathSync(macInstall));
        assert.equal(macBundleExecutable('/Applications/Antigravity IDE.app', (executable, args, options) => {
            assert.equal(executable, '/usr/bin/plutil');
            assert.deepEqual(args, [
                '-extract', 'CFBundleExecutable', 'raw', '-o', '-',
                '/Applications/Antigravity IDE.app/Contents/Info.plist',
            ]);
            assert.equal(options.encoding, 'utf8');
            return 'Electron\n';
        }), 'Electron');
        assert.throws(() => macBundleExecutable('/Applications/Antigravity IDE.app', () => 'bad/name'), /invalid/i);
        assert.equal(executablePath('/Applications/Antigravity IDE.app/Contents/Resources/app', 'darwin', () => 'Electron'),
            '/Applications/Antigravity IDE.app/Contents/MacOS/Electron');
        assert.deepEqual(defaultInstallCandidates('darwin', '/Users/tester'), [
            '/Applications/Antigravity IDE.app',
            '/Applications/Antigravity.app',
            '/Users/tester/Applications/Antigravity IDE.app',
            '/Users/tester/Applications/Antigravity.app',
        ]);
    } finally {
        fs.rmSync(macRoot, { recursive: true, force: true });
    }
});

test('managed idempotence verifies every backup record even when candidate bytes already match', t => {
    const f = createFixture(t);
    const installed = applyPatch(f.options);
    assert.equal(installed.ok, true, installed.reason);
    const candidates = buildCandidates(f.options);
    assert.equal(verifyCurrentPatch(f.options, candidates).ok, true);
    const bytes = fs.readFileSync(installed.manifestPath), manifest = JSON.parse(bytes);
    const key = Object.keys(manifest.files).find(key => key !== 'out/main.js');
    manifest.files[key].patchedSha256 = '0'.repeat(64);
    fs.writeFileSync(installed.manifestPath, JSON.stringify(manifest));
    const before = fs.readFileSync(path.join(f.installDir, 'out/main.js'));
    const refused = verifyCurrentPatch(f.options, candidates);
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /hash/);
    assert.deepEqual(fs.readFileSync(path.join(f.installDir, 'out/main.js')), before);
    fs.writeFileSync(installed.manifestPath, bytes);
    assert.equal(verifyCurrentPatch(f.options, candidates).ok, true);
    fs.unlinkSync(installed.manifestPath);
    assert.equal(verifyCurrentPatch(f.options, candidates).ok, false);
});

test('native process detection checks exact installation paths and fails closed', () => {
    const { isTargetProcessRunning } = require('../patch_cli');
    if (process.platform !== 'win32') return;
    const expected = 'C:\\Antigravity\\Antigravity IDE.exe';
    assert.equal(isTargetProcessRunning('C:\\Antigravity\\resources\\app', (executable, args, options) => {
        assert.match(executable, /[\\/]cscript\.exe$/i);
        assert.ok(args.includes('<managed-process-query>'));
        assert.match(options.input, /^processes\n/);
        return JSON.stringify([{ pid: process.pid + 1, path: expected, created: '20261105120000.000000+480' }]);
    }), true);
    assert.equal(isTargetProcessRunning('C:\\Antigravity\\resources\\app', () => '[]'), false);
    assert.equal(isTargetProcessRunning('C:\\Antigravity\\resources\\app', () => JSON.stringify([
        { pid: process.pid, path: expected, created: '20261105120000.000000+480' },
        { pid: process.pid + 1, path: 'C:\\Other\\Antigravity IDE.exe', created: '20261105120000.000000+480' },
    ])), false);
    for (const output of ['UNKNOWN\r\n', '', 'unexpected', '{}', '[{"pid":1,"path":null}]']) {
        assert.throws(() => isTargetProcessRunning('C:\\Antigravity\\resources\\app', () => output), /process check failed/i);
    }
    for (const message of ['native process query failed', 'WMI unavailable']) {
        assert.throws(() => isTargetProcessRunning('C:\\Antigravity\\resources\\app', () => {
            const error = new Error(message);
            throw error;
        }), /process check failed/i);
    }
});

test('explicit process stop targets the selected installation and fails closed', () => {
    const { stopTargetProcesses } = require('../patch_cli');
    if (process.platform !== 'win32') return;
    assert.equal(stopTargetProcesses('C:\\Antigravity\\resources\\app', (executable, args, options) => {
        assert.equal(executable, '<managed-native-stop>');
        assert.equal(args[0], 'stop');
        assert.equal(args[1], 'C:\\Antigravity\\Antigravity IDE.exe');
        assert.equal(args[2], String(process.pid));
        assert.equal(options.windowsHide, true);
        return 'STOPPED\r\n';
    }), true);
    assert.equal(stopTargetProcesses('C:\\Antigravity\\resources\\app', () => 'NONE\r\n'), false);
    assert.throws(() => stopTargetProcesses('C:\\Antigravity\\resources\\app', () => 'UNKNOWN\r\n'), /process stop failed/i);
});

test('macOS process detection matches the exact app executable and fails closed on an invalid query', () => {
    const { isTargetProcessRunning, stopTargetProcesses } = require('../patch_cli');
    const installDir = '/Applications/Antigravity IDE.app/Contents/Resources/app';
    const resolveMacExecutable = () => 'Electron';
    const expected = '/Applications/Antigravity IDE.app/Contents/MacOS/Electron';
    assert.equal(isTargetProcessRunning(installDir, (executable, args) => {
        assert.equal(executable, '/bin/ps');
        assert.deepEqual(args, ['-axo', 'pid=,command=']);
        return `101 /usr/bin/login\n202 ${expected}\n`;
    }, 'darwin', resolveMacExecutable), true);
    assert.equal(isTargetProcessRunning(installDir, () => `101 /usr/bin/login\n${process.pid} ${expected} patch_cli.js\n`, 'darwin', resolveMacExecutable), false);
    assert.equal(isTargetProcessRunning(installDir, () => '101 /Applications/Other.app/Contents/MacOS/Electron\n', 'darwin', resolveMacExecutable), false);
    assert.throws(() => isTargetProcessRunning(installDir, () => 'malformed\n101 /usr/bin/login\n', 'darwin', resolveMacExecutable), /process check failed/i);
    assert.throws(() => isTargetProcessRunning(installDir, () => '', 'darwin', resolveMacExecutable), /process check failed/i);
    assert.throws(() => isTargetProcessRunning(installDir, () => { throw new Error('ps failed'); }, 'darwin', resolveMacExecutable), /process check failed/i);
    assert.throws(() => isTargetProcessRunning(installDir, () => '', 'linux'), /unsupported platform/i);

    let queries = 0;
    assert.equal(stopTargetProcesses(installDir, (executable, args) => {
        if (executable === '/bin/ps') {
            queries++;
            return queries === 1 ? `202 ${expected}\n` : '101 /usr/bin/login\n';
        }
        if (executable === '/bin/kill') assert.deepEqual(args, ['-TERM', '202']);
        else assert.equal(executable, '/bin/sleep');
        return '';
    }, 'darwin', resolveMacExecutable), true);
    assert.equal(queries, 3);
});

test('Windows batch wrappers select UTF-8 before launching the patch CLI', () => {
    const repoRoot = path.resolve(__dirname, '..');
    for (const filename of ['安装中文汉化.bat', '恢复官方英文.bat']) {
        const content = fs.readFileSync(path.join(repoRoot, filename), 'utf8');
        assert.match(content, /^@echo off\r?\nchcp 65001 >nul\r?\nsetlocal/);
    }
});

test('macOS command wrappers use the bundled Electron runtime and propagate failures', () => {
    const repoRoot = path.resolve(__dirname, '..');
    const attributes = fs.readFileSync(path.join(repoRoot, '.gitattributes'), 'utf8');
    assert.match(attributes, /^\*\.bat text eol=crlf$/m);
    assert.match(attributes, /^\*\.command text eol=lf$/m);
    for (const filename of ['安装中文汉化.command', '恢复官方英文.command']) {
        const content = fs.readFileSync(path.join(repoRoot, filename), 'utf8');
        assert.doesNotMatch(content, /\r/);
        assert.match(content, /^#!\/bin\/bash/);
        assert.match(content, /ELECTRON_RUN_AS_NODE=1/);
        assert.match(content, /patch_cli\.js/);
        assert.match(content, /--install-dir/);
        assert.match(content, /--stop-running/);
        assert.doesNotMatch(content, /\bcodesign\b|\bnode\s+"/, 'one signing operation inside the bundled CLI');
        assert.match(content, /if \[ "\$AG_EXIT" -ne 0 \]; then[\s\S]*?exit "\$AG_EXIT"[\s\S]*?open "\$AG_APP"/);
        assert.match(content, /plutil -extract CFBundleExecutable raw/);
        assert.match(content, /open "\$AG_APP"/);
    }
    assert.match(fs.readFileSync(path.join(repoRoot, '恢复官方英文.command'), 'utf8'), /--revert/);
});

test('macOS ad-hoc signing uses the system tool and propagates strict verification failure', t => {
    const app = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sign-'));
    t.after(() => fs.rmSync(app, { recursive: true, force: true }));
    const calls = [];
    const { resignMacApp } = require('../scripts/resign_macos_app');
    assert.throws(() => resignMacApp(app, (exe, args) => {
        calls.push([exe, args]);
        if (args[0] === '--verify') throw new Error('invalid signature');
    }), /invalid signature/);
    assert.deepEqual(calls, [
        ['/usr/bin/xattr', ['-dr', 'com.apple.quarantine', app]],
        ['/usr/bin/codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', app]],
        ['/usr/bin/codesign', ['--verify', '--deep', '--strict', app]],
    ]);
});

test('CLI hooks run after IDE preflight and signature failures roll back install and revert', t => {
    const fixture = createFixture(t);
    const file = path.join(fixture.installDir, fixture.files.out_main);
    const original = fs.readFileSync(file);
    let entered = 0;
    const beforeWrite = () => { entered++; };
    const verifyWrittenFiles = () => { throw new Error('signature rejected'); };
    const options = { ...fixture.options, beforeWrite, verifyWrittenFiles };
    assert.equal(applyPatch({ ...options, isProcessRunning: () => true }).ok, false);
    assert.equal(entered, 0);
    const failed = applyPatch(options);
    assert.match(failed.reason, /signature rejected/);
    assert.deepEqual(fs.readFileSync(file), original);
    assert.equal(entered, 1);
    const installed = applyPatch(fixture.options);
    assert.equal(installed.ok, true, installed.reason);
    const patched = fs.readFileSync(file);
    const manifest = fs.readFileSync(installed.manifestPath);
    const refused = revertPatch(options);
    assert.match(refused.reason, /signature rejected/);
    assert.deepEqual(fs.readFileSync(file), patched);
    assert.deepEqual(fs.readFileSync(installed.manifestPath), manifest);
    assert.equal(revertPatch(fixture.options).ok, true);
    assert.deepEqual(fs.readFileSync(file), original);
});

test('package metadata is script-only and legacy delivery entrypoints are removed', () => {
    const repoRoot = path.resolve(__dirname, '..');
    const metadata = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
    assert.equal(metadata.version, TARGET_IDE_VERSION);
    assert.equal(metadata.private, true);
    for (const key of ['engines', 'main', 'activationEvents', 'contributes', 'localizations']) {
        assert.equal(Object.hasOwn(metadata, key), false, key);
    }
    for (const legacy of ['extension.js', 'patch_zh.py', '.vscodeignore']) {
        assert.equal(fs.existsSync(path.join(repoRoot, legacy)), false, legacy);
    }
});


test('patch_rules includes interactive cards, shortcuts and artifact names', () => {
    const repoRoot = path.resolve(__dirname, '..');
    const rules = loadRuleSet(repoRoot).rules;
    const workbenchRulesStr = JSON.stringify(rules.workbench);
    const outRulesStr = JSON.stringify(rules.out_main);

    // 1. Search card rules
    assert.ok(outRulesStr.includes('正在搜索') && outRulesStr.includes('个结果'));
    assert.ok(workbenchRulesStr.includes('正在搜索') && workbenchRulesStr.includes('个结果'));

    // 2. Code action / edit rules
    assert.ok(outRulesStr.includes('已取消编辑') && outRulesStr.includes('已编辑'));
    assert.ok(workbenchRulesStr.includes('已取消编辑') && workbenchRulesStr.includes('已编辑'));

    // 3. Shortcuts modal
    assert.ok(workbenchRulesStr.includes('打开命令面板') && workbenchRulesStr.includes('打开智能体'));
    assert.ok(workbenchRulesStr.includes('快捷键'));
    assert.ok(rules.workbench.some(([source, target]) => source.includes('textContent="for Agent"')
        && target.includes('textContent="打开智能体"')));
    assert.ok(rules.workbench.some(([source, target]) => source.includes('title:{value:"Agent"')
        && target.includes('title:{value:"智能体"')));
    assert.ok(rules.workbench.some(([source, target]) => source.includes('lzo(d,"Agent")')
        && target.includes('lzo(d,"智能体")')));
    assert.ok(rules.workbench.some(([source, target]) => source.includes('$setEntry(e,i,n,r,s')
        && target.includes('Antigravity - 设置')));

    // 4. Artifacts names
    assert.ok(workbenchRulesStr.includes('实施计划') && workbenchRulesStr.includes('演练文档'));
    assert.ok(rules.workbench.some(([source, target]) => source.includes('e==="Implementation Plan"')
        && target.includes('e==="实施计划"||e==="Implementation Plan"')));

    // 5. Command status cards (Run/Ran/Rejected/Canceled/Hidden lines)
    assert.ok(outRulesStr.includes('已运行') && outRulesStr.includes('已隐藏上方'));
    assert.ok(workbenchRulesStr.includes('已运行') && workbenchRulesStr.includes('已隐藏上方'));

    // 6. Customization card action tooltips
    for (const module of ['out_main', 'jetski_main', 'workbench']) {
        assert.ok(rules[module].some(([source, target]) => source.includes('editTitle:`Edit ${')
            && target.includes('editTitle:`编辑 ${')));
        assert.ok(rules[module].some(([source, target]) => source.includes('editTitle:"Edit config"')
            && source.includes('deleteTitle:"Delete plugin"')
            && target.includes('editTitle:"编辑配置"')
            && target.includes('deleteTitle:"删除插件"')));
    }
});

test('applyPatch seamlessly upgrades and overwrites previously patched installation when rules change', (t) => {
    const fixture = createFixture(t);
    // 1. Initial patch installation
    const initial = applyPatch(fixture.options);
    assert.equal(initial.ok, true);
    assert.equal(initial.changed, true);

    const mainPath = path.join(fixture.installDir, fixture.files.out_main);
    const initialMainContent = fs.readFileSync(mainPath, 'utf8');
    assert.ok(initialMainContent.includes('"设置"'));

    // 2. Update translation rules in the patch package
    writeRuleSet(fixture.packageDir, {
        out_main: [['"Alpha settings"', '"全新设置"']],
        jetski_main: [['"Beta quick settings"', '"快速设置"']],
        workbench: [['"Gamma workbench"', '"工作台"']],
        antigravity_extension: [['"Delta extension"', '"扩展"']],
        agy_vscode_extension: [['"Epsilon vscode extension"', '"子扩展"']],
    });

    // 3. Re-run applyPatch directly on the patched IDE (upgrade)
    const upgrade = applyPatch(fixture.options);
    assert.equal(upgrade.ok, true);
    assert.equal(upgrade.changed, true);

    const upgradedMainContent = fs.readFileSync(mainPath, 'utf8');
    assert.ok(upgradedMainContent.includes('"全新设置"'), 'should have updated translation');
    assert.ok(!upgradedMainContent.includes('"设置"'), 'old translation should be cleanly replaced');

    // 4. Idempotency after upgrade
    const idempotent = applyPatch(fixture.options);
    assert.equal(idempotent.ok, true);
    assert.equal(idempotent.changed, false);
});

test('governance checker validates the hierarchy and rejects cross-project pollution', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-governance-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const required = [
        'AGENTS.md', '.agents/AGENTS.md', '.agents/skills/AGENTS.md',
        'translations/AGENTS.md', 'tests/AGENTS.md', 'scripts/AGENTS.md',
        'docs/AGENTS.md', 'docs/architecture/CURRENT.md',
        '.agents/agents/architect.md', '.agents/agents/coder.md',
        '.agents/agents/reviewer.md', '.agents/agents/dev-bug.md',
        '.agents/skills/implementation-verification/SKILL.md',
        '.agents/skills/defect-investigation/SKILL.md',
        '.agents/skills/git-workflow/SKILL.md', '.agents/skills/task-writing/SKILL.md',
        '.agents/skills/code-review-checklist/SKILL.md',
        '.agents/skills/codegraph-navigation/SKILL.md',
        '.agents/skills/auditing-antigravity-localization/SKILL.md',
        '.agents/skills/releasing-antigravity-localization/SKILL.md',
    ];
    for (const relative of required) {
        const filepath = path.join(root, relative);
        fs.mkdirSync(path.dirname(filepath), { recursive: true });
        fs.writeFileSync(filepath, '# test\n');
    }
    fs.writeFileSync(path.join(root, 'AGENTS.md'), required.slice(1, 8).join('\n'));

    const script = path.resolve(__dirname, '..', 'scripts', 'validate_governance.js');
    const ok = spawnSync(process.execPath, [script, '--root', root], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /\[governance\] ok:/);

    fs.writeFileSync(path.join(root, '.agents', 'agents', 'coder.md'), 'Factory Twin');
    const rejected = spawnSync(process.execPath, [script, '--root', root], { encoding: 'utf8' });
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /Factory Twin/);

    fs.writeFileSync(path.join(root, '.agents', 'agents', 'coder.md'), '# test\n');
    fs.appendFileSync(path.join(root, 'AGENTS.md'), '\n.agents/skills/not-there/SKILL.md\n');
    const missingReference = spawnSync(process.execPath, [script, '--root', root], { encoding: 'utf8' });
    assert.equal(missingReference.status, 1);
    assert.match(missingReference.stderr, /引用不存在/);
});

test('rule audit CLI reports source occurrences, zero matches, and multi matches', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-rule-audit-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const sampleDir = path.join(root, 'sample');
    const rulesPath = path.join(root, 'rules.json');
    const moduleFiles = {
        out_main: ['out/main.js', 'Alpha Repeat Repeat'],
        jetski_main: ['out/jetskiAgent/main.js', 'Beta'],
        workbench: ['out/vs/workbench/workbench.desktop.main.js', 'Gamma'],
        antigravity_extension: ['extensions/agy/dist/extension.js', 'Delta'],
            agy_vscode_extension: ['extensions/agy/vscode/extension.js', 'Epsilon'],
    };
    for (const [relative, content] of Object.values(moduleFiles)) {
        const filepath = path.join(sampleDir, relative);
        fs.mkdirSync(path.dirname(filepath), { recursive: true });
        fs.writeFileSync(filepath, content);
    }
    const rules = {
        out_main: [['Alpha', '甲'], ['Repeat', '重复']],
        jetski_main: [['Beta', '乙']],
        workbench: [['Gamma', '丙']],
        antigravity_extension: [['Delta', '丁']],
            agy_vscode_extension: [['Epsilon', '戊']],
    };
    writeJson(rulesPath, rules);
    const script = path.resolve(__dirname, '..', 'scripts', 'audit_patch_rules.js');

    const ok = spawnSync(process.execPath, [script, '--sample-dir', sampleDir, '--rules', rulesPath, '--json'], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    const report = JSON.parse(ok.stdout);
    assert.equal(report.modules.out_main.ruleCount, 2);
    assert.equal(report.modules.out_main.sourceOccurrences, 3);
    assert.equal(report.modules.out_main.zeroMatchCount, 0);
    assert.equal(report.modules.out_main.multiMatchCount, 1);
    assert.equal(report.modules.out_main.multiMatches[0].occurrences, 2);
    const textReport = execFileSync(process.execPath, [script, '--sample-dir', sampleDir, '--rules', rulesPath], { encoding: 'utf8' });
    assert.match(textReport, /source_occurrences=3/);
    assert.match(textReport, /不是 UI 汉化覆盖率/);

    rules.out_main.push(['Alpha', '另一个目标']);
    rules.unexpected = [['Unknown', '未知']];
    writeJson(rulesPath, rules);
    const invalidSchema = spawnSync(process.execPath, [script, '--sample-dir', sampleDir, '--rules', rulesPath, '--json'], { encoding: 'utf8' });
    assert.equal(invalidSchema.status, 1);
    const invalidReport = JSON.parse(invalidSchema.stdout);
    assert.ok(invalidReport.errors.some(error => error.includes('未知规则模块: unexpected')));
    assert.ok(invalidReport.errors.some(error => error.includes('重复 source') && error.includes('Alpha')));

    rules.out_main.pop();
    delete rules.unexpected;
    rules.out_main.push(['Missing', '缺失']);
    writeJson(rulesPath, rules);
    const rejected = spawnSync(process.execPath, [script, '--sample-dir', sampleDir, '--rules', rulesPath, '--json'], { encoding: 'utf8' });
    assert.equal(rejected.status, 1);
    const failedReport = JSON.parse(rejected.stdout);
    assert.equal(failedReport.modules.out_main.zeroMatchCount, 1);
    assert.equal(failedReport.modules.out_main.zeroMatches[0].source, 'Missing');
});

test('applyPatch and revertPatch report progress and CLI outputs detailed stage logs', (t) => {
    const fixture = createFixture(t);
    const progressLogs = [];
    const onProgress = (event) => progressLogs.push(event);

    const applyResult = applyPatch({
        ...fixture.options,
        onProgress,
    });
    assert.equal(applyResult.ok, true);
    assert.ok(progressLogs.length > 0);
    assert.ok(progressLogs.some(e => e.stage === 'verify'));
    assert.ok(progressLogs.some(e => e.stage === 'modify' && e.message.includes('out/main.js')));
    assert.ok(progressLogs.some(e => e.stage === 'modify' && e.message.includes('workbench.desktop.main.js')));
    assert.ok(progressLogs.some(e => e.stage === 'write'));

    const cliScript = path.resolve(__dirname, '..', 'patch_cli.js');
    const cliOutput = execFileSync(process.execPath, [cliScript, '--check', '--install-dir', fixture.options.installDir], {
        encoding: 'utf8',
    });
    assert.match(cliOutput, /\[探测\]/);
    assert.match(cliOutput, /====== 正在检查 Antigravity 汉化状态 ======/);
    assert.match(cliOutput, /\[校验\]/);
    assert.match(cliOutput, /\[状态\] 当前已应用中文补丁。/);

    const revertProgress = [];
    const revertResult = revertPatch({
        ...fixture.options,
        onProgress: (event) => revertProgress.push(event),
    });
    assert.equal(revertResult.ok, true);
    assert.ok(revertProgress.some(e => e.stage === 'restore'));
    assert.ok(revertProgress.some(e => e.stage === 'clean'));
});

test('native bundle paths match loader paths and the hub source has an explicit HTTP sample path', () => {
    const { BUNDLE_PATHS } = require('../patch_core');
    const { MODULE_PATHS } = require('../rules_loader');
    const { agy_hub_web, agy_hub_web_macos150, agy_hub_web_151, agy_hub_web_152, agy_hub_web_159,
        agy_hub_web_1514, agy_hub_web_1515, agy_hub_web_1516, agy_hub_web_1517, agy_hub_web_1518, agy_hub_web_1522, agy_hub_web_1527, agy_hub_web_1530, agy_hub_web_1531, agy_hub_web_1532, agy_hub_web_165, ...nativePaths } = MODULE_PATHS;
    assert.deepEqual(BUNDLE_PATHS, nativePaths);
    assert.equal(agy_hub_web, 'agy_hub_web/main.js');
    assert.equal(agy_hub_web_macos150, 'agy_hub_web_macos150/main.js');
    assert.equal(agy_hub_web_151, 'agy_hub_web_151/main.js');
    assert.equal(agy_hub_web_152, 'agy_hub_web_152/main.js');
    assert.equal(agy_hub_web_159, 'agy_hub_web_159/main.js');
    assert.equal(agy_hub_web_1514, 'agy_hub_web_1514/main.js');
    assert.equal(agy_hub_web_1515, 'agy_hub_web_1515/main.js');
    assert.equal(agy_hub_web_1516, 'agy_hub_web_1516/main.js');
    assert.equal(agy_hub_web_1517, 'agy_hub_web_1517/main.js');
    assert.equal(agy_hub_web_1518, 'agy_hub_web_1518/main.js');
    assert.equal(agy_hub_web_1522, 'agy_hub_web_1522/main.js');
    assert.equal(agy_hub_web_1527, 'agy_hub_web_1527/main.js');
    assert.equal(agy_hub_web_1530, 'agy_hub_web_1530/main.js');
    assert.equal(agy_hub_web_1531, 'agy_hub_web_1531/main.js');
    assert.equal(agy_hub_web_1532, 'agy_hub_web_1532/main.js');
    assert.equal(agy_hub_web_165, 'agy_hub_web_165/main.js');
});

test('inspectInstallation rejects obsolete 2.5.5 extension layout and foreign Antigravity product directory', (t) => {
    // 1. Obsolete layout: has extensions/antigravity instead of extensions/agy
    const obsolete = createFixture(t);
    fs.rmSync(path.join(obsolete.installDir, 'extensions', 'agy'), { recursive: true, force: true });
    const legacyExtDir = path.join(obsolete.installDir, 'extensions', 'antigravity');
    fs.mkdirSync(path.join(legacyExtDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(legacyExtDir, 'dist', 'extension.js'), 'legacy');
    fs.writeFileSync(path.join(legacyExtDir, 'package.json'), JSON.stringify({ name: 'google-antigravity', publisher: 'google' }));
    const inspectResult = inspectInstallation(obsolete.options);
    assert.equal(inspectResult.ok, false);
    assert.match(inspectResult.reason, /missing installation files/i);

    // 2. Foreign product: product.json lacks the current IDE identity.
    const foreign = createFixture(t);
    fs.writeFileSync(path.join(foreign.installDir, 'product.json'), JSON.stringify({ name: 'AntigravityNonIDE', version: '1.0.0' }));
    const foreignResult = inspectInstallation(foreign.options);
    assert.equal(foreignResult.ok, false);
    assert.match(foreignResult.reason, /unsupported IDE version/i);
    assert.equal(fs.existsSync(foreign.backupRoot), false);
});

test('agy_hub_web rules have zero substring collisions', () => {
    const { loadRuleSet } = require('../rules_loader');
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
    assert.ok(Array.isArray(rules) && rules.length > 0, 'agy_hub_web rules must be loaded');

    // 1. 无任何长短包含重叠
    const overlaps = [];
    for (let i = 0; i < rules.length; i += 1) {
        const longer = rules[i][0];
        for (let j = 0; j < rules.length; j += 1) {
            if (i === j) continue;
            const shorter = rules[j][0];
            if (longer.includes(shorter)) {
                overlaps.push({ longerIndex: i, shorterIndex: j, longer, shorter });
            }
        }
    }
    assert.deepEqual(overlaps, [], `agy_hub_web 规则中不得存在子串包含重叠，避免 hub_loader 计数校验失败回退英文: ${JSON.stringify(overlaps)}`);
    const rules1530 = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1530;
    const overlaps1530 = [];
    for (let i = 0; i < rules1530.length; i += 1) {
        for (let j = 0; j < rules1530.length; j += 1) {
            if (i !== j && rules1530[i][0].includes(rules1530[j][0])) {
                overlaps1530.push({ longerIndex: i, shorterIndex: j });
            }
        }
    }
    assert.deepEqual(overlaps1530, [], `agy_hub_web_1530 规则中不得存在子串包含重叠: ${JSON.stringify(overlaps1530)}`);
});

test('external @active-language-pack replacement or removal never blocks reinstall or revert', t => {
    const f = createFixture(t);
    const first = applyPatch(f.options);
    assert.equal(first.ok, true, first.reason);

    // 1. 外部语言包扩展被重装/更新（哈希改变），重装补丁必须成功并刷新外部备份
    const updatedExternal = JSON.stringify({ contents: { existing: { key: '外部新原版' } } });
    fs.writeFileSync(f.activeTranslation, updatedExternal);
    const reinstall = applyPatch(f.options);
    assert.equal(reinstall.ok, true, reinstall.reason);
    const patchedExternal = JSON.parse(fs.readFileSync(f.activeTranslation, 'utf8'));
    assert.deepEqual(patchedExternal.contents.existing, { key: '外部新原版' });

    // 2. 外部语言包扩展被卸载（文件删除），重装与 --revert 都不阻塞 IDE 主补丁
    fs.rmSync(f.activeTranslation, { force: true });
    const reinstallWithoutExternal = applyPatch(f.options);
    assert.equal(reinstallWithoutExternal.ok, true, reinstallWithoutExternal.reason);
    const reverted = revertPatch(f.options);
    assert.equal(reverted.ok, true, reverted.reason);
    for (const [relative, bytes] of Object.entries(f.original)) {
        assert.equal(fs.readFileSync(path.join(f.installDir, relative), 'utf8'), bytes, relative);
    }
});
