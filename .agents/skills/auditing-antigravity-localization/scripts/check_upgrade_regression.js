#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const { loadRuleSet } = require(path.join(REPO_ROOT, 'rules_loader'));

function usage() {
    console.log(`用法:
  node .agents/skills/auditing-antigravity-localization/scripts/check_upgrade_regression.js \\
    --phase <start|end> --old-module <旧规则模块> --new <新版源码.js> \\
    [--new-module <新规则模块>] [--old <旧版源码.js>] [--top <数量>] [--json]

说明:
  --phase start  版本升级适配开始时运行：报告在新版源码中归零的旧规则（疑似改写法）及出现次数增多但未同步扩充规则的英文 UI 短语。
  --phase end    版本升级适配收尾时运行：执行规则替换后检查已汉化 UI 短语的未覆盖残余次数；提供 --old 时，只要新版残余多于旧版即返回退出码 1。`);
}

function parseArgs(argv) {
    const opts = { top: 30, json: false };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
        if (arg === '--json') { opts.json = true; continue; }
        if (arg === '--phase') { opts.phase = argv[++i]; continue; }
        if (arg === '--old-module') { opts.oldModule = argv[++i]; continue; }
        if (arg === '--new-module') { opts.newModule = argv[++i]; continue; }
        if (arg === '--old') { opts.old = argv[++i]; continue; }
        if (arg === '--new') { opts.new = argv[++i]; continue; }
        if (arg === '--top') { opts.top = Number(argv[++i]) || 30; continue; }
        throw new Error(`未知参数: ${arg}`);
    }
    return opts;
}

function countOccurrences(haystack, needle) {
    if (!needle) return 0;
    let count = 0;
    let pos = 0;
    while ((pos = haystack.indexOf(needle, pos)) !== -1) {
        count++;
        pos += needle.length;
    }
    return count;
}

const TECHNICAL_LITERALS = new Set([
    'use strict', 'noopener noreferrer', 'application/json', 'text/plain', 'utf-8',
]);

function extractUiPhrases(rules) {
    const phrases = new Set();
    const re = /"([A-Za-z][^"\\]{4,120})"/g;
    for (const [from, to] of rules) {
        if (typeof from !== 'string' || typeof to !== 'string') continue;
        let match;
        re.lastIndex = 0;
        while ((match = re.exec(from)) !== null) {
            const candidate = match[1];
            if (!/\s/.test(candidate)) continue;
            if (!/[A-Za-z]{2,}/.test(candidate)) continue;
            if (/^(https?:\/\/|\/|\.\/|\.\.\/|text-|bg-|flex|grid|border-|rounded|p-\d|m-\d|px-|py-|pt-|pb-|pl-|pr-|mx-|my-|mt-|mb-|ml-|mr-|w-|h-|gap-|space-|items-|justify-|font-|cursor-|select-|hover:|focus:)/.test(candidate)) continue;
            if (TECHNICAL_LITERALS.has(candidate)) continue;
            if (to.includes(`"${candidate}"`)) continue;
            phrases.add(candidate);
        }
    }
    return [...phrases];
}

function applyExactRules(source, rules) {
    let out = source;
    const sorted = [...rules].sort((a, b) => b[0].length - a[0].length);
    for (const [from, to] of sorted) {
        if (!from || from === to) continue;
        if (out.includes(from)) {
            out = out.split(from).join(to);
        }
    }
    return out;
}

function countPhraseRuleCoverage(rules, phrase) {
    const quoted = `"${phrase}"`;
    let count = 0;
    for (const [from] of rules) {
        if (from.includes(quoted)) count++;
    }
    return count;
}

function runStartPhase(opts, oldRules, newRules, oldSource, newSource) {
    const vanishedRules = [];
    for (let i = 0; i < oldRules.length; i++) {
        const from = oldRules[i][0];
        if (countOccurrences(newSource, from) === 0) {
            vanishedRules.push({
                index: i,
                from: from.length > 140 ? `${from.slice(0, 140)}...` : from,
            });
        }
    }

    const increasedPhrases = [];
    if (oldSource) {
        for (const phrase of extractUiPhrases(oldRules)) {
            const quoted = `"${phrase}"`;
            const oldCount = countOccurrences(oldSource, quoted);
            const newCount = countOccurrences(newSource, quoted);
            if (newCount > oldCount) {
                const oldCoverage = countPhraseRuleCoverage(oldRules, phrase);
                const newCoverage = countPhraseRuleCoverage(newRules, phrase);
                if (newCoverage <= oldCoverage) {
                    increasedPhrases.push({
                        phrase,
                        oldCount,
                        newCount,
                        oldRuleMatches: oldCoverage,
                        newRuleMatches: newCoverage,
                    });
                }
            }
        }
        increasedPhrases.sort((a, b) => (b.newCount - b.oldCount) - (a.newCount - a.oldCount));
    }

    const result = {
        phase: 'start',
        oldModule: opts.oldModule,
        newModule: opts.newModule,
        oldRulesTotal: oldRules.length,
        vanishedRulesCount: vanishedRules.length,
        vanishedRules: vanishedRules.slice(0, opts.top),
        increasedPhrasesCount: increasedPhrases.length,
        increasedPhrases: increasedPhrases.slice(0, opts.top),
    };

    if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
        return 0;
    }

    console.log(`[upgrade-regression:start] ${opts.oldModule} -> ${opts.newModule}`);
    console.log(`  旧规则总数: ${result.oldRulesTotal}`);
    console.log(`  新版源码已归零旧规则: ${result.vanishedRulesCount}`);
    for (const item of result.vanishedRules) {
        console.log(`    - [${item.index}] ${JSON.stringify(item.from)}`);
    }
    if (oldSource) {
        console.log(`  新版出现次数增多且规则未同步增加的 UI 短语: ${result.increasedPhrasesCount}`);
        for (const item of result.increasedPhrases) {
            console.log(`    - ${JSON.stringify(item.phrase)} (${item.oldCount} -> ${item.newCount}, 规则 ${item.oldRuleMatches} -> ${item.newRuleMatches})`);
        }
    }
    return 0;
}

function runEndPhase(opts, oldRules, newRules, oldSource, newSource) {
    const newPatched = applyExactRules(newSource, newRules);
    const oldPatched = oldSource ? applyExactRules(oldSource, oldRules) : null;
    const phrases = extractUiPhrases(oldRules);

    const regressions = [];
    const residuals = [];
    // 1.5.31 reports an English diagnostic and returns a separate localized message.
    // Match the entire pair exactly once. Any additional visible occurrence still counts.
    const diagnostic = 'g(fh.PLUGIN_DELETE_FAILED,Error(y.message||"Failed to delete plugin.")),y.message||chrome.i18n.getMessage("9052080235966678387")';
    const separateDiagnostic = opts.newModule === 'agy_hub_web_1531'
        && countOccurrences(newSource, diagnostic) === 1 && countOccurrences(newPatched, diagnostic) === 1
        && require('node:crypto').createHash('sha256').update(newSource).digest('hex') === 'a389c23caf6e85c90bd2ecc427cd01c463abdfa788fc6a728538777e60a2619f';
    // These 1.6.2 strings also participate in native app-name and duration input matching.
    const identityLiterals = opts.newModule === 'agy_hub_web_162'
        && require('node:crypto').createHash('sha256').update(newSource).digest('hex') === 'fe6c0217654cede5e4168a68996b3b9ab63e035f3b953946def43b418fffa82f'
        ? new Map([
            ['System Settings', ['["com.apple.systempreferences","System Settings"]', '["com.apple.systemsettings","System Settings"]']],
            ['less than a minute', ['if(b==="less than a minute")return $Aa();']],
        ])
        : new Map();
    for (const phrase of phrases) {
        const quoted = `"${phrase}"`;
        const newResidual = countOccurrences(newPatched, quoted)
            - (separateDiagnostic && phrase === 'Failed to delete plugin.' ? 1 : 0)
            - (identityLiterals.get(phrase) ?? []).filter(literal =>
                countOccurrences(newSource, literal) === 1 && countOccurrences(newPatched, literal) === 1).length;
        if (oldPatched !== null) {
            const oldResidual = countOccurrences(oldPatched, quoted);
            if (newResidual > oldResidual) {
                regressions.push({ phrase, oldResidual, newResidual });
            }
        } else if (newResidual > 0) {
            residuals.push({ phrase, newResidual });
        }
    }

    regressions.sort((a, b) => (b.newResidual - b.oldResidual) - (a.newResidual - a.oldResidual));
    residuals.sort((a, b) => b.newResidual - a.newResidual);

    const result = {
        phase: 'end',
        ...(separateDiagnostic ? { preservedDiagnostics: [diagnostic] } : {}),
        oldModule: opts.oldModule,
        newModule: opts.newModule,
        hasBaseline: oldPatched !== null,
        regressionsCount: regressions.length,
        regressions: regressions.slice(0, opts.top),
        residualsCount: residuals.length,
        residuals: residuals.slice(0, opts.top),
    };

    if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
    } else {
        console.log(`[upgrade-regression:end] ${opts.oldModule} -> ${opts.newModule}`);
        if (oldPatched !== null) {
            console.log(`  残余英文新增回归: ${result.regressionsCount}`);
            for (const item of result.regressions) {
                console.log(`    - ${JSON.stringify(item.phrase)} (旧残余 ${item.oldResidual} -> 新残余 ${item.newResidual})`);
            }
        } else {
            console.log(`  未覆盖残余英文短语: ${result.residualsCount}`);
            for (const item of result.residuals) {
                console.log(`    - ${JSON.stringify(item.phrase)} (残余 ${item.newResidual})`);
            }
        }
    }

    return oldPatched !== null && regressions.length > 0 ? 1 : 0;
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help || !opts.phase || !opts.oldModule || !opts.new) {
        usage();
        process.exit(opts.help ? 0 : 1);
    }
    if (opts.phase !== 'start' && opts.phase !== 'end') {
        throw new Error(`--phase 必须为 start 或 end，收到: ${opts.phase}`);
    }
    opts.newModule ||= opts.oldModule;

    const { rules } = loadRuleSet(REPO_ROOT);
    const oldRules = rules[opts.oldModule];
    const newRules = rules[opts.newModule];
    if (!Array.isArray(oldRules)) throw new Error(`未找到旧规则模块: ${opts.oldModule}`);
    if (!Array.isArray(newRules)) throw new Error(`未找到新规则模块: ${opts.newModule}`);

    const newSource = fs.readFileSync(path.resolve(opts.new), 'utf8');
    const oldSource = opts.old ? fs.readFileSync(path.resolve(opts.old), 'utf8') : null;

    const code = opts.phase === 'start'
        ? runStartPhase(opts, oldRules, newRules, oldSource, newSource)
        : runEndPhase(opts, oldRules, newRules, oldSource, newSource);
    process.exit(code);
}

if (require.main === module) {
    main();
}

module.exports = {
    applyExactRules,
    extractUiPhrases,
    runStartPhase,
    runEndPhase,
};
