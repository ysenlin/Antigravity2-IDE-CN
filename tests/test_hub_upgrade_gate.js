'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { REQUIRED_SCENARIOS, checkScenarios } = require('../scripts/check_hub_upgrade');
const { requiredHubChecks, verifyHubChecks } = require('./hub_upgrade_contract');
const { surfaceChecks } = require('./hub_upgrade_surfaces');

const currentModule = 'agy_hub_web_1527';

function scenarioEvent(scenario, type = 'test:pass', details = {}) {
    return { type, data: { name: `[hub-upgrade:${scenario}] renderer test`, ...details } };
}

function checkEvent(check, type = 'test:pass', details = {}) {
    return { type, data: { name: `[hub-check:${check}]`, ...details } };
}

function completeEvents(moduleName = currentModule) {
    return [
        ...REQUIRED_SCENARIOS.map(scenario => scenarioEvent(scenario)),
        scenarioEvent('plugin-marketplace'),
        ...requiredHubChecks(moduleName).map(check => checkEvent(check)),
    ];
}

test('Hub upgrade gate requires every baseline scenario and inherited check to pass', async () => {
    const result = await checkScenarios(completeEvents(), currentModule);
    assert.deepEqual([...result.passed], [...REQUIRED_SCENARIOS, 'plugin-marketplace']);
    assert.equal(result.checksPassed, requiredHubChecks(currentModule).length);
    assert.equal(result.checksPassed, result.checksRequired);
    assert.deepEqual(result.problems, []);
});

test('Hub upgrade gate rejects missing, skipped, pending, failed and duplicate scenario results', async () => {
    const events = completeEvents().filter(event => !event.data.name.startsWith('[hub-upgrade:conversation-time]'));
    events.push(scenarioEvent('conversation-time', 'test:pass', { skip: 'sample missing' }));
    events.push(scenarioEvent('conversation-time', 'test:pass', { todo: true }));
    events.push(scenarioEvent('model-selector', 'test:fail'));
    assert.deepEqual((await checkScenarios(events, currentModule)).problems, [
        '场景跳过或待办 conversation-time',
        '场景跳过或待办 conversation-time',
        '场景重复登记 conversation-time',
        '用例失败 [hub-upgrade:model-selector] renderer test',
        '场景重复登记 model-selector',
    ]);
    assert.ok((await checkScenarios([], currentModule)).problems.includes('缺少回归场景 tool-cards'));
});

test('Hub upgrade gate rejects a skipped child even when its scenario reports success', async () => {
    const events = completeEvents();
    events.unshift({ type: 'test:pass', data: { name: 'child renderer', nesting: 1, skip: true } });
    const { passed, problems } = await checkScenarios(events, currentModule);
    assert.ok(passed.has('tool-cards'));
    assert.deepEqual(problems, ['用例跳过或待办 child renderer']);
});

test('Hub upgrade gate requires the marketplace separately from the eleven baseline scenes', async () => {
    const events = completeEvents().filter(event => event.data.name !== scenarioEvent('plugin-marketplace').data.name);
    const missing = await checkScenarios(events, currentModule);
    assert.equal(missing.passed.size, 11);
    assert.deepEqual(missing.problems, ['缺少回归场景 plugin-marketplace']);
});

test('Hub upgrade gate rejects one omitted inherited check even when all scenes report success', async () => {
    const check = 'plugin-marketplace/catalog-looker';
    const events = completeEvents().filter(event => event.data.name !== checkEvent(check).data.name);
    const result = await checkScenarios(events, currentModule);
    assert.ok(REQUIRED_SCENARIOS.every(scenario => result.passed.has(scenario)));
    assert.ok(result.passed.has('plugin-marketplace'));
    assert.equal(result.checksPassed, result.checksRequired - 1);
    assert.deepEqual(result.problems, [`缺少回归检查 ${check}`]);
});

test('Deleting a shared implementation leaves its accepted check mandatory', async () => {
    const marketplace = surfaceChecks['plugin-marketplace'];
    const catalogCheck = marketplace['catalog-looker'];
    const events = completeEvents().filter(event => !event.data.name.startsWith('[hub-check:plugin-marketplace/'));
    delete marketplace['catalog-looker'];
    try {
        await verifyHubChecks({
            test(name) {
                events.push({ type: 'test:pass', data: { name } });
            },
        }, 'plugin-marketplace', {}, currentModule);
        const result = await checkScenarios(events, currentModule);
        assert.equal(result.checksPassed, result.checksRequired - 1);
        assert.deepEqual(result.problems, ['缺少回归检查 plugin-marketplace/catalog-looker']);
    } finally {
        marketplace['catalog-looker'] = catalogCheck;
    }
});

test('A named check must appear in the accepted baseline', async () => {
    const result = await checkScenarios([...completeEvents(), checkEvent('tool-cards/unlisted')], currentModule);
    assert.deepEqual(result.problems, ['检查未列入验收基线 tool-cards/unlisted']);
});

test('Hub upgrade gate names the inherited check that failed, was skipped, or was duplicated', async () => {
    const events = completeEvents().filter(event => ![
        'keyboard-profiles/mac-bindings', 'quick-search/bilingual-query', 'plugin-permissions/revoke',
    ].some(check => event.data.name === checkEvent(check).data.name));
    events.push(checkEvent('keyboard-profiles/mac-bindings', 'test:pass', { skip: 'renderer omitted' }));
    events.push(checkEvent('quick-search/bilingual-query', 'test:pass', { todo: true }));
    events.push(checkEvent('plugin-permissions/revoke', 'test:fail', {
        details: { error: { cause: new Error('撤销标签回退为英文') } },
    }));
    events.push(checkEvent('plugin-marketplace/shelf-rendering'));
    const result = await checkScenarios(events, currentModule);
    assert.equal(result.checksPassed, result.checksRequired - 3);
    assert.deepEqual(result.problems, [
        '检查跳过或待办 keyboard-profiles/mac-bindings',
        '检查跳过或待办 quick-search/bilingual-query',
        '用例失败 [hub-check:plugin-permissions/revoke] · 撤销标签回退为英文',
        '检查重复登记 plugin-marketplace/shelf-rendering',
    ]);
});

test('Organization policy is exempt only in the known older sample', async () => {
    const oldModule = 'agy_hub_web_1517';
    const events = completeEvents(oldModule);
    const older = await checkScenarios(events, oldModule);
    assert.deepEqual(older.problems, []);
    for (const moduleName of [currentModule, 'agy_hub_web_160']) {
        const result = await checkScenarios(events, moduleName);
        assert.deepEqual(result.problems, ['缺少回归检查 plugin-marketplace/organization-policy']);
    }
});

test('Official i18n-native module gate enforces its own scenarios and checks without relaxing legacy modules', async () => {
    const { I18N_NATIVE_SCENARIOS } = require('./hub_upgrade_contract');
    const mod = 'agy_hub_web_1530';
    const events = [
        ...I18N_NATIVE_SCENARIOS.map(s => scenarioEvent(s)),
        ...requiredHubChecks(mod).map(c => checkEvent(c)),
    ];
    const pass = await checkScenarios(events, mod);
    assert.deepEqual(pass.problems, []);
    assert.equal(pass.checksPassed, 10);
    assert.equal(pass.checksRequired, 10);

    const missing = await checkScenarios(events.filter(e => e.data.name !== checkEvent('tool-cards/zod-status-and-summaries').data.name), mod);
    assert.deepEqual(missing.problems, ['缺少回归检查 tool-cards/zod-status-and-summaries']);
    const newer = await checkScenarios(events, 'agy_hub_web_1531');
    assert.deepEqual(newer.problems, [
        '缺少回归场景 plugin-marketplace',
        '缺少回归检查 i18n-bootstrap/official-catalogs',
        '缺少回归检查 plugin-marketplace/cards-and-groups',
        '缺少回归检查 plugin-marketplace/identity-and-remote',
    ]);
    const newest = await checkScenarios(events, 'agy_hub_web_1532');
    assert.deepEqual(newest.problems, [
        '缺少回归场景 plugin-marketplace',
        '缺少回归检查 hardcoded-ui/schedule-snooze-tasks-24h',
        '缺少回归检查 i18n-bootstrap/official-catalogs',
        '缺少回归检查 plugin-marketplace/cards-and-groups',
        '缺少回归检查 plugin-marketplace/identity-and-remote',
    ]);
    const version162 = await checkScenarios([
        ...I18N_NATIVE_SCENARIOS.map(s => scenarioEvent(s)),
        scenarioEvent('plugin-marketplace'),
        ...requiredHubChecks('agy_hub_web_1532').map(c => checkEvent(c)),
    ], 'agy_hub_web_162');
    assert.deepEqual(version162.problems, ['缺少回归检查 hardcoded-ui/language-and-voice']);
});
