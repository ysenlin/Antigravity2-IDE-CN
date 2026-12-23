'use strict';

const defaultFs = require('node:fs');
const path = require('node:path');

const MODULE_PATHS = Object.freeze({
    out_main: 'out/main.js',
    jetski_main: 'out/jetskiAgent/main.js',
    workbench: 'out/vs/workbench/workbench.desktop.main.js',
    antigravity_extension: 'extensions/agy/dist/extension.js',
    agy_vscode_extension: 'extensions/agy/vscode/extension.js',
    // Virtual sample path; the runtime source is served by the bound agy child.
    agy_hub_web: 'agy_hub_web/main.js',
    agy_hub_web_macos150: 'agy_hub_web_macos150/main.js',
    agy_hub_web_151: 'agy_hub_web_151/main.js',
    agy_hub_web_152: 'agy_hub_web_152/main.js',
    agy_hub_web_159: 'agy_hub_web_159/main.js',
    agy_hub_web_1514: 'agy_hub_web_1514/main.js',
    agy_hub_web_1515: 'agy_hub_web_1515/main.js',
    agy_hub_web_1516: 'agy_hub_web_1516/main.js',
    agy_hub_web_1517: 'agy_hub_web_1517/main.js',
    agy_hub_web_1518: 'agy_hub_web_1518/main.js',
    agy_hub_web_1522: 'agy_hub_web_1522/main.js',
    agy_hub_web_1527: 'agy_hub_web_1527/main.js',
    agy_hub_web_1530: 'agy_hub_web_1530/main.js',
    agy_hub_web_1531: 'agy_hub_web_1531/main.js',
    agy_hub_web_1532: 'agy_hub_web_1532/main.js',
    agy_hub_web_162: 'agy_hub_web_162/main.js',
});

const INDEX_PATH = 'translations/rules/index.json';
const RULES_ROOT = 'translations/rules';
const LEGACY_RULES_PATH = 'translations/patch_rules.json';

function preview(source) {
    return JSON.stringify(source.length > 120 ? `${source.slice(0, 117)}...` : source);
}

function validateRuleDocument(rules) {
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
        return ['规则文件顶层必须是模块对象'];
    }
    const errors = [];
    const expectedModules = new Set(Object.keys(MODULE_PATHS).filter(name =>
        !name.startsWith('agy_hub_web') || Object.hasOwn(rules, name)));
    const knownModules = new Set(Object.keys(MODULE_PATHS));
    for (const moduleName of Object.keys(rules)) {
        if (!knownModules.has(moduleName)) errors.push(`未知规则模块: ${moduleName}`);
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

function readJson(fsApi, filepath) {
    let content;
    try {
        content = fsApi.readFileSync(filepath, 'utf8');
    } catch (error) {
        throw new Error(`无法读取规则文件 ${filepath}: ${error.message}`);
    }
    try {
        return JSON.parse(content);
    } catch (error) {
        throw new Error(`规则文件 JSON 无效 ${filepath}: ${error.message}`);
    }
}

function validateIndex(index) {
    if (!index || typeof index !== 'object' || Array.isArray(index)) {
        return ['规则索引顶层必须是模块对象'];
    }
    const errors = [];
    const expectedModules = new Set(Object.keys(MODULE_PATHS).filter(name =>
        !name.startsWith('agy_hub_web') || Object.hasOwn(index, name)));
    const knownModules = new Set(Object.keys(MODULE_PATHS));
    for (const moduleName of Object.keys(index)) {
        if (!knownModules.has(moduleName)) errors.push(`未知规则索引模块: ${moduleName}`);
    }
    for (const moduleName of expectedModules) {
        if (!Object.hasOwn(index, moduleName)) {
            errors.push(`规则索引缺少模块: ${moduleName}`);
            continue;
        }
        if (!Array.isArray(index[moduleName]) || index[moduleName].length === 0) {
            errors.push(`${moduleName}: 规则索引必须声明至少一个分片`);
        }
    }
    return errors;
}

function normalizeShardPath(moduleName, value) {
    if (typeof value !== 'string' || value.length === 0) {
        return `${moduleName}: 分片路径不能为空`;
    }
    if (value.includes('\\') || value.includes(':') || path.posix.isAbsolute(value)) {
        return `${moduleName}: 分片路径必须是正斜杠相对路径: ${value}`;
    }
    const parts = value.split('/');
    if (parts.some(part => part.length === 0 || part === '.' || part === '..')) {
        return `${moduleName}: 分片路径越界或包含空路径段: ${value}`;
    }
    if (path.posix.normalize(value) !== value || !value.endsWith('.json')) {
        return `${moduleName}: 非法分片路径: ${value}`;
    }
    if (!value.startsWith(`${moduleName}/`)) {
        return `${moduleName}: 分片路径必须位于 ${moduleName}/ 下: ${value}`;
    }
    return null;
}

function listJsonFiles(fsApi, rootPath, relativeDirectory = '') {
    const directoryPath = path.join(rootPath, ...relativeDirectory.split('/').filter(Boolean));
    let entries;
    try {
        entries = fsApi.readdirSync(directoryPath, { withFileTypes: true });
    } catch (error) {
        throw new Error(`无法读取规则目录 ${directoryPath}: ${error.message}`);
    }
    const files = [];
    for (const entry of entries) {
        const name = typeof entry === 'string' ? entry : entry.name;
        const relativePath = relativeDirectory ? `${relativeDirectory}/${name}` : name;
        const filepath = path.join(rootPath, ...relativePath.split('/'));
        const isSymbolicLink = typeof entry !== 'string' && typeof entry.isSymbolicLink === 'function'
            ? entry.isSymbolicLink()
            : false;
        if (isSymbolicLink) assertRealPathInside(fsApi, rootPath, filepath, `${RULES_ROOT}/${relativePath}`);
        const isDirectory = typeof entry !== 'string' && typeof entry.isDirectory === 'function'
            ? entry.isDirectory() || (isSymbolicLink && fsApi.statSync(filepath).isDirectory())
            : fsApi.statSync(filepath).isDirectory();
        if (isDirectory) {
            files.push(...listJsonFiles(fsApi, rootPath, relativePath));
        } else if (name.toLowerCase().endsWith('.json')) {
            files.push(`${RULES_ROOT}/${relativePath}`);
        }
    }
    return files;
}

function pathEscapes(basePath, targetPath) {
    const relative = path.relative(basePath, targetPath);
    return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function assertRealPathInside(fsApi, rootPath, targetPath, relativeFile) {
    if (typeof fsApi.realpathSync !== 'function') {
        throw new Error(`无法验证规则分片符号链接边界: ${relativeFile}`);
    }
    let realRootPath;
    let realTargetPath;
    try {
        realRootPath = fsApi.realpathSync(rootPath);
        realTargetPath = fsApi.realpathSync(targetPath);
    } catch (error) {
        throw new Error(`无法解析规则路径真实路径 ${relativeFile}: ${error.message}`);
    }
    if (pathEscapes(realRootPath, realTargetPath)) {
        throw new Error(`规则路径符号链接或 junction 越出规则目录: ${relativeFile}`);
    }
}

function assertShardPathInsideRules(fsApi, packageRoot, rulesRootPath, shardFile, relativeFile) {
    if (typeof fsApi.realpathSync !== 'function') return;
    let realPackageRoot;
    let realRulesRoot;
    let realShardFile;
    try {
        realPackageRoot = fsApi.realpathSync(packageRoot);
        realRulesRoot = fsApi.realpathSync(rulesRootPath);
        realShardFile = fsApi.realpathSync(shardFile);
    } catch (error) {
        throw new Error(`无法解析规则分片真实路径 ${relativeFile}: ${error.message}`);
    }
    if (pathEscapes(realPackageRoot, realRulesRoot) || pathEscapes(realRulesRoot, realShardFile)) {
        throw new Error(`规则分片符号链接或 junction 越出规则目录: ${relativeFile}`);
    }
}

function loadRuleSet(packageDir, fsApi = defaultFs) {
    const packageRoot = path.resolve(packageDir);
    const legacyPath = path.join(packageRoot, ...LEGACY_RULES_PATH.split('/'));
    if (fsApi.existsSync(legacyPath)) {
        throw new Error(`规则旧聚合源仍存在，禁止与分片混放: ${LEGACY_RULES_PATH}`);
    }

    const indexPath = path.join(packageRoot, ...INDEX_PATH.split('/'));
    const index = readJson(fsApi, indexPath);
    const indexErrors = validateIndex(index);
    if (indexErrors.length) throw new Error(indexErrors.join('; '));

    const rules = {};
    const locations = {};
    const files = [INDEX_PATH];
    const declaredFiles = new Set();
    const rulesRootPath = path.join(packageRoot, ...RULES_ROOT.split('/'));
    for (const moduleName of Object.keys(index)) {
        rules[moduleName] = [];
        locations[moduleName] = [];
        for (const shardPath of index[moduleName]) {
            const pathError = normalizeShardPath(moduleName, shardPath);
            if (pathError) throw new Error(pathError);
            const relativeFile = `${RULES_ROOT}/${shardPath}`;
            const pathKey = relativeFile.toLowerCase();
            if (declaredFiles.has(pathKey)) {
                throw new Error(`规则索引重复分片路径: ${relativeFile}`);
            }
            declaredFiles.add(pathKey);
            files.push(relativeFile);
            const shardFile = path.join(packageRoot, ...relativeFile.split('/'));
            assertShardPathInsideRules(fsApi, packageRoot, rulesRootPath, shardFile, relativeFile);
            const shard = readJson(fsApi, shardFile);
            if (!Array.isArray(shard) || shard.length === 0) {
                throw new Error(`规则分片必须是非空数组: ${relativeFile}`);
            }
            for (let indexInShard = 0; indexInShard < shard.length; indexInShard += 1) {
                rules[moduleName].push(shard[indexInShard]);
                locations[moduleName].push({ file: relativeFile, ruleIndex: indexInShard + 1 });
            }
        }
    }

    const documentErrors = validateRuleDocument(rules);
    if (documentErrors.length) throw new Error(documentErrors.join('; '));

    const actualJsonFiles = listJsonFiles(fsApi, rulesRootPath)
        .filter(relativeFile => relativeFile !== INDEX_PATH);
    const actualKeys = new Map();
    for (const relativeFile of actualJsonFiles) {
        const pathKey = relativeFile.toLowerCase();
        if (actualKeys.has(pathKey) && actualKeys.get(pathKey) !== relativeFile) {
            throw new Error(`规则目录存在大小写别名 JSON 分片: ${actualKeys.get(pathKey)}, ${relativeFile}`);
        }
        actualKeys.set(pathKey, relativeFile);
    }
    const undeclaredFiles = actualJsonFiles.filter(relativeFile => !declaredFiles.has(relativeFile.toLowerCase()));
    if (undeclaredFiles.length) {
        throw new Error(`规则目录存在未声明 JSON 分片: ${undeclaredFiles.join(', ')}`);
    }
    return { rules, locations, files };
}

module.exports = { MODULE_PATHS, validateRuleDocument, loadRuleSet };
