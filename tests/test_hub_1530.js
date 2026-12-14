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
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1530' &&
        entry.sourceSha256 === sourceSha256 &&
        entry.cacheSha256 === 'dbbaf6017444e32c72e7222f77ff753c26e82a9301da449eb297b71d70fc6b54'));
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1530' &&
        entry.sourceSha256 === sourceSha256 &&
        entry.cacheSha256 === '72e93f80c6769c7019a80b2bcf9d27326352d02e9c02e0442883f6731782ebea'));
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1530' &&
        entry.sourceSha256 === sourceSha256 &&
        entry.cacheSha256 === '23ea1c219b77f5e134b1d99e211cfd22a74355d4288c5e937244202ad01915c7'));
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
        'Object', 'Array', 'String', 'Number', 'Boolean', 'Math', 'Date', 'RegExp', 'Map', 'Set', 'WeakMap',
        'Promise', 'Error', 'DOMException', 'JSON', 'Intl', 'URL', 'URLSearchParams', 'console',
        'window', 'globalThis', 'document', 'navigator', 'undefined', 'NaN', 'Infinity',
        '__agFrontendText', '_agZhI18nOverrides',
        '_agZhEffortLabel', '_agZhModelBadge', '_agZhQuotaGroups', '_agZhQuotaDesc', '_agZhPlanText', '_agZhUpgradeBtn', '_agZhAccTitle', '_agZhStepNoun', '_agZhPermNames',
        '_agZhSystemCommands', '_agZhSystemCommandSource', '_agZhSystemCommandSearch', '_agZhSystemCommandDescription',
        '_agZhHubCatalogDescriptions', '_agZhHubCatalogDescription', '_agZhHubMarketShelves', '_agZhHubMarketShelf', '_agZhHubMarketCategory',
    ]);
    // Explicitly verified outer-scope bindings for injected rules in main_1530.js
    const APPROVED_OUTER_BINDINGS = new Map([
        ['var K=(A?"Rejected":q?"Canceled":G?"Interrupted":void 0)||(l&&J==="Running"?"Ran":J);l=f?.interaction', new Set(['c', 'N', 'p', 'D'])],
        ['g.queryMatches={label:h.labelMatch,description:h.descriptionMatch};return{item:g,score:Math.max(h.score,k.score>>2)}}', new Set(['vVb'])],
    ]);
    const violations = [];
    for (let i = 0; i < rules.length; i++) {
        const [from, to] = rules[i];
        const allowed = APPROVED_OUTER_BINDINGS.get(from) || new Set();
        const isDeclaredInRule = id => {
            const esc = id.replace(/\$/g, '\\$');
            return new RegExp(`(?<![.\\w$])${esc}(?![\\w$])`).test(from)
                || new RegExp(`(?:function|const|let|var)\\s+${esc}\\b`).test(to)
                || new RegExp(`function\\s+[A-Za-z_$][\\w$]*\\s*\\([^)]*\\b${esc}\\b`).test(to)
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

test('agy 1.5.30 i18n overrides preserve paired $PLACEHOLDER$ tokens with zero stray $', () => {
    const boot = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../translations/rules/agy_hub_web_1530/00-i18n-bootstrap-and-overrides.json'), 'utf8'));
    const match = boot[1][1].match(/const _agZhI18nOverrides=(\{[\s\S]*?\});/);
    assert.ok(match, 'missing _agZhI18nOverrides map');
    const overrides = JSON.parse(match[1]);
    const broken = [];
    for (const [id, text] of Object.entries(overrides)) {
        if (text.replace(/\$[A-Z0-9_]+\$/g, '').includes('$')) broken.push({ id, text });
    }
    assert.deepEqual(broken, [], `unpaired $ placeholder detected: ${JSON.stringify(broken)}`);
    assert.equal(overrides['2659604704542683167'], '$START_LEAD$在终端中运行$END_LEAD$$AUTH_COMMAND$$START_TRAIL$$END_TRAIL$');
    assert.equal(overrides['4444417941943065297'], '$START_LABEL$分叉自$END_LABEL$$START_PARENT$已删除对话$END_PARENT$');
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

    await t.test('[hub-check:tool-cards/step-summaries-duration-and-approvals]', () => {
        // 1. Duration formatter Yz + step noun / perm helpers
        const yzFrag = fragment(candidate, '_agZhStepNoun=n=>', ';var adb=()=>');
        const yzEnv = vm.runInNewContext(`var ${yzFrag};({ Yz, _agZhStepNoun, _agZhPermNames })`);
        assert.equal(yzEnv.Yz(45000), '45 秒');
        assert.equal(yzEnv.Yz(300000), '5 分钟');
        assert.equal(yzEnv.Yz(3900000), '1 小时 5 分钟');
        assert.equal(yzEnv.Yz(90060000), '1 天 1 小时 1 分钟');
        assert.equal(yzEnv._agZhStepNoun('file'), '文件');
        assert.equal(yzEnv._agZhStepNoun('artifacts'), '产物');
        assert.equal(yzEnv._agZhPermNames.read_file, '读取文件');

        // 2. Collapsed step-group summary qzd ("Explored file, ran commands, edited file" / "Ran commands")
        const qzdFrag = fragment(candidate, 'function qzd({steps:a', 'function rzd(a)');
        const qzd = vm.runInNewContext(`${qzdFrag};qzd`, {
            tW: () => false,
            sW: step => step.kind,
            DQc: steps => steps[0]?.noun || '',
            _agZhStepNoun: yzEnv._agZhStepNoun,
            chrome: { i18n: { getMessage: () => '已完成' } },
        });
        assert.equal(
            qzd({ steps: [{ kind: 'other', noun: 'file' }, { kind: 'terminal' }, { kind: 'terminal' }, { kind: 'edit', noun: 'file' }], isRunning: false }),
            '已探索文件、已运行命令、已编辑文件'
        );
        assert.equal(qzd({ steps: [{ kind: 'terminal' }, { kind: 'terminal' }], isRunning: false }), '已运行命令');
        assert.equal(qzd({ steps: [{ kind: 'other', noun: 'artifact' }, { kind: 'edit', noun: 'artifact' }], isRunning: false }), '已探索产物、已编辑产物');

        // 3. Complete TCd + codeAction + viewFile step summary renderers
        const tcdFrag = fragment(candidate, 'var TCd={', 'function UCd(');
        const TCd = vm.runInNewContext(`${tcdFrag};TCd`, { T2: uri => uri });
        assert.equal(TCd.grepSearch({ query: 'foo' }), '已搜索 “foo”');
        assert.equal(TCd.find({ pattern: '*.js' }), '已搜索文件：*.js');
        assert.equal(TCd.codeSearch({ query: 'bar' }), '代码搜索：“bar”');
        assert.equal(TCd.internalSearch({ query: 'baz' }), '内部搜索：“baz”');
        assert.equal(TCd.listDirectory({ directoryPathUri: 'src' }), '已列出目录 src');
        assert.equal(TCd.browserSubagent({ taskName: 'login' }), '浏览器任务：“login”');
        assert.equal(TCd.openBrowserUrl({ url: 'https://example.com' }), '已打开浏览器：https://example.com');
        assert.equal(TCd.readUrlContent({ url: 'https://example.com' }), '已读取网址：https://example.com');
        assert.equal(TCd.searchWeb({ query: 'docs' }), '已搜索网页：“docs”');
        assert.equal(TCd.invokeSubagent({ subagentName: 'reviewer' }), '已调用子智能体：reviewer');
        assert.equal(TCd.gitCommit(), 'Git 提交');

        const fileRenderers = vm.runInNewContext(
            `({codeAction:function(a){if(a.step.case!=="codeAction")return null;a=a.step.value;var b=SM(a),c=T2(b);${fragment(candidate, 'switch(a.actionSpec?.spec.case){case "createFile"', ',runCommand:function')}})`,
            { Sf: x => x, SM: a => a.path, T2: p => p, Sw: n => String(n) }
        );
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'createFile' } } } } }), '已创建 a.js');
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'deleteFile' } } } } }), '已删除 a.js');
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'edit' } } } } }), '已编辑 a.js');
        assert.equal(fileRenderers.viewFile({ step: { case: 'viewFile', value: { absolutePathUri: 'b.js', startLine: 1, endLine: 20 } } }), '已查看 b.js:1-20');

        // 4. Step progress counters, progress updates collapsible & waiting approval text
        assert.ok(candidate.includes('a=[g>0?`${f}/${g} 步`:"",k>0?`${k} 项失败`:"",h>0?`${h} 项已跳过`:""]'));
        assert.ok(candidate.includes('"aria-label":`已完成 ${P.done}/${P.total} 步`'));
        assert.ok(candidate.includes('ca=ja?`${ca} 个浏览器步骤`:Nyd(ca)'));
        assert.ok(candidate.includes('q=h>n?q(`仅显示最近 ${r.length} 个浏览器步骤`):null'));
        assert.ok(candidate.includes('u=`${u} 条更新`;r=r>0?`已工作 ${Yz(r)} \\u00b7 ${u}`:u;'));
        assert.ok(candidate.includes('if(b)return{text:`等待批准${_agZhPermNames[b]??"访问"}${g?.target?`：${g.target}`:""}`,action:b,toolName:a'));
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

    await t.test('[hub-check:dynamic-prelude/model-slash-quota-plan-marketplace]', () => {
        // 1. Model effort, badge, quota groups, plan text
        const helperBlock = fragment(candidate, 'function _agZhEffortLabel(label)', 'function sU(a,b,c)');
        const helpers = vm.runInNewContext(`${helperBlock};({
            effort: _agZhEffortLabel,
            badge: _agZhModelBadge,
            quotaGroups: _agZhQuotaGroups,
            quotaDesc: _agZhQuotaDesc,
            planText: _agZhPlanText,
            upgradeBtn: _agZhUpgradeBtn,
            accTitle: _agZhAccTitle,
        })`);
        assert.deepEqual(['Low', 'Medium', 'High', 'Max', 'Custom'].map(helpers.effort), ['低', '中', '高', '最高', 'Custom']);
        assert.equal(helpers.badge({ tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' }).tagTitle, '新功能');
        assert.equal(helpers.badge({ tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' }).tagDescription, '适合大多数深入推理和复杂问题。');
        assert.equal(helpers.quotaGroups.get('Gemini Models'), 'Gemini 模型');
        assert.equal(helpers.quotaGroups.get('Claude and GPT models'), 'Claude 和 GPT 模型');
        assert.equal(helpers.quotaDesc('Models within this group: Gemini 4 Neon, Gemini 4 Carbon'), '此分组包含的模型：Gemini 4 Neon, Gemini 4 Carbon');
        assert.equal(helpers.planText('You are subscribed to the best Google AI plan.'), '您已订阅最高级别的 Google AI 套餐。');
        assert.equal(helpers.upgradeBtn('Upgrade to AI Ultra'), '升级到 AI Ultra');
        assert.equal(helpers.accTitle({ key: 'skill_used', title: 'Skills Used' }), '已用技能');
        assert.equal(helpers.accTitle({ key: 'other', title: 'Skills Used' }), 'Skills Used');

        // 2. Built-in slash command descriptions (system-only, preserves user/plugin commands)
        const slashBlock = fragment(candidate, 'const _agZhSystemCommands=new Map(', 'function DVb(a)');
        const slashFn = vm.runInNewContext(`${slashBlock};_agZhSystemCommandDescription`, {
            CVb: { getItemLabel: () => '' },
            I: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        });
        assert.equal(slashFn({ title: 'goal', description: 'Run until the specified goal is completely finished.', info: { name: 'goal', type: 1 } }), '持续运行，直到完成指定目标。');
        assert.equal(slashFn({ title: 'grill-me', description: 'Interview me to align on a plan.', info: { name: 'grill-me', type: 1 } }), '通过提问与我对齐计划。');
        assert.equal(slashFn({ title: 'goal', description: 'Custom user command', info: { name: 'goal', type: 1, definitionPath: '/user/goal.md' } }), 'Custom user command');

        // 3. Marketplace shelves, categories & catalog descriptions
        const shelfBlock = fragment(candidate, 'const _agZhHubMarketShelves=new Map(', 'function Q4d()');
        const market = vm.runInNewContext(`${shelfBlock};({ shelf: _agZhHubMarketShelf, cat: _agZhHubMarketCategory })`);
        assert.deepEqual([...market.shelf({ id: 'build', displayName: 'Build with Google', description: "Build on Google's developer platforms, including Android, Chrome, Gemini, and Google Cloud." })], ['使用 Google 平台开发', '使用 Android、Chrome、Gemini 和 Google Cloud 等 Google 开发者平台构建应用。']);
        assert.equal(market.cat({ id: 'dev', label: 'Developer Tools' }), '开发者工具');
        assert.equal(market.cat({ id: 'more', label: 'More Plugins' }), '更多插件');

        const catalogBlock = fragment(candidate, 'const _agZhHubCatalogDescriptions=new Map(', 'function j3({');
        const catalogDesc = vm.runInNewContext(`${catalogBlock};_agZhHubCatalogDescription`);
        assert.equal(
            catalogDesc({ id: 'antigravity-plugins-partners/plugin/figma', marketplace: 'antigravity-plugins-partners', displayName: 'Figma', description: 'Turn Figma designs into production code, map components with Code Connect, and create or edit Figma files in Antigravity.' }),
            '在 Antigravity 中将 Figma 设计转为生产代码、通过 Code Connect 映射组件，并创建或编辑 Figma 文件。'
        );
        assert.equal(catalogDesc({ id: 'custom/plugin/x', marketplace: 'custom', displayName: 'X', description: 'Third party plugin' }), 'Third party plugin');
    });
});
