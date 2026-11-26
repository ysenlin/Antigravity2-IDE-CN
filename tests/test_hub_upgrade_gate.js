'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { REQUIRED_SCENARIOS, checkScenarios } = require('../scripts/check_hub_upgrade');

function scenarioEvent(scenario, type = 'test:pass', details = {}) {
    return { type, data: { name: `[hub-upgrade:${scenario}] renderer test`, ...details } };
}

test('Hub upgrade gate accepts all required scenarios when each actually passes', async () => {
    const events = REQUIRED_SCENARIOS.map(scenario => scenarioEvent(scenario));
    const { passed, problems } = await checkScenarios(events);
    assert.deepEqual([...passed], REQUIRED_SCENARIOS);
    assert.deepEqual(problems, []);
});

test('Hub upgrade gate rejects missing, skipped, pending, failed and duplicate scenario results', async () => {
    const events = REQUIRED_SCENARIOS.filter(scenario => scenario !== 'conversation-time')
        .map(scenario => scenarioEvent(scenario));
    events.push(scenarioEvent('conversation-time', 'test:pass', { skip: 'sample missing' }));
    events.push(scenarioEvent('conversation-time', 'test:pass', { todo: true }));
    events.push(scenarioEvent('model-selector', 'test:fail'));
    assert.deepEqual((await checkScenarios(events)).problems, [
        '场景跳过或待办 conversation-time',
        '场景跳过或待办 conversation-time',
        '场景重复登记 conversation-time',
        '用例失败 [hub-upgrade:model-selector] renderer test',
        '场景重复登记 model-selector',
    ]);
    assert.ok((await checkScenarios([])).problems.includes('缺少回归场景 tool-cards'));
});

test('Hub upgrade gate rejects a skipped child even when its scenario reports success', async () => {
    const events = REQUIRED_SCENARIOS.map(scenario => scenarioEvent(scenario));
    events.unshift({ type: 'test:pass', data: { name: 'child renderer', nesting: 1, skip: true } });
    const { passed, problems } = await checkScenarios(events);
    assert.ok(passed.has('tool-cards'));
    assert.deepEqual(problems, ['用例跳过或待办 child renderer']);
});
