'use strict';

const cp = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_UPSTREAM = path.resolve(REPO_ROOT, '..', 'antigravity2-cn');
const TARGET_ROOT = path.join(REPO_ROOT, 'vendor', 'upstream-core');

const LIB_FILES = Object.freeze([
    'lib/constants.js',
    'lib/dictionary.js',
    'lib/composite-errors.js',
    'lib/runtime-audit.js',
    'lib/runtime-labels.js',
    'lib/static-ui-labels.js',
    'lib/renderer.js',
]);

const TITLE_PROMPT_KEYS = Object.freeze([
    'CONVERSATION_TITLE_PROMPT_2310',
    'LOCALIZED_CONVERSATION_TITLE_PROMPT_2310',
    'SUBAGENT_ROLE_DESCRIPTION',
    'LOCALIZED_SUBAGENT_ROLE_DESCRIPTION',
    'TOOL_SUMMARY_DESCRIPTION',
    'LOCALIZED_TOOL_SUMMARY_DESCRIPTION',
    'COMMAND_TOOL_SUMMARY_DESCRIPTION',
    'LOCALIZED_COMMAND_TOOL_SUMMARY_DESCRIPTION',
    'UPDATE_FOCUS_DESCRIPTION',
    'LOCALIZED_UPDATE_FOCUS_DESCRIPTION',
    'UPDATE_STEPS_TITLE_DESCRIPTION',
    'LOCALIZED_UPDATE_STEPS_TITLE_DESCRIPTION',
    'BROWSER_INTENTION_DESCRIPTION',
    'LOCALIZED_BROWSER_INTENTION_DESCRIPTION',
]);

function extractUpstreamTitlePrompts(upstreamRoot) {
    const modPath = path.join(upstreamRoot, 'lib', 'title-prompt.js');
    delete require.cache[require.resolve(modPath)];
    const mod = require(modPath);
    const extracted = {};
    for (const key of TITLE_PROMPT_KEYS) {
        if (typeof mod[key] !== 'string' || !mod[key]) {
            throw new Error(`Missing upstream title prompt constant: ${key}`);
        }
        extracted[key] = mod[key];
    }
    return Buffer.from(JSON.stringify(extracted, null, 2) + '\n', 'utf8');
}

function sha256(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

function parseArgs(argv) {
    let from = DEFAULT_UPSTREAM;
    let checkOnly = false;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--from') {
            if (!argv[i + 1]) throw new Error('--from requires a path');
            from = path.resolve(argv[++i]);
        } else if (arg === '--check') {
            checkOnly = true;
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return { from, checkOnly };
}

function collectUpstreamFiles(upstreamRoot) {
    if (!fs.existsSync(upstreamRoot) || !fs.statSync(upstreamRoot).isDirectory()) {
        throw new Error(`Upstream repository not found: ${upstreamRoot}`);
    }
    const files = [...LIB_FILES];

    const dictsDir = path.join(upstreamRoot, 'dicts');
    if (!fs.existsSync(dictsDir)) throw new Error(`Missing upstream dicts/: ${dictsDir}`);
    for (const name of fs.readdirSync(dictsDir).filter(f => f.endsWith('.json')).sort()) {
        files.push(path.posix.join('dicts', name));
    }

    const rendererDir = path.join(upstreamRoot, 'lib', 'renderer');
    if (!fs.existsSync(rendererDir)) throw new Error(`Missing upstream lib/renderer/: ${rendererDir}`);
    for (const name of fs.readdirSync(rendererDir).filter(f => f.endsWith('.js')).sort()) {
        files.push(path.posix.join('lib', 'renderer', name));
    }

    for (const rel of files) {
        const abs = path.join(upstreamRoot, rel);
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
            throw new Error(`Missing required upstream file: ${rel}`);
        }
    }
    return files;
}

function readUpstreamCommit(upstreamRoot) {
    try {
        return cp.execFileSync('git', ['-C', upstreamRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    } catch {
        return 'unknown';
    }
}

function syncUpstreamCore({ from = DEFAULT_UPSTREAM, targetRoot = TARGET_ROOT, checkOnly = false } = {}) {
    const files = collectUpstreamFiles(from);
    const upstreamCommit = readUpstreamCommit(from);
    const manifestEntries = {};

    if (checkOnly) {
        const manifestPath = path.join(targetRoot, 'sync-manifest.json');
        if (!fs.existsSync(manifestPath)) throw new Error(`Missing sync manifest: ${manifestPath}`);
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const drifted = [];
        for (const rel of files) {
            const upstreamBytes = Buffer.from(fs.readFileSync(path.join(from, rel), 'utf8').replace(/\r\n/g, '\n'), 'utf8');
            const targetPath = path.join(targetRoot, rel);
            if (!fs.existsSync(targetPath)) {
                drifted.push(`missing:${rel}`);
                continue;
            }
            const localBytes = Buffer.from(fs.readFileSync(targetPath, 'utf8').replace(/\r\n/g, '\n'), 'utf8');
            if (!upstreamBytes.equals(localBytes)) drifted.push(`changed:${rel}`);
        }
        const expectedSet = new Set(files);
        for (const sub of ['dicts', 'lib']) {
            const subDir = path.join(targetRoot, sub);
            if (!fs.existsSync(subDir)) continue;
            const walk = (dir, prefix) => {
                for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                    const rel = path.posix.join(prefix, entry.name);
                    const full = path.join(dir, entry.name);
                    if (entry.isDirectory()) walk(full, rel);
                    else if (entry.isFile() && !expectedSet.has(rel)) drifted.push(`extra:${rel}`);
                }
            };
            walk(subDir, sub);
        }
        const expectedPrompts = extractUpstreamTitlePrompts(from);
        const localPromptsPath = path.join(targetRoot, 'title-prompts.json');
        if (!fs.existsSync(localPromptsPath)) drifted.push('missing:title-prompts.json');
        else if (!expectedPrompts.equals(Buffer.from(fs.readFileSync(localPromptsPath, 'utf8').replace(/\r\n/g, '\n'), 'utf8'))) drifted.push('changed:title-prompts.json');
        return { upstreamCommit, manifestCommit: manifest.upstreamCommit, drifted, filesCount: files.length + 1 };
    }

    // Clean target directories before writing so deleted upstream files do not linger.
    for (const sub of ['dicts', 'lib']) {
        fs.rmSync(path.join(targetRoot, sub), { recursive: true, force: true });
    }
    fs.mkdirSync(targetRoot, { recursive: true });

    for (const rel of files) {
        const src = path.join(from, rel);
        const dst = path.join(targetRoot, rel);
        const bytes = Buffer.from(fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n'), 'utf8');
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, bytes);
        manifestEntries[rel] = { bytes: bytes.length, sha256: sha256(bytes) };
    }

    const titlePromptsBytes = extractUpstreamTitlePrompts(from);
    fs.writeFileSync(path.join(targetRoot, 'title-prompts.json'), titlePromptsBytes);
    manifestEntries['title-prompts.json'] = { bytes: titlePromptsBytes.length, sha256: sha256(titlePromptsBytes) };

    const manifest = {
        schemaVersion: 1,
        upstreamRepo: 'antigravity2-cn',
        upstreamCommit,
        fileCount: files.length + 1,
        files: manifestEntries,
    };
    fs.writeFileSync(path.join(targetRoot, 'sync-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

    // Verify synced DOM fallback engine compiles cleanly.
    const rendererPath = path.join(targetRoot, 'lib', 'renderer.js');
    delete require.cache[require.resolve(rendererPath)];
    const { generateJs } = require(rendererPath);
    const compiled = generateJs();
    new vm.Script(compiled);

    return { upstreamCommit, filesCount: files.length + 1, compiledBytes: compiled.length };
}

if (require.main === module) {
    try {
        const args = parseArgs(process.argv.slice(2));
        const result = syncUpstreamCore(args);
        if (args.checkOnly) {
            if (result.drifted.length) {
                console.error(`[sync-upstream] 检测到 ${result.drifted.length} 处上游漂移：${result.drifted.slice(0, 10).join(', ')}`);
                process.exitCode = 1;
            } else {
                console.log(`[sync-upstream] 一致（${result.filesCount} 个文件，上游 ${result.upstreamCommit.slice(0, 8)}）`);
            }
        } else {
            console.log(`[sync-upstream] 已单向同步 ${result.filesCount} 个文件（上游 ${result.upstreamCommit.slice(0, 8)}），DOM 引擎语法校验通过（${result.compiledBytes} bytes）`);
        }
    } catch (error) {
        console.error(`[sync-upstream] 失败：${error.message}`);
        process.exitCode = 1;
    }
}

module.exports = { syncUpstreamCore, TARGET_ROOT, LIB_FILES };
