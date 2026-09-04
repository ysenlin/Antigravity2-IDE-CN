'use strict';

const fs = require('node:fs');
const path = require('node:path');

const REQUIRED_PATHS = [
    'AGENTS.md',
    '.agents/AGENTS.md',
    '.agents/skills/AGENTS.md',
    'translations/AGENTS.md',
    'tests/AGENTS.md',
    'scripts/AGENTS.md',
    'docs/AGENTS.md',
    'docs/architecture/CURRENT.md',
    '.agents/agents/architect.md',
    '.agents/agents/coder.md',
    '.agents/agents/reviewer.md',
    '.agents/agents/dev-bug.md',
    '.agents/skills/implementation-verification/SKILL.md',
    '.agents/skills/defect-investigation/SKILL.md',
    '.agents/skills/git-workflow/SKILL.md',
    '.agents/skills/task-writing/SKILL.md',
    '.agents/skills/code-review-checklist/SKILL.md',
    '.agents/skills/codegraph-navigation/SKILL.md',
    '.agents/skills/auditing-antigravity-localization/SKILL.md',
    '.agents/skills/releasing-antigravity-localization/SKILL.md',
];

const ROOT_ROUTES = REQUIRED_PATHS.slice(1, 8);
const POLLUTION_PATTERNS = [
    { pattern: /Factory Twin/i, label: 'Factory Twin' },
    { pattern: /mcp-tool-development/i, label: 'mcp-tool-development' },
];

function markdownFilesUnder(root, relative) {
    const directory = path.join(root, relative);
    if (!fs.existsSync(directory)) return [];
    const files = [];
    function visit(current) {
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
            const filepath = path.join(current, entry.name);
            if (entry.isDirectory()) visit(filepath);
            else if (entry.isFile() && entry.name.endsWith('.md')) files.push(filepath);
        }
    }
    visit(directory);
    return files;
}

function validateRepository(root = path.resolve(__dirname, '..')) {
    const errors = [];
    for (const relative of REQUIRED_PATHS) {
        if (!fs.existsSync(path.join(root, relative))) errors.push(`缺少关键治理文件: ${relative}`);
    }

    const rootAgentsPath = path.join(root, 'AGENTS.md');
    if (fs.existsSync(rootAgentsPath)) {
        const rootAgents = fs.readFileSync(rootAgentsPath, 'utf8');
        for (const relative of ROOT_ROUTES) {
            if (!rootAgents.includes(relative)) errors.push(`根 AGENTS.md 未路由到: ${relative}`);
        }
    }

    const governanceFiles = [
        rootAgentsPath,
        ...markdownFilesUnder(root, '.agents/agents'),
        ...markdownFilesUnder(root, '.agents/skills'),
        path.join(root, '.agents', 'AGENTS.md'),
    ].filter(filename => fs.existsSync(filename));
    for (const filename of governanceFiles) {
        const content = fs.readFileSync(filename, 'utf8');
        for (const match of content.matchAll(/\.agents\/[A-Za-z0-9_./-]+\.md/g)) {
            if (!fs.existsSync(path.join(root, match[0]))) {
                errors.push(`治理文档引用不存在: ${path.relative(root, filename)} -> ${match[0]}`);
            }
        }
        for (const { pattern, label } of POLLUTION_PATTERNS) {
            if (pattern.test(content)) {
                errors.push(`治理文档含跨项目或失效路由 ${label}: ${path.relative(root, filename)}`);
            }
        }
    }

    return { ok: errors.length === 0, checkedPaths: REQUIRED_PATHS.length, errors };
}

function main() {
    const rootIndex = process.argv.indexOf('--root');
    const root = rootIndex === -1 ? undefined : process.argv[rootIndex + 1];
    if (rootIndex !== -1 && !root) {
        console.error('[governance] error: --root 缺少目录参数');
        process.exitCode = 2;
        return;
    }
    const result = validateRepository(root && path.resolve(root));
    if (!result.ok) {
        for (const error of result.errors) console.error(`[governance] error: ${error}`);
        process.exitCode = 1;
        return;
    }
    console.log(`[governance] ok: ${result.checkedPaths} 个关键路径存在，层级路由与污染检查通过`);
}

if (require.main === module) main();

module.exports = { validateRepository };
