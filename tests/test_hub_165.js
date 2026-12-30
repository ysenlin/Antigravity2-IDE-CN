'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = '603190c42f24c10728b804bb9d0482886357c9c902d1c4605f8e8d9aab5bde28';
const enSha256 = '672926507a097ba19f1811f287d4c5ad589107364f7e196ed6712d9589243284';
const zhSha256 = 'ca10e71ff91944b58f9b4dbbe8c307d56c3bf3f2b0dabd2ab243b4b56e779bb3';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_165;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_165_SAMPLE;
const enPath = process.env.ANTIGRAVITY_HUB_165_EN;
const zhPath = process.env.ANTIGRAVITY_HUB_165_ZH;

function compileSample() {
    const candidate = compileHubSource(fs.readFileSync(samplePath), rules, sourceSha256, rules.map(() => 1));
    assert.equal(sha(candidate), profile.cacheSha256);
    assert.equal(candidate.toString('utf8').includes('__agFrontendText'), false);
    return candidate.toString('utf8');
}

function fragment(source, start, end) {
    const from = source.indexOf(start);
    assert.ok(from >= 0, `missing start fragment: ${start}`);
    const to = source.indexOf(end, from + start.length);
    assert.ok(to >= 0, `missing end fragment: ${end}`);
    return source.slice(from, to);
}

function verifyScheduleSnoozeTasks24h({ cronCode, runTimeCode, ordinalCode, snoozeCode, countdownCode, sidebarRowExpr, floatingRowExpr, summaryCode, sysMsgExpr }) {
    const parseCron = expr => {
        const parts = expr.trim().split(/\s+/);
        if (parts.length !== 5) return undefined;
        const [minS, hrS, domS, , dowS] = parts;
        const expand = (raw, max) => {
            if (raw === '*') return Array.from({ length: max }, (_, i) => i);
            const step = raw.match(/^(?:\*|0-23)\/(\d+)$/);
            if (step) {
                const n = Number(step[1]);
                return Array.from({ length: Math.ceil(max / n) }, (_, i) => i * n).filter(v => v < max);
            }
            if (raw === '1-5') return [1, 2, 3, 4, 5];
            return raw.split(',').map(Number);
        };
        return {
            minutes: expand(minS, 60),
            hours: expand(hrS, 24),
            daysOfMonth: domS === '*' ? [] : [Number(domS)],
            months: [1],
            daysOfWeek: dowS === '*' ? [0, 1, 2, 3, 4, 5, 6] : expand(dowS, 7),
            anyDayOfMonth: domS === '*',
            anyDayOfWeek: dowS === '*',
            raw: parts,
        };
    };

    const schedCtx = vm.createContext({
        ZY: s => ({ cron: s, timeZone: undefined }),
        aUd: parseCron,
        kUd: d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(),
        iUd: d => ({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes() }),
        UTd: tz => tz,
    });
    vm.runInContext(`${cronCode}\n${runTimeCode}\n${ordinalCode}`, schedCtx);

    assert.equal(schedCtx.$Y(9, 0), '09:00');
    assert.equal(schedCtx.$Y(14, 30), '14:30');
    assert.equal(schedCtx.Sae(1), '1日');
    assert.equal(schedCtx.Sae(28), '28日');
    assert.equal(schedCtx.aZ('invalid'), '自定义计划');
    assert.equal(schedCtx.aZ('*/15 * * * 1-5'), '工作日每 15 分钟');
    assert.equal(schedCtx.aZ('0 9,10,11 * * 1-5'), '工作日 09:00 至 11:00 每小时');
    assert.equal(schedCtx.aZ('0 9 * * *'), '每天 09:00');
    assert.equal(schedCtx.aZ('0 9 1 * *'), '每月1日 09:00');

    const base = new Date(2026, 11, 30, 10, 0, 0);
    assert.equal(schedCtx.lUd(new Date(2026, 11, 30, 14, 30), base), '今天 14:30');
    assert.equal(schedCtx.lUd(new Date(2026, 11, 31, 9, 0), base), '明天 09:00');
    assert.equal(schedCtx.mUd(new Date(2026, 11, 30, 14, 30), base), '下次运行：今天 14:30');
    assert.equal(schedCtx.mUd(new Date(2026, 11, 31, 9, 0), base, 'GMT+8'), '下次运行：明天 09:00 GMT+8');

    const msgs = {
        '9137737858901958650': '1 小时后',
        '3028364430796018674': '3 小时后',
        '8101373821124012015': '下周',
        '1028039008175757456': '现在',
        '4002040045129799602': '后台运行中',
    };
    const snoozeCtx = vm.createContext({
        chrome: { i18n: { getMessage: id => msgs[id] || id } },
        TNc: () => '明天',
        Date,
    });
    vm.runInContext(snoozeCode, snoozeCtx);
    const presets = snoozeCtx.UNc(base.getTime());
    assert.equal(presets.find(p => p.id === 'tomorrow').hint, '09:00');
    assert.equal(presets.find(p => p.id === 'next_week').hint, '周一 09:00');
    assert.doesNotMatch(presets.find(p => p.id === 'one_hour').hint, /AM|PM/i);
    assert.equal(snoozeCtx.ZNc(Date.now() - 1000), '现在');
    assert.match(snoozeCtx.ZNc(Date.now() + 10 * 60 * 1000), /^\d+分钟$/);

    const rtCtx = vm.createContext({ chrome: { i18n: { getMessage: id => msgs[id] || id } } });
    vm.runInContext(countdownCode, rtCtx);
    assert.equal(rtCtx.zed(2500, 0), '剩余 2 秒');
    assert.equal(rtCtx.zed(5 * 60 * 1000, 0), '剩余 5 分钟');
    assert.equal(rtCtx.zed((2 * 60 + 30) * 60 * 1000, 0), '剩余 2 小时 30 分钟');
    assert.equal(rtCtx.zed(((24 + 2) * 60 + 5) * 60 * 1000, 0), '剩余 1 天 2 小时 5 分钟');

    const renderSidebarRow = vm.runInContext(`(z,v)=>{const I={createElement:()=>null},Ced="Ced";return {${sidebarRowExpr}}.label;}`, rtCtx);
    assert.equal(renderSidebarRow('15s timer', { isRunning: true }), '15 秒定时器');
    assert.equal(renderSidebarRow('1h 30m timer', { isRunning: true }), '1 小时 30 分钟定时器');
    assert.equal(renderSidebarRow('Schedule wake-up timer', { isRunning: true }), '设置唤醒定时器');
    assert.equal(renderSidebarRow('cron (0 9 * * *): Cron trigger #3', { isRunning: true }), '定时任务（0 9 * * *）：第 3 次触发');
    const plainCommands = ['clear', 'status', 'help', 'reset', 'view logs', 'run tests', 'git status', 'npm test'];
    for (const cmd of plainCommands) {
        assert.equal(renderSidebarRow(cmd, { isRunning: true }), cmd, `sidebar must preserve command: ${cmd}`);
    }

    const renderFloatingRow = vm.runInContext(`(a)=>{const I={createElement:(t,p,c)=>c};return [${floatingRowExpr}][0];}`, rtCtx);
    assert.equal(renderFloatingRow({ kind: 'task', title: '15s timer' }), '15 秒定时器');
    assert.equal(renderFloatingRow({ kind: 'terminal', title: '15s timer' }), '15s timer');
    for (const cmd of plainCommands) {
        assert.equal(renderFloatingRow({ kind: 'task', title: cmd }), cmd);
    }

    vm.runInContext(summaryCode, rtCtx);
    assert.equal(rtCtx.DQd({ taskTitles: ['15s timer'], subagents: 0 }), '1 个后台任务：15 秒定时器');
    assert.equal(rtCtx.DQd({ taskTitles: ['15s timer', 'status', 'clear'], subagents: 2 }), '2 个子智能体和3 个后台任务：15 秒定时器、status 及另外 1 项');
    assert.equal(rtCtx.DQd({ taskTitles: [], subagents: 1 }, { hideSubagents: true }), '后台运行中');

    const renderSysMsg = vm.runInContext(`(g,h)=>{const I={createElement:(t,p)=>p},YS="YS",c=!1,a={},b=0,kAc=()=>!0;return ${sysMsgExpr};}`, rtCtx);
    const md = '> **Status:** Fired\n\n```\nStatus: Expired\n```\n\n**Status:** Fired';
    const out = renderSysMsg(
        { markdown: md, contentBlocks: [{ block: { case: 'markdown', value: '**Status**: Cancelled\n**Status:** UnknownState' } }] },
        'Status: Expired'
    );
    assert.equal(out.renderInfo.markdown, '> **Status:** Fired\n\n```\nStatus: Expired\n```\n\n**状态：** 已触发');
    assert.equal(out.renderInfo.contentBlocks[0].block.value, '**状态：** 已取消\n**Status:** UnknownState');
    assert.equal(out.fallbackMarkdown, '状态：已到期');
}

test('1.6.5 matches the reviewed slim rules, has zero __agFrontendText dependency, and keeps historical 1.5.32/1.5.31/1.5.30 identities', () => {
    assert.equal(profile.rulesModule, 'agy_hub_web_165');
    assert.equal(sha(JSON.stringify(rules)), profile.rulesSha256);
    assert.equal(rules.some(([, target]) => target.includes('__agFrontendText')), false);
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1532'
        && p.cacheSha256 === '94d0b40151e480ece273d1f0b813d5501c89e77ee1809d10bfa8bd0676690191'));
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1531'
        && p.cacheSha256 === '55ab4819fdc7cad78a963db5743b46419d536409b637cb0f7ee97dac5e8848c5'));
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1530'
        && p.cacheSha256 === 'f9401d39df93afd96efdea82bbf1af6ed41af5ae119c60849b0dbd3f201fd710'));
    assert.throws(() => compileHubSource(Buffer.from('different source'), rules, sourceSha256), /source identity/);
});

test('1.6.5 injected expressions have zero free-identifier drift', () => {
    require('./hub_rule_identifiers')(rules, new Map());
});

test('1.6.5 offline rule contract verifies runtime tool cards, 24h cron, snooze, self-contained timer titles, and status lines', () => {
    const shard01 = require('../translations/rules/agy_hub_web_165/01-runtime-tool-cards-and-steps.json');
    const shard02 = require('../translations/rules/agy_hub_web_165/02-schedule-snooze-tasks-24h.json');
    verifyScheduleSnoozeTasks24h({
        cronCode: shard02[0][1],
        runTimeCode: shard02[1][1],
        ordinalCode: shard02[2][1],
        snoozeCode: shard02[3][1],
        countdownCode: shard02[4][1],
        sidebarRowExpr: shard02[5][1],
        floatingRowExpr: shard02[6][1],
        summaryCode: shard02[7][1],
        sysMsgExpr: shard02[8][1],
    });

    const ctx = vm.createContext({
        chrome: { i18n: { getMessage: id => `msg:${id}` } },
        mvd: () => 'files',
        afa: s => s,
        uAd: p => p,
        os: n => String(n),
        hg: x => x,
        e6b: x => x.path,
        _agZhAccTitle: s => s?.key === 'skill_used' && s?.title === 'Skills Used' ? '已用技能' : s?.title,
    });
    vm.runInContext(shard01[0][1], ctx);
    vm.runInContext(shard02[4][1], ctx);
    assert.equal(ctx.PB(45000), '45 秒');
    assert.equal(ctx.PB(3900000), '1 小时 5 分钟');

    const summarizeGroup = vm.runInContext(`(f,b,g,a,d,c)=>{${shard01[3][1]}}`, ctx);
    assert.equal(summarizeGroup([1], [1], [1], [1], [1], ''), '已探索文件、已运行命令、已编辑文件、已检查记忆、已更新记忆');

    const aboveInput = vm.runInContext(
        `(k,l,d,n,c,h,p)=>{const I={useMemo:fn=>fn()};let r,t;${shard01[12][1]},[]);return t;}`,
        ctx
    );
    assert.equal(aboveInput(2, '', 1, 1, 0, 2, []), '正在等待 2 个定时器、2 个子智能体/任务正在运行');
    assert.equal(aboveInput(1, '15s timer', 0, 0, 1, 1, []), '正在等待 15 秒定时器、1 个子智能体等待处理');

    const shard04 = require('../translations/rules/agy_hub_web_165/04-hardcoded-ui.json');
    const nbRule = shard04.find(([s]) => s.startsWith('var NB=a=>'));
    assert.ok(nbRule);
    const timeCtx = vm.createContext({ Ieb: v => v });
    vm.runInContext(nbRule[1].replace(/,$/, ';'), timeCtx);
    assert.equal(timeCtx.NB('5 seconds'), '刚刚');
    assert.equal(timeCtx.bgb('5 seconds'), '刚刚');
    assert.equal(timeCtx.NB('1 hour'), '1小时');
    assert.equal(timeCtx.bgb('1 hour'), '1小时前');
    assert.equal(timeCtx.NB('6 days'), '6天');
    assert.equal(timeCtx.bgb('6 days'), '6天前');
    assert.equal(timeCtx.NB('2 months'), '2个月');
    assert.equal(timeCtx.bgb('2 months'), '2个月前');

    const shard03 = require('../translations/rules/agy_hub_web_165/03-dynamic-surfaces.json');
    assert.ok(shard03[0][1].includes('["The precursor to Helium for speed and efficiency","Helium 的前代版本，兼顾速度与效率。"]'));
    const kgfRule = shard03.find(([s]) => s.startsWith('function Kgf({text:a,className:b})'));
    assert.ok(kgfRule && kgfRule[1].includes('Google 无法控制第三方开发者工具的可用性或功能'));

    const tdRule = shard01.find(([s]) => s.startsWith('function t_d(a,b)'));
    assert.ok(tdRule);
    const tdCtx = vm.createContext({});
    vm.runInContext(tdRule[1], tdCtx);
    assert.deepEqual(Array.from(Object.entries(tdCtx.t_d('blocked', false))), [['id', 'status-blocked'], ['label', '需要输入']]);
    assert.deepEqual(Array.from(Object.entries(tdCtx.t_d('in_progress', false))), [['id', 'status-in-progress'], ['label', '运行中']]);
    assert.deepEqual(Array.from(Object.entries(tdCtx.t_d('idle', true))), [['id', 'status-unread'], ['label', '未读']]);
    assert.deepEqual(Array.from(Object.entries(tdCtx.t_d('idle', false))), [['id', 'status-idle'], ['label', '空闲']]);
});

test('[hub-upgrade:i18n-bootstrap] agy 1.6.5 bypasses extensionView gate, keeps official zh-CN authoritative, and patches missing entries', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.6.5 HTTP frontend required');
    const candidate = compileSample();
    new vm.Script(candidate);

    assert.ok(candidate.includes('da=!h,ia=void 0,sa=NEe({enabled:!0,storageService:oa(),supportedLocales:["zh-CN"],appConfigLocale:"zh-CN",autoSwitchMode:"post_tos"});'));

    const zh = zhPath ? JSON.parse(fs.readFileSync(zhPath, 'utf8')) : {
        '1003378631052231269': { message: 'Failed to display file.' },
        '1006144710795670375': { message: 'Skill' },
        '5404815407260756566': { message: '语言' },
        '1516450879065223719': { message: 'Moved $PLUGIN_NAME$ up', placeholders: { PLUGIN_NAME: { content: '$1' } } },
        '8272142011930793408': { message: '{COUNT, plural, =1 {{count} session} other {{count} sessions}}' },
    };
    const en = enPath ? JSON.parse(fs.readFileSync(enPath, 'utf8')) : {
        '1003378631052231269': { message: 'Failed to display file.' },
        '1006144710795670375': { message: 'Skill' },
        '5404815407260756566': { message: 'Language' },
        '1516450879065223719': { message: 'Moved $PLUGIN_NAME$ up', placeholders: { PLUGIN_NAME: { content: '$1' } } },
        '8272142011930793408': { message: '{COUNT, plural, =1 {{count} session} other {{count} sessions}}' },
    };
    if (enPath) assert.equal(createHash('sha256').update(fs.readFileSync(enPath)).digest('hex'), enSha256);
    if (zhPath) assert.equal(createHash('sha256').update(fs.readFileSync(zhPath)).digest('hex'), zhSha256);

    const stateMachineCode = fragment(candidate, 'var Jze=RegExp("^(ar|ckb', ';var Mze=({label:a,');
    const bootCode = fragment(candidate, 'var sEe="en en-XA', ';function OEe(');
    function startI18n(storagePromise, fetchImpl) {
        const root = { lang: 'en', dir: 'ltr' };
        const urls = [];
        const sandbox = {
            URL, URLSearchParams, AbortController, AbortSignal, setTimeout, clearTimeout,
            e: value => value,
            document: {
                currentScript: null,
                scripts: [{ getAttribute: k => k === 'src' ? '/main.js?v=603190c4' : null }],
                documentElement: root,
            },
            location: { href: 'http://127.0.0.1:43210/?extensionView=true&locale=fr', search: '?extensionView=true&locale=fr' },
            navigator: { languages: ['en-US'] },
            __APP_CONFIG__: { locale: 'en' },
            console: { warn: () => {} },
            fetch: async (url, opts) => {
                urls.push(url);
                assert.equal(opts.credentials, 'same-origin');
                return fetchImpl(url);
            },
        };
        const ctx = vm.createContext(sandbox);
        vm.runInContext('window=globalThis', ctx);
        vm.runInContext(`${stateMachineCode};\n${bootCode}`, ctx);
        const handle = vm.runInContext(
            'NEe({enabled:!0,storageService:storagePromise,supportedLocales:["zh-CN"],appConfigLocale:"zh-CN",autoSwitchMode:"post_tos"})',
            Object.assign(ctx, { storagePromise })
        );
        return { handle, root, urls, i18n: sandbox.chrome.i18n };
    }

    const makeStorage = () => Promise.resolve({
        get: () => null,
        onDidChange: () => () => {},
        store: () => {},
        remove: () => {},
    });

    await t.test('[hub-check:i18n-bootstrap/locale-and-catalog]', async () => {
        const { handle, root, urls, i18n } = startI18n(makeStorage(), async () => ({ ok: true, status: 200, json: async () => zh }));
        assert.equal(i18n.getUILanguage(), 'zh-CN');
        assert.equal(await handle.ready, 'zh-CN');
        assert.equal(handle.enabled, true);
        assert.deepEqual(root, { lang: 'zh-CN', dir: 'ltr' });
        assert.deepEqual(urls, ['/i18n/zh-CN.json?v=603190c4']);
        handle.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/overrides-and-placeholders]', async () => {
        const { handle, i18n } = startI18n(makeStorage(), async () => ({ ok: true, status: 200, json: async () => zh }));
        await handle.ready;
        assert.equal(i18n.getMessage('5404815407260756566'), '语言');
        assert.equal(i18n.getMessage('1003378631052231269'), '无法显示文件。');
        assert.equal(i18n.getMessage('1516450879065223719', ['Figma']), '已上移 Figma');
        handle.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/fallback-and-unready]', async () => {
        const { handle, i18n } = startI18n(makeStorage(), async () => ({ ok: false, status: 500, json: async () => ({}) }));
        assert.equal(i18n.getMessage('1003378631052231269'), '');
        await handle.ready;
        handle.dispose();
    });

    await t.test('[hub-check:i18n-bootstrap/official-catalogs]', () => {
        const localeRule = require('../translations/rules/agy_hub_web_165/00-i18n-bootstrap-and-overrides.json')[1][1];
        const ov = JSON.parse(localeRule.match(/const _agZhI18nOverrides=(\{.*?\});/)[1]);
        assert.ok(Object.keys(ov).length >= 360);
        assert.equal(ov['6349591039363328137'], '分叉对话');
        assert.equal(ov['613239725938501591'], '拉取请求');
        for (const [k, v] of Object.entries(ov)) {
            if (!en[k]) continue;
            // Only untranslated entries and explicit Fork / Pull Request terminology keys may override official zh-CN.
            const isApprovedTermOverride = /\bFork|\bPull Request/i.test(zh[k].message);
            assert.ok(zh[k].message === en[k].message || isApprovedTermOverride, `must not overwrite already-translated official key ${k}`);
            assert.notEqual(v, en[k].message);
        }
    });
});

test('[hub-upgrade:hardcoded-ui] official agy 1.6.5 localizes remaining hardcoded UI and 24h schedule/snooze/tasks', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.6.5 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:hardcoded-ui/settings-and-presets]', () => {
        assert.ok(candidate.includes('title:"工作区"'));
        assert.ok(candidate.includes('{title:"实验功能",id'));
        assert.ok(candidate.includes('label:"管理员权限（UAC）"'));
    });

    await t.test('[hub-check:hardcoded-ui/time-and-updates]', () => {
        assert.ok(candidate.includes('label:"最近 7 天"'));
        assert.ok(candidate.includes('已工作 ${PB(r)}'));
    });

    await t.test('[hub-check:hardcoded-ui/side-panel-and-errors]', () => {
        assert.ok(candidate.includes('title:"新建分支提问"'));
        assert.ok(candidate.includes('d.push({title:"最近文件",items:t})'));
        assert.ok(candidate.includes('iconName:"bug_report",tooltip:"轨迹调试视图"'));
    });

    await t.test('[hub-check:hardcoded-ui/schedule-snooze-tasks-24h]', () => {
        const shard02 = require('../translations/rules/agy_hub_web_165/02-schedule-snooze-tasks-24h.json');
        for (const [, target] of shard02) assert.ok(candidate.includes(target));
        verifyScheduleSnoozeTasks24h({
            cronCode: shard02[0][1],
            runTimeCode: shard02[1][1],
            ordinalCode: shard02[2][1],
            snoozeCode: shard02[3][1],
            countdownCode: shard02[4][1],
            sidebarRowExpr: shard02[5][1],
            floatingRowExpr: shard02[6][1],
            summaryCode: shard02[7][1],
            sysMsgExpr: shard02[8][1],
        });
    });
});

test('[hub-upgrade:tool-cards] official agy 1.6.5 localizes agent runtime tool cards, memory, computer steps, and approvals', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.6.5 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:tool-cards/zod-status-and-summaries]', () => {
        assert.ok(candidate.includes('已探索${_agZhStepNoun(f)}'));
        assert.ok(candidate.includes('已检查记忆'));
        assert.ok(candidate.includes('已更新记忆'));
        assert.ok(candidate.includes('仅显示最近 ${g.length} 个计算机操作步骤'));
        assert.ok(candidate.includes('正在等待命令完成（最多 ${a.waitDurationSeconds} 秒）'));
        assert.ok(candidate.includes('子智能体/任务'));
    });

    await t.test('[hub-check:tool-cards/step-summaries-duration-and-approvals]', () => {
        assert.ok(candidate.includes('等待批准授予管理员权限'));
        assert.ok(candidate.includes('等待批准${_agZhPermNames[b]??"访问"}'));
        assert.ok(candidate.includes('已搜索文件：${a.pattern}'));
        assert.ok(candidate.includes('已调用子智能体：${a.subagentName}'));
        assert.ok(candidate.includes('已创建 ${c}'));
        assert.ok(candidate.includes('已查看 ${b}:'));
    });
});

test('[hub-upgrade:dynamic-prelude] official agy 1.6.5 stays prelude-free and localizes remaining dynamic backend surfaces', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.6.5 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:dynamic-prelude/quota-and-no-side-effects]', () => {
        assert.equal(candidate.includes('__agFrontendText'), false);
        const fn = vm.runInNewContext(
            'const SAa=w=>w;' + fragment(candidate, 'function VAa(a){', 'function WAa(') + ';VAa'
        );
        assert.equal(fn({ window: { kind: 'timed', amount: 5, unit: 'h' } }), '5 小时限额');
        assert.equal(fn({ window: { kind: 'daily' } }), '每日限额');
        assert.equal(fn({ window: { kind: 'weekly' } }), '每周限额');
        assert.ok(candidate.includes('将于 ${d} 后重置'));
    });

    await t.test('[hub-check:dynamic-prelude/model-slash-quota-plan-marketplace]', () => {
        const ctx = vm.createContext({
            J: { SlashCommandType: { SYSTEM: 1 } },
            O2b: {},
        });
        vm.runInContext(fragment(candidate, 'const _agZhSystemCommands=new Map(', 'function Q2b(a){'), ctx);
        assert.equal(
            ctx._agZhSystemCommandDescription({
                title: 'plan',
                description: 'Plan carefully before executing a task.',
                info: { type: 1, name: 'plan' },
            }),
            '执行任务前先制定计划。'
        );
        assert.equal(
            ctx._agZhSystemCommandDescription({
                title: 'custom',
                description: 'Plan carefully before executing a task.',
                info: { type: 1, name: 'custom' },
            }),
            'Plan carefully before executing a task.'
        );
        assert.ok(candidate.includes('b==="Upgrade to AI Pro"?"升级到 AI Pro":'));
        assert.ok(candidate.includes('section?.key==="skill_used"&&section?.title==="Skills Used"?"已用技能"'));
    });
});

test('[hub-upgrade:plugin-marketplace] official agy 1.6.5 marketplace keeps display and catalog identities separate', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.6.5 HTTP frontend required');
    const candidate = compileSample();
    const ctx = vm.createContext({});
    vm.runInContext(fragment(candidate, 'const _agZhHubCatalogDescriptions=new Map(', 'function G7({'), ctx);

    await t.test('[hub-check:plugin-marketplace/cards-and-groups]', () => {
        const docs = {
            id: 'antigravity-plugins-official/plugin/gdocs',
            marketplace: 'antigravity-plugins-official',
            kind: { case: 'plugin' },
            displayName: 'Google Docs',
            description: 'Read, draft, and edit docs.',
        };
        assert.equal(ctx._agZhHubCatalogDescription(docs), '阅读、起草和编辑文档。');
        assert.equal(ctx._agZhHubCatalogDescription({ ...docs, kind: { case: 'skill' } }), docs.description);
        const [title, desc] = ctx._agZhHubMarketShelf({
            id: 'developer-tools',
            displayName: 'Developer Tools',
            description: 'APIs, services, and tools to build, test, secure, and run your apps.',
        });
        assert.equal(title, '开发者工具');
        assert.equal(desc, '用于构建、测试、保护和运行应用的 API、服务和工具。');
        assert.equal(ctx._agZhHubMarketCategory({ id: 'developer-tools', label: 'Developer Tools' }), '开发者工具');
        assert.ok(candidate.includes('添加插件包后会自动安装其后续新增的插件。'));
        assert.ok(candidate.includes('无法加载插件，请重试。'));
    });

    await t.test('[hub-check:plugin-marketplace/identity-and-remote]', () => {
        assert.equal(
            ctx._agZhHubRemoteDescription('github', 'GitHub', 'Access and clone GitHub repositories in remote projects'),
            '在远程项目中访问和克隆 GitHub 仓库'
        );
        assert.equal(
            ctx._agZhHubRemoteDescription('custom', 'GitHub', 'Access and clone GitHub repositories in remote projects'),
            'Access and clone GitHub repositories in remote projects'
        );
        assert.deepEqual(
            Array.from(ctx._agZhHubMarketShelf({ id: 'third-party', displayName: 'Developer Tools', description: 'Custom' })),
            ['Developer Tools', 'Custom']
        );
    });
});
