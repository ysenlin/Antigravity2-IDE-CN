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

const sourceSha256 = 'fb6f082db1a4cb612b7f6f50c971a6d8fde2f3257a82fefa25e966d4c043d6af';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1518;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1518_SAMPLE;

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

test('agy 1.5.18 selects its exact frontend identity and retains the last accepted 1.5.17 profile', () => {
    assert.equal(profile?.rulesModule, 'agy_hub_web_1518');
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.notEqual(profile.cacheSha256, sourceSha256);
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1517' &&
        entry.sourceSha256 === 'd9cdb336b22314733942ad6ebd35d268aca0bf464f98c181d0789b164ae58670' &&
        entry.cacheSha256 === '1e4fa5a9941cdb54d991056a6f3b3087a99ba748803a16e05060547dcdf3ef5f'));
});

test('[hub-upgrade:login-and-environment] official agy 1.5.18 translates its fixed login and environment strings', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const localized = compileSample();
    new vm.Script(localized);
    const credentialBindings = { addButton: 'X', addArgument: 'W', isVariable: 'T', removeButton: 'V', removing: 'D' };
    await verifyHubChecks(t, 'login-and-environment', { candidate: localized, credentialBindings });
});

test('[hub-upgrade:settings-controls] official agy 1.5.18 renders Chinese settings without changing dropdown values or telemetry', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const saved = [];
    const events = [];
    const F = { createElement, useMemo: callback => callback(), useCallback: callback => callback };
    const context = vm.createContext({ F, N7b: [], HN: () => 'id', wj: (...classes) => classes.join(' '),
        HW: 'select', IW: 'trigger', JW: 'options', KW: 'option', iz: 'icon', dW: 'row',
        lN: () => ({ logEvent: (...args) => events.push(args) }),
        Il: () => ({ setPrefValue: (...args) => saved.push(args) }), Ll: () => 0,
        WN: () => ({ isSettingDisabled: () => false, getSettingDisabledReason: () => undefined,
            getEffectiveSettingValue: (key, value) => value, isSettingOptionAllowed: () => true }),
    });
    const labels = fragment(candidate, 'const P7b=new Map', ';const Q7b=');
    const dropdown = fragment(candidate, 'var LW=({value:', ';var p7b=');
    const search = fragment(candidate, 'function Wgc(', 'const Ygc=');
    const view = vm.runInContext(`${labels};${dropdown};${search};({dropdown:LW,setting:o7b,screen:SW,search:Wgc,breadcrumb:Xgc,section:_agZhSection,settingLabel:_agZhSettingLabel})`, context);
    await verifyHubChecks(t, 'settings-controls', { view, saved, events });
});

test('[hub-upgrade:model-selector] official agy 1.5.18 renders model badges and effort while preserving custom labels and selection', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const effort = fragment(candidate, 'function aX(', 'function f9b(');
    const modelLogic = fragment(candidate, 'function g9b(', 'function k9b(');
    const picker = fragment(candidate, 'var D9b=({rows:', ';var E9b=');
    const picked = [];
    const F = { createElement, Fragment: 'fragment', useContext: () => undefined };
    const context = vm.createContext({ F, DQ: 'modelRow', NQ: 'submenuTrigger', MQ: 'submenu',
        CQ: 'submenuContent', FQ: 'radioGroup', GQ: 'radio', HQ: 'separator', A9b: {},
        dGb: () => () => {}, ZW: () => undefined, $W: () => undefined, a9b: () => 'high',
        XW: new WeakMap(), YW: () => ({ groupKey: 'partner' }), S8b: { medium: 'Medium', high: 'High' },
        G: { Model: { PLACEHOLDER_M670: 1670, OPENAI_GPT_OSS_120B_MEDIUM: 342 } },
        i9b: /-(medium|high)$/, V8b: label => {
            const parsed = /^(.*?) \((Medium|High)\)$/.exec(label);
            return parsed && { base: parsed[1], effort: parsed[2].toLowerCase() };
        },
    });
    const view = vm.runInContext(`${effort}\n${modelLogic}\n${picker};({picker:D9b,effort:aX,label:_agZhModelLabel,badge:_agZhModelBadge})`, context);
    await verifyHubChecks(t, 'model-selector', { view, providerGroups: context.XW, picked });
});

test('[hub-upgrade:conversation-time] official agy 1.5.18 formats conversation and reply times with the original units and local time zone', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const time = fragment(candidate, 'const _agZhRelativeUnits=', 'var qF=');
    const difference = fragment(candidate, 'function q7a(a,b,c){YE(2,arguments)', ';var s7a=');
    const timeZoneOffset = fragment(candidate, 'function bF(a){var b=new Date', ';function cF(');
    const compareDate = fragment(candidate, 'function $6a(a,b){YE(2,arguments)', ';function dF(');
    const now = new Date(2026, 10, 25, 12).getTime();
    class FixedDate extends Date {
        static now() { return now; }
    }
    const context = { Date: FixedDate, YE: () => {}, $E: date => new FixedDate(date),
        p7a: Object.assign, aF: {}, i7a: { formatDistance: () => 'upstream fallback' } };
    const view = vm.runInNewContext(
        `${timeZoneOffset};${compareDate};${difference};${time};({compactTime:oF,replyTime:F8a,absoluteTime:pF})`, context);
    await verifyHubChecks(t, 'conversation-time', { view, FixedDate, now });
});

test('[hub-upgrade:conversation-controls] official agy 1.5.18 localizes conversation and overview controls without changing IDs', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const title = vm.runInNewContext(`${fragment(candidate, 'function _agZhAccumulatedSectionTitle(', 'function $qd(')};_agZhAccumulatedSectionTitle`);
    await verifyHubChecks(t, 'conversation-controls', { candidate, title, pinIcon: 'y5' });
});

test('[hub-upgrade:tool-cards] official agy 1.5.18 renders tool summaries, elapsed time, approval and failure', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const duration = fragment(candidate, 'sF=a=>{a=Math.max(1,Math.floor(a/1E3))', ';const H8a=');
    const workLabel = fragment(candidate, 'function Tic(', 'function Uic(');
    const files = fragment(candidate, 'function zjc(', 'function Ajc(');
    const summaryLabel = fragment(candidate, 'function F_c(', 'function G_c(');
    const runText = fragment(candidate, 'runCommand:function(a){var b=Qf(a);if(b.step.case!=="runCommand")', ',mcpTool:function');
    const mcpText = fragment(candidate, 'mcpTool:function(a){var b=Qf(a);if(b.step.case!=="mcpTool")', '},') + '}';
    const stateLabel = fragment(candidate, 'var Lcd=', ';var Mcd=');
    const approvalCard = fragment(candidate, 'var Pad=({sourceTrajectoryStepInfo:', ';var r5=');
    const backgroundLabel = fragment(candidate, 'function tld({taskTitles:', ';function uld(');
    const operations = [];
    const status = { CANCELED: 1, INTERRUPTED: 2, ERROR: 3 };
    const view = vm.runInNewContext([
        `const ${duration};`, workLabel, files, summaryLabel, stateLabel, approvalCard, backgroundLabel,
        `({workLabel:Tic,summary:F_c,state:Lcd,approvalCard:Pad,duration:sF,background:tld,${runText},${mcpText}})`,
    ].join('\n'), {
        F: { createElement, Fragment: 'fragment', useCallback: callback => callback },
        $K: 'button', E3c: 'error', K: { CortexStepStatus: status }, kc: (schema, data) => data,
        YQ: () => false, Of: block => block.step.case, E_c: () => '处理中',
        Qf: value => value, SY: () => false, RY: value => value.category,
        ujc: value => value.step.case === 'viewFile', LIb: value => [value.step.value.absolutePathUri],
        yjc: uri => uri, r4: () => '', XQ: () => false,
    });
    const toolBindings = { fileCard: 'FN', commandStatus: 'J', permissionNames: 'GFc' };
    await verifyHubChecks(t, 'tool-cards', { view, status, operations, candidate, toolBindings });
});

test('[hub-upgrade:model-quota] official agy 1.5.18 renders recognized quota groups and refresh durations', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const localized = compileSample();
    const quotaView = fragment(localized, 'const _agZhQuotaGroups=', ';var M9b=');
    const render = vm.runInNewContext(`${quotaView};L9b`, {
        F: { createElement, useId: () => 'tooltip' }, eW: 'section', cW: 'card', K9b: 'bucket',
        nwa: bucket => ({ remainingFraction: bucket.remaining, refreshText: bucket.description, disabled: false }),
    });
    await verifyHubChecks(t, 'model-quota', { render });
});

test('[hub-upgrade:composer-menus] official agy 1.5.18 localizes built-in composer menu descriptions and preserves invocation data', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const localized = compileSample();
    const commands = fragment(localized, 'const nyb=', 'function qyb(');
    const commandMenu = vm.runInNewContext(`${commands};({options:pyb,search:mP})`, {
        G: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        K: { McpPromptSpecSchema: 'prompt', WorkflowSpecSchema: 'workflow' },
        Fi: 'command', hc: (item, kind) => item.kind === kind, kc: (schema, data) => data,
        b5a: items => items, lyb: query => query,
        hyb: (option, query, flag, fields) => {
            const index = fields.getItemDescription(option)?.indexOf(query) ?? -1;
            return { score: index < 0 ? 0 : 1, descriptionMatch: index < 0 ? undefined : [{ start: index }] };
        },
        kP: function Option(data, options, description, label) {
            return { data, description, label, getRenderInfo: () => ({ description: { text: description } }) };
        },
    });
    const categories = fragment(localized, 'const _agZhMentionTriggers=', 'function G6c(');
    const MentionCategory = vm.runInNewContext(`${categories};f5`, { Axb: class {} });
    const mentionBindings = { triggers: 'Sgd', descriptions: 'Tgd', categories: 'O' };
    await verifyHubChecks(t, 'composer-menus', { commandMenu, MentionCategory, candidate: localized, mentionBindings });
});

test('[hub-upgrade:keyboard-profiles] actual shortcut panel preserves both platform bindings and scheme actions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const raw = fs.readFileSync(samplePath, 'utf8');
    const localized = compileSample();
    const scope = {
        F: { createElement, useId: () => 'keyboard', useState: v => [v, () => {}],
            useEffect() {}, useCallback: f => f },
        bW: 'settingsPage', eW: 'settingsGroup', kac: 'schemeGroup', 'qac': 'scheme', iz: 'icon',
        cW: 'settingsCard', $K: 'button', iG: () => () => {},
    };
    const render = (source, isMac, actions) => vm.runInNewContext(fragment(source, 'const sac=[{value:', 'function uac(') + ';tac', {
        ...scope,
        dp: () => ({
            async setKeybindingScheme({ scheme }) { actions.push(scheme); },
            async openKeyboardShortcuts() { actions.push('open'); },
        }),
    })({ isMac });
    await verifyHubChecks(t, 'keyboard-profiles', { render, raw, candidate: localized });
});

test('[hub-upgrade:quick-search] actual fast picker retains stable IDs, bilingual category scoring and user content', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const selected = [];
    const filters = feature => ({ codeSearchFeature: {}, codeSearchPalette: { enabled: true } })[feature];
    const context = {
        F: { createElement, useMemo: fn => fn(), useRef: current => ({ current }),
            useCallback: fn => fn, useContext() {}, useEffect() {} },
        A: 'command chord', B: 'file chord', C: 'conversation chord', D: 'project chord', E: 'code chord', f: true,
        q: option => selected.push(option.title), q0: () => ({
            state: { currentInput: '' }, events: { select: (_, id) => selected.push(id) },
        }),
        lk: () => ({ get: filters }), Oxc: {}, HW: 'prefixSelect', IW: 'prefixTrigger', JW: 'prefixOptions',
        KW: 'prefixOption', $K: 'button', iz: 'icon', X3b: 'pickerInputWrapper', C4b: 'pickerInput',
        FG: 'searchIcon', $3b: 'item', BL: 'match', wj: (...classes) => classes.join(' '),
        nHc: (_, groups) => ({ groups }), r0: 'palette', YGc: 'warning',
        QGc: ranges => ranges, RGc: snippet => ({ snippet }), PGc: 'conversationIcon',
        WGc: 'subtitle', OGc: 'rightMenu',
    };
    const categories = fragment(candidate, 'var O=(0,F.useMemo)(()=>[{id:"default_group"',
        'P=(0,F.useCallback)(R=>{var S=Object.values(K_)').trimEnd().slice(0, -1);
    const view = vm.runInNewContext([
        fragment(candidate, 'var K_={Commands:', 'function ysc('),
        fragment(candidate, 'function $xc(', 'const t0='),
        fragment(candidate, 'var Uxc=({item:', 'const Txc='),
        fragment(candidate, 'const Yxc=({placeholder:', 'var Zxc='),
        fragment(candidate, 'function fHc(', 'function nHc('),
        fragment(candidate, 'function VGc(', 'function XGc('),
        fragment(candidate, 'const vHc=({query:', 'var xHc='),
        categories,
        ';({metadata:K_,groups:O,item:Uxc,prefix:Yxc,defaultResults:fHc,unifiedResults:mHc,searchHit:VGc,palette:vHc})',
    ].join('\n'), context);
    await verifyHubChecks(t, 'quick-search', { view, selected });
});

test('[hub-upgrade:plugin-permissions] actual permission UI preserves raw grants and the revoke callback', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const fixture = {
        F: { createElement, useState: value => [value, () => {}] }, $K: 'button', iz: 'icon',
        cL: 'confirmDialog', e: value => value,
    };
    const view = vm.runInNewContext(fragment(candidate, 'function Scc(', 'function adc(') +
        ';({ row:Wcc,group:Xcc,page:$cc })', fixture);
    await verifyHubChecks(t, 'plugin-permissions', { view, candidate });
});

test('[hub-upgrade:plugin-marketplace] actual personalization marketplace localizes shelves, ranking and verified catalog descriptions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.18 HTTP frontend required');
    const candidate = compileSample();
    const fixture = marketplaceFixture();
    const { more, unknown, developer, entries, categories, selections, log } = fixture;
    const scope = {
        F: { createElement, Fragment: 'fragment', useState: value => [value, () => {}], useEffect() {},
            useRef: current => ({ current }), useCallback: fn => fn, useId: () => 'card-id' },
        WN: () => fixture.controls, iN: () => ({ product: { isGoogleInternal: false } }), V5: () => fixture.query, opd: () => ({
            shelves: [more, unknown, developer], featuredCards: [], catalogEntries: entries,
            categories, searchBundles: [], rankedMarketplace: true, selectCategory: value => selections.push(value),
        }),
        O5: () => ({ installedPlugins: [], processingIds: new Set() }), V4: () => ({}), Upd: () => undefined,
        R4: () => ({ installedSkills: [] }), lk: () => new Map(), dY: () => ({ states: {} }), Fl: value => value,
        Apd: () => new Set(), wpd: () => ({ unmatched: [] }), h5c: () => null, i5c: () => null,
        S4: () => ({ logShowMore: (...args) => log.push(args), logCategoryFilter: (...args) => log.push(args) }),
        WU: () => () => {}, zX: entry => entry.id, AX: () => false, OX: () => undefined, NX: entry => entry.id,
        U_: entry => ({ to: '/customizations/plugins/$pluginId', params: { pluginId: entry.id },
            search: { marketplace: entry.marketplace } }),
        p4c: () => false, IX: () => false, EX: () => false, HX: () => false,
        K4: 'error', Q4: 'setup', $5: 'showMore', K3c: 'install', J3: 'logo', co: 'link',
        O4: 'highlight', M3c: 'new', P3c: 'userCount', AQ: 'menu', BQ: 'menuTrigger',
        $K: 'button', iz: 'icon', CQ: 'menuContent', DQ: 'menuAction', o4c: values => values, IQ: 'group', JQ: 'menuLabel', EQ: 'menuOption',
        wj: (...classes) => classes.join(' '),
    };
    const view = vm.runInNewContext([
        fragment(candidate, 'const _agZhHubCatalogDescriptions=', ';const Q3c='),
        fragment(candidate, 'const _agZhHubMarketShelves=', 'function Xpd('),
        fragment(candidate, 'function bqd(', ';const cqd='),
        fragment(candidate, 'function Arb(', 'function Brb('),
        fragment(candidate, 'function Y4({name:a,sources:', ';function V4c('),
        ';({ market:Wpd, actions:Y4, card:P4, filter:bqd, description:_agZhHubCatalogDescription, policy:Arb })',
    ].join('\n'), scope);
    fixture.view = view;
    await verifyHubChecks(t, 'plugin-marketplace', fixture, 'agy_hub_web_1518');
});
