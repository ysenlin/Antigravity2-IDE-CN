'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { run } = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const REQUIRED_SCENARIOS = [
    'login-and-environment',
    'settings-controls',
    'model-selector',
    'model-quota',
    'composer-menus',
    'conversation-time',
    'conversation-controls',
    'tool-cards',
    'keyboard-profiles',
    'quick-search',
    'plugin-permissions',
];

async function checkScenarios(events) {
    const passed = new Set();
    const seen = new Set();
    const problems = [];
    for await (const { type, data } of events) {
        if (type !== 'test:pass' && type !== 'test:fail') continue;
        const scenario = /^\[hub-upgrade:([a-z-]+)\]/.exec(data.name)?.[1];
        if (type === 'test:fail') {
            const cause = data.details?.error?.cause ?? data.details?.error;
            problems.push(`用例失败 ${data.name}${cause?.message ? ` · ${cause.message}` : ''}`);
        }
        const deferred = data.skip !== undefined || data.todo !== undefined;
        if (deferred) {
            problems.push(scenario ? `场景跳过或待办 ${scenario}` : `用例跳过或待办 ${data.name}`);
        }
        if (!scenario) continue;
        if (seen.has(scenario)) problems.push(`场景重复登记 ${scenario}`);
        seen.add(scenario);
        if (!deferred && type === 'test:pass') passed.add(scenario);
    }
    for (const scenario of REQUIRED_SCENARIOS) {
        if (!seen.has(scenario)) problems.push(`缺少回归场景 ${scenario}`);
    }
    return { passed, problems };
}

async function main(args) {
    const [moduleName, sampleFile] = args;
    const version = /^agy_hub_web_(\d+)$/.exec(moduleName ?? '')?.[1];
    if (args.length !== 2 || !version || !sampleFile) {
        throw Error('用法 npm run hub:upgrade:check -- agy_hub_web_<版本号> <官方干净 main.js>');
    }
    const root = path.resolve(__dirname, '..');
    const sample = path.resolve(sampleFile);
    const raw = fs.readFileSync(sample);
    const sourceSha = sha(raw);
    const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha);
    if (profile?.rulesModule !== moduleName) throw Error(`样本摘要 ${sourceSha} 未绑定到 ${moduleName}`);
    const rules = loadRuleSet(root).rules[moduleName];
    if (sha(JSON.stringify(rules)) !== profile.rulesSha256) throw Error(`${moduleName} 规则摘要不匹配`);
    const compiled = compileHubSource(raw, rules, sourceSha, rules.map(() => 1));
    if (sha(compiled) !== profile.cacheSha256) throw Error(`${moduleName} 候选缓存摘要不匹配`);
    new vm.Script(compiled.toString('utf8'));
    console.log(`[hub-upgrade] ${moduleName} 规则消费 ${rules.length}/${rules.length}，候选语法和摘要通过`);
    console.log(`  source=${sourceSha}\n  rules=${profile.rulesSha256}\n  cache=${profile.cacheSha256}`);

    const file = path.join(root, 'tests', `test_hub_${version}.js`);
    if (!fs.existsSync(file)) throw Error(`缺少候选版本的回归文件 ${file}`);
    process.env[`ANTIGRAVITY_HUB_${version}_SAMPLE`] = sample;
    const { passed, problems } = await checkScenarios(run({ files: [file] }));
    const passedRequired = REQUIRED_SCENARIOS.filter(scenario => passed.has(scenario)).length;
    if (problems.length) {
        throw Error(`门禁失败（已通过的必需场景 ${passedRequired}/${REQUIRED_SCENARIOS.length}）\n${problems.join('\n')}`);
    }
    console.log(`[hub-upgrade] 必需场景 ${passedRequired}/${REQUIRED_SCENARIOS.length} 通过`);
    for (const scenario of REQUIRED_SCENARIOS) {
        if (passed.has(scenario)) console.log(`  ${scenario}`);
    }
}

if (require.main === module) {
    main(process.argv.slice(2)).catch(error => {
        console.error(`[hub-upgrade] ${error.message}`);
        process.exitCode = 1;
    });
}

module.exports = { REQUIRED_SCENARIOS, checkScenarios };
