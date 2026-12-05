const fs = require('fs');
const path = require('path');
const DICTS_FOLDER = 'dicts';
const CANONICAL_DICTIONARY_FILES = Object.freeze([
    'common.01-agent-task-status.json',
    'common.02-agent-progress.json',
    'common.03-conversation-actions.json',
    'common.04-editor-tools.json',
    'common.05-execution-checkpoints.json',
    'common.06-diagnostics-errors.json',
    'common.07-account-auth.json',
    'common.08-projects-scheduling.json',
    'common.09-browser-conversations.json',
    'common.10-access-notifications.json',
    'common.11-application-lifecycle.json',
    'common.12-transitional-notices.json',
    'menu_nav.json',
    'page_agents.json',
    'page_mcp_knowledge.json',
    'page_settings.01-agent-model-editor.json',
    'page_settings.02-quota-customizations.json',
    'page_settings.03-security-automation.json',
    'page_settings.04-advanced-browser.json',
    'page_settings.05-queued-permissions-appearance.json',
    'page_settings.06-application-browser-access.json',
    'page_settings.07-shortcuts-models.json',
    'page_settings.08-plugins-remote-control.json',
    'page_workspaces.json',
]);

function normalizeText(text) {
    if (!text) return "";
    return text.replace(/\s+/g, ' ')
               .trim()
               .replace(/’/g, "'")
               .replace(/‘/g, "'")
               .replace(/“/g, '"')
               .replace(/”/g, '"');
}

function validateCanonicalDictionaryFiles(files) {
    const obsolete = files.filter(file => file === 'common.json' || file === 'page_settings.json');
    if (obsolete.length > 0) {
        throw new Error(`词典旧整文件已废弃，必须使用有序分片: ${obsolete.join(', ')}`);
    }

    const missing = CANONICAL_DICTIONARY_FILES.filter(file => !files.includes(file));
    if (missing.length > 0) {
        throw new Error(`词典目录缺少必需文件: ${missing.join(', ')}`);
    }
}

function loadDictionaryFromDir(dictsDir, options = {}) {
    if (!fs.existsSync(dictsDir) || !fs.statSync(dictsDir).isDirectory()) {
        throw new Error(`词典目录不存在: ${dictsDir}`);
    }

    const totalMap = {};
    const files = fs.readdirSync(dictsDir).filter(file => file.endsWith('.json')).sort();
    if (files.length === 0) {
        throw new Error(`词典目录中没有 JSON 文件: ${dictsDir}`);
    }
    if (options.requireCanonicalFiles) {
        validateCanonicalDictionaryFiles(files);
    }

    for (const file of files) {
        const filePath = path.join(dictsDir, file);
        let data;
        try {
            data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        } catch (error) {
            throw new Error(`词典 ${file} 读取或解析失败: ${error.message}`);
        }
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error(`词典 ${file} 必须是 JSON 对象`);
        }
        for (const [k, v] of Object.entries(data)) {
            const normK = normalizeText(k);
            if (normK) {
                totalMap[normK] = v;
            }
        }
    }
    return totalMap;
}

function loadDictionary() {
    return loadDictionaryFromDir(path.join(__dirname, '..', DICTS_FOLDER), {
        requireCanonicalFiles: true,
    });
}

module.exports = {
    CANONICAL_DICTIONARY_FILES,
    normalizeText,
    validateCanonicalDictionaryFiles,
    loadDictionaryFromDir,
    loadDictionary
};
