#!/usr/bin/env node

/**
 * scripts/audit_untranslated_ui.js
 *
 * Antigravity IDE 2.6.0+ UI 深度未汉化审计工具
 * 内置先进的伪阳性过滤引擎 (isBlockedPseudoPositive)，
 * 自动识别提取真实界面属性、弹窗提示、状态流文本，并核验是否已被当前补丁规则覆盖。
 */

const fs = require('fs');
const path = require('path');
const rulesLoader = require('../rules_loader');

// 伪阳性过滤引擎（从成熟实践迁移并增强，确保自包含且零外部依赖）
function isBlockedPseudoPositive(text) {
    if (typeof text !== 'string' || text.trim().length < 3) return true;
    const str = text.trim();

    // 排除 CSS 选择器、类名、样式声明
    if (/^[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+){0,2}(?:\s*;\s*[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+){0,2})+$/.test(str)) return true;
    const sections = /^(?:general|appearance|notifications|permissions|models|customizations|browser|developer|shortcuts|advanced|editor|plugins|security)$/;
    const words = str.toLowerCase().split(/\s+/);
    if (words.length >= 3 && words.every(word => sections.test(word))) return true;

    // 排除调试与日志标识
    if (/^\[(?:Selection|Language Server|Trace|Monaco|Debugger|IPC|Buffer|Worker|Transport)\]/i.test(str)) return true;
    if (/^(?:console\.(?:log|error|warn|debug|info)|Uncaught\s+[A-Za-z]+Error:|Assertion\s+failed:)/i.test(str)) return true;

    // 排除 JS 关键字与声明
    if (/^(?:return\s*\(?|import\s+[\{A-Za-z]|export\s+[\{A-Za-z]|(?:const|let|var)\s+[A-Za-z]|function\s*[\(A-Za-z]|class\s+[A-Za-z])/i.test(str)) return true;
    if (/=>|===|!==|\$\{.*?\}|<\/?[a-z0-9_-]+>|__esModule|\.\s*(?:prototype|toString|valueOf)\b|\b(?:toString|valueOf)\s*\(/i.test(str)) return true;

    // 排除 URL 与文件路径
    if (/^(?:[a-z][a-z0-9+.-]*:\/\/|\/|[a-zA-Z]:\\)/i.test(str)) return true;

    // 排除 API / IPC 端点
    if (/^(?:tools\/(?:list|call)|resources\/(?:list|read)|prompts\/(?:list|get)|(?:window|renderer):[a-z0-9_-]+)$/i.test(str)) return true;

    // 排除短驼峰命名与变量名
    if (/^[a-z]+[A-Z0-9][a-zA-Z0-9]*$/.test(str) && str.length < 35) return true;

    // 排除全大写常量或环境配置
    if (/^[A-Z0-9_]{3,}$/.test(str)) return true;

    // 排除纯符号/纯数字/空白
    if (/^[\d.\-_+~#*&%$@!|/\\:;,\s]+$/.test(str)) return true;

    return false;
}

// 检查是否包含有效英文字符
function hasMeaningfulEnglish(text) {
    if (!text || typeof text !== 'string') return false;
    const cleaned = text
        .replace(/(?:[a-z][a-z0-9+.-]*:\/\/\S+|(?:^|\s)\/\S+|\b[A-Z]:\\\S+)/gi, ' ')
        .replace(/\b(?:Gemini\s+[\d.]+(?:\s+(?:Flash|Pro))?|(?:Claude\s+)?(?:Opus|Sonnet|Haiku)\s+[\d.]+|GPT(?:-OSS)?(?:\s+[\d.]+[a-z-]*)?)\b/gi, ' ')
        .replace(/\b(?:Antigravity|IDE|Flash|Pro|Ultra|MCP|WSL|JSON|PDF|MB|GB|ms|Token|tokens|CONFIGURATION_ERROR|Rust)\b/g, ' ');
    return /[A-Za-z]{3,}/.test(cleaned);
}

// 从源码中提取高可信度 UI 候选文本
function extractUiCandidates(source) {
    const candidates = new Set();

    // 1. UI 属性匹配：title, label, placeholder, tooltip, description, children, aria-label
    const attrRegex = /(?:title|label|placeholder|tooltip|description|aria-label|children)\s*:\s*(["'`])((?:\\.|(?!\1)[^\r\n\\])+)\1/g;
    let match;
    while ((match = attrRegex.exec(source)) !== null) {
        const text = match[2].trim();
        if (text && !isBlockedPseudoPositive(text) && hasMeaningfulEnglish(text)) {
            candidates.add(text);
        }
    }

    // 2. JSX / 模板标签内容：>Some UI Text<
    const tagRegex = />([A-Z][A-Za-z0-9 ,.?!':;()_-]{2,80})</g;
    while ((match = tagRegex.exec(source)) !== null) {
        const text = match[1].trim();
        if (text && !isBlockedPseudoPositive(text) && hasMeaningfulEnglish(text)) {
            candidates.add(text);
        }
    }

    return [...candidates];
}

function parseArgs() {
    const args = process.argv.slice(2);
    let sampleDir = null;
    let jsonOutput = false;

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--sample-dir' && args[i + 1]) {
            sampleDir = args[i + 1];
            i++;
        } else if (args[i] === '--json') {
            jsonOutput = true;
        }
    }

    if (!sampleDir) {
        // 自动探测临时样本目录或本地安装
        const candidatePaths = [
            'C:/Users/sl-ya/AppData/Local/Temp/ag260-T07-da6325cea9/t08/clean-sample',
            path.join(process.env.LOCALAPPDATA || '', 'Programs/Antigravity IDE/resources/app')
        ];
        for (const p of candidatePaths) {
            if (fs.existsSync(p)) {
                sampleDir = p;
                break;
            }
        }
    }

    return { sampleDir, jsonOutput };
}

function main() {
    const { sampleDir, jsonOutput } = parseArgs();

    if (!sampleDir || !fs.existsSync(sampleDir)) {
        console.error('错误: 未找到可供审计的干净样本或安装目录，请使用 --sample-dir <dir> 指定。');
        process.exit(1);
    }

    const packageRoot = path.join(__dirname, '..');
    const { rules: allRules } = rulesLoader.loadRuleSet(packageRoot);

    const bundleFiles = {
        jetski_main: 'out/jetskiAgent/main.js',
        workbench: 'out/vs/workbench/workbench.desktop.main.js',
        agy_hub_web: 'agy_hub_web/main.js',
        out_main: 'out/main.js'
    };

    const auditReport = {};
    let totalCandidates = 0;
    let totalCovered = 0;
    let totalResidual = 0;

    for (const [bName, relPath] of Object.entries(bundleFiles)) {
        const filePath = path.join(sampleDir, relPath);
        if (!fs.existsSync(filePath)) continue;

        const source = fs.readFileSync(filePath, 'utf8');
        const bRules = allRules[bName] || [];

        const candidates = extractUiCandidates(source);
        const covered = [];
        const missing = [];

        for (const cand of candidates) {
            // 判断是否被某条规则覆盖：
            // 如果某条规则的 target 包含 cand，且 replacement 将 cand 替换为了中文，则判定为已覆盖
            let isCovered = false;
            for (const [target, rep] of bRules) {
                if (target.includes(cand) && rep.includes(cand) === false && /[\u4e00-\u9fa5]/.test(rep)) {
                    isCovered = true;
                    break;
                }
            }

            if (isCovered) {
                covered.push(cand);
            } else {
                missing.push(cand);
            }
        }

        auditReport[bName] = {
            total: candidates.length,
            covered: covered.length,
            missing: missing.length,
            coverage: candidates.length > 0 ? ((covered.length / candidates.length) * 100).toFixed(1) + '%' : '100%',
            topMissing: missing.slice(0, 15)
        };

        totalCandidates += candidates.length;
        totalCovered += covered.length;
        totalResidual += missing.length;
    }

    const overallCoverage = totalCandidates > 0 ? ((totalCovered / totalCandidates) * 100).toFixed(1) + '%' : '100%';

    if (jsonOutput) {
        console.log(JSON.stringify({
            overall: { totalCandidates, totalCovered, totalResidual, overallCoverage },
            bundles: auditReport
        }, null, 2));
    } else {
        console.log('\n================ UI 汉化覆盖度与残余深度审计报告 ================');
        console.log(`样本目录: ${sampleDir}`);
        console.log(`审计 Bundle 数量: ${Object.keys(auditReport).length}`);
        console.log(`候选 UI 词条总量: ${totalCandidates}`);
        console.log(`已覆盖汉化词条数: ${totalCovered}`);
        console.log(`未覆盖残余词条数: ${totalResidual}`);
        console.log(`总体估算覆盖率:   ${overallCoverage}`);
        console.log('-----------------------------------------------------------------');

        for (const [bName, stats] of Object.entries(auditReport)) {
            console.log(`\n[${bName}]`);
            console.log(`  候选词数: ${stats.total} | 已覆盖: ${stats.covered} | 未覆盖: ${stats.missing} | 覆盖率: ${stats.coverage}`);
            if (stats.topMissing.length > 0) {
                console.log('  高频未汉化残余抽样 (前 5 条):');
                for (const m of stats.topMissing.slice(0, 5)) {
                    console.log(`    - "${m}"`);
                }
            } else {
                console.log('  已无明显高价值未汉化残余！');
            }
        }
        console.log('=================================================================\n');
    }
}

if (require.main === module) {
    main();
}

module.exports = { isBlockedPseudoPositive, extractUiCandidates };
