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

test('[hub-upgrade:login-and-environment] official agy 1.5.17 translates its fixed login and environment strings', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const localized = compileSample();
    new vm.Script(localized);
    const credentialBindings = { addButton: 'O', addArgument: 'U', isVariable: 'V', removeButton: 'N', removing: 'B' };
    await verifyHubChecks(t, 'login-and-environment', { candidate: localized, credentialBindings });
});

test('[hub-upgrade:settings-controls] official agy 1.5.17 renders Chinese settings without changing dropdown values or telemetry', async t => {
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
    const view = vm.runInContext(`${labels};${dropdown};${search};({dropdown:WW,setting:W5b,screen:mW,search:Hfc,breadcrumb:Ifc,section:_agZhSection,settingLabel:_agZhSettingLabel})`, context);
    await verifyHubChecks(t, 'settings-controls', { view, saved, events });
});

test('[hub-upgrade:model-selector] official agy 1.5.17 renders model badges and effort while preserving custom labels and selection', async t => {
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
    const view = vm.runInContext(`${effort}\n${modelLogic}\n${picker};({picker:q8b,effort:iX,label:_agZhModelLabel,badge:_agZhModelBadge})`, context);
    await verifyHubChecks(t, 'model-selector', { view, providerGroups: context.eX, picked });
});

test('[hub-upgrade:conversation-time] official agy 1.5.17 formats conversation and reply times with the original units and local time zone', async t => {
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
    const view = vm.runInNewContext(
        `${timeZoneOffset};${compareDate};${difference};${time};({compactTime:aF,replyTime:g8a,absoluteTime:h8a})`, context);
    await verifyHubChecks(t, 'conversation-time', { view, FixedDate, now });
});

test('[hub-upgrade:conversation-controls] official agy 1.5.17 localizes conversation and overview controls without changing IDs', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const title = vm.runInNewContext(`${fragment(candidate, 'function _agZhAccumulatedSectionTitle(', 'function hpd(')};_agZhAccumulatedSectionTitle`);
    await verifyHubChecks(t, 'conversation-controls', { candidate, title, pinIcon: 'A5' });
});

test('[hub-upgrade:tool-cards] official agy 1.5.17 renders tool summaries, elapsed time, approval and failure', async t => {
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
        `({workLabel:whc,summary:mZc,state:obd,approvalCard:s$c,duration:dF,background:Mjd,${runText},${mcpText}})`,
    ].join('\n'), {
        F: { createElement, Fragment: 'fragment', useCallback: callback => callback },
        NK: 'button', j2c: 'error', K: { CortexStepStatus: status }, kc: (schema, data) => data,
        nR: () => false, Nf: block => block.step.case, lZc: () => '处理中',
        Pf: value => value, bZ: () => false, aZ: value => value.category,
        Yhc: value => value.step.case === 'viewFile', CHb: value => [value.step.value.absolutePathUri],
        bic: uri => uri, u4: () => '', mR: () => false,
    });
    const toolBindings = { fileCard: 'rN', commandStatus: 'I', permissionNames: 'nEc' };
    await verifyHubChecks(t, 'tool-cards', { view, status, operations, candidate, toolBindings });
});

test('[hub-upgrade:model-quota] official agy 1.5.17 renders recognized quota groups and refresh durations', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const localized = compileSample();
    const quotaView = fragment(localized, 'const _agZhQuotaGroups=', ';var x8b=');
    const render = vm.runInNewContext(`${quotaView};w8b`, {
        F: { createElement, useId: () => 'tooltip' }, pW: 'section', nW: 'card', v8b: 'bucket',
        ewa: bucket => ({ remainingFraction: bucket.remaining, refreshText: bucket.description, disabled: false }),
    });
    await verifyHubChecks(t, 'model-quota', { render });
});

test('[hub-upgrade:composer-menus] official agy 1.5.17 localizes built-in composer menu descriptions and preserves invocation data', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const localized = compileSample();
    const commands = fragment(localized, 'const Axb=', 'function Dxb(');
    const commandMenu = vm.runInNewContext(`${commands};({options:Cxb,search:gP})`, {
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
    const categories = fragment(localized, 'const _agZhMentionTriggers=', 'function k5c(');
    const MentionCategory = vm.runInNewContext(`${categories};i5`, { bP: class {} });
    const mentionBindings = { triggers: 'rfd', descriptions: 'sfd', categories: 'z' };
    await verifyHubChecks(t, 'composer-menus', { commandMenu, MentionCategory, candidate: localized, mentionBindings });
});

test('[hub-upgrade:keyboard-profiles] actual shortcut panel preserves both platform bindings and scheme actions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const raw = fs.readFileSync(samplePath, 'utf8');
    const localized = compileSample();
    const scope = {
        F: { createElement, useId: () => 'keyboard', useState: v => [v, () => {}],
            useEffect() {}, useCallback: f => f },
        lW: 'settingsPage', pW: 'settingsGroup', W9b: 'schemeGroup', 'b$b': 'scheme', Yy: 'icon',
        nW: 'settingsCard', NK: 'button', XF: () => () => {},
    };
    const render = (source, isMac, actions) => vm.runInNewContext(fragment(source, 'const d$b=[{value:', 'function f$b(') + ';e$b', {
        ...scope,
        ap: () => ({
            async setKeybindingScheme({ scheme }) { actions.push(scheme); },
            async openKeyboardShortcuts() { actions.push('open'); },
        }),
    })({ isMac });
    await verifyHubChecks(t, 'keyboard-profiles', { render, raw, candidate: localized });
});

test('[hub-upgrade:quick-search] actual fast picker retains stable IDs, bilingual category scoring and user content', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const selected = [];
    const filters = feature => ({ codeSearchFeature: {}, codeSearchPalette: { enabled: true } })[feature];
    const context = {
        F: { createElement, useMemo: fn => fn(), useRef: current => ({ current }),
            useCallback: fn => fn, useContext() {}, useEffect() {} },
        A: 'command chord', B: 'file chord', C: 'conversation chord', D: 'project chord', E: 'code chord', f: true,
        q: option => selected.push(option.title), z0: () => ({
            state: { currentInput: '' }, events: { select: (_, id) => selected.push(id) },
        }),
        gk: () => ({ get: filters }), wwc: {}, SW: 'prefixSelect', TW: 'prefixTrigger', UW: 'prefixOptions',
        VW: 'prefixOption', NK: 'button', Yy: 'icon', E2b: 'pickerInputWrapper', j3b: 'pickerInput',
        tG: 'searchIcon', H2b: 'item', nL: 'match', oj: (...classes) => classes.join(' '),
        YFc: (_, groups) => ({ groups }), B0: 'palette', IFc: 'warning',
        AFc: ranges => ranges, BFc: snippet => ({ snippet }), zFc: 'conversationIcon',
        GFc: 'subtitle', yFc: 'rightMenu',
    };
    const categories = fragment(candidate, 'var O=(0,F.useMemo)(()=>[{id:"default_group"',
        'P=(0,F.useCallback)(R=>{var S=Object.values(U_)').trimEnd().slice(0, -1);
    const view = vm.runInNewContext([
        fragment(candidate, 'var U_={Commands:', 'function crc('),
        fragment(candidate, 'function Iwc(', 'const D0='),
        fragment(candidate, 'var Cwc=({item:', 'const Bwc='),
        fragment(candidate, 'const Gwc=({placeholder:', 'var Hwc='),
        fragment(candidate, 'function QFc(', 'function YFc('),
        fragment(candidate, 'function FFc(', 'function HFc('),
        fragment(candidate, 'const fGc=({query:', 'var hGc='),
        categories,
        ';({metadata:U_,groups:O,item:Cwc,prefix:Gwc,defaultResults:QFc,unifiedResults:XFc,searchHit:FFc,palette:fGc})',
    ].join('\n'), context);
    await verifyHubChecks(t, 'quick-search', { view, selected });
});

test('[hub-upgrade:plugin-permissions] actual permission UI preserves raw grants and the revoke callback', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const fixture = {
        F: { createElement, useState: value => [value, () => {}] }, NK: 'button', Yy: 'icon',
        QK: 'confirmDialog', e: value => value,
    };
    const view = vm.runInNewContext(fragment(candidate, 'function Dbc(', 'function Mbc(') +
        ';({ row:Hbc,group:Ibc,page:Lbc })', fixture);
    await verifyHubChecks(t, 'plugin-permissions', { view, candidate });
});

test('[hub-upgrade:plugin-marketplace] actual personalization marketplace localizes shelves, ranking and verified catalog descriptions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.17 HTTP frontend required');
    const candidate = compileSample();
    const fixture = marketplaceFixture();
    const { more, unknown, developer, entries, categories, selections, log } = fixture;
    const scope = {
        F: { createElement, Fragment: 'fragment', useState: value => [value, () => {}], useEffect() {},
            useRef: current => ({ current }), useCallback: fn => fn, useId: () => 'card-id' },
        VM: () => ({ product: { isGoogleInternal: false } }), X5: () => fixture.query, Hnd: () => ({
            shelves: [more, unknown, developer], featuredCards: [], catalogEntries: entries,
            categories, searchBundles: [], rankedMarketplace: true, selectCategory: value => selections.push(value),
        }),
        Q5: () => ({ installedPlugins: [], processingIds: new Set() }), Y4: () => ({}), iod: () => undefined,
        U4: () => ({ installedSkills: [] }), gk: () => new Map(), nY: () => ({ states: {} }), Cl: value => value,
        Pnd: () => new Set(), Nnd: () => ({ unmatched: [] }), N3c: () => null, O3c: () => null,
        V4: () => ({ logShowMore: (...args) => log.push(args), logCategoryFilter: (...args) => log.push(args) }),
        iV: () => () => {}, JX: entry => entry.id, KX: () => false, YX: () => undefined, XX: entry => entry.id,
        d0: entry => ({ to: '/customizations/plugins/$pluginId', params: { pluginId: entry.id },
            search: { marketplace: entry.marketplace } }),
        V2c: () => false, SX: () => false, OX: () => false, RX: () => false,
        N4: 'error', T4: 'setup', b6: 'showMore', p2c: 'install', N3: 'logo', Yn: 'link',
        R4: 'highlight', r2c: 'new', u2c: 'userCount', TQ: 'menu', UQ: 'menuTrigger',
        NK: 'button', Yy: 'icon', VQ: 'menuContent', WQ: 'menuAction', U2c: values => values, aR: 'group', bR: 'menuLabel', XQ: 'menuOption',
        oj: (...classes) => classes.join(' '),
    };
    const view = vm.runInNewContext([
        fragment(candidate, 'const _agZhHubCatalogDescriptions=', ';const v2c='),
        fragment(candidate, 'const _agZhHubMarketShelves=', 'function lod('),
        fragment(candidate, 'function qod(', ';const rod='),
        fragment(candidate, 'function a5({name:a,sources:', ';function A3c('),
        ';({ market:kod, actions:a5, card:S4, filter:qod, description:_agZhHubCatalogDescription })',
    ].join('\n'), scope);
    fixture.view = view;
    await verifyHubChecks(t, 'plugin-marketplace', fixture, 'agy_hub_web_1517');
});
