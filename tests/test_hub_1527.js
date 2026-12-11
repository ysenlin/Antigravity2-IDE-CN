'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');
const { verifyHubChecks } = require('./hub_upgrade_contract');
const { marketplaceFixture } = require('./hub_upgrade_surfaces');

const sourceSha256 = '7a6384198265e84911c286218414bc226a31a344412497131123e0f21dbd4771';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1527;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1527_SAMPLE;

function compileSample() {
    const candidate = compileHubSource(fs.readFileSync(samplePath), rules, sourceSha256);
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

test('agy 1.5.27 selects its exact frontend identity and retains the last accepted 1.5.22 profile', () => {
    assert.equal(profile?.rulesModule, 'agy_hub_web_1527');
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.notEqual(profile.cacheSha256, sourceSha256);
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1522' &&
        entry.sourceSha256 === '1de3598e166228ceb8bd93c38342e646e82c93aab444ffe3030a384ac191ca3d' &&
        entry.cacheSha256 === 'ae622f3592fa657e2503c4748d362f6f3af948ab1cabe38afb249fb46fd9c9e4'));
});

test('[hub-upgrade:login-and-environment] official agy 1.5.27 translates its fixed login and environment strings', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const localized = compileSample();
    new vm.Script(localized);
    const credentialBindings = {
        addButton: 'V', addArgument: 'ea', isVariable: 'ca', removeButton: 'Y', removing: 'E',
        deleteNotice: 'E?.kind==="raw_secret"?"环境变量删除后无法恢复。":\n"密钥删除后无法恢复。"',
    };
    await verifyHubChecks(t, 'login-and-environment', { candidate: localized, credentialBindings });
});

test('[hub-upgrade:settings-controls] official agy 1.5.27 renders Chinese settings without changing dropdown values or telemetry', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const saved = [];
    const events = [];
    const F = { createElement, useMemo: callback => callback(), useCallback: callback => callback };
    const context = vm.createContext({ F, vK: () => 'id', fk: (...classes) => classes.join(' '), YK: () => false,
        fT: 'select', gT: 'trigger', hT: 'options', iT: 'option', zH: 'tooltip', Gy: 'icon', eU: 'row',
        $J: () => ({ logEvent: (...args) => events.push(args) }),
        Em: () => ({ setPrefValue: (...args) => saved.push(args) }), Hm: () => 0,
        MK: () => ({ isSettingDisabled: () => false, getSettingDisabledReason: () => undefined,
            getEffectiveSettingValue: (key, value) => value, isSettingOptionAllowed: () => true }),
    });
    const labels = fragment(candidate, 'const _agZhScreenLabels=new Map', ';var Ptc');
    const dropdown = fragment(candidate, 'var yU=({value:', ';var grc=');
    const search = fragment(candidate, 'function lEc(', ';var GW=');
    const view = vm.runInContext(`${labels};${dropdown};${search};({dropdown:yU,setting:frc,screen:UU,search:lEc,breadcrumb:mEc,section:_agZhSection,settingLabel:_agZhSettingLabel})`, context);
    await verifyHubChecks(t, 'settings-controls', { view, saved, events });
});

test('[hub-upgrade:model-selector] official agy 1.5.27 renders model badges and effort while preserving custom labels and selection', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const effort = fragment(candidate, 'function bV(', 'function Ovc(');
    const modelLogic = fragment(candidate, 'function Qvc(', 'function Tvc(');
    const picker = fragment(candidate, 'var Hwc=({rows:', ';var Iwc=');
    const picked = [];
    const F = { createElement, Fragment: 'fragment', useContext: () => undefined, useMemo: fn => fn() };
    const context = vm.createContext({ F, nL: 'modelRow', vL: 'submenuTrigger', uL: 'submenu',
        mL: 'submenuContent', pL: 'radioGroup', qL: 'radio', rL: 'separator', Ewc: {},
        IGb: () => () => {}, $U: () => undefined, ZU: () => undefined, Kvc: () => 'high',
        XU: new WeakMap(), YU: () => ({ groupKey: 'partner' }),
        Avc: k => ({ medium: 'Medium', high: 'High' })[k],
        Bvc: k => ({ medium: 'Medium', high: 'High' })[k],
        G: { Model: { PLACEHOLDER_M670: 1670, OPENAI_GPT_OSS_120B_MEDIUM: 342 } },
        Rvc: /-(medium|high)$/, WU: model => {
            const label = typeof model === 'string' ? model : model?.label;
            const parsed = /^(.*?) \((Medium|High)\)$/.exec(label ?? '');
            return parsed && { base: parsed[1], effort: parsed[2].toLowerCase() };
        },
        kV: 'icon', jV: () => undefined, dwc: () => false, ewc: () => false, Lvc: () => ({}), Mvc: () => undefined,
    });
    const view = vm.runInContext(`${effort}\n${modelLogic}\n${picker};({picker:Hwc,effort:bV,label:_agZhModelLabel,badge:_agZhModelBadge})`, context);
    await verifyHubChecks(t, 'model-selector', { view, providerGroups: context.XU, picked });
});

test('[hub-upgrade:conversation-time] official agy 1.5.27 formats conversation and reply times with the original units and local time zone', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const time = fragment(candidate, 'const _agZhRelativeUnits=', ',N9a=');
    const difference = fragment(candidate, 'function u8a(a,b,c){HB(2,arguments)', ';var w8a=');
    const timeZoneOffset = fragment(candidate, 'function $7a(a){var b=new Date', ';function a8a(');
    const compareDate = fragment(candidate, 'function c8a(a,b){HB(2,arguments)', ';function d8a(');
    const now = new Date(2026, 10, 25, 12).getTime();
    class FixedDate extends Date {
        static now() { return now; }
    }
    const context = { Date: FixedDate, HB: () => {}, JB: date => new FixedDate(date),
        t8a: Object.assign, KB: {}, m8a: { formatDistance: () => 'upstream fallback' } };
    const view = vm.runInNewContext(
        `${timeZoneOffset};${compareDate};${difference};${time};({compactTime:UB,replyTime:K9a,absoluteTime:L9a})`, context);
    await verifyHubChecks(t, 'conversation-time', { view, FixedDate, now });
});

test('[hub-upgrade:conversation-controls] official agy 1.5.27 localizes conversation and overview controls without changing IDs', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const title = vm.runInNewContext(`${fragment(candidate, 'function _agZhAccumulatedSectionTitle(', 'function cUd(')};_agZhAccumulatedSectionTitle`);
    await verifyHubChecks(t, 'conversation-controls', { candidate, title, pinIcon: 'D4', pinVar: 'H', pinSessionVar: 'O' });
});

test('[hub-upgrade:tool-cards] official agy 1.5.27 renders tool summaries, elapsed time, approval and failure', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const duration = fragment(candidate, 'WB=a=>{a=Math.max(1,Math.floor(a/1E3))', ';var O9a=');
    const workLabel = fragment(candidate, 'function JFc(', 'function KFc(');
    const files = fragment(candidate, 'function CGc(', 'function DGc(');
    const summaryLabel = fragment(candidate, 'function Eod(', 'function Fod(');
    const runText = fragment(candidate, 'runCommand:function(a){var b=rg(a);if(b.step.case!=="runCommand")', ',mcpTool:function');
    const mcpText = fragment(candidate, 'mcpTool:function(a){var b=rg(a);if(b.step.case!=="mcpTool")', ',generateImage:function');
    const stateLabel = fragment(candidate, 'var yEd=', ';var zEd=');
    const approvalCard = fragment(candidate, 'var xCd=({sourceTrajectoryStepInfo:', ';var x4=');
    const backgroundLabel = fragment(candidate, 'function DOd({taskTitles:', ';function EOd(');
    const operations = [];
    const status = { CANCELED: 1, INTERRUPTED: 2, ERROR: 3 };
    const view = vm.runInNewContext([
        `const ${duration};`, workLabel, files, summaryLabel, stateLabel, approvalCard, backgroundLabel,
        `({workLabel:JFc,summary:Eod,state:yEd,approvalCard:xCd,duration:WB,background:DOd,${runText},${mcpText}})`,
    ].join('\n'), {
        F: { createElement, Fragment: 'fragment', useCallback: callback => callback, useContext: () => ({ isHostReadOnly: false }) },
        eJ: {}, BH: 'button', pud: 'error', L: { CortexStepStatus: status }, zc: (schema, data) => data,
        WN: () => false, pg: block => block.step.case, Dod: () => '处理中',
        rg: value => value, $W: () => false, ZW: value => value.category,
        xGc: value => value.step.case === 'viewFile', KYb: value => [value.step.value.absolutePathUri],
        BGc: uri => uri, MJ: () => ({ kind: 0 }), R2: () => '', VN: () => false,
    });
    const toolBindings = { fileCard: 'tK', commandStatus: 'J', permissionNames: '_agZhPermNames' };
    await verifyHubChecks(t, 'tool-cards', { view, status, operations, candidate, toolBindings });
});

test('[hub-upgrade:model-quota] official agy 1.5.27 renders recognized quota groups and refresh durations', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const localized = compileSample();
    const quotaView = fragment(localized, 'const _agZhQuotaGroups=', ';var Nwc=');
    const render = vm.runInNewContext(`${quotaView};Mwc`, {
        F: { createElement, useId: () => 'tooltip' }, fU: 'section', dU: 'card', eU: 'row', Lwc: 'bucket',
        Gy: 'icon', zH: 'tooltip',
        axa: bucket => ({ remainingFraction: bucket.remaining, refreshText: bucket.description, disabled: false }),
    });
    await verifyHubChecks(t, 'model-quota', { render });
});

test('[hub-upgrade:composer-menus] official agy 1.5.27 localizes built-in composer menu descriptions and preserves invocation data', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const localized = compileSample();
    const commands = fragment(localized, 'var lOb={', 'function oOb(');
    const commandMenu = vm.runInNewContext(`${commands};({options:nOb,search:zM})`, {
        G: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        L: { McpPromptSpecSchema: 'prompt', WorkflowSpecSchema: 'workflow' },
        ci: 'command', sc: (item, kind) => item.kind === kind, zc: (schema, data) => data,
        jcb: items => items, jOb: query => query,
        fOb: (option, query, flag, fields) => {
            const index = fields.getItemDescription(option)?.indexOf(query) ?? -1;
            return { score: index < 0 ? 0 : 1, descriptionMatch: index < 0 ? undefined : [{ start: index }] };
        },
        xM: function Option(data, options, description, label) {
            return { data, description, label, getRenderInfo: () => ({ description: { text: description } }) };
        },
    });
    const categories = fragment(localized, 'const _agZhMentionTriggers=', 'function ');
    const MentionCategory = vm.runInNewContext(`${categories};j4`, { zNb: class {} });
    const mentionBindings = { triggers: 'nJd', descriptions: '_agZhMentionDescs', categories: 'O' };
    await verifyHubChecks(t, 'composer-menus', { commandMenu, MentionCategory, candidate: localized, mentionBindings });
});

test('[hub-upgrade:keyboard-profiles] actual shortcut panel preserves both platform bindings and scheme actions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const raw = fs.readFileSync(samplePath, 'utf8');
    const localized = compileSample();
    const scope = {
        F: { createElement, useId: () => 'keyboard', useState: v => [v, () => {}],
            useEffect() {}, useCallback: f => f },
        cU: 'settingsPage', fU: 'settingsGroup', fxc: 'schemeGroup', lxc: 'scheme', Gy: 'icon',
        dU: 'settingsCard', BH: 'button', XD: () => () => {},
    };
    const render = (source, isMac, actions) => vm.runInNewContext(fragment(source, 'var nxc=[{value:', 'function pxc(') + ';oxc', {
        ...scope,
        Xp: () => ({
            async setKeybindingScheme({ scheme }) { actions.push(scheme); },
            async openKeyboardShortcuts() { actions.push('open'); },
        }),
    })({ isMac });
    await verifyHubChecks(t, 'keyboard-profiles', { render, raw, candidate: localized });
});

test('[hub-upgrade:quick-search] actual fast picker retains stable IDs, bilingual category scoring and user content', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const selected = [];
    const filters = feature => ({ codeSearchFeature: {}, codeSearchPalette: { enabled: true } })[feature];
    const context = {
        F: { createElement, useMemo: fn => fn(), useRef: current => ({ current }),
            useCallback: fn => fn, useContext() {}, useEffect() {}, forwardRef: fn => fn },
        I: 'command chord', H: 'file chord', K: 'project chord', J: 'conversation chord', M: 'code chord', N: 'settings chord', d: true, f: false,
        u: option => selected.push(option.title), j_: () => ({
            state: { currentInput: '' }, events: { select: (_, id) => selected.push(id) },
        }),
        fl: () => ({ get: filters }), zYc: {}, fT: 'prefixSelect', gT: 'prefixTrigger', hT: 'prefixOptions',
        iT: 'prefixOption', BH: 'button', Gy: 'icon', Ppc: 'pickerInputWrapper', rqc: 'pickerInput',
        rE: 'searchIcon', Spc: 'item', pI: 'match', EYc: 'action', fk: (...classes) => classes.join(' '),
        S6c: (_, groups) => ({ groups }), k_: 'palette', C6c: 'warning',
        t6c: ranges => ranges, u6c: snippet => ({ snippet }), v6c: hit => hit.cascadeId,
        s6c: 'conversationIcon', A6c: 'subtitle', r6c: 'rightMenu',
    };
    const categories = fragment(candidate, 'var Y=(0,F.useMemo)(()=>[{id:"default_group"',
        'V=p0(').trimEnd().slice(0, -1);
    const view = vm.runInNewContext([
        fragment(candidate, 'var oV={Commands:', ';"use client";var cxc='),
        fragment(candidate, 'function LYc(', ';var m_='),
        fragment(candidate, 'var FYc=({item:', ';var GYc='),
        fragment(candidate, 'var JYc=({placeholder:', 'function LYc('),
        fragment(candidate, 'function z6c(', 'function B6c('),
        fragment(candidate, 'function K6c(', 'function S6c('),
        'var ' + fragment(candidate, '$6c=({query:', ';var b7c='),
        categories,
        ';({metadata:oV,groups:Y,item:FYc,prefix:JYc,defaultResults:K6c,unifiedResults:R6c,searchHit:z6c,palette:$6c})',
    ].join('\n'), context);
    await verifyHubChecks(t, 'quick-search', { view, selected });
});

test('[hub-upgrade:plugin-permissions] actual permission UI preserves raw grants and the revoke callback', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const fixture = {
        F: { createElement, useState: value => [value, () => {}] }, BH: 'button', Gy: 'icon',
        EH: 'confirmDialog', e: value => value, bAc: action => action,
    };
    const view = vm.runInNewContext(fragment(candidate, 'function cAc(', 'function kAc(') +
        ';({ row:fAc,group:gAc,page:jAc })', fixture);
    await verifyHubChecks(t, 'plugin-permissions', { view, candidate });
});

test('[hub-upgrade:plugin-marketplace] actual personalization marketplace localizes shelves, ranking and verified catalog descriptions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const fixture = marketplaceFixture();
    const { more, unknown, developer, entries, categories, selections, log } = fixture;
    const scope = {
        F: { createElement, Fragment: 'fragment', useState: value => [value, () => {}], useEffect() {},
            useRef: current => ({ current }), useCallback: fn => fn, useId: () => 'card-id' },
        MK: () => fixture.controls, XJ: () => ({ product: { isGoogleInternal: false } }), d4: () => fixture.query, Sxd: () => ({
            shelves: [more, unknown, developer], featuredCards: [], catalogEntries: entries,
            categories, searchBundles: [], rankedMarketplace: true, selectCategory: value => selections.push(value),
        }),
        N3: () => ({ installedPlugins: [], processingIds: new Set() }), S3: () => ({}), Wxd: () => false,
        syd: () => ({ isRemoteThreeP: false, beginRemoteInstallAuth: () => undefined }),
        uk: () => false, oW: () => ({ remotePluginInfos: [], isFetching: false, plugins: [] }),
        WSd: () => undefined, Evd: () => ({ isRemoteThreeP: false, beginRemoteInstallAuth: () => undefined }),
        $V: () => ({ remotePluginInfos: [], isFetching: false, plugins: [] }),
        IV: () => undefined, ZV: () => undefined, QV: () => false, PV: entry => entry.id,
        IZ: entry => ({ to: '/customizations/plugins/$pluginId', params: { pluginId: entry.id },
            search: { marketplace: entry.marketplace } }),
        O3: () => ({ installedSkills: [] }), fl: () => new Map(), wK: () => false, gW: () => ({ states: {} }), UV: () => ({ states: {} }),
        Km: value => value,
        ayd: () => ({ unmatched: [], disconnect: () => {} }), hzd: () => undefined, izd: () => undefined,
        BSd: () => new Set(), aRd: () => ({ unmatched: [] }),
        P3: () => ({ logShowMore: (...args) => log.push(args), logCategoryFilter: (...args) => log.push(args) }),
        e4: value => value, gSd: () => ({ showBundles: false }), CV: () => false, TV: () => false, SV: () => false, VV: () => false,
        G3: 'error', M3: 'setup', b5: 'showMore', Dud: 'install', wyd: 'install', x2: 'logo', Uo: 'link', fp: 'link',
        K3: 'highlight', Iud: 'highlight', yyd: 'new', Cyd: 'userCount', J3: 'badge', I3: 'section',
        VSd: 'featured', USd: 'empty', WQd: 'unmatched', ZSd: 'skeleton', VQd: 'banner', HSd: 'shelf', jzd: 'modal', SSd: 'footer',
        kL: 'menu', lL: 'menuTrigger',
        BH: 'button', Gy: 'icon', mL: 'menuContent', nL: 'menuAction', q4c: values => values, sL: 'group', tL: 'menuLabel', oL: 'menuOption',
        cyd: () => ({ unmatched: [], disconnect: () => {} }), swd: () => undefined, twd: () => undefined, dyd: () => false, gyd: () => false, dRd: 'bundles', mvd: values => values,
        FS: () => () => {}, BV: entry => entry.id, JV: () => undefined, FV: () => false, HV: () => false, RV: () => undefined,
        TBc: () => undefined, HSc: () => undefined, Y3: () => '', BZ: () => '', hRd: () => null, D3: 'install', E3: 'badge',
        nvd: () => false, ovd: () => undefined,
        L: { DiscoveryCategory: { BUILTIN: 1 } },
        Bm: () => () => {}, fk: (...classes) => classes.join(' '),
    };
    const view = vm.runInNewContext([
        fragment(candidate, 'const _agZhHubCatalogDescriptions=', 'function Jud('),
        fragment(candidate, 'const _agZhHubMarketShelves=', 'function ZSd('),
        fragment(candidate, 'function dTd(', ';var eTd='),
        fragment(candidate, 'function EDb(', 'function FDb('),
        fragment(candidate, 'function T3({name:a,sources:', 'function dwd('),
        ';({ market:YSd, actions:T3, card:L3, filter:dTd, description:_agZhHubCatalogDescription, policy:EDb })',
    ].join('\n'), scope);
    fixture.view = view;
    await verifyHubChecks(t, 'plugin-marketplace', fixture, 'agy_hub_web_1527');
});

test('official agy 1.5.27 localizes dynamic thinking timers, browser thinking status and concatenated UI strings without regression', t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.27 HTTP frontend required');
    const candidate = compileSample();
    const browserHelpers = vm.runInNewContext([
        fragment(candidate, 'function Nrd(', 'function Prd('),
        ';({ Nrd, Ord })',
    ].join('\n'), {});
    assert.equal(browserHelpers.Nrd(''), '正在使用浏览器');
    assert.equal(browserHelpers.Nrd('点击按钮'), '正在使用浏览器 · 点击按钮');
    assert.deepEqual({ ...browserHelpers.Ord(6) }, {
        statusLineText: '正在使用浏览器 · 正在思考（6 秒）…',
        thinkingLabel: '正在思考（6 秒）…',
    });
    assert.deepEqual({ ...browserHelpers.Ord(void 0) }, {
        statusLineText: '正在使用浏览器 · 思考中…',
        thinkingLabel: '思考中…',
    });
    for (const translated of [
        'd>=0?"正在思考 "+String(Math.max(1,d))+" 秒":"思考中"',
        'ba="正在工作 \\u00b7 "+String(ha)+" 秒"',
        'ba="正在思考（"+String(ha)+" 秒）\\u2026"',
        'ba="思考中\\u2026"',
        'c=a?"取消静音麦克风":"静音麦克风"',
        'var c=a?"取消静音 Antigravity":"静音 Antigravity"',
        'F.createElement("span",null,"隐藏雪花")',
        'h=h??"输入评论";k=k??"添加评论";',
        'q="删除所有 "+b.agents+" 数据？"',
    ]) {
        assert.ok(candidate.includes(translated), `missing translated dynamic branch: ${translated}`);
    }
    for (const leaked of [
        '"Thinking for "+String(Math.max(1,d))+"s"',
        '"Working \\u00b7 "+String(ha)+"s"',
        '"Thinking ("+String(ha)+"s)\\u2026"',
        '"Using browser \\u00b7 Thinking ("',
        '"Using browser \\u00b7 Thinking\\u2026"',
        '"Thought for "+String(Math.max(1,Number(',
        '"Unmute mic ("',
        '"Mute mic ("',
        '"Mute Antigravity ("',
        '"hide snow"',
        'h=h??"Leave a comment"',
        '"Delete All "+b.agents+" Data?"',
    ]) {
        assert.ok(!candidate.includes(leaked), `untranslated dynamic regression leaked: ${leaked}`);
    }
});

test('official agy 1.5.27 defines __agFrontendText.quota/quotaLabel/announcement without window side effects', () => {
    if (!samplePath) return;
    const candidate = compileSample();
    const prelude = candidate.slice(0, candidate.indexOf('(function(){'));
    assert.ok(prelude.includes('const __agFrontendText'), 'compiled candidate must include __agFrontendText prelude');

    const origNotification = function OrigNotification() {};
    const fakeWindow = { Notification: origNotification };
    const ctx = vm.createContext({ window: fakeWindow });
    vm.runInContext(
        `${prelude}
        globalThis.__quota = __agFrontendText.quota("Your plan's baseline quota will refresh in 2 hours.");
        globalThis.__quotaUnknown = __agFrontendText.quota("custom server message");
        globalThis.__quotaLabel = __agFrontendText.quotaLabel("Weekly Limit Remaining");
        globalThis.__quotaLabelDynamic = __agFrontendText.quotaLabel("Gemini Models Five Hour Limit Remaining");
        globalThis.__announcement = __agFrontendText.announcement("unknown notice");
        `,
        ctx
    );
    assert.equal(fakeWindow.Notification, origNotification, 'prelude must not monkey-patch window.Notification');
    assert.equal(fakeWindow.__setLocalizationAuditEnabled, undefined, 'prelude must not expose audit hook on window');
    assert.equal(ctx.__quotaUnknown, 'custom server message');
    assert.match(ctx.__quotaLabelDynamic, /5 小时限额剩余/);
    assert.equal(ctx.__announcement, 'unknown notice');

    // Verify compiled axa & Lwc invoke __agFrontendText.quota / quotaLabel safely in VM
    const axa = fragment(candidate, 'function axa(', 'function bxa(');
    const lwc = fragment(candidate, 'function Lwc(', 'function Mwc(');
    const uiCtx = vm.createContext({
        F: { createElement },
        eU: 'div', lwc: 'ring',
        Nf: () => undefined,
    });
    vm.runInContext(
        `${prelude}\n${axa}\n${lwc};
        globalThis.__axaRes = axa({ remaining: { case: 'remainingFraction', value: 0.5 }, description: "Your plan's baseline quota will refresh in 2 hours." });
        globalThis.__lwcRes = Lwc({ label: 'Weekly Limit Remaining', remainingFraction: 0.8, refreshText: 'ok', disabled: false });`,
        uiCtx
    );
    assert.match(uiCtx.__axaRes.refreshText, /2 小时\s*后刷新/);
    assert.ok(uiCtx.__lwcRes, 'Lwc must render without throwing');
});
