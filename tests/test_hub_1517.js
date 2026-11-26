'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = 'd9cdb336b22314733942ad6ebd35d268aca0bf464f98c181d0789b164ae58670';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1517;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1517_SAMPLE;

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

const createElement = (component, props, ...children) => ({ component, props, children });

test('agy 1.5.17 selects its indexed UI rules without replacing agy 1.5.16', () => {
    assert.equal(profile?.rulesModule, 'agy_hub_web_1517');
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.notEqual(profile.cacheSha256, 'e1d2b4ff791ad409e6b276bdfa7aedd15581f13ddd64568b90f782723938f49d');
    assert.ok(FRONTEND_PROFILES.some(entry => entry.sourceSha256 === sourceSha256 &&
        entry.rulesSha256 === 'f5231f53f6769ef66bf2ab4a21a81bcc9fc1820ed7dd606e82d38b75c28b3eaf' &&
        entry.cacheSha256 === 'e1d2b4ff791ad409e6b276bdfa7aedd15581f13ddd64568b90f782723938f49d'));
    assert.equal(FRONTEND_PROFILES.find(entry => entry.sourceSha256 ===
        '1a7fbd2adc26cf69664c07a42e872e5265fca34e11f9cd5f06d4376ce522e45d')?.rulesModule, 'agy_hub_web_1516');
});

test('[hub-upgrade:login-and-environment] official agy 1.5.17 translates its fixed login and environment strings', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const localized = compileSample();
    new vm.Script(localized);
    assert.match(localized, /继续使用 Google/);
    assert.match(localized, /登录遇到问题/);
    assert.match(localized, /"add-env-var-button":"add-network-secret-button",onClick:\(\)=>\{O\(U\)\}\},V\?"\+ 添加变量":"\+ 添加密钥"/);
    assert.match(localized, /onSubmit:\(\)=>\{N\(\)\},title:B\?\.kind==="raw_secret"\?"删除环境变量":"删除网络密钥"/);
    assert.match(localized, /null,B\?\.label\),"吗？密钥删除后无法恢复。"/);
});

test('[hub-upgrade:settings-controls] official agy 1.5.17 renders Chinese settings without changing dropdown values or telemetry', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const saved = [];
    const events = [];
    const F = { createElement, useMemo: callback => callback(), useCallback: callback => callback };
    const context = vm.createContext({ F, t1b: [], tN: () => 'id', oj: (...classes) => classes.join(' '),
        SW: 'select', TW: 'trigger', UW: 'options', VW: 'option', Yy: 'icon', oW: 'row',
        YM: () => ({ logEvent: (...args) => events.push(args) }),
        Fl: () => ({ setPrefValue: (...args) => saved.push(args) }), Il: () => 0,
        IN: () => ({ isSettingDisabled: () => false, getSettingDisabledReason: () => undefined,
            getEffectiveSettingValue: (key, value) => value, isSettingOptionAllowed: () => true }),
    });
    const labels = fragment(candidate, 'const v1b=new Map', ';var nW=');
    const dropdown = fragment(candidate, 'var WW=({value:', ';var X5b=');
    const search = fragment(candidate, 'function Hfc(', 'const Jfc=');
    const view = vm.runInContext(`${labels};${dropdown};${search};({WW,W5b,mW,Hfc,Ifc,_agZhSection,_agZhSettingLabel})`, context);
    assert.equal(view.mW('Notifications'), '通知');
    assert.equal(view.mW('Provide Feedback'), '提交反馈');
    assert.equal(view._agZhSection('Browser Subagent'), '浏览器子智能体');
    assert.equal(view._agZhSettingLabel('Enable notifications for agent'), '启用智能体通知');
    assert.equal(view._agZhSettingLabel('Enable sounds for agent'), '启用智能体提示音');
    assert.equal(view._agZhSettingLabel('Unrecognized plugin settings'), 'Unrecognized plugin settings');
    const settingsEntry = { screen: 'Browser', label: 'Browser JavaScript execution policy',
        section: 'Browser Subagent', targetSection: 'browserJsExecutionPolicy' };
    const screenEntry = { screen: 'Appearance', label: '外观' };
    assert.equal(view.Hfc([settingsEntry, screenEntry], '浏览器 JavaScript 执行策略')[0], settingsEntry);
    assert.equal(view.Hfc([screenEntry], 'Appearance')[0], screenEntry);
    assert.equal(view.Hfc([screenEntry], '外观')[0], screenEntry);
    assert.equal(view.Ifc(settingsEntry), '浏览器 › 浏览器子智能体');

    const optionLabels = new Map([[0, 'Disabled'], [1, 'Request Review'], [2, '已禁用']]);
    const setting = view.W5b({
        settingKey: 'browserJsExecutionPolicy', label: 'Browser JavaScript execution policy',
        options: [0, 1, 2], resolveOptionToString: option => optionLabels.get(option),
    });
    assert.equal(setting.props.label, '浏览器 JavaScript 执行策略');
    const dropdownProps = setting.component(setting.props).props.rightElement.props;
    const select = view.WW(dropdownProps);
    assert.equal(select.props.value, 'Disabled');
    assert.equal(select.children[0].children[0].children[0].children[0], '已禁用');
    assert.deepEqual(Array.from(select.children[1].children[0], item => [item.props.value, item.children[0]]),
        [['Disabled', '已禁用'], ['Request Review', '请求审查'], ['已禁用', '已禁用']]);
    select.props.onValueChange('Request Review');
    assert.deepEqual(saved, [['browserJsExecutionPolicy', 1]]);
    assert.deepEqual(JSON.parse(JSON.stringify(events)),
        [['SETTING_CHANGED', { extra: { setting: 'Browser JavaScript execution policy', value: 'Request Review' } }]]);
});

test('[hub-upgrade:model-selector] official agy 1.5.17 renders model badges and effort while preserving custom labels and selection', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const effort = fragment(candidate, 'function iX(', 'function L7b(');
    const modelLogic = fragment(candidate, 'function M7b(', 'function Q7b(');
    const picker = fragment(candidate, 'var q8b=({rows:', ';var r8b=');
    const picked = [];
    const F = { createElement, Fragment: 'fragment', useContext: () => undefined };
    const context = vm.createContext({ F, WQ: 'modelRow', dR: 'submenuTrigger', cR: 'submenu',
        VQ: 'submenuContent', YQ: 'radioGroup', ZQ: 'radio', $Q: 'separator', n8b: {},
        bFb: () => () => {}, gX: () => undefined, hX: () => undefined, G7b: () => 'high',
        eX: new WeakMap(), fX: () => ({ groupKey: 'partner' }), x7b: { medium: 'Medium', high: 'High' },
        G: { Model: { PLACEHOLDER_M670: 1670, OPENAI_GPT_OSS_120B_MEDIUM: 342 } },
        O7b: /-(medium|high)$/, A7b: label => {
            const parsed = /^(.*?) \((Medium|High)\)$/.exec(label);
            return parsed && { base: parsed[1], effort: parsed[2].toLowerCase() };
        },
    });
    const view = vm.runInContext(`${effort}\n${modelLogic}\n${picker};({q8b,iX,_agZhModelLabel,_agZhModelBadge})`, context);
    const official = { modelId: 'gemini-4-neon-high', value: 17, label: 'Gemini 4 Neon (High)',
        tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' };
    const custom = { ...official, isCustom: true };
    const unknown = { ...official, modelId: 'provider-model-high', tagTitle: 'Leaving Soon' };
    assert.equal(view._agZhModelLabel(official), 'Gemini 4 Neon（高）');
    assert.equal(view._agZhModelBadge(official).tagTitle, '新');
    assert.equal(view._agZhModelBadge(official).tagDescription, '适合大多数深入推理和复杂问题。');
    assert.equal(view._agZhModelBadge({ ...official, tagDescription: 'Other text' }).tagDescription, 'Other text');
    assert.equal(view._agZhModelLabel(custom), custom.label);
    assert.equal(view._agZhModelBadge(custom), custom);
    assert.equal(view._agZhModelBadge(unknown), unknown);
    const carbon = { modelId: 'gemini-4-carbon-disabled', value: 1670, label: 'Gemini 4 Carbon',
        disabled: true, tagTitle: 'Unavailable',
        tagDescription: 'Gemini 4 Carbon is currently available to Ultra plan subscribers.' };
    assert.equal(view._agZhModelBadge(carbon).tagTitle, '不可用');
    assert.equal(view._agZhModelBadge({ ...carbon, value: 1 }).tagTitle, 'Unavailable');
    const sonnet = { modelId: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 Medium', tagTitle: 'New' };
    const flash = { modelId: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)', tagTitle: 'Leaving Soon' };
    const gptOss = { value: 342, label: 'GPT-OSS 120B (Medium)', tagTitle: 'Notice' };
    assert.equal(view._agZhModelLabel(sonnet), 'Claude Sonnet 5.5（中）');
    assert.equal(view._agZhModelBadge(sonnet).tagTitle, '新');
    assert.equal(view._agZhModelBadge(flash).tagTitle, '即将下线');
    assert.equal(view._agZhModelLabel(gptOss), 'GPT-OSS 120B（中）');
    assert.equal(view._agZhModelBadge(gptOss).tagTitle, '提示');
    assert.equal(view._agZhModelBadge({ ...gptOss, value: 0 }).tagTitle, 'Notice');
    const featuredCarbon = { modelId: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon Medium',
        tagTitle: 'New', tagDescription: 'For your hardest, long-horizon tasks' };
    assert.equal(view._agZhModelBadge(featuredCarbon).tagDescription, '适用于最困难的长周期任务。');
    const flashDetails = { ...flash,
        tagDescription: 'Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.' };
    assert.equal(view._agZhModelBadge(flashDetails).tagDescription,
        '使用 Gemini 4 Hydrogen 可获得更好的质量，同时消耗更少额度。将于 11 月 30 日下线。');
    const gptOssDetails = { ...gptOss, tagDescription: 'GPT-OSS will be removed from Antigravity on November 30, 2026.' };
    assert.equal(view._agZhModelBadge(gptOssDetails).tagDescription, 'GPT-OSS 将于 2026 年 11 月 30 日从 Antigravity 移除。');
    assert.equal(view._agZhModelBadge({ ...gptOssDetails, value: 0 }).tagDescription, gptOssDetails.tagDescription);
    assert.equal(view._agZhModelBadge({ ...featuredCarbon, isCustom: true }).tagDescription, featuredCarbon.tagDescription);
    const argon = { modelId: 'gemini-4-argon-medium', label: 'Gemini 4 Argon (Medium)', tagTitle: 'Leaving Soon',
        tagDescription: 'The original Gemini 4 model for advanced workflows. Leaving on Nov 30.' };
    assert.equal(view._agZhModelBadge(argon).tagDescription, '初代 Gemini 4 模型，适用于高级工作流。将于 11 月 30 日下线。');
    const otherDate = { ...argon, tagDescription: argon.tagDescription.replace('Nov 30', 'Dec 1') };
    assert.equal(view._agZhModelBadge(otherDate).tagDescription, otherDate.tagDescription);
    assert.equal(view._agZhModelBadge({ ...argon, isCustom: true }).tagDescription, argon.tagDescription);
    const providerIndex = {};
    context.eX.set(providerIndex, {
        groupsByKey: new Map([['partner', { labels: new Map([['high', 'High']]) }]]),
    });
    assert.equal(view.iX('high', providerIndex, unknown, true), 'High');
    assert.equal(view.iX('high', providerIndex, official, false), 'High');
    assert.equal(view.iX('high', providerIndex, official, true), '高');
    assert.equal(view.iX('high', providerIndex, flash, true), '高');
    assert.equal(view.iX('high', {}, custom, true), 'High');

    const menu = view.q8b({ rows: [
        { kind: 'model', option: official },
        { kind: 'family', groupKey: 'gemini-4-neon', group: {
            base: 'Gemini 4 Neon', byEffort: new Map([['high', official]]), efforts: ['high'],
        } },
    ], onPick: model => picked.push(model) });
    const [row, family] = menu.children[1];
    assert.equal(row.props['data-model-label'], official.label);
    assert.equal(row.children[0].children[0], 'Gemini 4 Neon（高）');
    row.props.onClick({});
    const radioGroup = family.children[1].children[0];
    const effortOption = radioGroup.children[0][0];
    assert.equal(effortOption.props.value, 'high');
    assert.equal(effortOption.children[0].props['data-effort'], 'high');
    assert.equal(effortOption.children[0].children[0], '高');
    radioGroup.props.onValueChange('high');
    assert.deepEqual(picked, [official, official]);
    assert.equal(picked[0], official);
    assert.equal(picked[1], official);
});

test('[hub-upgrade:conversation-time] official agy 1.5.17 formats conversation and reply times with the original units and local time zone', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const time = fragment(candidate, 'const _agZhRelativeUnits=', 'var bF=');
    const difference = fragment(candidate, 'function S6a(a,b,c){KE(2,arguments)', ';var U6a=');
    const timeZoneOffset = fragment(candidate, 'function OE(a){var b=new Date', ';function PE(');
    const compareDate = fragment(candidate, 'function B6a(a,b){KE(2,arguments)', ';function QE(');
    const now = new Date(2026, 10, 25, 12).getTime();
    class FixedDate extends Date {
        static now() { return now; }
    }
    const context = { Date: FixedDate, KE: () => {}, ME: date => new FixedDate(date),
        R6a: Object.assign, NE: {}, K6a: { formatDistance: () => 'upstream fallback' } };
    const { aF, g8a, h8a } = vm.runInNewContext(
        `${timeZoneOffset};${compareDate};${difference};${time};({aF,g8a,h8a})`, context);
    const before = milliseconds => new FixedDate(now - milliseconds);
    const beforeDays = count => {
        const date = new FixedDate(now);
        date.setDate(date.getDate() - count);
        return date;
    };
    const hour = 60 * 60 * 1000;
    assert.equal(aF(beforeDays(18)), '18 天');
    assert.equal(aF(beforeDays(19)), '19 天');
    assert.equal(g8a(beforeDays(10)), '10 天前');
    assert.equal(aF(before(5000)), '刚刚');
    assert.equal(g8a(before(5000)), '刚刚');
    assert.equal(g8a(before(hour - 1000)), '60 分钟前');
    assert.equal(g8a(before(hour)), '1 小时前');
    assert.equal(g8a(beforeDays(45)), '2 个月前');
    assert.equal(g8a(beforeDays(395)), '1 年前');
    assert.equal(g8a(new FixedDate(now + 2 * hour)), '2 小时后');
    assert.equal(h8a.resolvedOptions().timeZone, new Intl.DateTimeFormat().resolvedOptions().timeZone);
    assert.ok(h8a.format(before(hour)).includes('11月25日'));
});

test('[hub-upgrade:conversation-controls] official agy 1.5.17 localizes conversation and overview controls without changing IDs', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const title = vm.runInNewContext(`${fragment(candidate, 'function _agZhAccumulatedSectionTitle(', 'function hpd(')};_agZhAccumulatedSectionTitle`);
    assert.equal(title({ key: 'skill_used', title: 'Skills Used' }), '已用技能');
    assert.equal(title({ key: 'external', title: 'Skills Used' }), 'Skills Used');
    assert.equal(title({ key: 'skill_used', title: 'Provider title' }), 'Provider title');
    assert.ok(candidate.includes('label:`${D?"取消固定":"固定"}${L?"此会话":""}`,icon:A5(D?"keep_off":"keep"),testId:"conversation-pin-menu-item"'));
    assert.ok(candidate.includes('label:"拉取请求",persistentKey:"conversationDecorationPullRequests"'));
    assert.ok(candidate.includes('"aria-label":"自定义栏目","data-testid":"overview-panel-customize-trigger"'));
    assert.ok(candidate.includes('type:"sideQuestionView",id:"side-question",title:"分支提问"'));
    assert.ok(candidate.includes('{id:f,place:"top-start"},r?"已复制":"复制"'));
    assert.ok(candidate.includes('{id:d,place:"top-start"},"差评"'));
});

test('[hub-upgrade:tool-cards] official agy 1.5.17 renders tool summaries, elapsed time, approval and failure', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const duration = fragment(candidate, 'dF=a=>{a=Math.max(1,Math.floor(a/1E3))', ';const j8a=');
    const workLabel = fragment(candidate, 'function whc(', 'function xhc(');
    const files = fragment(candidate, 'function cic(', 'function dic(');
    const summaryLabel = fragment(candidate, 'function mZc(', 'function nZc(');
    const runText = fragment(candidate, 'runCommand:function(a){var b=Pf(a);if(b.step.case!=="runCommand")', ',mcpTool:function');
    const mcpText = fragment(candidate, 'mcpTool:function(a){var b=Pf(a);if(b.step.case!=="mcpTool")', '},') + '}';
    const stateLabel = fragment(candidate, 'var obd=', ';var pbd=');
    const approvalCard = fragment(candidate, 'var s$c=({sourceTrajectoryStepInfo:', ';var t5=');
    const backgroundLabel = fragment(candidate, 'function Mjd({taskTitles:', ';function Njd(');
    const operations = [];
    const status = { CANCELED: 1, INTERRUPTED: 2, ERROR: 3 };
    const view = vm.runInNewContext([
        `const ${duration};`, workLabel, files, summaryLabel, stateLabel, approvalCard, backgroundLabel,
        `({whc,mZc,obd,s$c,dF,Mjd,${runText},${mcpText}})`,
    ].join('\n'), {
        F: { createElement, Fragment: 'fragment', useCallback: callback => callback },
        NK: 'button', j2c: 'error', K: { CortexStepStatus: status }, kc: (schema, data) => data,
        nR: () => false, Nf: block => block.step.case, lZc: () => '处理中',
        Pf: value => value, bZ: () => false, aZ: value => value.category,
        Yhc: value => value.step.case === 'viewFile', CHb: value => [value.step.value.absolutePathUri],
        bic: uri => uri, u4: () => '', mR: () => false,
    });
    const path = 'file:///tmp/English%20Fixture/probe.txt';
    const file = { category: 'other', step: { case: 'viewFile', value: { absolutePathUri: path } } };
    const command = { category: 'terminal', step: { case: 'runCommand', value: {
        commandLine: 'printf "%s" "Original payload"',
    } } };
    assert.equal(view.whc({ durationMs: 5000 }), '已工作 5 秒');
    assert.equal(view.whc({ active: true, durationMs: 5000 }), '正在工作');
    assert.equal(view.dF(60_000), '1 分钟');
    assert.equal(view.dF(3_660_000), '1 小时 1 分钟');
    assert.equal(view.dF(90_060_000), '1 天 1 小时 1 分钟');
    assert.equal(view.mZc({ steps: [file, command], isRunning: false }), '已探索文件，已运行命令');
    assert.equal(view.mZc({ steps: [file, { ...command, error: 'Provider error' }], isRunning: false }), '已探索文件');
    assert.equal(view.mZc({ steps: [file], isRunning: true, focus: 'Provider focus' }), 'Provider focus');
    assert.equal(view.Mjd({ taskTitles: [], subagents: 'uncounted' }), '后台工作');
    assert.equal(view.Mjd({ taskTitles: ['Index A', 'Watch /repo', 'third task'], subagents: 2 }),
        '2 个子智能体 和 3 项后台任务：Index A, Watch /repo，另有 1 项');
    assert.equal(view.runCommand(command), '运行命令：`printf "%s" "Original payload"`');
    assert.equal(view.mcpTool({ step: { case: 'mcpTool', value: {
        serverName: 'Server A', toolCall: { name: 'lookup' },
    } } }), '使用 MCP 工具：Server A/lookup');
    assert.equal(view.obd(status.ERROR, false), '出错');
    assert.equal(view.obd(status.CANCELED, false), '已取消');
    assert.equal(view.obd(status.ERROR, true), '已拒绝');
    const approval = view.s$c({ sourceTrajectoryStepInfo: { cascadeId: 'c', trajectoryId: 't', stepIndex: 17 },
        sendInteraction: (...args) => operations.push(args) });
    assert.match(JSON.stringify(approval), /确认是否执行此步骤/);
    const buttons = approval.children[0].children[1].children;
    assert.deepEqual(buttons.map(button => button.children[0]), ['拒绝', '确认']);
    buttons[0].props.onClick({ stopPropagation() {}, preventDefault() {} });
    buttons[1].props.onClick({ stopPropagation() {}, preventDefault() {} });
    assert.deepEqual(operations.map(([cascade, trajectory, step, interaction]) =>
        [cascade, trajectory, step, interaction.case, interaction.value.confirm]), [
        ['c', 't', 17, 'browserAction', false], ['c', 't', 17, 'browserAction', true],
    ]);
    assert.ok(candidate.includes('prefix:k?"正在分析":"已分析",content:F.createElement(rN,{className:"text-muted-foreground",fileUri:d,startLine:f,endLine:g'));
    assert.ok(candidate.includes('(l&&I==="Running"?"已运行":I)'));
    assert.ok(candidate.includes('`正在请求${nEc[q]??"访问"}权限：${r}`'));
    assert.ok(!candidate.includes('`Requesting permission to ${(nEc[q]'));
});

test('[hub-upgrade:model-quota] official agy 1.5.17 renders recognized quota groups and refresh durations', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const localized = compileSample();
    const quotaView = fragment(localized, 'const _agZhQuotaGroups=', ';var x8b=');
    const render = vm.runInNewContext(`${quotaView};w8b`, {
        F: { createElement, useId: () => 'tooltip' }, pW: 'section', nW: 'card', v8b: 'bucket',
        ewa: bucket => ({ remainingFraction: bucket.remaining, refreshText: bucket.description, disabled: false }),
    });
    const english = 'You have used some of your weekly limit, it will fully refresh in 6 days, 15 hours.';
    const bucket = { bucketId: 'weekly', displayName: 'Weekly Limit Remaining', remaining: 0.98, description: english };
    const group = { displayName: 'Gemini Models', buckets: [bucket] };
    const localizedGroup = render({ group });
    assert.equal(localizedGroup.props.title.children[0].children[0], 'Gemini 模型');
    const [localizedBucket] = localizedGroup.children[0].children[1];
    assert.equal(localizedBucket.props.label, '每周剩余额度');
    assert.equal(localizedBucket.props.refreshText, '已使用部分每周额度，将在 6 天 15 小时后完全恢复。');
    assert.equal(localizedBucket.props.remainingFraction, 0.98);
    assert.equal(localizedBucket.props.key, 'weekly');
    const hourly = 'You have used some of your 5-hour limit, it will fully refresh in 1 hour, 1 minute.';
    const view = description => render({ group: { ...group, buckets: [{ ...bucket,
        displayName: 'Five Hour Limit Remaining', description }] } }).children[0].children[1][0].props;
    assert.equal(view(hourly).refreshText, '已使用部分五小时额度，将在 1 小时 1 分钟后完全恢复。');
    assert.equal(view(english).refreshText, english);
    assert.equal(view(hourly + '\nProvider note').refreshText, hourly + '\nProvider note');
    for (const duration of ['1 hour, 2 hours', '4 minutes, 3 days']) {
        const nonstandard = hourly.replace('1 hour, 1 minute', duration);
        assert.equal(view(nonstandard).refreshText, nonstandard);
    }
    const unknown = render({ group: { ...group, displayName: 'Custom provider' } });
    assert.equal(unknown.children[0].children[1][0].props.refreshText, english);
    assert.equal(unknown.children[0].children[1][0].props.label, bucket.displayName);
});

test('[hub-upgrade:composer-menus] official agy 1.5.17 localizes built-in composer menu descriptions and preserves invocation data', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const localized = compileSample();
    const commands = fragment(localized, 'const Axb=', 'function Dxb(');
    const commandMenu = vm.runInNewContext(`${commands};({Cxb,gP})`, {
        G: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        K: { McpPromptSpecSchema: 'prompt', WorkflowSpecSchema: 'workflow' },
        ui: 'command', fc: (item, kind) => item.kind === kind, kc: (schema, data) => data,
        D4a: items => items, yxb: query => query,
        uxb: (option, query, flag, fields) => {
            const index = fields.getItemDescription(option)?.indexOf(query) ?? -1;
            return { score: index < 0 ? 0 : 1, descriptionMatch: index < 0 ? undefined : [{ start: index }] };
        },
        dP: function Option(data, options, description, label) {
            return { data, description, label, getRenderInfo: () => ({ description: { text: description } }) };
        },
    });
    const text = 'Plan carefully before executing a task.';
    const system = { kind: 'command', title: 'plan', description: text, info: { name: 'plan', type: 1 } };
    const provider = { ...system, info: { ...system.info, plugin: { name: 'partner' } } };
    const skill = { ...system, info: { ...system.info, type: 2 } };
    const altered = { ...system, description: text + ' Custom note.' };
    const views = commandMenu.Cxb([system, provider, skill, altered]);
    assert.equal(views[0].label, 'plan');
    assert.equal(views[0].description, '执行任务前先制定计划。');
    assert.equal(views[0].data.scopeItem.case, 'slashCommand');
    assert.equal(views[0].data.scopeItem.value.info, system.info);
    assert.equal(views[1].description, text);
    assert.equal(views[2].description, text);
    assert.equal(views[3].description, altered.description);
    assert.equal(commandMenu.gP([views[0]], 'carefully', {}, false)[0], views[0]);
    assert.equal(views[0].queryMatches.description, undefined);
    assert.equal(commandMenu.gP([views[0]], '制定', {}, false)[0], views[0]);
    assert.equal(views[0].queryMatches.description.length, 1);

    const categories = fragment(localized, 'const _agZhMentionTriggers=', 'function k5c(');
    const MentionCategory = vm.runInNewContext(`${categories};i5`, { bP: class {} });
    const known = Object.assign(new MentionCategory(), { trigger: 'rules', getRenderInfo: () => ({ label: '规则' }) });
    const unknown = Object.assign(new MentionCategory(), { trigger: 'partner', getRenderInfo: () => ({ label: '规则' }) });
    assert.equal(known.shouldShow('规则'), true);
    assert.equal(known.shouldShow('rule'), true);
    assert.equal(known.shouldTrigger('rules:'), true);
    assert.equal(unknown.shouldShow('规则'), false);

    assert.ok(localized.includes('this.trigger=rfd[this.type]}getRenderInfo(){var a=this.type===0?"文件":"文件夹"'));
    assert.ok(localized.includes('sfd={[0]:"搜索工作区文件",[1]:"搜索工作区文件夹"}'));
    assert.ok(localized.includes('z[0].sectionHeader="浏览"'));
    assert.ok(localized.includes('trigger:"drive",categoryLabel:"Google Drive",categoryIconUri:"drive",description:"在“自定义”中安装或启用 Google Drive 插件，即可使用 @drive: 搜索文件，或粘贴 Google Drive 链接"'));
});
