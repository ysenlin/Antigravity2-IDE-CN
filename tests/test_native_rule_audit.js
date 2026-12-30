'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { replaceExact } = require('../patch_core');
const { test } = require('node:test');
const { traceNativeConsumption, auditRules, MODULE_PATHS } = require('../scripts/audit_patch_rules');

test('native consumption distinguishes full and partial shadowing without recursive replacement', () => {
    const rules = [['"Open"', '"打开"'], ['label:"Open"', 'label:"开启"'], ['"开启"', '"wrong"']];
    assert.deepEqual(traceNativeConsumption('label:"Open";title:"Open"', rules), [
        { index: 0, expected: 2, consumed: 1 },
        { index: 1, expected: 1, consumed: 1 },
        { index: 2, expected: 0, consumed: 0 },
    ]);
    assert.equal(traceNativeConsumption('label:"Open"', rules)[0].consumed, 0);
});

test('native consumption preserves regex literals and normalizes sample line endings', () => {
    const rules = [['a.b\nc', '甲'], ['b', '乙']];
    assert.deepEqual(traceNativeConsumption('a.b\r\nc axb\r\nc', rules), [
        { index: 0, expected: 1, consumed: 1 },
        { index: 1, expected: 2, consumed: 1 },
    ]);
});

test('consumption agrees with the actual native matcher on overlapping rules', () => {
    const rules = [['"Open"', 'SHORT'], ['label:"Open"', 'LONG'], ['a.b\nc', 'MULTILINE']];
    for (const source of ['label:"Open"; title:"Open";a.b\r\nc', 'label:"Open";a.b\nc', 'a.b\nc;\r\nlabel:"Open"']) {
        const candidate = replaceExact(source, rules).content;
        const consumption = traceNativeConsumption(source, rules);
        for (const [index, [, target]] of rules.entries()) {
            assert.equal(candidate.split(target).length - 1, consumption[index].consumed);
        }
    }
});

test('native overlaps remain a failing gate even when all sources occur', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-audit-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const rules = {};
    for (const [moduleName, relative] of Object.entries(MODULE_PATHS)) {
        if (moduleName.startsWith('agy_hub_web')) continue;
        const file = path.join(root, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, 'label:"Open"');
        rules[moduleName] = [['label:"Open"', 'label:"打开"']];
    }
    rules.out_main.push(['"Open"', '"开启"']);
    const result = auditRules(root, rules);
    assert.equal(result.ok, false);
    assert.equal(result.modules.out_main.zeroMatchCount, 0);
    assert.equal(result.modules.out_main.overlapCount, 1);
    assert.equal(result.modules.out_main.fullyShadowedRuleCount, 1);
    assert.ok(result.errors.some(error => error.includes('原生最长优先')));
});

test('source occurrence auditing follows runtime line endings and still rejects missing exact text', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-line-ending-audit-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const rules = {};
    for (const [moduleName, relative] of Object.entries(MODULE_PATHS)) {
        if (moduleName.startsWith('agy_hub_web')) continue;
        const file = path.join(root, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, 'label="First\nsecond"');
        rules[moduleName] = [['label="First\r\nsecond"', 'label="第一\r\n第二"']];
    }
    const accepted = auditRules(root, rules);
    assert.equal(accepted.ok, true);
    assert.ok(Object.values(accepted.modules).every(module => module.zeroMatchCount === 0));
    rules.out_main = [['label="Different\r\nsecond"', 'label="不同\r\n第二"']];
    assert.equal(auditRules(root, rules).modules.out_main.zeroMatchCount, 1);
    rules.out_main = [[null, 'invalid']];
    assert.equal(auditRules(root, rules).ok, false, 'invalid pairs remain a reported validation error');
    rules.out_main = rules.workbench;
    const httpSource = path.join(root, MODULE_PATHS.agy_hub_web_165);
    fs.mkdirSync(path.dirname(httpSource), { recursive: true });
    fs.writeFileSync(httpSource, 'label="First\nsecond"');
    rules.agy_hub_web_165 = [['label="First\r\nsecond"', 'label="第一\r\n第二"']];
    const exactHttp = auditRules(root, rules);
    assert.equal(exactHttp.modules.agy_hub_web_165.zeroMatchCount, 1, 'HTTP rules retain exact runtime line endings');
    assert.equal(exactHttp.ok, false);
});
