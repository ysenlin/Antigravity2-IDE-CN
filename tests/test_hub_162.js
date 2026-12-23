'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource, createHubLoader } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sample = process.env.ANTIGRAVITY_HUB_162_SAMPLE;
const enPath = process.env.ANTIGRAVITY_HUB_162_EN;
const zhPath = process.env.ANTIGRAVITY_HUB_162_ZH;
const moduleName = 'agy_hub_web_162';
const { sourceSha256, rulesSha256, cacheSha256 } = FRONTEND_PROFILES.find(p => p.rulesModule === moduleName);
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules[moduleName];
const unavailable = !sample && 'provide ANTIGRAVITY_HUB_162_SAMPLE';
let candidate;

function compiled() {
    if (candidate) return candidate;
    const bytes = compileHubSource(fs.readFileSync(sample), rules, sourceSha256, rules.map(() => 1));
    assert.equal(sha(bytes), cacheSha256);
    candidate = bytes.toString('utf8');
    new vm.Script(candidate);
    return candidate;
}

function fragment(start, end) {
    const code = compiled();
    const from = code.indexOf(start);
    const to = code.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, start);
    return code.slice(from, to);
}

function ruleTarget(start) {
    const matches = rules.filter(([source]) => source.startsWith(start));
    assert.equal(matches.length, 1, start);
    const target = matches[0][1];
    assert.ok(compiled().includes(target), start);
    return target;
}

function readCatalog(file, digest) {
    assert.ok(file, 'provide both official message catalogs');
    const data = fs.readFileSync(file);
    assert.equal(sha(data), digest);
    return JSON.parse(data);
}

const zhCatalog = () => readCatalog(zhPath, 'c94b674271dbace841343d625dceb40a0327bc3e65ad40053f47816e4f1773b4');
const enCatalog = () => readCatalog(enPath, '3bd5a81b6358348948947554ea7b878ecc81d2b2759c0bd1c2b3c44585b7e200');

function startLocale(fetchCatalog) {
    const prefs = new Map([['agy.locale', 'fr']]);
    const documentElement = {};
    const requests = [];
    const warnings = [];
    const storage = {
        get: key => prefs.get(key),
        store: (key, value) => prefs.set(key, value),
        remove: key => prefs.delete(key),
        onDidChange: () => () => {},
    };
    const sandbox = {
        e: value => value,
        URL, URLSearchParams, AbortController, AbortSignal, setTimeout, clearTimeout,
        window: { location: { href: 'http://localhost/?locale=fr', search: '?locale=fr' } },
        document: { documentElement, scripts: [] },
        navigator: { languages: ['fr'] },
        console: { warn: message => warnings.push(message) },
        fetch: async (url, options) => {
            assert.equal(options.credentials, 'same-origin');
            requests.push(url);
            return fetchCatalog(url);
        },
        Z: async () => storage,
    };
    const context = vm.createContext(sandbox);
    const init = fragment('var ZAe=RegExp(', 'var bBe=') + fragment('var jCe=', 'function FCe(');
    const api = vm.runInContext(init + ';' + ruleTarget('let ta=ECe(') + ';ta', context);
    return { api, prefs, documentElement, requests, warnings, context, messages: sandbox.window.chrome.i18n };
}

const ok = data => ({ ok: true, status: 200, json: async () => data });

test('1.6.2 binds exact source and rules while retaining the 1.5.32 cache', () => {
    assert.equal(sha(JSON.stringify(rules)), rulesSha256);
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1532'
        && p.cacheSha256 === '94d0b40151e480ece273d1f0b813d5501c89e77ee1809d10bfa8bd0676690191'));
    assert.throws(() => compileHubSource(Buffer.from('different source'), rules, sourceSha256), /source identity/);
});

test('1.6.2 production loader delivers the bound candidate over loopback', { skip: unavailable }, async t => {
    const loader = createHubLoader({ report: false, managedRuntime: {
        acquire: async () => ({ path: sample, candidate: Buffer.from(compiled()) }),
        revalidate: async file => assert.equal(file, sample),
    } }, require, { checkOwner: async () => 'fixture-owner' });
    t.after(() => loader.dispose());
    const origin = 'http://127.0.0.1:12345';
    const { redirectURL } = await new Promise(resolve => loader.redirect({
        url: origin + '/main.js?v=fe6c0217',
        frame: { url: origin + '/settings' }, method: 'GET', resourceType: 'script',
    }, resolve));
    const response = await fetch(redirectURL);
    assert.equal(response.status, 200);
    assert.equal(sha(Buffer.from(await response.arrayBuffer())), cacheSha256);
});

test('[hub-upgrade:i18n-bootstrap] official 1.6.2 catalogs and locale lifecycle', { skip: unavailable }, async t => {
    const zh = zhCatalog();
    const en = enCatalog();
    await t.test('[hub-check:i18n-bootstrap/locale-and-catalog]', async () => {
        const { api, prefs, documentElement, requests, messages, context } = startLocale(async () => ok(zh));
        assert.equal(messages.getMessage('1328416854990233198'), '');
        assert.equal(await api.ready, 'zh-CN');
        assert.equal(api.enabled, true);
        assert.equal(documentElement.lang, 'zh-CN');
        assert.deepEqual(Array.from(api.supportedLocales), ['zh-CN']);
        assert.equal(api.preference, null);
        assert.equal(prefs.get('agy.locale'), 'fr');
        assert.equal(await api.setLocale('en'), false);

        const subscription = fragment('ma=iCe(U,Z,ja,', ',Ba=ta.dispose');
        const dispatches = [];
        Object.assign(context, {
            U: {}, ja: false, pa: true, ka: false, va: false, ua: undefined,
            ia: Promise.resolve(false), ik: () => ({}),
            iCe: (_experiments, _storage, _dev, callback) => {
                dispatches.push(callback);
                return () => {};
            },
        });
        vm.runInContext('let ' + subscription, context);
        assert.equal(dispatches.length, 1);
        const setEnabled = api.setEnabled;
        const requestsToSwitch = [];
        api.setEnabled = (value, ...rest) => {
            requestsToSwitch.push(value);
            return setEnabled(value, ...rest);
        };
        await dispatches[0](true, undefined, false);
        vm.runInContext('ua()', context);
        await dispatches[0](false, undefined, false);
        assert.deepEqual(requestsToSwitch, [true, true]);
        assert.equal(api.locale, 'zh-CN');
        assert.equal(api.enabled, true);
        assert.equal(prefs.get('agy.locale'), 'fr');
        assert.deepEqual(requests.map(url => url.split('?')[0]), ['/i18n/zh-CN.json']);
        api.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/overrides-and-placeholders]', async () => {
        const { api, messages } = startLocale(async () => ok(zh));
        await api.ready;
        assert.equal(messages.getMessage('1328416854990233198'), '重试');
        assert.equal(messages.getMessage('4733144376689680658', 5), '项目（5）');
        assert.equal(messages.getMessage('7860750797251998502', '差异视图'), '未能加载差异视图。');
        assert.equal(messages.getMessage('__proto__'), '');
        assert.equal(messages.getMessage('toString'), '');
        api.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/fallback-and-unready]', async () => {
        const { api, messages, documentElement, requests } = startLocale(async url =>
            url.includes('/zh-CN.json') ? { ok: false, status: 503 } : ok(en));
        assert.equal(messages.getMessage('1328416854990233198'), '');
        assert.equal(await api.ready, 'en');
        assert.equal(documentElement.lang, 'en');
        assert.equal(api.enabled, true);
        assert.equal(messages.getMessage('1328416854990233198'), 'Retry');
        assert.deepEqual(requests.map(url => url.split('?')[0]), ['/i18n/zh-CN.json', '/i18n/en.json']);
        api.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/official-catalogs]', () => {
        const prefix = 'const _agZhI18nOverrides=';
        const overrides = JSON.parse(fragment(prefix, ';c.i18n=').slice(prefix.length));
        const ids = Object.keys(en).sort();
        assert.equal(ids.length, 7600);
        assert.deepEqual(Object.keys(zh).sort(), ids);
        for (const id of ids) {
            assert.deepEqual(zh[id].placeholders, en[id].placeholders, id);
            const value = overrides[id] ?? zh[id].message;
            assert.deepEqual(messageSignature(value), messageSignature(en[id].message), id);
            if (Object.hasOwn(overrides, id)) assert.notEqual(value, zh[id].message, id);
        }
        const calls = new Set(Array.from(compiled().matchAll(/\bchrome\.i18n\.getMessage\((["'])([\w.-]+)\1\s*(?=[,)])/g), match => match[2]));
        assert.equal(calls.size, 7571);
        for (const id of calls) assert.ok(Object.hasOwn(en, id), id);
        for (const id of Object.keys(overrides)) assert.ok(calls.has(id), id);
    });
});

function tokens(message, pluralBranch = false) {
    const pattern = /\$(?:[A-Z0-9_]+\$|\d+|\$)|\{\w+\}/gi;
    const matched = message.match(pattern) ?? [];
    const remaining = message.replace(pattern, '');
    assert.doesNotMatch(remaining, /[{}$]/, message);
    if (pluralBranch) matched.push(...(remaining.match(/#/g) ?? []));
    return matched.sort();
}

function messageSignature(message) {
    const header = /^\{(\w+),\s*plural,\s*(?:offset:\s*(\d+)\s*)?/.exec(message);
    if (!header) return tokens(message);
    const branches = /\s*(=-?\d+|zero|one|two|few|many|other)\s*\{((?:[^{}]|\{\w+\})*)\}/y;
    const signatures = {};
    branches.lastIndex = header[0].length;
    while (message.slice(branches.lastIndex).trim() !== '}') {
        const match = branches.exec(message);
        assert.ok(match && !Object.hasOwn(signatures, match[1]), message);
        signatures[match[1]] = tokens(match[2], true);
    }
    assert.ok(Object.hasOwn(signatures, 'other'), message);
    return [header[1], header[2] ?? '0', signatures];
}

const createElement = (type, props, ...children) => ({ type, props, children });

test('[hub-upgrade:hardcoded-ui] official 1.6.2 settings, permissions and times', { skip: unavailable }, async t => {
    await t.test('[hub-check:hardcoded-ui/settings-and-presets]', () => {
        const presets = vm.runInNewContext(fragment('function jxc(', 'function lxc(') + ';({label:jxc, description:kxc})');
        assert.equal(presets.label('newWorkspace'), '新建工作区');
        assert.equal(presets.label('noProject'), '无工作区');
        assert.match(presets.description('lastWorkspace'), /复用.*工作区/);
        const terminalSettings = vm.runInNewContext(
            ruleTarget('[lj.CASCADE_AUTO_EXECUTION_POLICY,{isProviderSetting:!0,screen:"Permissions"'),
            { lj: { CASCADE_AUTO_EXECUTION_POLICY: 'terminal' }, J: { CascadeCommandsAutoExecution: {
                EAGER: 1, PROCEED_IN_SANDBOX: 2, OFF: 3, AUTO: 4,
            } } }
        );
        assert.deepEqual(Array.from(terminalSettings[1].options), [1, 2, 3]);
        assert.equal(terminalSettings[1].screen, 'Permissions');
        assert.equal(terminalSettings[1].resolveOptionToString(3), '请求审查');
        assert.match(terminalSettings[1].resolveOptionToDescription(3), /允许列表/);
        const catalog = zhCatalog();
        assert.match(catalog['8537580020624595784'].message, /\btokens?\b/);
    });

    await t.test('[hub-check:hardcoded-ui/time-and-updates]', () => {
        const label = vm.runInNewContext(ruleTarget('function nBa(a){switch(a){case "available for download"') + ';nBa');
        assert.equal(label('available for download'), '有可用更新');
        assert.equal(label('downloading'), '正在下载更新');
        assert.equal(label('ready'), '重启以更新');
        const time = vm.runInNewContext(ruleTarget('var Leb={lessThanXSeconds:') + ';Leb');
        assert.equal(time.xMinutes.one, '1 分钟');
        assert.equal(time.xHours.other, '{{count}} 小时');
    });

    await t.test('[hub-check:hardcoded-ui/side-panel-and-errors]', () => {
        const computerApproval = ruleTarget('if(er(a)||fr(a))return{label:"Computer app access"');
        const approval = vm.runInNewContext('(a)=>{' + computerApproval + '}', {
            er: a => a.computer, fr: a => a.app,
        });
        assert.deepEqual({ ...approval({ computer: true }) }, {
            label: '计算机应用访问', detail: '打开以查看并确认', canInlineApprove: false,
        });
        assert.equal(approval({ app: true }).canInlineApprove, false);
        assert.equal(approval({}), undefined);
        const fileError = ruleTarget('return{error:"Diff contents are no longer available."}}return a.error!=null');
        const render = vm.runInNewContext('(a,b)=>{if(b){' + fileError + '}');
        assert.equal(render({}, true).error, '差异内容已不可用。');
        assert.equal(render({ error: 'upstream detail' }, false).error, '未能加载差异内容。');
        assert.equal(render({}, false).error, undefined);
    });

    await t.test('[hub-check:hardcoded-ui/schedule-snooze-tasks-24h]', () => {
        const code = [
            ruleTarget('var x8c="Sunday '),
            ruleTarget('function H8c('),
            ruleTarget('function yce(a){return a>=11'),
            ruleTarget('function gLc('),
            ruleTarget('function Z2c(a,b){a=Math.max(0,a-b)'),
            ruleTarget('function wLd({taskTitles:'),
        ].join('\n');
        const context = vm.createContext({
            Date,
            QX: cron => ({ cron }),
            w8c: cron => ({ raw: cron.split(' '), minutes: [0], hours: [9], daysOfMonth: [], daysOfWeek: [0, 1, 2, 3, 4, 5, 6], anyDayOfMonth: true, anyDayOfWeek: true }),
            E8c: date => ({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(), hour: date.getHours(), minute: date.getMinutes() }),
            G8c: date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(),
            fLc: () => '明天',
            p8c: tz => tz,
            chrome: { i18n: { getMessage: () => '后台任务' } },
        });
        vm.runInContext(compiled().slice(0, compiled().indexOf('(function(){')), context);
        const api = vm.runInContext(code + ';({RX,SX,H8c,I8c,yce,gLc,Z2c,wLd})', context);
        assert.equal(api.RX(0, 5), '00:05');
        assert.equal(api.RX(14, 30), '14:30');
        assert.equal(api.SX('0 9 * * *'), '每天 09:00');
        assert.equal(api.yce(22), '22日');
        const base = new Date(2026, 11, 23, 10);
        assert.equal(api.H8c(new Date(2026, 11, 23, 14, 30), base), '今天 14:30');
        assert.equal(api.I8c(new Date(2026, 11, 24, 9), base), '下次运行：明天 09:00');
        assert.equal(api.gLc(base.getTime()).find(preset => preset.id === 'tomorrow').hint, '09:00');
        assert.equal(api.Z2c(2 * 3600000 + 5 * 60000, 0), '剩余 2 小时 5 分钟');
        assert.equal(api.wLd({ taskTitles: ['15s timer'], subagents: 0 }), '1 个后台任务：15 秒定时器');
        assert.equal(api.wLd({ taskTitles: ['git status', 'clear'], subagents: 0 }), '2 个后台任务：git status、clear');
        const sidebar = vm.runInContext('(A,v)=>({' + ruleTarget('label:A,detail:v.isRunning&&v.deadlineMs') + '}).label', context);
        assert.equal(sidebar('5m timer', {}), '5 分钟定时器');
        assert.equal(sidebar('view logs', {}), 'view logs');
        const floating = vm.runInContext('(a)=>{const I={createElement:(_,props,text)=>text};return [' +
            ruleTarget('I.createElement("span",{className:"text-foreground truncate"},\na.title),a.kind==="task"') + '][0]}', context);
        assert.equal(floating({ kind: 'task', title: '15s timer' }), '15 秒定时器');
        assert.equal(floating({ kind: 'terminal', title: '15s timer' }), '15s timer');
        const status = vm.runInContext('(g,h)=>{const I={createElement:(_,props)=>props},uY=null,c=false,a={},Ahd=()=>true;return ' +
            ruleTarget('I.createElement(uY,{renderInfo:g,fallbackMarkdown:h,debugMode:c,disableMath:!Ahd(a)})') + '}', context);
        const markdown = '> **Status:** Fired\n\n```\nStatus: Expired\n```\n\n**Status:** Fired';
        assert.equal(status({ markdown }, 'Status: Expired').renderInfo.markdown,
            markdown.replace(/\*\*Status:\*\* Fired$/, '**状态：** 已触发'));
        assert.equal(status({ markdown: 'Status: Custom' }, 'Status: Expired').fallbackMarkdown, '状态：已到期');
    });

    await t.test('[hub-check:hardcoded-ui/language-and-voice]', () => {
        const en = enCatalog();
        const sandbox = {
            I: { createElement, useContext: value => value },
            chrome: { i18n: { getMessage: id => en[id]?.message ?? '' } },
            NY: () => 'Appearance', LR: value => value,
        };
        assert.equal(vm.runInNewContext(ruleTarget('function oBe(){') + ';oBe()', sandbox), null);
        assert.equal(vm.runInNewContext(ruleTarget('function Eae(){') + ';Eae()', sandbox), null);
        const language = ruleTarget('var Jkd=[{id:"appearance-language"').slice('var Jkd=['.length) + '}';
        const dictation = fragment('{id:"dictation",screen:"Voice"', '},xkd={') + '}';
        const search = vm.runInNewContext(fragment('function PY(', 'function Jld(') + fragment('function Qjd(', 'function Rjd(') +
            ';(query,flags)=>{const out=[];Ild(out,[' + language + ',' + dictation + '],flags);return Qjd(out,query).map(item=>item.id)}', sandbox);
        const flags = { hasThemeCustomizer: true, showLanguage: true, showDictationLanguages: true };
        assert.deepEqual(Array.from(search('appearance language', flags)), []);
        assert.deepEqual(Array.from(search('dictation', flags)), ['dictation']);
        assert.deepEqual(Array.from(search('dictation', { ...flags, showDictationLanguages: false })), []);
        const voice = fragment('function KJf(){', '\nfunction LJf(');
        const reads = [], writes = [];
        const component = vm.runInNewContext(voice + ';KJf()', {
            lj: { DICTATION_LANGUAGES: 'dictation-languages' },
            chrome: sandbox.chrome,
            I: { createElement, useRef: () => ({}), useMemo: fn => fn() },
            FN: codes => codes,
            Ul: () => () => ({ setPrefValue: (key, value) => writes.push([key, value]) }),
            Vl: key => { reads.push(key); return ['en']; },
            iJ: 'button', FJf: 'language-select',
        });
        component.children.find(node => node.type === 'language-select').props.onChange(['en', 'ja']);
        assert.deepEqual(reads, ['dictation-languages']);
        assert.deepEqual(writes, [['dictation-languages', ['en', 'ja']]]);
    });
});

test('[hub-upgrade:tool-cards] official 1.6.2 tool display and step summaries', { skip: unavailable }, async t => {
    await t.test('[hub-check:tool-cards/zod-status-and-summaries]', () => {
        const renderers = vm.runInNewContext('({' + fragment('runCommand:function(a){var b=gg(a);', ',generic:function') + '})', {
            gg: step => step, lX: () => '', uS: () => false,
        });
        const command = 'npm test';
        assert.equal(renderers.runCommand({ step: { case: 'runCommand', value: { commandLine: command } }, metadata: { toolSummary: '运行测试' } }),
            '已运行命令：运行测试 (`npm test`)');
        assert.equal(renderers.mcpTool({ step: { case: 'mcpTool', value: { serverName: 'custom', toolCall: { name: 'lookup' } } }, metadata: {} }),
            '已使用 MCP 工具：custom/lookup');
        const declaration = fragment('O=F?chrome.i18n.getMessage("8414797597294809934")', 'l=f?.interaction');
        const status = vm.runInNewContext('(F,q,Q,l,S,c,p)=>{let O;' + declaration + ';return [O,T]}', {
            N: { CortexStepStatus: { RUNNING: 1 } },
            chrome: { i18n: { getMessage: id => ({
                '8414797597294809934': '已拒绝', '2997875595118291487': '已取消',
                '2149835216067769776': '已中断', '7756960321360462856': '已运行',
            })[id] } },
        });
        assert.deepEqual(Array.from(status(false, false, false, false, 'Running', 1, 'run_command')), ['正在运行命令', 'Running']);
        assert.deepEqual(Array.from(status(false, true, false, false, 'Running', 2, 'run_command')), ['已取消', 'Canceled']);
        assert.deepEqual(Array.from(status(false, false, false, false, 'Custom', 2, 'custom')), ['Custom', 'Custom']);
    });

    await t.test('[hub-check:tool-cards/step-summaries-duration-and-approvals]', () => {
        const context = vm.createContext({
            uX: () => false, tX: step => step.kind,
            QXc: steps => steps[0]?.noun || '',
            chrome: { i18n: { getMessage: () => '已完成' } },
        });
        const duration = vm.runInContext('var ' + ruleTarget('MB=a=>{a=Math.max(1,Math.floor(a/1E3))') + ';MB', context);
        assert.equal(duration(45000), '45 秒');
        assert.equal(duration(3900000), '1 小时 5 分钟');
        const summary = vm.runInContext(fragment('function kYc(', '\nfunction lYc(') + ';kYc', context);
        assert.equal(summary({ steps: [{ kind: 'other', noun: 'file' }, { kind: 'terminal' }, { kind: 'edit', noun: 'artifact' }, { kind: 'memory' }] }),
            '已探索文件、已运行命令、已编辑产物、已查看记忆');
        assert.equal(summary({ steps: [], isRunning: true, focus: 'server status' }), 'server status');
        const approval = vm.runInContext('(a,b,g)=>{' + ruleTarget('if(b)return{text:`Waiting for approval to ${b4c(b)') + '}}', context);
        assert.equal(approval('tool', 'read_file', { target: 'src/a.js' }).text, '等待批准读取文件：src/a.js');
        assert.equal(approval('tool', 'unknown', {}).action, 'unknown');
    });
});

test('[hub-upgrade:dynamic-prelude] model tooltip and dynamic server text', { skip: unavailable }, async t => {
    await t.test('[hub-check:dynamic-prelude/quota-and-no-side-effects]', () => {
        const notification = function Notification() {};
        const window = { Notification: notification };
        const prelude = compiled().slice(0, compiled().indexOf('(function(){'));
        const api = vm.runInNewContext(prelude + ';__agFrontendText', { window });
        assert.equal(window.Notification, notification);
        assert.match(api.quota("Your plan's baseline quota will refresh in 2 hours."), /2 小时\s*后刷新/);
        assert.equal(api.quota('custom server message'), 'custom server message');
    });

    await t.test('[hub-check:dynamic-prelude/model-slash-quota-plan-marketplace]', () => {
        const context = vm.createContext({
            I: { createElement, Fragment: 'fragment' },
            pM: () => 'tooltip-id', oy: 'icon', gJ: 'tooltip',
            J: { SlashCommandType: { SYSTEM: 1 } }, X0b: {},
        });
        const badge = vm.runInContext(fragment('function _agZhEffortLabel(', 'function DV(') +
            fragment('function G6c(', 'var OX=') +
            fragment('var OX=', ';var H6c=') + ';OX', context);
        const text = 'The precursor to Helium for speed and efficiency';
        const option = Object.freeze({ tagTitle: 'Gemini Hydrogen', tagDescription: text });
        const flattened = JSON.stringify(badge({ option }));
        assert.match(flattened, /Helium 的前身，注重速度与效率/);
        assert.match(flattened, /Gemini Hydrogen/);
        assert.equal(option.tagDescription, text);
        assert.match(JSON.stringify(badge({ option: { ...option, tagDescription: 'Custom description' } })), /Custom description/);
        const slash = vm.runInContext(fragment('const _agZhSystemCommands=new Map(', 'function Z0b(a)') + ';_agZhSystemCommandDescription', context);
        const command = { title: 'goal', description: 'Run until the specified goal is completely finished.', info: { type: 1, name: 'goal' } };
        assert.equal(slash(command), '持续运行，直到完成指定目标。');
        assert.equal(slash({ ...command, info: { ...command.info, definitionPath: '/user/goal.md' } }), command.description);
        const locale = zhCatalog();
        const quota = vm.runInNewContext(fragment('function bBa(', 'function cBa(') + ';bBa', {
            chrome: { i18n: { getMessage: id => locale[id].message } },
        });
        assert.equal(quota('Gemini Models'), 'Gemini 模型');
        assert.equal(quota('Custom group'), 'Custom group');
        const upgrade = vm.runInNewContext(fragment('function bld(', ';var cld=') + ';bld', {
            chrome: { i18n: { getMessage: id => locale[id].message } },
        });
        assert.match(upgrade('Upgrade to AI Ultra'), /升级.*AI Ultra/);
        assert.equal(upgrade('Private plan'), 'Private plan');
        const footer = vm.runInNewContext(fragment('function bld(', ';var cld=') + ';' +
            fragment('var r5c=({upgrade:', ';function s5c(') + ';r5c', {
            I: { createElement }, mN: 'button', mp: 'description',
            chrome: { i18n: { getMessage: id => locale[id].message } },
        });
        const calls = [];
        const props = { planName: 'Google AI Pro', buttonText: 'Upgrade to AI Ultra', openUpgrade: surface => calls.push(surface) };
        const rendered = footer({ upgrade: Object.freeze(props), surface: 'plan_footer', testId: 'model-selector-plan-footer' });
        assert.equal(rendered.children[1].children[0], '升级到 AI Ultra');
        assert.equal(rendered.children[0].children[0].children[0], 'Google AI Pro');
        rendered.props.onClick();
        assert.deepEqual(calls, ['plan_footer']);
        assert.equal(footer({ upgrade: { ...props, buttonText: 'Private plan' } }).children[1].children[0], 'Private plan');
    });
});

test('[hub-upgrade:plugin-marketplace] official marketplace rendering and raw identities', { skip: unavailable }, async t => {
    const context = vm.createContext({ I: { createElement } });
    vm.runInContext(fragment('const _agZhHubCatalogDescriptions=new Map(', 'function d8({'), context);
    const docs = Object.freeze({
        id: 'antigravity-plugins-official/plugin/gdocs', marketplace: 'antigravity-plugins-official',
        displayName: 'Google Docs', description: 'Create, read, and edit Google Docs documents.',
        kind: { case: 'plugin' }, logo: 'https://example.invalid/docs.svg',
    });
    await t.test('[hub-check:plugin-marketplace/cards-and-groups]', () => {
        const status = vm.runInContext(fragment('function REd(', ';var SEd=') + ';REd', context);
        assert.equal(status({ isStarting: true }), '正在启动…');
        assert.match(status({ isReady: true, toolCount: 3, signInCount: 1 }), /^3 个工具/);
        const category = vm.runInContext('_agZhHubMarketCategory', context);
        assert.equal(category({ id: 'developer-tools', label: 'Developer Tools' }), '开发者工具');
        assert.equal(category({ id: 'private-tools', label: 'Developer Tools' }), 'Developer Tools');
    });
    await t.test('[hub-check:plugin-marketplace/identity-and-remote]', () => {
        const translate = vm.runInContext('_agZhHubCatalogDescription', context);
        const entries = vm.runInContext('_agZhHubCatalogDescriptions', context);
        const metadata = entries.get(docs.id);
        assert.ok(metadata, docs.id);
        const [before, after] = metadata[3][0];
        assert.equal(translate({ ...docs, description: before }), after);
        assert.equal(translate({ ...docs, description: before, marketplace: 'private' }), before);
        const bundleCard = vm.runInContext('(bb,cb,rb,h,g,Nb)=>(' +
            fragment('{key:cb.id,name:rb,description:cb.isSkill?bb.description:_agZhHubBundleMemberDescription', ',userCount:') + '})', context);
        const installed = Object.freeze({
            name: 'gdocs', displayName: docs.displayName, description: before,
            installedFrom: { id: docs.id, marketplace: docs.marketplace },
        });
        const member = Object.freeze({ ...docs, kind: undefined, description: before });
        assert.equal(bundleCard(member, { id: docs.id, isSkill: false }, docs.displayName, false, false, installed).description, after);
        assert.equal(bundleCard(member, { id: docs.id, isSkill: false }, docs.displayName, false, true, installed).description, before);
        assert.equal(bundleCard(member, { id: docs.id, isSkill: true }, docs.displayName, false, false, installed).description, before);
        const remote = vm.runInContext('_agZhHubRemoteDescription', context);
        const text = 'Access and clone GitHub repositories in remote projects';
        assert.equal(remote('github', 'GitHub', text), '在远程项目中访问和克隆 GitHub 仓库');
        assert.equal(remote('private', 'GitHub', text), text);
    });
});
