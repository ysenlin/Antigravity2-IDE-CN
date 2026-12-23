'use strict';

const assert = require('node:assert/strict');
const baselineChecks = require('./hub_upgrade_baseline');
const { surfaceChecks } = require('./hub_upgrade_surfaces');
const requiredChecks = require('./hub_upgrade_required_checks.json');

const checks = { ...baselineChecks, ...surfaceChecks };

const I18N_NATIVE_MODULES = new Set(['agy_hub_web_1530', 'agy_hub_web_1531', 'agy_hub_web_1532', 'agy_hub_web_162']);
const I18N_NATIVE_SCENARIOS = [
    'i18n-bootstrap',
    'hardcoded-ui',
    'tool-cards',
    'dynamic-prelude',
];
const I18N_NATIVE_CHECKS = [
    'i18n-bootstrap/locale-and-catalog',
    'i18n-bootstrap/overrides-and-placeholders',
    'i18n-bootstrap/fallback-and-unready',
    'hardcoded-ui/settings-and-presets',
    'hardcoded-ui/time-and-updates',
    'hardcoded-ui/side-panel-and-errors',
    'tool-cards/zod-status-and-summaries',
    'tool-cards/step-summaries-duration-and-approvals',
    'dynamic-prelude/quota-and-no-side-effects',
    'dynamic-prelude/model-slash-quota-plan-marketplace',
];

function isI18nNativeModule(moduleName) {
    return I18N_NATIVE_MODULES.has(moduleName);
}

function applies(moduleName, check) {
    // The organization policy renderer first appears in the 1.5.18 sample.
    return !(moduleName === 'agy_hub_web_1517' && check === 'plugin-marketplace/organization-policy');
}

function requiredHubChecks(moduleName) {
    if (moduleName === 'agy_hub_web_162') return [
        ...requiredHubChecks('agy_hub_web_1532'),
        'hardcoded-ui/language-and-voice',
    ];
    if (moduleName === 'agy_hub_web_1532') return [
        ...I18N_NATIVE_CHECKS,
        'hardcoded-ui/schedule-snooze-tasks-24h',
        'i18n-bootstrap/official-catalogs',
        'plugin-marketplace/cards-and-groups',
        'plugin-marketplace/identity-and-remote',
    ];
    if (moduleName === 'agy_hub_web_1531') return [
        ...I18N_NATIVE_CHECKS,
        'i18n-bootstrap/official-catalogs',
        'plugin-marketplace/cards-and-groups',
        'plugin-marketplace/identity-and-remote',
    ];
    if (isI18nNativeModule(moduleName)) return [...I18N_NATIVE_CHECKS];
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

module.exports = { I18N_NATIVE_SCENARIOS, isI18nNativeModule, requiredHubChecks, verifyHubChecks };
