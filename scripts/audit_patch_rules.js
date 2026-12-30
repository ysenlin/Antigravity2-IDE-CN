'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { NATIVE_MODULE_PATHS, MODULE_PATHS, isHubModule, moduleSamplePath, loadRuleSet, validateRuleDocument } = require('../rules_loader');
const { literalPattern, normalizeExactRules } = require('../patch_core');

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

function findRuleOverlaps(moduleRules) {
    const overlaps = [];
    for (let i = 0; i < moduleRules.length; i += 1) {
        const longer = moduleRules[i]?.[0];
        if (typeof longer !== 'string' || longer.length === 0) continue;
        for (let j = 0; j < moduleRules.length; j += 1) {
            if (i === j) continue;
            const shorter = moduleRules[j]?.[0];
            if (typeof shorter !== 'string' || shorter.length === 0) continue;
            if (longer.includes(shorter)) {
                overlaps.push({
                    longerIndex: i,
                    shorterIndex: j,
                    longer,
                    shorter,
                });
            }
        }
    }
    return overlaps;
}

function traceNativeConsumption(content, moduleRules) {
    const normalized = normalizeExactRules(content, moduleRules);
    const consumed = new Map();
    if (normalized.length) {
        const pattern = literalPattern(new Map(normalized).keys());
        content.replace(pattern, source => {
            consumed.set(source, (consumed.get(source) || 0) + 1);
            return source;
        });
    }
    return normalized.map(([source], index) => ({
        index,
        expected: countOccurrences(content, source),
        consumed: consumed.get(source) || 0,
    }));
}

function auditRules(sampleDir, rules, locations = {}) {
    const modules = {};
    const errors = validateRuleDocument(rules);
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
        return { ok: false, errors, modules };
    }
    const moduleNames = [
        ...Object.keys(NATIVE_MODULE_PATHS),
        ...Object.keys(rules).filter(isHubModule),
    ];
    for (const moduleName of moduleNames) {
        const relative = moduleSamplePath(moduleName);
        const filepath = path.join(sampleDir, relative);
        const moduleRules = rules[moduleName];
        if (!Array.isArray(moduleRules)) continue;
        const overlaps = findRuleOverlaps(moduleRules);
        if (overlaps.length > 0) {
            errors.push(`${moduleName}: 存在 ${overlaps.length} 处规则子串重叠冲突${moduleName.startsWith('agy_hub_web') ? '，会导致 hub_loader 计数校验失败并回退' : '，须核对原生最长优先匹配的实际消费及替换语义'}`);
        }
        if (!fs.existsSync(filepath)) {
            errors.push(`${moduleName}: 缺少样本文件 ${relative}`);
            continue;
        }
        const content = fs.readFileSync(filepath, 'utf8');
        if (/^\/\* zh-hans-patched/.test(content)) {
            errors.push(`${moduleName}: 样本已打补丁，无法审计原始源文本`);
            continue;
        }

        const validPairs = moduleRules.every(pair => Array.isArray(pair)
            && pair.length === 2 && pair.every(value => typeof value === 'string') && pair[0].length > 0);
        const occurrenceRules = validPairs && !moduleName.startsWith('agy_hub_web')
            ? normalizeExactRules(content, moduleRules) : moduleRules;
        const seenSources = new Set();
        const sources = occurrenceRules.flatMap((pair, index) => {
            if (!Array.isArray(pair) || pair.length !== 2
                || typeof pair[0] !== 'string' || typeof pair[1] !== 'string'
                || pair[0].length === 0 || seenSources.has(pair[0])) return [];
            seenSources.add(pair[0]);
            const location = locations[moduleName]?.[index];
            return [{
                index,
                file: location?.file || null,
                ruleIndex: location?.ruleIndex || null,
                source: pair[0],
                occurrences: countOccurrences(content, pair[0]),
            }];
        });
        const zeroMatches = sources.filter(item => item.occurrences === 0);
        const multiMatches = sources.filter(item => item.occurrences > 1);
        const consumption = !moduleName.startsWith('agy_hub_web') && validPairs
            ? traceNativeConsumption(content, moduleRules) : [];
        const shadowedRules = consumption.filter(item => item.expected > item.consumed);
        modules[moduleName] = {
            ruleCount: moduleRules.length,
            sourceOccurrences: sources.reduce((total, item) => total + item.occurrences, 0),
            zeroMatchCount: zeroMatches.length,
            multiMatchCount: multiMatches.length,
            overlapCount: overlaps.length,
            overlaps,
            shadowedRuleCount: shadowedRules.length,
            fullyShadowedRuleCount: shadowedRules.filter(item => item.consumed === 0).length,
            shadowedRules,
            zeroMatches,
            multiMatches,
            sources,
        };
    }
    return {
        ok: errors.length === 0 && Object.values(modules).every(item => item.zeroMatchCount === 0 && (item.overlapCount || 0) === 0),
        errors,
        modules,
    };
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

function locationLabel(item) {
    if (!item.file || !item.ruleIndex) return `#${item.index + 1}`;
    return `#${item.index + 1} (${item.file}#${item.ruleIndex})`;
}

function printText(result) {
    for (const [moduleName, report] of Object.entries(result.modules)) {
        console.log(`${moduleName}: rules=${report.ruleCount}, source_occurrences=${report.sourceOccurrences}, zero_matches=${report.zeroMatchCount}, multi_matches=${report.multiMatchCount}, overlaps=${report.overlapCount || 0}`);
        for (const item of report.overlaps || []) console.log(`  overlap: #${item.longerIndex + 1} 包含 #${item.shorterIndex + 1}\n    长: ${preview(item.longer)}\n    短: ${preview(item.shorter)}`);
        for (const item of report.shadowedRules || []) console.log(`  shadowed #${item.index + 1}: expected=${item.expected}, consumed=${item.consumed}`);
        for (const item of report.zeroMatches) console.log(`  zero ${locationLabel(item)}: ${preview(item.source)}`);
        for (const item of report.multiMatches) console.log(`  multi ${locationLabel(item)} (${item.occurrences}): ${preview(item.source)}`);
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
    let result;
    try {
        if (options.rulesPath) {
            const rulesPath = path.resolve(options.rulesPath);
            const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
            result = auditRules(sampleDir, rules);
        } else {
            const ruleSet = loadRuleSet(projectRoot);
            result = auditRules(sampleDir, ruleSet.rules, ruleSet.locations);
        }
    } catch (error) {
        result = { ok: false, errors: [error.message], modules: {} };
    }
    if (options.json) console.log(JSON.stringify(result, null, 2));
    else printText(result);
    if (!result.ok) process.exitCode = 1;
}

if (require.main === module) main();

module.exports = { MODULE_PATHS, auditRules, countOccurrences, loadRuleSet, validateRuleDocument, traceNativeConsumption };
