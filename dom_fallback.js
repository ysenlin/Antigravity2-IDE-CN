'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UPSTREAM_CORE_ROOT = path.join(__dirname, 'vendor', 'upstream-core');
const IDE_OVERLAY_PATH = path.join(__dirname, 'translations', 'ide_overlay.json');
const FALLBACK_MARKER = '/* ANTIGRAVITY_IDE_CN_DOM_FALLBACK_V1 */';

let cachedBundle = null;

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

function currentDomFallbackSha256(options = {}) {
    return buildDomFallbackBundle(options.upstreamRoot, options.overlayPath).engineSha256;
}

module.exports = {
    UPSTREAM_CORE_ROOT,
    IDE_OVERLAY_PATH,
    FALLBACK_MARKER,
    loadMergedDictionary,
    buildDomFallbackBundle,
    compileDomFallbackSource,
    currentDomFallbackSha256,
};
