'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const {
    applyExactRules,
    extractUiPhrases,
    runStartPhase,
    runEndPhase,
} = require('../.agents/skills/auditing-antigravity-localization/scripts/check_upgrade_regression');

const SCRIPT_PATH = path.resolve(
    __dirname,
    '../.agents/skills/auditing-antigravity-localization/scripts/check_upgrade_regression.js'
);

test('1.5.31 diagnostic never exempts another source or a visible plugin error', () => {
    const opts = { oldModule: 'agy_hub_web_1530', newModule: 'agy_hub_web_1531', top: 10, json: true };
    const old = 'return "Failed to delete plugin."';
    const check = (source, rules = []) => runEndPhase(opts, [[old, 'return "未能删除插件。"']], rules, old, source);
    const pair = 'g(fh.PLUGIN_DELETE_FAILED,Error(y.message||"Failed to delete plugin.")),y.message||chrome.i18n.getMessage("9052080235966678387")';
    assert.equal(check(pair), 1, 'an identical diagnostic in an unrecognized frontend must still be reported');
    const sample = process.env.ANTIGRAVITY_HUB_1531_SAMPLE;
    if (sample) {
        const source = fs.readFileSync(sample, 'utf8');
        const uiRules = require('../translations/rules/agy_hub_web_1531/02-hardcoded-ui.json');
        assert.equal(check(source), 1, 'the other deletion failure is returned to the UI');
        assert.equal(check(source, uiRules), 0);
    }
});

test('check_upgrade_regression detects vanished rules, increased occurrences, and end-phase regressions', () => {
    const oldRules = [
        ['label:"Pin Project"', 'label:"固定项目"'],
        ['description:"Higher limits on AI Ultra"', 'description:"AI Ultra 提供更高额度"'],
    ];
    const oldSource = 'const a = {label:"Pin Project"}; const b = {description:"Higher limits on AI Ultra"};';
    const newSourceUnfixed = 'const a = {label:"Pin Project"}; const b = {description:"Higher limits on AI Ultra"}; const c = {subtitle:"Higher limits on AI Ultra"};';

    const phrases = extractUiPhrases(oldRules);
    assert.ok(phrases.includes('Pin Project'));
    assert.ok(phrases.includes('Higher limits on AI Ultra'));

    // 1. start phase: detects increased phrase count without matching rule growth
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-upgrade-reg-'));
    try {
        const oldFile = path.join(tmpDir, 'old.js');
        const newFile = path.join(tmpDir, 'new.js');
        fs.writeFileSync(oldFile, oldSource, 'utf8');
        fs.writeFileSync(newFile, newSourceUnfixed, 'utf8');

        // Also verify direct CLI invocation with existing repository modules exits cleanly on start phase
        const cliStart = spawnSync(
            process.execPath,
            [SCRIPT_PATH, '--phase', 'start', '--old-module', 'agy_hub_web_1522', '--new-module', 'agy_hub_web_1527', '--old', oldFile, '--new', newFile, '--json'],
            { encoding: 'utf8' }
        );
        assert.equal(cliStart.status, 0, cliStart.stderr);
        const startPayload = JSON.parse(cliStart.stdout);
        assert.equal(startPayload.phase, 'start');
        assert.ok(startPayload.vanishedRulesCount > 0);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 2. end phase: unfixed new source triggers regression exit code 1; fixed rules pass with 0
    const exitFail = runEndPhase(
        { oldModule: 'm', newModule: 'm', top: 10, json: true },
        oldRules,
        oldRules,
        oldSource,
        newSourceUnfixed
    );
    assert.equal(exitFail, 1);

    const fixedNewRules = [
        ...oldRules,
        ['subtitle:"Higher limits on AI Ultra"', 'subtitle:"AI Ultra 提供更高额度"'],
    ];
    const exitPass = runEndPhase(
        { oldModule: 'm', newModule: 'm', top: 10, json: true },
        oldRules,
        fixedNewRules,
        oldSource,
        newSourceUnfixed
    );
    assert.equal(exitPass, 0);
    assert.equal(applyExactRules(newSourceUnfixed, fixedNewRules).includes('Higher limits on AI Ultra'), false);
});
