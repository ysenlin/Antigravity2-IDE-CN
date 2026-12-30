'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const {
    FALLBACK_MARKER,
    compileDomFallbackSource,
    currentDomFallbackSha256,
    unlockNativeI18n,
} = require('../dom_fallback');
const {
    CONVERSATION_TITLE_PROMPT_PLAIN,
    SUBAGENT_ROLE_DESCRIPTION,
    TOOL_SUMMARY_DESCRIPTION,
    COMMAND_TOOL_SUMMARY_FIELD,
    COMMAND_TOOL_SUMMARY_DESCRIPTION,
    UPDATE_FOCUS_DESCRIPTION,
    LOCALIZED_UPDATE_FOCUS_DESCRIPTION,
    UPDATE_STEPS_TITLE_DESCRIPTION,
    LOCALIZED_UPDATE_STEPS_TITLE_DESCRIPTION,
    BROWSER_INTENTION_DESCRIPTION,
    LOCALIZED_BROWSER_INTENTION_DESCRIPTION,
    createTitlePromptCandidate,
    restoreTitlePromptOriginal,
    inspectTitlePromptBytes,
} = require('../title_prompt_patch');

function sha256(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

test('native i18n fallback unlocks 1.6.x and 1.5.3x bootstrap signatures uniquely and leaves ambiguous code untouched', () => {
    const sample16x = 'let da=!h,ia=da?oEe(X,oa,ea):void 0,sa=NEe({enabled:ia??!1,storageService:da?oa():void 0,appConfigLocale:window.__APP_CONFIG__?.locale||void 0,autoSwitchMode:"post_tos"});';
    const res16x = unlockNativeI18n(sample16x);
    assert.equal(res16x.unlockedBy, 'i18n-bootstrap-16x');
    assert.equal(
        res16x.text,
        'let da=!h,ia=void 0,sa=NEe({enabled:!0,storageService:oa(),supportedLocales:["zh-CN"],appConfigLocale:"zh-CN",autoSwitchMode:"post_tos"});'
    );

    const sample153x = 'let ba=c_e({enabled:KZe(W,X),storageService:X(),appConfigLocale:window.__APP_CONFIG__?.locale||void 0});';
    const res153x = unlockNativeI18n(sample153x);
    assert.equal(res153x.unlockedBy, 'i18n-bootstrap-153x');
    assert.equal(
        res153x.text,
        'let ba=c_e({enabled:!0,storageService:X(),supportedLocales:["zh-CN"],appConfigLocale:"zh-CN"});'
    );

    // Duplicate/ambiguous bootstrap must NOT be rewritten.
    const dup = unlockNativeI18n(sample16x + '\n' + sample16x);
    assert.equal(dup.unlockedBy, null);
    assert.equal(dup.text, sample16x + '\n' + sample16x);
});

test('compileDomFallbackSource validates source hash, emits deterministic lightweight fallback, and rejects mismatches', () => {
    const raw = Buffer.from('globalThis.__hubLoaded = true;\n', 'utf8');
    const sourceSha = sha256(raw);
    const result = compileDomFallbackSource(raw, sourceSha);
    assert.equal(result.sourceSha256, sourceSha);
    assert.equal(result.rulesSha256, currentDomFallbackSha256());
    assert.notEqual(result.cacheSha256, sourceSha);
    assert.equal(sha256(result.compiled), result.cacheSha256);
    assert.ok(result.compiled.toString('utf8').startsWith(FALLBACK_MARKER));
    assert.ok(result.compiled.length - raw.length < 512, 'fallback overhead must stay minimal');
    new vm.Script(result.compiled.toString('utf8'));

    assert.throws(() => compileDomFallbackSource(raw, '0'.repeat(64)), /source hash/);
});

test('title_prompt_patch supports all 7 inline prompt templates including multiple UPDATE_FOCUS hits and restores byte-for-byte', () => {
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
        UPDATE_FOCUS_DESCRIPTION,
        '|FOCUS2:',
        UPDATE_FOCUS_DESCRIPTION,
        '|STEPS:',
        UPDATE_STEPS_TITLE_DESCRIPTION,
        '|BROWSER:',
        BROWSER_INTENTION_DESCRIPTION,
        ':TAIL',
    ].join('\0'), 'utf8');

    const before = inspectTitlePromptBytes(synthetic);
    assert.equal(before.ok, true);
    assert.equal(before.isPatched, false);
    assert.equal(before.originalCount, 8);

    const patched = createTitlePromptCandidate(synthetic);
    assert.equal(patched.length, synthetic.length);
    assert.equal(patched.includes(Buffer.from(UPDATE_FOCUS_DESCRIPTION)), false);
    assert.equal(patched.includes(Buffer.from(LOCALIZED_UPDATE_FOCUS_DESCRIPTION)), true);
    assert.equal(patched.includes(Buffer.from(LOCALIZED_UPDATE_STEPS_TITLE_DESCRIPTION)), true);
    assert.equal(patched.includes(Buffer.from(LOCALIZED_BROWSER_INTENTION_DESCRIPTION)), true);
    assert.equal(inspectTitlePromptBytes(patched).isFullyPatched, true);
    assert.deepEqual(restoreTitlePromptOriginal(patched), synthetic);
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
        version: '1.7.0',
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

    await assert.rejects(() => makeRuntime({ ...profile, rulesModule: 'other' }).acquire());
    await assert.rejects(() => makeRuntime({ ...profile, cacheSha256: profile.sourceSha256 }).acquire());
});
