'use strict';

const I18N_NATIVE_SCENARIOS = [
    'i18n-bootstrap',
    'hardcoded-ui',
    'tool-cards',
    'dynamic-prelude',
];
const SUPPLEMENTAL_SCENARIOS = ['plugin-marketplace'];

const I18N_NATIVE_CHECKS = [
    'i18n-bootstrap/locale-and-catalog',
    'i18n-bootstrap/overrides-and-placeholders',
    'i18n-bootstrap/fallback-and-unready',
    'i18n-bootstrap/official-catalogs',
    'hardcoded-ui/settings-and-presets',
    'hardcoded-ui/time-and-updates',
    'hardcoded-ui/side-panel-and-errors',
    'hardcoded-ui/schedule-snooze-tasks-24h',
    'tool-cards/zod-status-and-summaries',
    'tool-cards/step-summaries-duration-and-approvals',
    'dynamic-prelude/quota-and-no-side-effects',
    'dynamic-prelude/model-slash-quota-plan-marketplace',
    'plugin-marketplace/cards-and-groups',
    'plugin-marketplace/identity-and-remote',
];

function requiredHubChecks(_moduleName) {
    return [...I18N_NATIVE_CHECKS];
}

module.exports = { I18N_NATIVE_SCENARIOS, SUPPLEMENTAL_SCENARIOS, I18N_NATIVE_CHECKS, requiredHubChecks };
