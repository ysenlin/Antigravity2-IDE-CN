'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { loadRuleSet } = require('../rules_loader');
const localeRules = require('../translations/rules/agy_hub_web_1532/00-i18n-bootstrap-and-overrides.json');

const sourceSha256 = 'b50c9bad503ebb4d855b2b230f03ede1eceb04f122289ddad513a986b3bd2dce';
const samplePath = process.env.ANTIGRAVITY_HUB_1532_SAMPLE;
const enPath = process.env.ANTIGRAVITY_HUB_1532_EN;
const zhPath = process.env.ANTIGRAVITY_HUB_1532_ZH;
const enSha256 = 'a03cdf33e1b7d451f6551283b417aa6b359305239125d584f4b1a886a060f110';
const zhSha256 = 'b6285ddfb13a6b4533d231a8f59eb7ed8b347326b095f202e8646dd2b4ddd437';

function readCatalog(filename, expectedSha256) {
    const bytes = fs.readFileSync(filename);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expectedSha256, filename);
    return JSON.parse(bytes);
}

function fragment(source, start, end) {
    const from = source.indexOf(start);
    assert.ok(from >= 0 && source.indexOf(start, from + start.length) === -1, start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(to >= 0, end);
    return source.slice(from, to);
}

function startLocale(candidate, storageServices, fetchFn) {
    const bootstrap = fragment(candidate, 'var FYe=RegExp("^(ar|ckb', ';function d_e(');
    const call = fragment(candidate, 'X=()=>U.then(Eb=>Eb.storageService),ba=c_e(', ',ca=d(await c(V))');
    const formatter = fragment(candidate, 'var uzb=new Map,vzb=new Map,wzb=new Map;', ';var Jzb=1/30');
    const root = { lang: 'en', dir: 'ltr' };
    const warnings = [];
    const urls = [];
    const sandbox = {
        URL, URLSearchParams, AbortController, AbortSignal, setTimeout, clearTimeout,
        e: value => value,
        storageServices,
        document: {
            currentScript: null,
            scripts: [{ getAttribute: key => key === 'src' ? '/main.js?v=b50c9bad' : null }],
            documentElement: root,
        },
        location: { href: 'http://127.0.0.1:43210/?locale=fr', search: '?locale=fr' },
        navigator: { languages: ['ja', 'en'] },
        __APP_CONFIG__: { locale: 'de' },
        console: { warn: (...args) => warnings.push(args[0]) },
        fetch: async (url, options) => {
            urls.push(url);
            assert.equal(options.credentials, 'same-origin');
            return fetchFn(url);
        },
    };
    const context = vm.createContext(sandbox);
    vm.runInContext('window=globalThis', context);
    const handle = vm.runInContext(`${bootstrap};${formatter};const U=storageServices,${call};ba`, context);
    return { handle, root, urls, warnings, messages: sandbox.chrome.i18n, plural: vm.runInContext('cH', context) };
}

test('[hub-upgrade:i18n-bootstrap] agy 1.5.32 runs official async Chinese startup and guarded formatting', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.32 HTTP frontend required');
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1532;
    const sample = fs.readFileSync(samplePath);
    const candidate = compileHubSource(sample, rules, sourceSha256, rules.map(() => 1)).toString('utf8');
    new vm.Script(candidate);

    const zh = zhPath ? readCatalog(zhPath, zhSha256) : {
        '1006144710795670375': { message: 'Skill' },
        '102486051271036529': {
            message: '已将排队消息移至第 $POSITION$ 位（共 $TOTAL$ 条）',
            placeholders: { POSITION: { content: '$1' }, TOTAL: { content: '$2' } },
        },
        '321830803198260463': { message: 'Drive' },
        '3820683175532470428': { message: '"$LABEL$"', placeholders: { LABEL: { content: '$1' } } },
        '4444417941943065297': {
            message: '$START_LABEL$Fork 自$END_LABEL$$START_PARENT$已删除的对话$END_PARENT$',
            placeholders: {
                END_LABEL: { content: '$1' }, END_PARENT: { content: '$2' },
                START_LABEL: { content: '$3' }, START_PARENT: { content: '$4' },
            },
        },
        '4583106009852678898': {
            message: '{COUNT, plural, =1 {Maximum 1 attachment reached} other {Maximum # attachments reached}}',
        },
        '7902983637054759184': {
            message: '{COUNT, plural, =1 {Also saved in $START_MENU$# project$END_MENU$} other {Also saved in $START_MENU$# projects$END_MENU$}}',
            placeholders: { END_MENU: { content: '$1' }, START_MENU: { content: '$2' } },
        },
        '8791140115610647044': {
            message: 'Updated $NAME$ to $VERSION$',
            placeholders: { NAME: { content: '$1' }, VERSION: { content: '$2' } },
        },
        '9052080235966678387': { message: '未能删除插件。' },
        '9128419935182623390': {
            message: 'All plugins in this bundle are blocked by organization policy: $REASON$',
            placeholders: { REASON: { content: '$1' } },
        },
    };
    const en = enPath ? readCatalog(enPath, enSha256) : {
        '1006144710795670375': { message: 'Skill' },
        '321830803198260463': { message: 'Drive' },
    };
    const catalog = data => ({ ok: true, status: 200, json: async () => data });

    await t.test('[hub-check:i18n-bootstrap/locale-and-catalog]', async () => {
        let listener;
        const writes = [];
        const storageService = {
            get: key => {
                assert.equal(key, 'agy.locale');
                return 'ja';
            },
            onDidChange: callback => {
                listener = callback;
                return () => { listener = undefined; };
            },
            store: (key, value) => writes.push([key, value]),
            remove: key => writes.push([key]),
        };
        let provideStorage;
        const storageServices = new Promise(resolve => { provideStorage = resolve; });
        const { handle, messages, root, urls } = startLocale(candidate, storageServices, async () => catalog(zh));
        assert.equal(messages.getUILanguage(), 'zh-CN');
        assert.equal(messages.getMessage('1006144710795670375'), '');
        assert.deepEqual(urls, []);
        provideStorage({ storageService });
        assert.equal(await handle.ready, 'zh-CN');
        assert.equal(handle.enabled, true);
        assert.equal(handle.preference, null);
        assert.deepEqual(root, { lang: 'zh-CN', dir: 'ltr' });
        assert.deepEqual(Array.from(handle.supportedLocales), ['zh-CN']);
        assert.deepEqual(writes, []);
        listener({ 'agy.locale': 'de' });
        assert.equal(await handle.setLocale('en'), false);
        assert.equal(messages.getUILanguage(), 'zh-CN');
        assert.deepEqual(writes, []);
        assert.equal(await handle.setLocale('zh-CN'), true);
        assert.deepEqual(writes, [['agy.locale', 'zh-CN']]);
        assert.equal(await handle.setLocale('auto'), true);
        assert.equal(messages.getUILanguage(), 'zh-CN');
        assert.deepEqual(writes, [['agy.locale', 'zh-CN'], ['agy.locale']]);
        assert.deepEqual(urls, ['/i18n/zh-CN.json?v=b50c9bad']);
        handle.dispose();
        assert.equal(listener, undefined);
    });

    await t.test('[hub-check:i18n-bootstrap/overrides-and-placeholders]', async () => {
        const { handle, messages, plural } = startLocale(candidate, Promise.resolve({}), async () => catalog(zh));
        await handle.ready;
        assert.equal(messages.getMessage('321830803198260463'), '云端硬盘');
        assert.equal(messages.getMessage('102486051271036529', ['2', '5']), '已将排队消息移至第 2 位（共 5 条）');
        assert.equal(messages.getMessage('3820683175532470428', 'Chat v1'), '"Chat v1"');
        assert.equal(messages.getMessage('4444417941943065297', ['</b>', '</link>', '<b>', '<link>']), '<b>分叉自</b><link>已删除的对话</link>');
        assert.equal(messages.getMessage('8791140115610647044', ['Figma', '2.1.0']), '已将 Figma 更新至 2.1.0');
        const projects = messages.getMessage('7902983637054759184', ['</menu>', '<menu>']);
        assert.equal(plural(1, projects), '也保存在 <menu>1 个项目</menu> 中');
        assert.equal(plural(3, projects), '也保存在 <menu>3 个项目</menu> 中');
        const attachments = messages.getMessage('4583106009852678898');
        assert.equal(plural(1, attachments), '已达到 1 个附件的上限');
        assert.equal(plural(5, attachments), '已达到 5 个附件的上限');
        assert.equal(messages.getMessage('9052080235966678387'), '未能删除插件。');
        assert.equal(messages.getMessage('9128419935182623390', 'Custom Org / Rule_X'), '此插件包中的所有插件均被组织策略阻止：Custom Org / Rule_X');
        assert.equal(messages.getMessage('toString'), '');
        assert.equal(messages.getMessage('__proto__'), '');
        assert.equal(zh['321830803198260463'].message, 'Drive');
        handle.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/fallback-and-unready]', async () => {
        const { handle, messages, root, urls, warnings } = startLocale(candidate, Promise.resolve({}), async url =>
            url.includes('/zh-CN.json') ? { ok: false, status: 503 } : catalog(en));
        assert.equal(messages.getMessage('321830803198260463'), '');
        assert.equal(await handle.ready, 'en');
        assert.equal(messages.getUILanguage(), 'en');
        assert.equal(root.lang, 'en');
        assert.equal(messages.getMessage('321830803198260463'), 'Drive');
        assert.equal(messages.getMessage('1006144710795670375'), 'Skill');
        assert.deepEqual(urls, ['/i18n/zh-CN.json?v=b50c9bad', '/i18n/en.json?v=b50c9bad']);
        assert.ok(warnings.some(line => line.includes('HTTP 503')));
        handle.dispose();

        const missing = startLocale(candidate, Promise.resolve({}), async () =>
            catalog({ '1006144710795670375': { message: false } }));
        assert.equal(await missing.handle.ready, 'zh-CN');
        assert.equal(missing.messages.getMessage('1006144710795670375'), '');
        assert.equal(missing.messages.getMessage('321830803198260463'), '');
        missing.handle.dispose();
    });
});

function tokenSignature(message, pluralBranch = false) {
    const tokens = /\$(?:[A-Z0-9_]+\$|\d+|\$)|\{\w+\}/gi;
    const matched = message.match(tokens) ?? [];
    const remaining = message.replace(tokens, '');
    assert.doesNotMatch(remaining, /[{}$]/, message);
    if (pluralBranch) matched.push(...(remaining.match(/#/g) ?? []));
    return matched.sort();
}

function messageSignature(message) {
    const header = /^\{(\w+),\s*plural,\s*(?:offset:\s*(\d+)\s*)?/.exec(message);
    if (!header) return tokenSignature(message);
    const branches = /\s*(=-?\d+|zero|one|two|few|many|other)\s*\{((?:[^{}]|\{\w+\})*)\}/y;
    const signatures = {};
    branches.lastIndex = header[0].length;
    while (message.slice(branches.lastIndex).trim() !== '}') {
        const match = branches.exec(message);
        assert.ok(match && !Object.hasOwn(signatures, match[1]), message);
        signatures[match[1]] = tokenSignature(match[2], true);
    }
    assert.ok(Object.hasOwn(signatures, 'other'), message);
    return [header[1], header[2] ?? '0', signatures];
}

function checkOfficialCatalog(t) {
    assert.ok(enPath && zhPath, 'provide both English and Chinese catalogs');
    const en = readCatalog(enPath, enSha256);
    const zh = readCatalog(zhPath, zhSha256);
    const prefix = 'const _agZhI18nOverrides=';
    const serialized = fragment(localeRules[1][1], prefix, ';c.i18n=');
    const overrides = JSON.parse(serialized.slice(prefix.length));
    const ids = Object.keys(en).sort();
    assert.equal(ids.length, 7133);
    assert.deepEqual(Object.keys(zh).sort(), ids);
    const retainedLabels = /^(?:0px|Alt\+Enter|Bearer|Cmd\+Enter|Cookie|Ctrl\+Enter|Enter|Gemini(?: Enterprise)?|GitHub|Google Chat|Chrome|ID|Jetski Chat|MCP|OAuth|PID|PRD|Shift|SSH|URL|WSL|CLI|B|GB|KB|MB)$/i;
    const issues = [];
    let retained = 0;
    for (const id of ids) {
        const official = zh[id];
        const value = overrides[id] ?? official.message;
        try {
            assert.deepEqual(official.placeholders, en[id].placeholders);
            assert.deepEqual(messageSignature(value), messageSignature(en[id].message));
            if (Object.hasOwn(overrides, id)) assert.notEqual(value, official.message, 'redundant override');
            if (value === en[id].message || !/\p{Script=Han}/u.test(value)) {
                const letters = value.replace(/\$[A-Z0-9_]+\$/gi, '').replace(/[\p{P}\p{S}]/gu, '').trim();
                const label = value.includes('+') && !value.includes('$') ? value : letters;
                assert.ok(!label || retainedLabels.test(label), `untranslated UI: ${value}`);
                retained++;
            }
        } catch (error) {
            issues.push(`${id}: ${error.message}`);
        }
    }
    assert.deepEqual(Object.keys(overrides).filter(id => !Object.hasOwn(en, id)), []);
    assert.deepEqual(issues, []);
    if (samplePath) {
        const source = fs.readFileSync(samplePath, 'utf8');
        const called = new Set(Array.from(source.matchAll(/\bchrome\.i18n\.getMessage\((["'])([\w.-]+)\1\s*(?=[,)])/g), match => match[2]));
        assert.equal(called.size, 7071);
        assert.deepEqual([...called].filter(id => !Object.hasOwn(en, id)), []);
        assert.deepEqual(Object.keys(overrides).filter(id => !called.has(id)), []);
    }
    t.diagnostic(`${ids.length} messages, ${Object.keys(overrides).length} overrides, ${retained} retained technical or formatting entries`);
}

test('[hub-check:i18n-bootstrap/official-catalogs]', {
    skip: !enPath && !zhPath && 'provide ANTIGRAVITY_HUB_1532_EN and ANTIGRAVITY_HUB_1532_ZH',
}, checkOfficialCatalog);
