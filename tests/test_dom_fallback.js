'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const {
    UPSTREAM_CORE_ROOT,
    FALLBACK_MARKER,
    loadMergedDictionary,
    buildDomFallbackBundle,
    compileDomFallbackSource,
    currentDomFallbackSha256,
} = require('../dom_fallback');
const {
    CONVERSATION_TITLE_PROMPT_PLAIN,
    SUBAGENT_ROLE_DESCRIPTION,
    TOOL_SUMMARY_DESCRIPTION,
    COMMAND_TOOL_SUMMARY_FIELD,
    COMMAND_TOOL_SUMMARY_DESCRIPTION,
    createTitlePromptCandidate,
    restoreTitlePromptOriginal,
    inspectTitlePromptBytes,
} = require('../title_prompt_patch');
const upstreamTitlePrompt = require('../vendor/upstream-core/title-prompts.json');

function sha256(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

test('upstream-core sync manifest matches every vendored file SHA-256', () => {
    const manifestPath = path.join(UPSTREAM_CORE_ROOT, 'sync-manifest.json');
    assert.ok(fs.existsSync(manifestPath), 'sync-manifest.json must exist');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.upstreamRepo, 'antigravity2-cn');
    const entries = Object.entries(manifest.files);
    assert.ok(entries.length >= 45);
    for (const [rel, meta] of entries) {
        const bytes = fs.readFileSync(path.join(UPSTREAM_CORE_ROOT, rel));
        assert.equal(bytes.length, meta.bytes, `size mismatch for ${rel}`);
        assert.equal(sha256(bytes), meta.sha256, `sha256 mismatch for ${rel}`);
    }
});

test('dom_fallback merges upstream dictionary with IDE overlay and produces valid standalone browser IIFE', () => {
    const merged = loadMergedDictionary();
    assert.ok(Object.keys(merged).length > 4500, 'merged dictionary should include upstream 4500+ entries');
    // Verify IDE overlay entries are applied
    assert.equal(merged['VS Code Default'], 'VS Code 默认');
    assert.equal(merged['Switch IDE Workspace'], '切换 IDE 工作区');
    assert.equal(merged['Search conversations, commands, and code...'], '搜索会话、命令和代码…');
    // Verify upstream-absorbed shared Hub entries are present directly from vendored dicts
    assert.equal(merged['Pin Project'], '固定项目');
    assert.equal(merged['Pin Entire Project'], '固定整个项目');
    assert.equal(
        merged['Configure allowed and denied URLs for the browser subagent (invoked with /browser). Requires'],
        '配置浏览器子智能体（通过 /browser 调用）允许和拒绝访问的 URL。需要'
    );
    assert.equal(merged['Hide name and email'], '隐藏姓名和邮箱');

    const bundle = buildDomFallbackBundle();
    assert.equal(bundle.engineSha256, currentDomFallbackSha256());
    assert.ok(bundle.script.startsWith(FALLBACK_MARKER));
    assert.ok(bundle.script.includes("Your [Pp]lan:"), 'DOM fallback bundle should include upstream Your plan dynamic rule');
    new vm.Script(bundle.script);
});

test('compileDomFallbackSource validates source hash, appends fallback safely, and rejects mismatches', () => {
    const raw = Buffer.from('globalThis.__hubLoaded = true;\n', 'utf8');
    const sourceSha = sha256(raw);
    const result = compileDomFallbackSource(raw, sourceSha);
    assert.equal(result.sourceSha256, sourceSha);
    assert.equal(result.rulesSha256, currentDomFallbackSha256());
    assert.notEqual(result.cacheSha256, sourceSha);
    assert.equal(sha256(result.compiled), result.cacheSha256);
    assert.ok(result.compiled.toString('utf8').includes(FALLBACK_MARKER));
    new vm.Script(result.compiled.toString('utf8'));

    assert.throws(() => compileDomFallbackSource(raw, '0'.repeat(64)), /source hash/);
});

test('title_prompt_patch supports all 7 upstream prompt templates including multiple UPDATE_FOCUS hits and restores byte-for-byte', () => {
    const synthetic = Buffer.from([
        'HEADER:',
        CONVERSATION_TITLE_PROMPT_PLAIN,
        '|ROLE:',
        SUBAGENT_ROLE_DESCRIPTION,
        '|TOOL:',
        TOOL_SUMMARY_DESCRIPTION,
        '|CMD:',
        COMMAND_TOOL_SUMMARY_FIELD + COMMAND_TOOL_SUMMARY_DESCRIPTION,
        '|FOCUS1:',
        upstreamTitlePrompt.UPDATE_FOCUS_DESCRIPTION,
        '|FOCUS2:',
        upstreamTitlePrompt.UPDATE_FOCUS_DESCRIPTION,
        '|STEPS:',
        upstreamTitlePrompt.UPDATE_STEPS_TITLE_DESCRIPTION,
        '|BROWSER:',
        upstreamTitlePrompt.BROWSER_INTENTION_DESCRIPTION,
        ':TAIL',
    ].join('\0'), 'utf8');

    const before = inspectTitlePromptBytes(synthetic);
    assert.equal(before.ok, true);
    assert.equal(before.isPatched, false);
    assert.equal(before.originalCount, 8); // 4 core + 2 UPDATE_FOCUS + 1 UPDATE_STEPS + 1 BROWSER_INTENTION

    const patched = createTitlePromptCandidate(synthetic);
    assert.equal(patched.length, synthetic.length);
    assert.equal(patched.includes(Buffer.from(upstreamTitlePrompt.UPDATE_FOCUS_DESCRIPTION)), false);
    assert.equal(patched.includes(Buffer.from(upstreamTitlePrompt.LOCALIZED_UPDATE_FOCUS_DESCRIPTION)), true);
    assert.equal(patched.includes(Buffer.from(upstreamTitlePrompt.LOCALIZED_UPDATE_STEPS_TITLE_DESCRIPTION)), true);
    assert.equal(patched.includes(Buffer.from(upstreamTitlePrompt.LOCALIZED_BROWSER_INTENTION_DESCRIPTION)), true);

    const mid = inspectTitlePromptBytes(patched);
    assert.equal(mid.ok, true);
    assert.equal(mid.isFullyPatched, true);

    const restored = restoreTitlePromptOriginal(patched);
    assert.deepEqual(restored, synthetic);
});

test('managed_runtime accepts valid fallback_dom profile and rejects forged fallback_dom rulesModule or unchanged cache', async t => {
    if (process.platform !== 'darwin') return t.skip('POSIX managed_runtime fixture');
    const os = require('node:os');
    const { createManagedRuntime } = require('../managed_runtime');
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-dom-fallback-rt-')));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const root = path.join(dir, 'managed-agy', 'slot');
    const genDir = path.join(root, 'generations');
    fs.mkdirSync(genDir, { recursive: true, mode: 0o700 });

    const installDir = path.join(dir, 'Antigravity IDE.app', 'Contents', 'Resources', 'app');
    const execPath = path.join(dir, 'Antigravity IDE.app', 'Contents', 'MacOS', 'Electron');
    fs.mkdirSync(installDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.dirname(execPath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(execPath, 'synthetic IDE host', { mode: 0o755 });
    const binding = { platform: 'darwin', arch: 'arm64', ideVersion: '2.10.0', commit: 'e712547946e22d9e25f4b8d2c262da5f6862ac8b', installDir };
    fs.writeFileSync(path.join(installDir, 'product.json'), JSON.stringify({ ideVersion: binding.ideVersion, commit: binding.commit }), { mode: 0o600 });
    const rawBin = Buffer.from('fake-agy-binary');
    const rawJS = Buffer.from('globalThis.__test = 1;\n');
    const compiled = compileDomFallbackSource(rawJS, sha256(rawJS));
    const binSha512 = crypto.createHash('sha512').update(rawBin).digest('hex');
    const profile = {
        id: 'darwin-arm64-admitted-test',
        version: '1.5.23',
        platform: 'darwin',
        arch: 'arm64',
        ideVersion: binding.ideVersion,
        commit: binding.commit,
        executableName: 'agy',
        officialSha512: binSha512,
        officialSha256: sha256(rawBin),
        runtimeSha512: [binSha512],
        sourceSha256: compiled.sourceSha256,
        rulesModule: 'dom_fallback',
        rulesSha256: compiled.rulesSha256,
        cacheSha256: compiled.cacheSha256,
        frontendMode: 'fallback_dom',
    };
    const manifest = {
        schemaVersion: 1,
        profileID: profile.id,
        binding,
        version: profile.version,
        originalSha512: binSha512,
        runtimeSha512: binSha512,
        sourceSha256: profile.sourceSha256,
        cacheSha256: profile.cacheSha256,
        rulesSha256: profile.rulesSha256,
        frontendMode: 'fallback_dom',
        title: { status: 'not_applied', reason: 'disabled' },
    };
    manifest.generationID = sha256(JSON.stringify({
        binding, profileID: manifest.profileID, runtimeSha512: manifest.runtimeSha512,
        cacheSha256: manifest.cacheSha256, rulesSha256: manifest.rulesSha256, titleStatus: manifest.title.status,
    }));
    const targetGenDir = path.join(genDir, manifest.generationID);
    fs.mkdirSync(targetGenDir, { mode: 0o700 });
    fs.writeFileSync(path.join(targetGenDir, 'original.bin'), rawBin, { mode: 0o700 });
    fs.writeFileSync(path.join(targetGenDir, 'agy'), rawBin, { mode: 0o700 });
    fs.writeFileSync(path.join(targetGenDir, 'main.js'), compiled.compiled, { mode: 0o600 });
    fs.writeFileSync(path.join(targetGenDir, 'manifest.json'), JSON.stringify(manifest), { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'active.json'), JSON.stringify({ schemaVersion: 1, generationID: manifest.generationID }), { mode: 0o600 });

    const makeRuntime = prof => vm.runInNewContext('(' + createManagedRuntime.toString() + ')', {
        process: { ...process, platform: 'darwin', arch: 'arm64', execPath },
        Buffer, URL, setTimeout, clearTimeout, console,
    })({ schemaVersion: 1, root, binding, profiles: [prof] }, require);

    const validResult = await makeRuntime(profile).acquire();
    assert.equal(validResult.frontendMode, 'fallback_dom');
    assert.equal(sha256(validResult.candidate), compiled.cacheSha256);

    // Negative: forged rulesModule must fail closed
    await assert.rejects(() => makeRuntime({ ...profile, rulesModule: 'other' }).acquire());
    // Negative: fallback_dom claiming cacheSha256 === sourceSha256 must fail closed
    await assert.rejects(() => makeRuntime({ ...profile, cacheSha256: profile.sourceSha256 }).acquire());
});
