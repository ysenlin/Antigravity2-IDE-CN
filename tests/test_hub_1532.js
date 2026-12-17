'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { buildFrontendTextPrelude } = require('../dom_fallback');
const { compileHubSource, createHubLoader } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = 'b50c9bad503ebb4d855b2b230f03ede1eceb04f122289ddad513a986b3bd2dce';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1532;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1532_SAMPLE;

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

function verifyScheduleSnoozeTasks24h({ cronCode, runTimeCode, ordinalCode, snoozeCode, countdownCode, sidebarRowExpr, floatingRowExpr, summaryCode, sysMsgExpr, prelude }) {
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
        SY: s => ({ cron: s, timeZone: undefined }),
        Mte: parseCron,
        Xte: d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(),
        Vte: d => ({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes() }),
        xRc: tz => tz,
    });
    vm.runInContext(`${cronCode}\n${runTimeCode}\n${ordinalCode}`, schedCtx);

    assert.equal(schedCtx.g5(9, 0), '09:00');
    assert.equal(schedCtx.g5(14, 30), '14:30');
    assert.equal(schedCtx.g5(0, 5), '00:05');
    assert.equal(schedCtx.iue(1), '1日');
    assert.equal(schedCtx.iue(22), '22日');
    assert.equal(schedCtx.iue(28), '28日');

    assert.equal(schedCtx.Ute('invalid'), '自定义计划');
    assert.equal(schedCtx.Ute('*/15 * * * *'), '每 15 分钟');
    assert.equal(schedCtx.Ute('*/15 * * * 1-5'), '工作日每 15 分钟');
    assert.equal(schedCtx.Ute('0 * * * *'), '每小时');
    assert.equal(schedCtx.Ute('30 * * * *'), '每小时 :30');
    assert.equal(schedCtx.Ute('0 */2 * * *'), '每 2 小时');
    assert.equal(schedCtx.Ute('0 9,10,11 * * 1-5'), '工作日 09:00 至 11:00 每小时');
    assert.equal(schedCtx.Ute('0 9 * * *'), '每天 09:00');
    assert.equal(schedCtx.Ute('30 9,18 * * *'), '每天 09:30、18:30');
    assert.equal(schedCtx.Ute('0 9 * * 1-5'), '工作日 09:00');
    assert.equal(schedCtx.Ute('0 9 * * 0,6'), '周末 09:00');
    assert.equal(schedCtx.Ute('0 9 * * 1'), '每周一 09:00');
    assert.equal(schedCtx.Ute('0 9 * * 1,3,5'), '周一、周三、周五 09:00');
    assert.equal(schedCtx.Ute('0 9 1 * *'), '每月1日 09:00');

    const base = new Date(2026, 11, 17, 10, 0, 0);
    assert.equal(schedCtx.Yte(new Date(2026, 11, 17, 14, 30), base), '今天 14:30');
    assert.equal(schedCtx.Yte(new Date(2026, 11, 18, 9, 0), base), '明天 09:00');
    assert.equal(schedCtx.Yte(new Date(2026, 11, 16, 8, 5), base), '昨天 08:05');
    assert.equal(schedCtx.Yte(new Date(2026, 11, 21, 9, 0), base), '周一 09:00');
    assert.doesNotMatch(schedCtx.Yte(new Date(2026, 11, 28, 9, 0), base, { withTime: true }), /\b(?:Jan|Feb|Dec|AM|PM)\b/);
    assert.equal(schedCtx.Zte(new Date(2026, 11, 17, 14, 30), base), '下次运行：今天 14:30');
    assert.equal(schedCtx.Zte(new Date(2026, 11, 18, 9, 0), base, 'GMT+8'), '下次运行：明天 09:00 GMT+8');
    assert.equal(schedCtx.Zte(new Date(2026, 11, 21, 9, 0), base), '下次运行：周一 09:00');
    assert.doesNotMatch(schedCtx.Zte(new Date(2026, 11, 28, 9, 0), base), /Next run|around|AM|PM/);

    const msgs = {
        '9137737858901958650': '1 小时后',
        '3028364430796018674': '3 小时后',
        '8101373821124012015': '下周',
        '1028039008175757456': '现在',
        '4002040045129799602': '后台运行中',
    };
    const snoozeCtx = vm.createContext({
        chrome: { i18n: { getMessage: id => msgs[id] || id } },
        Z2c: () => '明天',
        Date,
    });
    vm.runInContext(snoozeCode, snoozeCtx);
    const presets = snoozeCtx.$2c(base.getTime());
    assert.equal(presets.find(p => p.id === 'tomorrow').hint, '09:00');
    assert.equal(presets.find(p => p.id === 'next_week').hint, '周一 09:00');
    assert.doesNotMatch(presets.find(p => p.id === 'one_hour').hint, /AM|PM/i);
    assert.equal(snoozeCtx.e3c(Date.now() - 1000), '现在');
    assert.match(snoozeCtx.e3c(Date.now() + 10 * 60 * 1000), /^\d+分钟$/);
    assert.match(snoozeCtx.e3c(Date.now() + 2 * 3600 * 1000), /^\d+小时$/);
    assert.match(snoozeCtx.e3c(Date.now() + 10 * 86400 * 1000), /^\d+月\d+日$/);

    const rtCtx = vm.createContext({ chrome: { i18n: { getMessage: id => msgs[id] || id } } });
    vm.runInContext(prelude, rtCtx);
    vm.runInContext(countdownCode, rtCtx);

    assert.equal(rtCtx.T8c(2500, 0), '剩余 2 秒');
    assert.equal(rtCtx.T8c(5 * 60 * 1000, 0), '剩余 5 分钟');
    assert.equal(rtCtx.T8c(2 * 3600 * 1000, 0), '剩余 2 小时');
    assert.equal(rtCtx.T8c((2 * 60 + 30) * 60 * 1000, 0), '剩余 2 小时 30 分钟');
    assert.equal(rtCtx.T8c(((24 + 2) * 60 + 5) * 60 * 1000, 0), '剩余 1 天 2 小时 5 分钟');

    const renderSidebarRow = vm.runInContext(
        `(v,r)=>{const H={createElement:()=>null},W8c="W8c";return {${sidebarRowExpr}}.label;}`,
        rtCtx
    );
    assert.equal(renderSidebarRow('15s timer', { isRunning: true }), '15 秒定时器');
    assert.equal(renderSidebarRow('5m timer', { isRunning: true }), '5 分钟定时器');
    assert.equal(renderSidebarRow('Schedule wake-up timer', { isRunning: true }), '设置唤醒定时器');
    const plainCommands = ['clear', 'status', 'help', 'reset', 'update', 'build', 'test', 'logs', 'view logs', 'run tests', 'node --test', 'git status', 'npm test'];
    for (const cmd of plainCommands) {
        assert.equal(renderSidebarRow(cmd, { isRunning: true }), cmd, `sidebar must preserve command: ${cmd}`);
    }

    const renderFloatingRow = vm.runInContext(
        `(a)=>{const H={createElement:(t,p,c)=>c};return [${floatingRowExpr}][0];}`,
        rtCtx
    );
    assert.equal(renderFloatingRow({ kind: 'task', title: '15s timer' }), '15 秒定时器');
    assert.equal(renderFloatingRow({ kind: 'task', title: '1h 30m timer' }), '1 小时 30 分钟定时器');
    assert.equal(renderFloatingRow({ kind: 'task', title: 'CustomTask' }), 'CustomTask');
    assert.equal(renderFloatingRow({ kind: 'terminal', title: '15s timer' }), '15s timer');
    for (const cmd of plainCommands) {
        assert.equal(renderFloatingRow({ kind: 'task', title: cmd }), cmd, `floating task row must preserve command: ${cmd}`);
        assert.equal(renderFloatingRow({ kind: 'terminal', title: cmd }), cmd, `floating terminal row must preserve command: ${cmd}`);
    }

    vm.runInContext(summaryCode, rtCtx);
    assert.equal(rtCtx.M9d({ taskTitles: ['15s timer'], subagents: 0 }), '1 个后台任务：15 秒定时器');
    assert.equal(rtCtx.M9d({ taskTitles: [], subagents: 1 }), '1 个子智能体');
    assert.equal(rtCtx.M9d({ taskTitles: ['15s timer', 'status', 'clear'], subagents: 2 }), '2 个子智能体和3 个后台任务：15 秒定时器、status 及另外 1 项');
    assert.equal(rtCtx.M9d({ taskTitles: ['view logs', 'run tests'], subagents: 0 }), '2 个后台任务：view logs、run tests');
    assert.equal(rtCtx.M9d({ taskTitles: [], subagents: 1 }, { hideSubagents: true }), '后台运行中');

    const renderSysMsg = vm.runInContext(
        `(g,h)=>{const H={createElement:(t,p)=>p},l6="l6",c=!1,a={},iDe=()=>!0;return ${sysMsgExpr};}`,
        rtCtx
    );
    const inputMd = '> **Status:** Fired\n> 请简短告知用户定时触发成功。\n\n```\n**Status:** Fired\nStatus: Expired\n```\n\n**Status:** Fired';
    const rendered = renderSysMsg(
        { markdown: inputMd, contentBlocks: [{ block: { case: 'markdown', value: '**Status**: Cancelled\n**Status:** CustomState' } }] },
        'Status: Expired'
    );
    assert.equal(rendered.renderInfo.markdown, '> **Status:** Fired\n> 请简短告知用户定时触发成功。\n\n```\n**Status:** Fired\nStatus: Expired\n```\n\n**状态：** 已触发');
    assert.equal(rendered.renderInfo.contentBlocks[0].block.value, '**状态：** 已取消\n**Status:** CustomState');
    assert.equal(rendered.fallbackMarkdown, '状态：已到期');
}

test('1.5.32 matches the reviewed rules and keeps the previous 1.5.31 and 1.5.30 cache identities', () => {
    assert.equal(profile.rulesModule, 'agy_hub_web_1532');
    assert.equal(sha(JSON.stringify(rules)), profile.rulesSha256);
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1531'
        && p.cacheSha256 === '3d50d42ab3f4c0e41638104f68c9dac57baac910ced0b8e65c3e749c22b12edb'));
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1531'
        && p.cacheSha256 === '55ab4819fdc7cad78a963db5743b46419d536409b637cb0f7ee97dac5e8848c5'));
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1530'
        && p.cacheSha256 === '1498e488149a3cdaf37a17b24f04a7bdf56857712f9e1d034292698086be847a'));
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1530'
        && p.cacheSha256 === 'f9401d39df93afd96efdea82bbf1af6ed41af5ae119c60849b0dbd3f201fd710'));
    assert.throws(() => compileHubSource(Buffer.from('different source'), rules, sourceSha256), /source identity/);
});

test('1.5.32 injected expressions retain the verified enclosing bindings', () => {
    require('./hub_rule_identifiers')(rules, new Map([
        ['var L=(A?"Rejected":q?"Canceled":F?"Interrupted":void 0)||(l&&I==="Running"?"Ran":I);l=f?.interaction', new Set(['c', 'O', 'p', 'D'])],
        ['return H.createElement(rX,{key:Ya.id,name:ib,description:Oa.description,logo:Oa.logo,userCount:Ya.isSkill?', new Set(['h', 'g', '$a'])],
    ]));
});

test('1.5.32 offline rule contract verifies 24h cron, snooze, countdown, timer rows, running summary, systemMessage status, and token pricing', () => {
    const shard07 = require('../translations/rules/agy_hub_web_1532/07-schedule-snooze-tasks-24h.json');
    const shard06 = require('../translations/rules/agy_hub_web_1532/06-verified-display.json');
    const tokenRule = shard06.find(([src]) => src.includes('inputPricePerMillionTokens'));
    assert.ok(tokenRule, 'missing 1M tokens pricing rule');
    assert.equal(tokenRule[1].split('/ 百万 tokens').length - 1, 3);
    assert.ok(!tokenRule[1].includes('词元') && !tokenRule[1].includes('令牌'));

    verifyScheduleSnoozeTasks24h({
        cronCode: shard07[0][1],
        runTimeCode: shard07[1][1],
        ordinalCode: shard07[2][1],
        snoozeCode: shard07[3][1],
        countdownCode: shard07[4][1],
        sidebarRowExpr: shard07[5][1],
        floatingRowExpr: shard07[6][1],
        summaryCode: shard07[7][1],
        sysMsgExpr: shard07[8][1],
        prelude: buildFrontendTextPrelude(),
    });
});

test('1.5.32 production loader serves the bound compiled bytes over loopback', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.32 HTTP frontend required');
    const candidate = Buffer.from(compileSample());
    const loader = createHubLoader({ report: false, managedRuntime: {
        acquire: async () => ({ path: samplePath, candidate }),
        revalidate: async file => assert.equal(file, samplePath),
    } }, require, { checkOwner: async () => 'fixture-owner' });
    t.after(() => loader.dispose());
    const origin = 'http://127.0.0.1:12345';
    const { redirectURL } = await new Promise(resolve => loader.redirect({
        url: origin + '/main.js?v=b50c9bad', frame: { url: origin + '/settings' },
        method: 'GET', resourceType: 'script',
    }, resolve));
    const response = await fetch(redirectURL);
    assert.equal(response.status, 200);
    assert.equal(sha(Buffer.from(await response.arrayBuffer())), profile.cacheSha256);
});

test('[hub-upgrade:hardcoded-ui] official agy 1.5.32 localizes remaining hardcoded UI branches without breaking values or callbacks', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.32 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:hardcoded-ui/settings-and-presets]', () => {
        const modelName = vm.runInNewContext([
            fragment(candidate, 'function eVc(', 'var gVc='),
            fragment(candidate, 'function _agZhEffortLabel(', 'function pVc('),
            fragment(candidate, 'function qVc(', 'function tVc('),
            'sVc',
        ].join('\n'), {
            nVc: a => ({ name: a.label }), oVc: () => undefined, kZ: () => undefined, lZ: new Map(), nZ: () => undefined,
            rVc: /-(none|low|medium|high|xhigh|max)$/,
            chrome: { i18n: { getMessage: id => id === '7804136739694774178' && '高' } },
        });
        for (const label of ['Unknown model High', 'Unknown model (HIGH)', 'Unknown model']) {
            assert.equal(modelName({ label, modelId: 'unknown-high' }), 'Unknown model 高');
        }
        assert.equal(modelName({ label: 'High Fidelity', modelId: 'unknown' }), 'High Fidelity');

        const workspacePresets = vm.runInNewContext(
            `${fragment(candidate, 'function ptd(', 'function rtd(')};({ label: ptd, desc: qtd })`
        );
        assert.equal(workspacePresets.label('newWorkspace'), '新建工作区');
        assert.equal(workspacePresets.label('noProject'), '无项目');
        assert.equal(workspacePresets.label('lastWorkspace'), '上次的工作区');
        assert.equal(workspacePresets.desc('noProject'), '不使用工作区开始，适合常规问题。');
        assert.ok(candidate.includes('label:"启用终端沙箱"'));
        assert.ok(candidate.includes('label:"终端命令自动执行"'));
        assert.ok(candidate.includes('label:"启用远程控制"'));
        assert.ok(!candidate.includes('/ 1M tokens'));
        assert.ok(!candidate.includes('/ 百万词元'));
        assert.equal(candidate.split('/ 百万 tokens').length - 1, 3);
    });

    await t.test('[hub-check:hardcoded-ui/time-and-updates]', () => {
        const updateLabel = vm.runInNewContext(`${fragment(candidate, 'function rAa(', 'function sAa(')};rAa`);
        assert.equal(updateLabel('available for download'), '有可用更新');
        assert.equal(updateLabel('downloading'), '正在下载更新');
        assert.equal(updateLabel('ready'), '重启以更新');

        const relTime = vm.runInNewContext(
            `${fragment(candidate, 'var Ubb=', '}};')}}} ;${fragment(candidate, 'var Zbb={code:"en-US"', ',formatLong:')}};Zbb.formatDistance`
        );
        assert.equal(relTime('xMinutes', 3, { addSuffix: true, comparison: -1 }), '3 分钟前');
        assert.equal(relTime('xHours', 2, { addSuffix: true, comparison: 1 }), '2 小时后');
    });

    await t.test('[hub-check:hardcoded-ui/side-panel-and-errors]', () => {
        const mainPart = candidate.slice(candidate.indexOf('(function(){'));
        const failure = fragment(mainPart, 'return y.success===!1?(g(bh.PLUGIN_DELETE_FAILED', '}let v=Ic(O.PluginItemSchema');
        const log = [];
        const render = vm.runInNewContext('(y)=>{' + failure + '}', {
            g: (_, error) => log.push(error.message), bh: {},
            chrome: { i18n: { getMessage: id => id === '9052080235966678387' && '未能删除插件。' } },
        });
        assert.equal(render({ success: false }), '未能删除插件。');
        assert.equal(render({ success: false, message: 'specific detail' }), 'specific detail');
        assert.equal(render({ success: true }), null);
        assert.deepEqual(log, ['Failed to delete plugin.', 'specific detail']);
        assert.equal(mainPart.split('"Failed to delete plugin."').length, 2);
        assert.ok(!mainPart.includes('"Archive Workspace"'));
        const waiting = vm.runInNewContext(fragment(mainPart, 'function sGa(', 'function tGa(') + ';sGa', {
            jq: a => a.sensitive, kq: a => a.computer, rGa: () => false,
        });
        const permission = value => waiting({ summary: { waitingSteps: [
            { step: { requestedInteraction: { interaction: { case: 'permission', value } } } },
        ] } });
        assert.deepEqual({ ...permission({ sensitive: true }) }, {
            label: '敏感操作确认', detail: '打开以审查并确认', canInlineApprove: false,
        });
        assert.equal(permission({ computer: true }).canInlineApprove, false);
        assert.deepEqual({ ...permission({ resource: { action: 'read', target: 'Docs/High' } }) }, {
            label: '权限：read', detail: 'Docs/High', canInlineApprove: true,
        });
        assert.ok(mainPart.includes('"aria-label":"放大",title:"放大",className:"zoom-button zoom-button-in","data-testid":"toolbar-zoom-in"'));
        assert.ok(mainPart.includes('prefix:l?"正在提问":"已提问",content:`${a.length} 个问题`'));
        assert.ok(!mainPart.includes('showUploadError?.("Maximum number of attachments reached")'));
        assert.ok(!mainPart.includes('newTabLabel:"New Browser"'));
        assert.ok(!mainPart.includes('paneTitle:"Browser"'));
        assert.ok(!mainPart.includes('"Browser is disabled by administrator"'));
        assert.ok(mainPart.includes('title:k?a?"智能体":"浏览器":"本机"'));
        assert.ok(mainPart.includes('xo("已复制到剪贴板")'));
        assert.ok(mainPart.includes('d.push({title:"最近文件",items:t})'));
    });

    await t.test('[hub-check:hardcoded-ui/schedule-snooze-tasks-24h]', () => {
        const prelude = candidate.slice(0, candidate.indexOf('(function(){'));
        const mainPart = candidate.slice(candidate.indexOf('(function(){'));
        verifyScheduleSnoozeTasks24h({
            cronCode: fragment(mainPart, 'var Nte="周日 周一 周二 周三 周四 周五 周六".split(" ")', '\nfunction Vte('),
            runTimeCode: fragment(mainPart, 'function Yte(', ';var $te='),
            ordinalCode: fragment(mainPart, 'function iue(a){return`${a}日`}', '\nfunction jue('),
            snoozeCode: fragment(mainPart, 'function $2c(', '\nfunction f3c('),
            countdownCode: fragment(mainPart, 'const _agZhHubTimerRe=new RegExp(', 'function U8c('),
            sidebarRowExpr: fragment(mainPart, 'label:_agZhHubTimerTitle(v),detail:r.isRunning&&r.deadlineMs!==void 0&&H.createElement(W8c,{deadlineMs:r.deadlineMs})', ',mono:!u'),
            floatingRowExpr: fragment(mainPart, 'H.createElement("span",{className:"text-foreground truncate"},a.kind==="task"?_agZhHubTimerTitle(a.title):a.title),a.kind==="task"', '&&a.isDaemon'),
            summaryCode: fragment(mainPart, 'function M9d(', ';function N9d('),
            sysMsgExpr: fragment(mainPart, '(()=>{const __m={fired:"已触发"', ')))):b('),
            prelude,
        });
    });
});

test('[hub-upgrade:tool-cards] official agy 1.5.32 localizes tool status and summary renderers', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.32 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:tool-cards/zod-status-and-summaries]', () => {
        const toolRenderers = vm.runInNewContext(
            `({${fragment(candidate, 'runCommand:function(a){var b=fg(a);', ',generic:function')}})`,
            { fg: x => x, m4: () => '', cO: () => false }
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

        const zodStatusFragment = fragment(
            candidate,
            'D=A?chrome.i18n.getMessage("8414797597294809934")',
            'l=f?.interaction'
        );
        const evalZodStatus = vm.runInNewContext(
            `(function({ A, q, F, l, I, p, c }) {
                const O = { CortexStepStatus: { RUNNING: 1, DONE: 2, CANCELED: 3, INTERRUPTED: 4 } };
                const chrome = { i18n: { getMessage: id => ({
                    '8414797597294809934': '已拒绝',
                    '2997875595118291487': '已取消',
                    '2149835216067769776': '已中断',
                    '7756960321360462856': '已运行',
                })[id] } };
                let D;
                ${zodStatusFragment}
                return { D, K: L };
            })`
        );
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, F: false, l: false, I: 'Running', p: 'run_command', c: 1 }) }, { D: '正在运行命令', K: 'Running' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, F: false, l: false, I: 'Ran', p: 'run_command', c: 2 }) }, { D: '已运行命令', K: 'Ran' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, F: false, l: false, I: 'Read', p: 'read_file', c: 2 }) }, { D: '已读取文件', K: 'Read' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, F: false, l: false, I: 'Edited', p: 'edit_file', c: 2 }) }, { D: '已编辑文件', K: 'Edited' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, F: false, l: false, I: 'Wrote', p: 'write_file', c: 2 }) }, { D: '已写入文件', K: 'Wrote' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, F: true, l: false, I: 'Running', p: 'run_command', c: 4 }) }, { D: '已中断', K: 'Interrupted' });
    });

    await t.test('[hub-check:tool-cards/step-summaries-duration-and-approvals]', () => {
        const yzFrag = fragment(candidate, '_agZhStepNoun=n=>', ';var Adb=()=>');
        const yzEnv = vm.runInNewContext(`var ${yzFrag};({ EA, _agZhStepNoun, _agZhPermNames })`);
        assert.equal(yzEnv.EA(45000), '45 秒');
        assert.equal(yzEnv.EA(300000), '5 分钟');
        assert.equal(yzEnv.EA(3900000), '1 小时 5 分钟');
        assert.equal(yzEnv.EA(90060000), '1 天 1 小时 1 分钟');
        assert.equal(yzEnv._agZhStepNoun('file'), '文件');
        assert.equal(yzEnv._agZhStepNoun('artifacts'), '产物');
        assert.equal(yzEnv._agZhPermNames.read_file, '读取文件');

        const yUdFrag = fragment(candidate, 'function yUd({steps:a', 'function zUd(a)');
        const yUd = vm.runInNewContext(`${yUdFrag};yUd`, {
            wUd: () => true,
            p4: step => step.kind,
            $Td: steps => steps[0]?.noun || '',
            _agZhStepNoun: yzEnv._agZhStepNoun,
            chrome: { i18n: { getMessage: () => '已完成' } },
        });
        assert.equal(
            yUd({ steps: [{ kind: 'other', noun: 'file' }, { kind: 'terminal' }, { kind: 'terminal' }, { kind: 'edit', noun: 'file' }], isRunning: false }),
            '已探索文件、已运行命令、已编辑文件'
        );
        assert.equal(yUd({ steps: [{ kind: 'terminal' }, { kind: 'terminal' }], isRunning: false }), '已运行命令');
        assert.equal(yUd({ steps: [{ kind: 'other', noun: 'artifact' }, { kind: 'edit', noun: 'artifact' }], isRunning: false }), '已探索产物、已编辑产物');

        const wYdFrag = fragment(candidate, 'var wYd={', 'function xYd(');
        const wYd = vm.runInNewContext(`${wYdFrag};wYd`, { vYd: uri => uri });
        assert.equal(wYd.grepSearch({ query: 'foo' }), '已搜索 “foo”');
        assert.equal(wYd.find({ pattern: '*.js' }), '已搜索文件：*.js');
        assert.equal(wYd.codeSearch({ query: 'bar' }), '代码搜索：“bar”');
        assert.equal(wYd.internalSearch({ query: 'baz' }), '内部搜索：“baz”');
        assert.equal(wYd.listDirectory({ directoryPathUri: 'src' }), '已列出目录 src');
        assert.equal(wYd.browserSubagent({ taskName: 'login' }), '浏览器任务：“login”');
        assert.equal(wYd.openBrowserUrl({ url: 'https://example.com' }), '已打开浏览器：https://example.com');
        assert.equal(wYd.readUrlContent({ url: 'https://example.com' }), '已读取网址：https://example.com');
        assert.equal(wYd.searchWeb({ query: 'docs' }), '已搜索网页：“docs”');
        assert.equal(wYd.invokeSubagent({ subagentName: 'reviewer' }), '已调用子智能体：reviewer');
        assert.equal(wYd.gitCommit(), 'Git 提交');

        const fileRenderers = vm.runInNewContext(
            `({${fragment(candidate, 'codeAction:function(a){a=fg(a);if(a.step.case!=="codeAction"', ',runCommand:function')}})`,
            { fg: x => x, eO: a => a.path, vYd: p => p, nr: n => String(n) }
        );
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'createFile' } } } } }), '已创建 a.js');
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'deleteFile' } } } } }), '已删除 a.js');
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'edit' } } } } }), '已编辑 a.js');
        assert.equal(fileRenderers.viewFile({ step: { case: 'viewFile', value: { absolutePathUri: 'b.js', startLine: 1, endLine: 20 } } }), '已查看 b.js:1-20');

        assert.ok(candidate.includes('a=[g>0?`${f}/${g} 步`:"",k>0?`${k} 项失败`:"",h>0?`${h} 项已跳过`:""]'));
        assert.ok(candidate.includes('"aria-label":`已完成 ${P.done}/${P.total} 步`'));
        assert.ok(candidate.includes('na=ha?`${na} 个浏览器步骤`:oad(na)'));
        assert.ok(candidate.includes('q=h>n?q(`仅显示最近 ${r.length} 个浏览器步骤`):null'));
        assert.ok(candidate.includes('u=`${u} 条更新`;r=r>0?`已工作 ${EA(r)} \\u00b7 ${u}`:u;'));
        assert.ok(candidate.includes('if(b)return{text:`等待批准${_agZhPermNames[b]??"访问"}${g?.target?`：${g.target}`:""}`,action:b,toolName:a'));
    });
});

test('[hub-upgrade:dynamic-prelude] official agy 1.5.32 preserves __agFrontendText prelude and quota helpers without window side effects', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.32 HTTP frontend required');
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
            globalThis.__ttft = __agFrontendText("Time to First Token (TTFT)");
            globalThis.__budget = __agFrontendText("Rules token budget exceeded. Large rules are demoted to path pointers.");
            `,
            ctx
        );
        assert.equal(fakeWindow.Notification, origNotification);
        assert.equal(ctx.__quotaUnknown, 'custom server message');
        assert.match(ctx.__quotaLabelDynamic, /5 小时限额剩余/);
        assert.match(ctx.__quota, /2 小时\s*后刷新/);
        assert.ok(!String(ctx.__budget).includes('令牌'), 'LLM token budget must not be mistranslated as 令牌');
    });

    await t.test('[hub-check:dynamic-prelude/model-slash-quota-plan-marketplace]', () => {
        const helperBlock = fragment(candidate, 'function _agZhEffortLabel(label)', 'function tZ(a,b,c)');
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

        const slashBlock = fragment(candidate, 'const _agZhSystemCommands=new Map(', 'function tXb(a)');
        const slashFn = vm.runInNewContext(`${slashBlock};_agZhSystemCommandDescription`, {
            rXb: { getItemLabel: () => '' },
            I: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
            J: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        });
        assert.equal(slashFn({ title: 'goal', description: 'Run until the specified goal is completely finished.', info: { name: 'goal', type: 1 } }), '持续运行，直到完成指定目标。');
        assert.equal(slashFn({ title: 'grill-me', description: 'Interview me to align on a plan.', info: { name: 'grill-me', type: 1 } }), '通过提问与我对齐计划。');
        assert.equal(slashFn({ title: 'goal', description: 'Custom user command', info: { name: 'goal', type: 1, definitionPath: '/user/goal.md' } }), 'Custom user command');

        const commands = vm.runInNewContext(fragment(candidate, 'var rXb={getItemLabel:', 'function uXb(') + ';({build:tXb, search:CM})', {
            O: {}, I: { SlashCommandType: { SYSTEM: 1 } }, J: { SlashCommandType: { SYSTEM: 1 } },
            Hh: 'slash', xc: (_, type) => type === 'slash',
            Ic: (_, item) => item, $Jb: () => null, $hb: items => items, pXb: query => query,
            AM: class {
                constructor(item, args, description, label) { Object.assign(this, { item, description, label }); }
                getRenderInfo() { return { label: this.label, description: { text: this.description } }; }
            },
            lXb: (item, query, _, adapter) => ({ score: adapter.getItemDescription(item)?.includes(query) ? 10 : 0 }),
        });
        const info = Object.freeze({ name: 'goal', type: 1 });
        const [item] = commands.build([{ info, title: 'goal', description: 'Run until the specified goal is completely finished.' }]);
        assert.equal(item.description, '持续运行，直到完成指定目标。');
        for (const query of ['持续运行', 'specified goal']) {
            assert.equal(commands.search([item], query, {}, false)[0].item.scopeItem.value.info, info);
        }
        assert.equal(commands.search([item], 'absent', {}, false).length, 0);
    });
});
