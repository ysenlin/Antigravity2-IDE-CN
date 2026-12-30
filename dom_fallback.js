'use strict';

const crypto = require('node:crypto');
const vm = require('node:vm');

const FALLBACK_MARKER = '/* ANTIGRAVITY_IDE_CN_NATIVE_I18N_FALLBACK_V2 */';

const FALLBACK_PRELUDE = `${FALLBACK_MARKER}
;(function(){try{if(typeof window!=="undefined"){window.__APP_CONFIG__=Object.assign({},window.__APP_CONFIG__,{locale:"zh-CN"});}}catch{}})();
`;

// Strict single-match native i18n unlock patterns for unknown future agy builds.
// 1.6.x style: bypasses IDE extensionView short-circuit (da=!h) and Mendel rEe disable watcher (ia=void 0).
const UNLOCK_PATTERNS = Object.freeze([
    Object.freeze({
        id: 'i18n-bootstrap-16x',
        regex: /([A-Za-z_$][\w$]*)=!([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)=\1\?[A-Za-z_$][\w$]*\([^)]*\):void 0,([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\(\{enabled:\3\?\?!1,storageService:\1\?([A-Za-z_$][\w$]*)\(\):void 0,appConfigLocale:window\.__APP_CONFIG__\?\.locale\|\|void 0(,autoSwitchMode:"[^"]+")?\}\)/g,
        replace: (_, da, h, ia, sa, initFn, storageFn, autoSwitch = '') =>
            `${da}=!${h},${ia}=void 0,${sa}=${initFn}({enabled:!0,storageService:${storageFn}(),supportedLocales:["zh-CN"],appConfigLocale:"zh-CN"${autoSwitch}})`,
    }),
    Object.freeze({
        id: 'i18n-bootstrap-153x',
        regex: /([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\(\{enabled:[A-Za-z_$][\w$]*\([^)]*\),storageService:([A-Za-z_$][\w$]*)\(\),appConfigLocale:window\.__APP_CONFIG__\?\.locale\|\|void 0\}\)/g,
        replace: (_, handle, initFn, storageFn) =>
            `${handle}=${initFn}({enabled:!0,storageService:${storageFn}(),supportedLocales:["zh-CN"],appConfigLocale:"zh-CN"})`,
    }),
]);

function sha256(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

const ENGINE_SPEC = JSON.stringify({
    version: 2,
    marker: FALLBACK_MARKER,
    prelude: FALLBACK_PRELUDE,
    patterns: UNLOCK_PATTERNS.map(p => ({ id: p.id, source: p.regex.source })),
});
const ENGINE_SHA256 = sha256(Buffer.from(ENGINE_SPEC, 'utf8'));

function currentDomFallbackSha256() {
    return ENGINE_SHA256;
}

function unlockNativeI18n(sourceText) {
    for (const pattern of UNLOCK_PATTERNS) {
        const matches = [...sourceText.matchAll(pattern.regex)];
        if (matches.length === 1) {
            const unlocked = sourceText.replace(pattern.regex, pattern.replace);
            return { text: unlocked, unlockedBy: pattern.id };
        }
    }
    return { text: sourceText, unlockedBy: null };
}

function compileDomFallbackSource(sourceBytes, expectedSourceSha256) {
    if (!Buffer.isBuffer(sourceBytes)) throw new Error('source');
    const actualSha = sha256(sourceBytes);
    if (expectedSourceSha256 && actualSha !== expectedSourceSha256) {
        throw new Error('source hash');
    }
    const { text, unlockedBy } = unlockNativeI18n(sourceBytes.toString('utf8'));
    const compiledText = FALLBACK_PRELUDE + text;
    new vm.Script(compiledText);
    const compiled = Buffer.from(compiledText, 'utf8');
    return {
        compiled,
        sourceSha256: actualSha,
        rulesSha256: ENGINE_SHA256,
        cacheSha256: sha256(compiled),
        unlockedBy,
    };
}

module.exports = {
    FALLBACK_MARKER,
    FALLBACK_PRELUDE,
    UNLOCK_PATTERNS,
    currentDomFallbackSha256,
    unlockNativeI18n,
    compileDomFallbackSource,
};
