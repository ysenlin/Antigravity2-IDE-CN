'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { checkScenarios } = require('../scripts/check_hub_upgrade');
const { I18N_NATIVE_SCENARIOS, SUPPLEMENTAL_SCENARIOS, requiredHubChecks } = require('./hub_upgrade_contract');

const currentModule = 'agy_hub_web_165';

function scenarioEvent(scenario, type = 'test:pass', details = {}) {
    return { type, data: { name: `[hub-upgrade:${scenario}] renderer test`, ...details } };
}

function checkEvent(check, type = 'test:pass', details = {}) {
    return { type, data: { name: `[hub-check:${check}]`, ...details } };
}

function completeEvents(moduleName = currentModule) {
    return [
        ...I18N_NATIVE_SCENARIOS.map(scenario => scenarioEvent(scenario)),
        ...SUPPLEMENTAL_SCENARIOS.map(scenario => scenarioEvent(scenario)),
        ...requiredHubChecks(moduleName).map(check => checkEvent(check)),
    ];
}

test('Hub upgrade gate requires every i18n-native scenario, marketplace supplemental, and named check to pass', async () => {
    const result = await checkScenarios(completeEvents(), currentModule);
    assert.deepEqual([...result.passed], [...I18N_NATIVE_SCENARIOS, ...SUPPLEMENTAL_SCENARIOS]);
    assert.equal(result.checksPassed, 14);
    assert.equal(result.checksRequired, 14);
    assert.deepEqual(result.problems, []);
});

test('Hub upgrade gate rejects missing, skipped, pending, failed and duplicate scenario results', async () => {
    const events = completeEvents().filter(event => !event.data.name.startsWith('[hub-upgrade:hardcoded-ui]'));
    events.push(scenarioEvent('hardcoded-ui', 'test:pass', { skip: 'sample missing' }));
    events.push(scenarioEvent('hardcoded-ui', 'test:pass', { todo: true }));
    events.push(scenarioEvent('tool-cards', 'test:fail'));
    assert.deepEqual((await checkScenarios(events, currentModule)).problems, [
        '场景跳过或待办 hardcoded-ui',
        '场景跳过或待办 hardcoded-ui',
        '场景重复登记 hardcoded-ui',
        '用例失败 [hub-upgrade:tool-cards] renderer test',
        '场景重复登记 tool-cards',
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

test('Hub upgrade gate requires the marketplace scenario separately from core i18n-native scenarios', async () => {
    const events = completeEvents().filter(event => event.data.name !== scenarioEvent('plugin-marketplace').data.name);
    const missing = await checkScenarios(events, currentModule);
    assert.equal(missing.passed.size, 4);
    assert.deepEqual(missing.problems, ['缺少回归场景 plugin-marketplace']);
});

test('Hub upgrade gate rejects omitted, unlisted, skipped, failed, and duplicated named checks', async () => {
    const omitted = 'tool-cards/zod-status-and-summaries';
    const missing = await checkScenarios(
        completeEvents().filter(event => event.data.name !== checkEvent(omitted).data.name),
        currentModule
    );
    assert.equal(missing.checksPassed, 13);
    assert.deepEqual(missing.problems, [`缺少回归检查 ${omitted}`]);

    const unlisted = await checkScenarios([...completeEvents(), checkEvent('tool-cards/unlisted')], currentModule);
    assert.deepEqual(unlisted.problems, ['检查未列入验收基线 tool-cards/unlisted']);

    const events = completeEvents().filter(event => ![
        'hardcoded-ui/schedule-snooze-tasks-24h',
        'i18n-bootstrap/official-catalogs',
        'plugin-marketplace/identity-and-remote',
    ].some(check => event.data.name === checkEvent(check).data.name));
    events.push(checkEvent('hardcoded-ui/schedule-snooze-tasks-24h', 'test:pass', { skip: 'renderer omitted' }));
    events.push(checkEvent('i18n-bootstrap/official-catalogs', 'test:pass', { todo: true }));
    events.push(checkEvent('plugin-marketplace/identity-and-remote', 'test:fail', {
        details: { error: { cause: new Error('远程标识回退为英文') } },
    }));
    events.push(checkEvent('plugin-marketplace/cards-and-groups'));
    const result = await checkScenarios(events, currentModule);
    assert.equal(result.checksPassed, 11);
    assert.deepEqual(result.problems, [
        '检查跳过或待办 hardcoded-ui/schedule-snooze-tasks-24h',
        '检查跳过或待办 i18n-bootstrap/official-catalogs',
        '用例失败 [hub-check:plugin-marketplace/identity-and-remote] · 远程标识回退为英文',
        '检查重复登记 plugin-marketplace/cards-and-groups',
    ]);
});
