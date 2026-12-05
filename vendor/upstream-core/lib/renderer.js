const fs = require('fs');
const path = require('path');
const { loadDictionary } = require('./dictionary');
const { translateCompositeErrorText } = require('./composite-errors');
const { createMissingTranslationAudit } = require('./runtime-audit');
const { createRuntimeLabelTranslator } = require('./runtime-labels');
const { modelBadgeLabels } = require('./static-ui-labels');
const { SIGNATURE_START, SIGNATURE_END } = require('./constants');

// Browser sources share one IIFE. Keep this order: it preserves rule precedence
// and initializes shared state before the observer starts. No runtime require.
const RENDERER_FILES = Object.freeze([
    'bootstrap.js',
    'time.js',
    'task-status.js',
    'text-context.js',
    'settings.js',
    'task-activity.js',
    'labels.js',
    'dynamic-quota-settings.js',
    'dynamic-counts-time.js',
    'dynamic-activity-errors.js',
    'dynamic-announcements.js',
    'guards.js',
    'attributes.js',
    'translate-node.js',
    'observer.js',
]);

function generateJs(nativeFrontendId, { nativeOnly = false } = {}) {
    if (nativeFrontendId !== undefined && !/^[a-f0-9]{64}$/.test(nativeFrontendId)) {
        throw new Error('Invalid native frontend identity');
    }
    const fullDict = loadDictionary();
    const longEntries = Object.entries(fullDict).sort((a, b) => b[0].length - a[0].length);
    const dictJson = JSON.stringify(fullDict, null, 4);
    const entriesJson = JSON.stringify(longEntries);
    // Normalize checkout line endings just as the previous template literal did.
    const body = RENDERER_FILES.map(file => {
        if (nativeOnly && file === 'observer.js') return '';
        const source = fs.readFileSync(path.join(__dirname, 'renderer', file), 'utf8').replace(/\r\n/g, '\n');
        if (file !== 'observer.js' || !nativeFrontendId) return source;
        // The classic frontend script runs before DOMContentLoaded in both worlds.
        return `let observer, obsOpts;
    const startCompatibilityEngine = () => {
        if (document.documentElement?.getAttribute('data-ag-cn-native-frontend') === ${JSON.stringify(nativeFrontendId)}) return;
${source.replace('const observer =', 'observer =').replace('const obsOpts =', 'obsOpts =')}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startCompatibilityEngine, { once: true });
    else startCompatibilityEngine();`;
    }).join('\n')
        .replace('COMPOSITE_ERROR_TRANSLATOR_PLACEHOLDER', () => translateCompositeErrorText.toString())
        .replace('RUNTIME_AUDIT_PLACEHOLDER', () => createMissingTranslationAudit.toString());
    const sharedLabels = `${createRuntimeLabelTranslator.toString()}\nconst runtimeLabels = createRuntimeLabelTranslator(Object.fromEntries(map));\nconst { isPureCountDetails, translateCountDetails } = runtimeLabels;\n`;
    const jsSource = `${SIGNATURE_START}\n(() => {\nconst modelBadgeLabels = ${JSON.stringify(modelBadgeLabels)};\n${body.replace('RUNTIME_LABELS_PLACEHOLDER', () => sharedLabels)}})();\n${SIGNATURE_END}`;
    return jsSource.replace('DICT_PLACEHOLDER', dictJson).replace('REPLACEMENT_ENTRIES_PLACEHOLDER', entriesJson);
}

module.exports = { generateJs };
