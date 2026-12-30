'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { run } = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');
const { I18N_NATIVE_SCENARIOS, isI18nNativeModule, requiredHubChecks } = require('../tests/hub_upgrade_contract');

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
const SUPPLEMENTAL_SCENARIOS = ['plugin-marketplace'];

function expectedScenarios(moduleName) {
    return isI18nNativeModule(moduleName)
        ? { required: I18N_NATIVE_SCENARIOS, supplemental: ['agy_hub_web_1531', 'agy_hub_web_1532', 'agy_hub_web_165'].includes(moduleName) ? SUPPLEMENTAL_SCENARIOS : [] }
        : { required: REQUIRED_SCENARIOS, supplemental: SUPPLEMENTAL_SCENARIOS };
}

async function checkScenarios(events, moduleName) {
    const { required: requiredScenarios, supplemental: supplementalScenarios } = expectedScenarios(moduleName);
    const required = new Set(requiredHubChecks(moduleName));
    const passed = new Set();
    const seen = new Set();
    const passedChecks = new Set();
    const seenChecks = new Set();
    const problems = [];
    for await (const { type, data } of events) {
        if (type !== 'test:pass' && type !== 'test:fail') continue;
        const scenario = /^\[hub-upgrade:([a-z0-9-]+)\]/.exec(data.name)?.[1];
        const check = /^\[hub-check:([a-z0-9-]+\/[a-z0-9-]+)\]$/.exec(data.name)?.[1];
        if (type === 'test:fail') {
            const cause = data.details?.error?.cause ?? data.details?.error;
            problems.push(`用例失败 ${data.name}${cause?.message ? ` · ${cause.message}` : ''}`);
        }
        const deferred = data.skip !== undefined || data.todo !== undefined;
        if (deferred) {
            const kind = check ? '检查' : scenario ? '场景' : '用例';
            problems.push(`${kind}跳过或待办 ${check ?? scenario ?? data.name}`);
        }
        if (check) {
            if (!required.has(check)) problems.push(`检查未列入验收基线 ${check}`);
            if (seenChecks.has(check)) problems.push(`检查重复登记 ${check}`);
            seenChecks.add(check);
            if (!deferred && type === 'test:pass') passedChecks.add(check);
        }
        if (!scenario) continue;
        if (seen.has(scenario)) problems.push(`场景重复登记 ${scenario}`);
        seen.add(scenario);
        if (!deferred && type === 'test:pass') passed.add(scenario);
    }
    for (const scenario of [...requiredScenarios, ...supplementalScenarios]) {
        if (!seen.has(scenario)) problems.push(`缺少回归场景 ${scenario}`);
    }
    for (const check of required) {
        if (!seenChecks.has(check)) problems.push(`缺少回归检查 ${check}`);
    }
    return {
        passed,
        problems,
        checksPassed: [...passedChecks].filter(check => required.has(check)).length,
        checksRequired: required.size,
    };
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
    const { required: requiredScenarios, supplemental: supplementalScenarios } = expectedScenarios(moduleName);
    const files = [file];
    if (moduleName === 'agy_hub_web_1531') {
        files.push(path.join(root, 'tests/test_hub_1531_locale.js'), path.join(root, 'tests/test_hub_1531_market.js'));
    } else if (moduleName === 'agy_hub_web_1532') {
        files.push(path.join(root, 'tests/test_hub_1532_locale.js'), path.join(root, 'tests/test_hub_1532_market.js'));
    }
    const { passed, problems, checksPassed, checksRequired } = await checkScenarios(run({ files }), moduleName);
    const passedRequired = requiredScenarios.filter(scenario => passed.has(scenario)).length;
    const counts = `必需场景 ${passedRequired}/${requiredScenarios.length}，回归检查 ${checksPassed}/${checksRequired}`;
    if (problems.length) {
        throw Error(`门禁失败（${counts}）\n${problems.join('\n')}`);
    }
    console.log(`[hub-upgrade] ${counts} 通过`);
    for (const scenario of requiredScenarios) {
        if (passed.has(scenario)) console.log(`  ${scenario}`);
    }
    for (const scenario of supplementalScenarios) console.log(`  ${scenario}（专项）`);
}

if (require.main === module) {
    main(process.argv.slice(2)).catch(error => {
        console.error(`[hub-upgrade] ${error.message}`);
        process.exitCode = 1;
    });
}

module.exports = { REQUIRED_SCENARIOS, checkScenarios };
