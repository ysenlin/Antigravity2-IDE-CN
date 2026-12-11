'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UPSTREAM_CORE_ROOT = path.join(__dirname, 'vendor', 'upstream-core');
const IDE_OVERLAY_PATH = path.join(__dirname, 'translations', 'ide_overlay.json');
const FALLBACK_MARKER = '/* ANTIGRAVITY_IDE_CN_DOM_FALLBACK_V1 */';

let cachedBundle = null;
let cachedPrelude = null;

function sha256(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

function loadMergedDictionary(upstreamRoot = UPSTREAM_CORE_ROOT, overlayPath = IDE_OVERLAY_PATH) {
    const { loadDictionaryFromDir, normalizeText } = require(path.join(upstreamRoot, 'lib', 'dictionary.js'));
    const upstreamDict = loadDictionaryFromDir(path.join(upstreamRoot, 'dicts'), { requireCanonicalFiles: true });
    const merged = { ...upstreamDict };

    if (overlayPath && fs.existsSync(overlayPath)) {
        const overlay = JSON.parse(fs.readFileSync(overlayPath, 'utf8'));
        if (!overlay || typeof overlay !== 'object' || Array.isArray(overlay)) {
            throw new Error(`Invalid IDE overlay dictionary: ${overlayPath}`);
        }
        for (const [k, v] of Object.entries(overlay)) {
            if (typeof k !== 'string' || typeof v !== 'string') {
                throw new Error(`IDE overlay entry must map string to string: ${k}`);
            }
            const norm = normalizeText(k);
            if (norm) merged[norm] = v;
        }
    }
    return merged;
}

function buildDomFallbackBundle(upstreamRoot = UPSTREAM_CORE_ROOT, overlayPath = IDE_OVERLAY_PATH) {
    const useDefault = upstreamRoot === UPSTREAM_CORE_ROOT && overlayPath === IDE_OVERLAY_PATH;
    if (useDefault && cachedBundle) return cachedBundle;

    const { translateCompositeErrorText } = require(path.join(upstreamRoot, 'lib', 'composite-errors.js'));
    const { createMissingTranslationAudit } = require(path.join(upstreamRoot, 'lib', 'runtime-audit.js'));
    const { createRuntimeLabelTranslator } = require(path.join(upstreamRoot, 'lib', 'runtime-labels.js'));
    const { modelBadgeLabels } = require(path.join(upstreamRoot, 'lib', 'static-ui-labels.js'));
    const { SIGNATURE_START, SIGNATURE_END } = require(path.join(upstreamRoot, 'lib', 'constants.js'));

    const rendererFiles = [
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
    ];

    const fullDict = loadMergedDictionary(upstreamRoot, overlayPath);
    const longEntries = Object.entries(fullDict).sort((a, b) => b[0].length - a[0].length);
    const dictJson = JSON.stringify(fullDict);
    const entriesJson = JSON.stringify(longEntries);

    const body = rendererFiles.map(file => {
        const source = fs.readFileSync(path.join(upstreamRoot, 'lib', 'renderer', file), 'utf8').replace(/\r\n/g, '\n');
        if (file !== 'observer.js') return source;
        return `let observer, obsOpts;
    const startCompatibilityEngine = () => {
${source.replace('const observer =', 'observer =').replace('const obsOpts =', 'obsOpts =')}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startCompatibilityEngine, { once: true });
    else startCompatibilityEngine();`;
    }).join('\n')
        .replace('COMPOSITE_ERROR_TRANSLATOR_PLACEHOLDER', () => translateCompositeErrorText.toString())
        .replace('RUNTIME_AUDIT_PLACEHOLDER', () => createMissingTranslationAudit.toString());

    const sharedLabels = `${createRuntimeLabelTranslator.toString()}\nconst runtimeLabels = createRuntimeLabelTranslator(Object.fromEntries(map));\nconst { isPureCountDetails, translateCountDetails } = runtimeLabels;\n`;
    const script = `${FALLBACK_MARKER}\n${SIGNATURE_START}\n(() => {\nconst modelBadgeLabels = ${JSON.stringify(modelBadgeLabels)};\n${body.replace('RUNTIME_LABELS_PLACEHOLDER', () => sharedLabels)}})();\n${SIGNATURE_END}\n`
        .replace('DICT_PLACEHOLDER', () => dictJson)
        .replace('REPLACEMENT_ENTRIES_PLACEHOLDER', () => entriesJson);

    new vm.Script(script);
    const scriptBuffer = Buffer.from(script, 'utf8');
    const bundle = Object.freeze({
        script,
        scriptBuffer,
        engineSha256: sha256(scriptBuffer),
        entryCount: Object.keys(fullDict).length,
    });
    if (useDefault) cachedBundle = bundle;
    return bundle;
}

function compileDomFallbackSource(sourceBytes, expectedSourceSha256, options = {}) {
    if (!Buffer.isBuffer(sourceBytes)) throw new Error('source');
    const actualSha = sha256(sourceBytes);
    if (expectedSourceSha256 && actualSha !== expectedSourceSha256) {
        throw new Error('source hash');
    }
    const bundle = buildDomFallbackBundle(options.upstreamRoot, options.overlayPath);
    const compiled = Buffer.concat([sourceBytes, Buffer.from('\n;\n', 'utf8'), bundle.scriptBuffer]);
    new vm.Script(compiled.toString('utf8'));
    return {
        compiled,
        sourceSha256: actualSha,
        rulesSha256: bundle.engineSha256,
        cacheSha256: sha256(compiled),
        entryCount: bundle.entryCount,
    };
}

function buildFrontendTextPrelude(upstreamRoot = UPSTREAM_CORE_ROOT, overlayPath = IDE_OVERLAY_PATH) {
    const useDefault = upstreamRoot === UPSTREAM_CORE_ROOT && overlayPath === IDE_OVERLAY_PATH;
    if (useDefault && cachedPrelude) return cachedPrelude;

    const { translateCompositeErrorText } = require(path.join(upstreamRoot, 'lib', 'composite-errors.js'));
    const { createMissingTranslationAudit } = require(path.join(upstreamRoot, 'lib', 'runtime-audit.js'));
    const { createRuntimeLabelTranslator } = require(path.join(upstreamRoot, 'lib', 'runtime-labels.js'));
    const { modelBadgeLabels } = require(path.join(upstreamRoot, 'lib', 'static-ui-labels.js'));

    const fullDict = loadMergedDictionary(upstreamRoot, overlayPath);
    const longEntries = Object.entries(fullDict).sort((a, b) => b[0].length - a[0].length);
    const dictJson = JSON.stringify(fullDict);
    const entriesJson = JSON.stringify(longEntries);
    const files = [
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
        'attributes.js',
    ];
    const read = file => fs.readFileSync(path.join(upstreamRoot, 'lib', 'renderer', file), 'utf8').replace(/\r\n/g, '\n');
    const bootstrapSource = read('bootstrap.js')
        .replace(/\n\s*\/\/ 劫持 Notification API，汉化系统通知弹窗[\s\S]*?(?=\n\s*function norm\(s\))/, '\n');
    const dispatcher = read('translate-node.js').split('    let localizationTraversalVisited')[0];
    const sharedLabels = `${createRuntimeLabelTranslator.toString()}\nconst runtimeLabels = createRuntimeLabelTranslator(Object.fromEntries(map));\nconst { isPureCountDetails, translateCountDetails } = runtimeLabels;\n`;
    const announcementKeys = Object.keys(JSON.parse(fs.readFileSync(path.join(upstreamRoot, 'dicts', 'common.12-transitional-notices.json'), 'utf8')));

    const prelude = `const __agFrontendText = (() => {
const modelBadgeLabels = ${JSON.stringify(modelBadgeLabels)};
const announcementKeys = new Set(${JSON.stringify(announcementKeys)});
${bootstrapSource}
${files.slice(1).map(read).join('\n')}
${dispatcher}
const translate = value => {
    if (typeof value !== 'string') return value;
    const t = norm(value);
    if (map.has(t)) return map.get(t);
    if (lowerMap.has(t.toLowerCase())) return lowerMap.get(t.toLowerCase());
    const dynamic = translateDynamicText(t, value);
    return dynamic === null ? translateAttributeValue(value) : dynamic === t ? value : dynamic;
};
translate.scheduleClock = translateScheduleClock;
translate.onboardingGreeting = value => translatePersonaGreeting(value) ?? value;
translate.modelLabel = translateModelLevelLabel;
translate.questionCount = value => typeof value === 'string' ? value.replace(/^(\\d+) questions?$/i, '$1 个问题') : value;
translate.announcement = value => {
    if (typeof value !== 'string') return value;
    const t = norm(value);
    if (announcementKeys.has(t)) return map.get(t);
    const result = translateAnnouncementRules(t);
    return result === null || result === t ? value : result;
};
translate.quota = value => {
    if (typeof value !== 'string') return value;
    const t = norm(value);
    if (!/^(?:You have (?:used some of your|hit your) (?:weekly|5-hour) limit,|Your (?:plan's )?baseline quota will refresh (?:on|in) |You need (?:at least \\d+|more) AI Credits to send messages\\.|To continue using this model now, enable AI Credit overages(?:\\.|$))/i.test(t)) return value;
    const result = translateQuotaSettingsRules(t, value);
    return result === null || result === t ? value : result;
};
const quotaLabels = new Map(['Gemini Models', 'Claude and GPT models', 'Weekly Limit Remaining', 'Five Hour Limit Remaining', 'Weekly Limit', 'Five Hour Limit', 'Models within this group:', 'Models within this group', 'You can upgrade to a Google AI Ultra plan to receive higher rate limits.', 'You can upgrade to the Google AI Ultra plan to receive the highest rate limits.'].map(k => [k, map.get(k) || k]));
translate.quotaLabel = value => {
    if (typeof value !== 'string') return value;
    if (quotaLabels.has(value)) return quotaLabels.get(value);
    const t = norm(value);
    if (quotaLabels.has(t)) return quotaLabels.get(t);
    if (!t || !/\\s/.test(t)) return value;
    if (/(?:Weekly Limit Remaining|Weekly Limit|(?:5-Hour|Five Hour) Limit Remaining|(?:5-Hour|Five Hour) Limit|Limit Remaining)$/i.test(t)) {
        if (map.has(t)) return map.get(t);
    }
    let m;
    if ((m = t.match(/^(.+?)\\s+Weekly Limit Remaining$/i))) return m[1] + ' 每周限额剩余';
    if ((m = t.match(/^(.+?)\\s+Weekly Limit$/i))) return m[1] + ' 每周限额';
    if ((m = t.match(/^(?:(.+?)\\s+)?(?:5-Hour|Five Hour)\\s+Limit Remaining$/i))) return (m[1] ? m[1] + ' ' : '') + '5 小时限额剩余';
    if ((m = t.match(/^(?:(.+?)\\s+)?(?:5-Hour|Five Hour)\\s+Limit$/i))) return (m[1] ? m[1] + ' ' : '') + '5 小时限额';
    if ((m = t.match(/^(?:(.+?)\\s+)?Limit Remaining$/i))) return (m[1] ? m[1] + ' ' : '') + '限额剩余';
    return value;
};
return translate;
})();\n`
        .replace('COMPOSITE_ERROR_TRANSLATOR_PLACEHOLDER', () => translateCompositeErrorText.toString())
        .replace('RUNTIME_AUDIT_PLACEHOLDER', () => createMissingTranslationAudit.toString())
        .replace('RUNTIME_LABELS_PLACEHOLDER', () => sharedLabels)
        .replace('DICT_PLACEHOLDER', () => dictJson)
        .replace('REPLACEMENT_ENTRIES_PLACEHOLDER', () => entriesJson);

    new vm.Script(prelude);
    if (useDefault) cachedPrelude = prelude;
    return prelude;
}

function currentDomFallbackSha256(options = {}) {
    return buildDomFallbackBundle(options.upstreamRoot, options.overlayPath).engineSha256;
}

module.exports = {
    UPSTREAM_CORE_ROOT,
    IDE_OVERLAY_PATH,
    FALLBACK_MARKER,
    loadMergedDictionary,
    buildDomFallbackBundle,
    buildFrontendTextPrelude,
    compileDomFallbackSource,
    currentDomFallbackSha256,
};
