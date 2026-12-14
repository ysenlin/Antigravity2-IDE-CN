'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = '4a38a0567448af8f1f04aa731876f25df6edc32028561b39669ae9259898c1a5';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1530;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1530_SAMPLE;

function compileSample() {
    const candidate = compileHubSource(fs.readFileSync(samplePath), rules, sourceSha256, rules.map(() => 1));
    assert.equal(sha(candidate), profile.cacheSha256);
    return candidate.toString('utf8');
}

function fragment(source, start, end) {
    const from = source.indexOf(start);
    assert.ok(from >= 0, start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(to >= 0, end);
    return source.slice(from, to);
}

test('agy 1.5.30 selects its exact frontend identity and retains the last accepted 1.5.27 profile', () => {
    assert.equal(profile?.rulesModule, 'agy_hub_web_1530');
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.notEqual(profile.cacheSha256, sourceSha256);
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1527' &&
        entry.sourceSha256 === '7a6384198265e84911c286218414bc226a31a344412497131123e0f21dbd4771' &&
        entry.cacheSha256 === '3add199f8073f0a7a49bdfac3a8e8d98407595ee0e8b773cda2f8c53270c85ed'));
});

test('agy 1.5.30 rules have zero unapproved free-identifier, ternary, template or call drift', () => {
    const JS_BUILTINS = new Set([
        'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete',
        'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import',
        'in', 'instanceof', 'let', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true',
        'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'of', 'get', 'set', 'async',
        'Object', 'Array', 'String', 'Number', 'Boolean', 'Math', 'Date', 'RegExp', 'Map', 'Set',
        'Promise', 'Error', 'DOMException', 'JSON', 'Intl', 'URL', 'URLSearchParams', 'console',
        'window', 'globalThis', 'document', 'navigator', 'undefined', 'NaN', 'Infinity',
        '__agFrontendText', '_agZhI18nOverrides',
    ]);
    // Explicitly verified outer-scope bindings for the ZOd status-table injection rule
    const APPROVED_OUTER_BINDINGS = new Map([
        ['var K=(A?"Rejected":q?"Canceled":G?"Interrupted":void 0)||(l&&J==="Running"?"Ran":J);l=f?.interaction', new Set(['c', 'N', 'p', 'D'])],
    ]);
    const violations = [];
    for (let i = 0; i < rules.length; i++) {
        const [from, to] = rules[i];
        const allowed = APPROVED_OUTER_BINDINGS.get(from) || new Set();
        const isDeclaredInRule = id => {
            const esc = id.replace(/\$/g, '\\$');
            return new RegExp(`(?<![.\\w$])${esc}(?![\\w$])`).test(from)
                || new RegExp(`(?:function|const|let|var)\\s+${esc}\\b`).test(to)
                || JS_BUILTINS.has(id)
                || allowed.has(id);
        };
        // 1. Check all `${...}` template expressions in `to`
        for (const m of to.matchAll(/\$\{([^}]+)\}/g)) {
            const stripped = m[1].replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
            for (const im of stripped.matchAll(/(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
                if (!isDeclaredInRule(im[1])) violations.push({ i, kind: 'template-drift', id: im[1], expr: m[1] });
            }
        }
        // 2. Check all ternary `? ident :` and calls `ident(` outside strings
        const noStrings = to.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
        for (const m of noStrings.matchAll(/\?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*:/g)) {
            if (!isDeclaredInRule(m[1])) violations.push({ i, kind: 'ternary-drift', id: m[1] });
        }
        for (const m of noStrings.matchAll(/(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
            if (!isDeclaredInRule(m[1])) violations.push({ i, kind: 'call-drift', id: m[1] });
        }
    }
    assert.deepEqual(violations, [], `unexpected identifier drift in agy_hub_web_1530: ${JSON.stringify(violations)}`);
});

test('[hub-upgrade:i18n-bootstrap] official agy 1.5.30 activates built-in zh-CN i18n, applies guarded overrides and falls back safely', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.30 HTTP frontend required');
    const candidate = compileSample();
    new vm.Script(candidate);
    const i18nBlock = fragment(candidate, 'var sMe="en en-XA', ';function KMe(');

    const makeJMe = documentElement => {
        const ctx = vm.createContext({
            URL, URLSearchParams, Intl, RegExp, Map, Set, Object, Array, Promise, Error, Date, Number, String, Math,
            console, setTimeout, clearTimeout,
            e: value => value,
            document: { currentScript: null, scripts: [], documentElement },
        });
        return vm.runInContext(`${i18nBlock};JMe`, ctx);
    };

    const mockCatalog = {
        '1008120315198871779': { message: '设置 → 常规 → 权限' },
        '102486051271036529': {
            message: 'Moved queued message to position $POSITION$ of $TOTAL$',
            placeholders: { position: { content: '$1' }, total: { content: '$2' } },
        },
        '1091808582459164952': {
            message: 'Authenticated as $USERNAME$',
            placeholders: { username: { content: '$1' } },
        },
        '11199938968739294': {
            message: 'Mode: $MODE$',
            placeholders: { mode: { content: '$1' } },
        },
        '1076015741389933174': {
            message: '{COUNT, plural, =1 {Show # more} other {Show # more}}',
        },
        '321830803198260463': { message: 'Drive' },
    };

    let targetGlobal = {};
    let documentElement = { lang: 'en', dir: 'ltr' };
    const fetchedUrls = [];
    const JMe = makeJMe(documentElement);

    await t.test('[hub-check:i18n-bootstrap/locale-and-catalog]', async () => {
        assert.ok(candidate.includes('X=JMe({enabled:!0,appConfigLocale:"zh-CN"})'), 'must force-enable official zh-CN i18n');
        const handle = JMe({
            enabled: true,
            appConfigLocale: 'zh-CN',
            targetGlobal,
            documentElement,
            mainScriptSrc: '/main.js?v=4a38a056',
            locationHref: 'http://127.0.0.1:43210/',
            fetchFn: async url => {
                fetchedUrls.push(url);
                return { ok: true, status: 200, json: async () => mockCatalog };
            },
        });
        // Before ready resolves, m is empty: must return empty string rather than leaking raw $PLACEHOLDER$
        assert.equal(targetGlobal.chrome.i18n.getMessage('102486051271036529', ['2', '5']), '');
        const resolvedLocale = await handle.ready;
        assert.equal(resolvedLocale, 'zh-CN');
        assert.equal(targetGlobal.chrome.i18n.getUILanguage(), 'zh-CN');
        assert.equal(documentElement.lang, 'zh-CN');
        assert.deepEqual(fetchedUrls, ['/i18n/zh-CN.json?v=4a38a056']);
    });

    await t.test('[hub-check:i18n-bootstrap/overrides-and-placeholders]', () => {
        assert.equal(targetGlobal.chrome.i18n.getMessage('1008120315198871779'), '设置 → 常规 → 权限');
        assert.equal(targetGlobal.chrome.i18n.getMessage('102486051271036529', ['2', '5']), '已将排队消息移至第 2 / 5 位');
        assert.equal(targetGlobal.chrome.i18n.getMessage('1091808582459164952', ['alice']), '已以 alice 身份认证');
        assert.equal(targetGlobal.chrome.i18n.getMessage('11199938968739294', ['规划']), '模式：规划');
        assert.equal(targetGlobal.chrome.i18n.getMessage('321830803198260463'), '云端硬盘');
        assert.equal(targetGlobal.chrome.i18n.getMessage('1076015741389933174'), '{COUNT, plural, =1 {再显示 # 项} other {再显示 # 项}}');
        assert.equal(targetGlobal.chrome.i18n.getMessage('toString'), '');
    });

    await t.test('[hub-check:i18n-bootstrap/fallback-and-unready]', async () => {
        const fbGlobal = {};
        const fbDoc = { lang: 'en', dir: 'ltr' };
        const fbJMe = makeJMe(fbDoc);
        const fbHandle = fbJMe({
            enabled: true,
            appConfigLocale: 'zh-CN',
            targetGlobal: fbGlobal,
            documentElement: fbDoc,
            mainScriptSrc: '/main.js?v=4a38a056',
            locationHref: 'http://127.0.0.1:43210/',
            fetchFn: async url => {
                if (url.includes('zh-CN.json')) return { ok: false, status: 500 };
                return { ok: true, status: 200, json: async () => mockCatalog };
            },
        });
        const resolved = await fbHandle.ready;
        assert.equal(resolved, 'en');
        assert.equal(fbGlobal.chrome.i18n.getUILanguage(), 'en');
        // Overrides must NOT pollute English fallback catalog
        assert.equal(fbGlobal.chrome.i18n.getMessage('321830803198260463'), 'Drive');
        assert.equal(fbGlobal.chrome.i18n.getMessage('11199938968739294', ['Plan']), 'Mode: Plan');
    });
});

test('[hub-upgrade:hardcoded-ui] official agy 1.5.30 localizes remaining hardcoded UI branches without breaking values or callbacks', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.30 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:hardcoded-ui/settings-and-presets]', () => {
        const effort = vm.runInNewContext(`${fragment(candidate, 'function MEc(', 'function NEc(')};MEc`);
        assert.deepEqual(['none', 'low', 'medium', 'high', 'xhigh', 'max'].map(effort), ['无', '低', '中', '高', '超高', '最高']);

        const workspacePresets = vm.runInNewContext(
            `${fragment(candidate, 'function OKc(', 'function QKc(')};({ label: OKc, desc: PKc })`
        );
        assert.equal(workspacePresets.label('newWorkspace'), '新建工作区');
        assert.equal(workspacePresets.label('noProject'), '无项目');
        assert.equal(workspacePresets.label('lastWorkspace'), '上次的工作区');
        assert.equal(workspacePresets.desc('noProject'), '不使用工作区开始，适合常规问题。');
        assert.ok(candidate.includes('label:"启用终端沙箱"'));
        assert.ok(candidate.includes('label:"终端命令自动执行"'));
        assert.ok(candidate.includes('label:"启用远程控制"'));
    });

    await t.test('[hub-check:hardcoded-ui/time-and-updates]', () => {
        const updateLabel = vm.runInNewContext(`${fragment(candidate, 'function fAa(', 'function gAa(')};fAa`);
        assert.equal(updateLabel('available for download'), '有可用更新');
        assert.equal(updateLabel('downloading'), '正在下载更新');
        assert.equal(updateLabel('ready'), '重启以更新');

        const relTime = vm.runInNewContext(
            `${fragment(candidate, 'var ubb=', '}};')}}} ;${fragment(candidate, 'var zbb={code:"en-US"', ',formatLong:')}};zbb.formatDistance`
        );
        assert.equal(relTime('xMinutes', 3, { addSuffix: true, comparison: -1 }), '3 分钟前');
        assert.equal(relTime('xHours', 2, { addSuffix: true, comparison: 1 }), '2 小时后');
    });

    await t.test('[hub-check:hardcoded-ui/side-panel-and-errors]', () => {
        const mainPart = candidate.slice(candidate.indexOf('(function(){'));
        assert.ok(!mainPart.includes('"Failed to delete plugin."'), 'all occurrences of Failed to delete plugin. must be localized');
        assert.ok(!mainPart.includes('showUploadError?.("Maximum number of attachments reached")'), 'attachment limit error must be localized');
        assert.ok(!mainPart.includes('newTabLabel:"New Browser"'), 'side-panel New Browser labels must be localized');
        assert.ok(!mainPart.includes('paneTitle:"Browser"'), 'side-panel Browser paneTitle must be localized');
        assert.ok(!mainPart.includes('"Browser is disabled by administrator"'), 'browser disabled errors must be localized');
        assert.ok(mainPart.includes('title:k?a?"智能体":"浏览器":"本机"'));
        assert.ok(mainPart.includes('fo("已复制到剪贴板")'));
        assert.ok(mainPart.includes('d.push({title:"最近文件",items:t})'));
    });
});

test('[hub-upgrade:tool-cards] official agy 1.5.30 localizes ZOd tool status table and summary renderers cleanly', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.30 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:tool-cards/zod-status-and-summaries]', () => {
        const toolRenderers = vm.runInNewContext(
            `({${fragment(candidate, 'runCommand:function(a){var b=Sf(a);', ',generic:function')}})`,
            { Sf: x => x, B2: () => '', QM: () => false }
        );
        assert.equal(
            toolRenderers.runCommand({ step: { case: 'runCommand', value: { commandLine: 'npm test' } }, metadata: { toolSummary: '运行测试' } }),
            '已运行命令：运行测试 (`npm test`)'
        );
        assert.equal(
            toolRenderers.mcpTool({ step: { case: 'mcpTool', value: { serverName: 'context7', toolCall: { name: 'query-docs' } } }, metadata: {} }),
            '已使用 MCP 工具：context7/query-docs'
        );
        assert.equal(
            toolRenderers.generateImage({ step: { case: 'generateImage', value: { prompt: 'logo' } } }),
            '已生成图片：“logo”'
        );

        // Execute the actual compiled ZOd status-label branch in VM (verifying !G and N.CortexStepStatus)
        const zodStatusFragment = fragment(
            candidate,
            'D=A?chrome.i18n.getMessage("8414797597294809934")',
            'l=f?.interaction'
        );
        const evalZodStatus = vm.runInNewContext(
            `(function({ A, q, G, l, J, p, c }) {
                const N = { CortexStepStatus: { RUNNING: 1, DONE: 2, CANCELED: 3, INTERRUPTED: 4 } };
                const chrome = { i18n: { getMessage: id => ({
                    '8414797597294809934': '已拒绝',
                    '2997875595118291487': '已取消',
                    '2149835216067769776': '已中断',
                    '7756960321360462856': '已运行',
                })[id] } };
                let D;
                ${zodStatusFragment}
                return { D, K };
            })`
        );
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Running', p: 'run_command', c: 1 }) }, { D: '正在运行命令', K: 'Running' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Ran', p: 'run_command', c: 2 }) }, { D: '已运行命令', K: 'Ran' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Read', p: 'read_file', c: 2 }) }, { D: '已读取文件', K: 'Read' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Edited', p: 'edit_file', c: 2 }) }, { D: '已编辑文件', K: 'Edited' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Wrote', p: 'write_file', c: 2 }) }, { D: '已写入文件', K: 'Wrote' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: true, l: false, J: 'Running', p: 'run_command', c: 4 }) }, { D: '已中断', K: 'Interrupted' });
    });
});

test('[hub-upgrade:dynamic-prelude] official agy 1.5.30 preserves __agFrontendText prelude and quota helpers without window side effects', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.30 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:dynamic-prelude/quota-and-no-side-effects]', () => {
        const prelude = candidate.slice(0, candidate.indexOf('(function(){'));
        assert.ok(prelude.includes('const __agFrontendText'), 'compiled candidate must include __agFrontendText prelude');

        const origNotification = function OrigNotification() {};
        const fakeWindow = { Notification: origNotification };
        const ctx = vm.createContext({ window: fakeWindow });
        vm.runInContext(
            `${prelude}
            globalThis.__quota = __agFrontendText.quota("Your plan's baseline quota will refresh in 2 hours.");
            globalThis.__quotaUnknown = __agFrontendText.quota("custom server message");
            globalThis.__quotaLabelDynamic = __agFrontendText.quotaLabel("Gemini Models Five Hour Limit Remaining");
            `,
            ctx
        );
        assert.equal(fakeWindow.Notification, origNotification);
        assert.equal(ctx.__quotaUnknown, 'custom server message');
        assert.match(ctx.__quotaLabelDynamic, /5 小时限额剩余/);
        assert.match(ctx.__quota, /2 小时\s*后刷新/);
    });
});
