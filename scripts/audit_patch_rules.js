'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MODULE_PATHS = {
    out_main: 'out/main.js',
    jetski_main: 'out/jetskiAgent/main.js',
    workbench: 'out/vs/workbench/workbench.desktop.main.js',
    antigravity_extension: 'extensions/antigravity/dist/extension.js',
};

function countOccurrences(content, source) {
    if (!source) return 0;
    let count = 0;
    let offset = 0;
    while ((offset = content.indexOf(source, offset)) !== -1) {
        count += 1;
        offset += source.length;
    }
    return count;
}

function validateRuleDocument(rules) {
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
        return ['规则文件顶层必须是模块对象'];
    }
    const errors = [];
    const expectedModules = new Set(Object.keys(MODULE_PATHS));
    for (const moduleName of Object.keys(rules)) {
        if (!expectedModules.has(moduleName)) errors.push(`未知规则模块: ${moduleName}`);
    }
    for (const moduleName of expectedModules) {
        if (!Object.hasOwn(rules, moduleName)) {
            errors.push(`缺少规则模块: ${moduleName}`);
            continue;
        }
        const moduleRules = rules[moduleName];
        if (!Array.isArray(moduleRules)) {
            errors.push(`${moduleName}: 规则列表不是数组`);
            continue;
        }
        const seenSources = new Map();
        moduleRules.forEach((pair, index) => {
            if (!Array.isArray(pair) || pair.length !== 2
                || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') {
                errors.push(`${moduleName}: 第 ${index + 1} 条规则必须是二元字符串数组`);
                return;
            }
            const source = pair[0];
            if (source.length === 0) {
                errors.push(`${moduleName}: 第 ${index + 1} 条规则的 source 不能为空`);
                return;
            }
            if (seenSources.has(source)) {
                errors.push(`${moduleName}: 第 ${index + 1} 条规则重复 source（首次为第 ${seenSources.get(source) + 1} 条）: ${preview(source)}`);
                return;
            }
            seenSources.set(source, index);
        });
    }
    return errors;
}

function auditRules(sampleDir, rules) {
    const modules = {};
    const errors = validateRuleDocument(rules);
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
        return { ok: false, errors, modules };
    }
    for (const [moduleName, relative] of Object.entries(MODULE_PATHS)) {
        const filepath = path.join(sampleDir, relative);
        const moduleRules = rules[moduleName];
        if (!Array.isArray(moduleRules)) continue;
        if (!fs.existsSync(filepath)) {
            errors.push(`${moduleName}: 缺少样本文件 ${relative}`);
            continue;
        }
        const content = fs.readFileSync(filepath, 'utf8');
        if (/^\/\* zh-hans-patched/.test(content)) {
            errors.push(`${moduleName}: 样本已打补丁，无法审计原始源文本`);
            continue;
        }

        const seenSources = new Set();
        const sources = moduleRules.flatMap((pair, index) => {
            if (!Array.isArray(pair) || pair.length !== 2
                || typeof pair[0] !== 'string' || typeof pair[1] !== 'string'
                || pair[0].length === 0 || seenSources.has(pair[0])) return [];
            seenSources.add(pair[0]);
            return [{ index, source: pair[0], occurrences: countOccurrences(content, pair[0]) }];
        });
        const zeroMatches = sources.filter(item => item.occurrences === 0);
        const multiMatches = sources.filter(item => item.occurrences > 1);
        modules[moduleName] = {
            ruleCount: moduleRules.length,
            sourceOccurrences: sources.reduce((total, item) => total + item.occurrences, 0),
            zeroMatchCount: zeroMatches.length,
            multiMatchCount: multiMatches.length,
            zeroMatches,
            multiMatches,
            sources,
        };
    }
    return { ok: errors.length === 0 && Object.values(modules).every(item => item.zeroMatchCount === 0), errors, modules };
}

function parseArgs(argv) {
    const options = { json: false };
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        if (arg === '--json') options.json = true;
        else if (arg === '--sample-dir' || arg === '--rules') {
            const value = argv[++index];
            if (!value || value.startsWith('--')) throw new Error(`${arg} 缺少路径参数`);
            if (arg === '--sample-dir') options.sampleDir = value;
            else options.rulesPath = value;
        }
        else throw new Error(`未知参数: ${arg}`);
    }
    return options;
}

function preview(source) {
    return JSON.stringify(source.length > 120 ? `${source.slice(0, 117)}...` : source);
}

function printText(result) {
    for (const [moduleName, report] of Object.entries(result.modules)) {
        console.log(`${moduleName}: rules=${report.ruleCount}, source_occurrences=${report.sourceOccurrences}, zero_matches=${report.zeroMatchCount}, multi_matches=${report.multiMatchCount}`);
        for (const item of report.zeroMatches) console.log(`  zero #${item.index + 1}: ${preview(item.source)}`);
        for (const item of report.multiMatches) console.log(`  multi #${item.index + 1} (${item.occurrences}): ${preview(item.source)}`);
    }
    for (const error of result.errors) console.error(`error: ${error}`);
    console.log('说明: 这是规则源文本的静态出现次数审计，不是 UI 汉化覆盖率或真实界面验收。');
}

function main() {
    let options;
    try {
        options = parseArgs(process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 2;
        return;
    }
    const sampleValue = options.sampleDir
        || process.env.ANTIGRAVITY_SAMPLE_DIR
        || process.env.ANTIGRAVITY_252_SAMPLE_DIR;
    if (!sampleValue) {
        console.error('缺少样本目录：使用 --sample-dir <resources/app> 或设置 ANTIGRAVITY_SAMPLE_DIR。');
        process.exitCode = 2;
        return;
    }

    const projectRoot = path.resolve(__dirname, '..');
    const sampleDir = path.resolve(sampleValue);
    const rulesPath = path.resolve(options.rulesPath || path.join(projectRoot, 'translations', 'patch_rules.json'));
    let result;
    try {
        const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
        result = auditRules(sampleDir, rules);
    } catch (error) {
        result = { ok: false, errors: [error.message], modules: {} };
    }
    if (options.json) console.log(JSON.stringify(result, null, 2));
    else printText(result);
    if (!result.ok) process.exitCode = 1;
}

if (require.main === module) main();

module.exports = { MODULE_PATHS, auditRules, countOccurrences, validateRuleDocument };
