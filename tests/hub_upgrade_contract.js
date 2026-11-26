'use strict';

const assert = require('node:assert/strict');
const baselineChecks = require('./hub_upgrade_baseline');
const { surfaceChecks } = require('./hub_upgrade_surfaces');
const requiredChecks = require('./hub_upgrade_required_checks.json');

const checks = { ...baselineChecks, ...surfaceChecks };

function applies(moduleName, check) {
    // The organization policy renderer first appears in the 1.5.18 sample.
    return !(moduleName === 'agy_hub_web_1517' && check === 'plugin-marketplace/organization-policy');
}

function requiredHubChecks(moduleName) {
    // Keep accepted IDs independent of the implementations so deleting a check fails the gate.
    return requiredChecks.filter(check => applies(moduleName, check));
}

async function verifyHubChecks(t, scenario, fixture, moduleName) {
    assert.ok(Object.hasOwn(checks, scenario), `Unknown Hub scenario ${scenario}`);
    for (const [check, verify] of Object.entries(checks[scenario])) {
        const id = `${scenario}/${check}`;
        if (applies(moduleName, id)) {
            await t.test(`[hub-check:${id}]`, () => verify(fixture));
        }
    }
}

module.exports = { requiredHubChecks, verifyHubChecks };
