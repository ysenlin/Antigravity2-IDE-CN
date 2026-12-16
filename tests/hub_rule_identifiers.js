'use strict';

const assert = require('node:assert/strict');

module.exports = function checkRuleIdentifiers(rules, outerBindings) {
    const JS_BUILTINS = new Set([
        'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete',
        'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import',
        'in', 'instanceof', 'let', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true',
        'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'of', 'get', 'set', 'async',
        'Object', 'Array', 'String', 'Number', 'Boolean', 'Math', 'Date', 'RegExp', 'Map', 'Set', 'WeakMap',
        'Promise', 'Error', 'DOMException', 'JSON', 'Intl', 'URL', 'URLSearchParams', 'console',
        'window', 'globalThis', 'document', 'navigator', 'undefined', 'NaN', 'Infinity',
        '__agFrontendText', '_agZhI18nOverrides',
        '_agZhEffortLabel', '_agZhModelBadge', '_agZhQuotaGroups', '_agZhQuotaDesc', '_agZhPlanText', '_agZhUpgradeBtn', '_agZhAccTitle', '_agZhStepNoun', '_agZhPermNames',
        '_agZhSystemCommands', '_agZhSystemCommandSource', '_agZhSystemCommandSearch', '_agZhSystemCommandDescription',
        '_agZhHubCatalogDescriptions', '_agZhHubCatalogDescription', '_agZhHubMarketShelves', '_agZhHubMarketShelf', '_agZhHubMarketCategory',
    ]);
    for (const [, target] of rules) {
        for (const [, name] of target.matchAll(/\bfunction (_agZhHub\w+)\(/g)) JS_BUILTINS.add(name);
    }
    const violations = [];
    for (let i = 0; i < rules.length; i++) {
        const [from, to] = rules[i];
        const allowed = outerBindings.get(from) || new Set();
        const isDeclaredInRule = id => {
            const esc = id.replace(/\$/g, '\\$');
            return new RegExp(`(?<![.\\w$])${esc}(?![\\w$])`).test(from)
                || new RegExp(`(?:function|const|let|var)\\s+${esc}\\b`).test(to)
                || new RegExp(`function\\s+[A-Za-z_$][\\w$]*\\s*\\([^)]*\\b${esc}\\b`).test(to)
                || JS_BUILTINS.has(id)
                || allowed.has(id);
        };
        // 1. Check all `${...}` template expressions in `to`
        for (const m of to.matchAll(/\$\{([^}]+)\}/g)) {
            const stripped = m[1].replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
            for (const im of stripped.matchAll(/(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
                if (!isDeclaredInRule(im[1])) violations.push({ i, kind: 'template-drift', id: im[1], expr: m[1] });
            }
        }
        // 2. Check all ternary `? ident :` and calls `ident(` outside strings
        const noStrings = to.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
        for (const m of noStrings.matchAll(/\?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*:/g)) {
            if (!isDeclaredInRule(m[1])) violations.push({ i, kind: 'ternary-drift', id: m[1] });
        }
        for (const m of noStrings.matchAll(/(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
            if (!isDeclaredInRule(m[1])) violations.push({ i, kind: 'call-drift', id: m[1] });
        }
    }
    assert.deepEqual(violations, [], `unexpected identifier drift: ${JSON.stringify(violations)}`);
};
