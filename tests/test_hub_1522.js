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

const sourceSha256 = '1de3598e166228ceb8bd93c38342e646e82c93aab444ffe3030a384ac191ca3d';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1522;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1522_SAMPLE;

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

test('agy 1.5.22 selects its exact frontend identity and retains the last accepted 1.5.18 profile', () => {
    assert.equal(profile?.rulesModule, 'agy_hub_web_1522');
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.notEqual(profile.cacheSha256, sourceSha256);
    assert.ok(FRONTEND_PROFILES.some(entry => entry.rulesModule === 'agy_hub_web_1518' &&
        entry.sourceSha256 === 'fb6f082db1a4cb612b7f6f50c971a6d8fde2f3257a82fefa25e966d4c043d6af' &&
        entry.cacheSha256 === 'ae14a855b73cf61cdcfc0d5d8e75d2d8a2c12555d2a4d0b8a6d37dde07482129'));
});

test('[hub-upgrade:login-and-environment] official agy 1.5.22 translates its fixed login and environment strings', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const localized = compileSample();
    new vm.Script(localized);
    const credentialBindings = {
        addButton: 'V', addArgument: 'Z', isVariable: 'ca', removeButton: 'X', removing: 'E',
        deleteNotice: 'E?.kind==="raw_secret"?"环境变量删除后无法恢复。":"密钥删除后无法恢复。"',
    };
    await verifyHubChecks(t, 'login-and-environment', { candidate: localized, credentialBindings });
});

test('[hub-upgrade:settings-controls] official agy 1.5.22 renders Chinese settings without changing dropdown values or telemetry', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const saved = [];
    const events = [];
    const F = { createElement, useMemo: callback => callback(), useCallback: callback => callback };
    const context = vm.createContext({ F, Fdc: [], $M: () => 'id', Ij: (...classes) => classes.join(' '),
        HU: 'select', IU: 'trigger', JU: 'options', KU: 'option', vO: 'tooltip', lA: 'icon', yV: 'row', xK: 'tooltip',
        EM: () => ({ logEvent: (...args) => events.push(args) }),
        im: () => ({ setPrefValue: (...args) => saved.push(args) }), lm: () => 0,
        lN: () => ({ isSettingDisabled: () => false, getSettingDisabledReason: () => undefined,
            getEffectiveSettingValue: (key, value) => value, isSettingOptionAllowed: () => true }),
    });
    const labels = fragment(candidate, 'const Hdc=new Map', ';const Idc=');
    const dropdown = fragment(candidate, 'var KV=({value:', ';function MV(');
    const search = fragment(candidate, 'function ooc(', 'const woc=');
    const view = vm.runInContext(`${labels};${dropdown};${search};({dropdown:KV,setting:Lbc,screen:$V,search:ooc,breadcrumb:poc,section:_agZhSection,settingLabel:_agZhSettingLabel})`, context);
    await verifyHubChecks(t, 'settings-controls', { view, saved, events });
});

test('[hub-upgrade:model-selector] official agy 1.5.22 renders model badges and effort while preserving custom labels and selection', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const effort = fragment(candidate, 'function jW(', 'function bfc(');
    const modelLogic = fragment(candidate, 'function dfc(', 'function gfc(');
    const picker = fragment(candidate, 'var Ufc=({rows:', ';var Vfc=');
    const picked = [];
    const F = { createElement, Fragment: 'fragment', useContext: () => undefined, useMemo: fn => fn() };
    const context = vm.createContext({ F, FP: 'modelRow', NP: 'submenuTrigger', MP: 'submenu',
        EP: 'submenuContent', HP: 'radioGroup', IP: 'radio', JP: 'separator', Rfc: {},
        VLb: () => () => {}, gW: () => undefined, hW: () => undefined, Yec: () => 'high',
        eW: new WeakMap(), fW: () => ({ groupKey: 'partner' }), Pec: { medium: 'Medium', high: 'High' },
        H: { Model: { PLACEHOLDER_M670: 1670, OPENAI_GPT_OSS_120B_MEDIUM: 342 } },
        efc: /-(medium|high)$/, dW: label => {
            const parsed = /^(.*?) \((Medium|High)\)$/.exec(label);
            return parsed && { base: parsed[1], effort: parsed[2].toLowerCase() };
        },
        sW: 'icon', rW: () => undefined, qfc: () => false, Zec: () => ({}), $ec: () => undefined,
    });
    const view = vm.runInContext(`${effort}\n${modelLogic}\n${picker};({picker:Ufc,effort:jW,label:_agZhModelLabel,badge:_agZhModelBadge})`, context);
    await verifyHubChecks(t, 'model-selector', { view, providerGroups: context.eW, picked });
});

test('[hub-upgrade:conversation-time] official agy 1.5.22 formats conversation and reply times with the original units and local time zone', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const time = fragment(candidate, 'const _agZhRelativeUnits=', 'var p$a=');
    const difference = fragment(candidate, 'function Y8a(a,b,c){fG(2,arguments)', ';var $8a=');
    const timeZoneOffset = fragment(candidate, 'function jG(a){var b=new Date', ';function kG(');
    const compareDate = fragment(candidate, 'function G8a(a,b){fG(2,arguments)', ';function H8a(');
    const now = new Date(2026, 10, 25, 12).getTime();
    class FixedDate extends Date {
        static now() { return now; }
    }
    const context = { Date: FixedDate, fG: () => {}, hG: date => new FixedDate(date),
        X8a: Object.assign, iG: {}, Q8a: { formatDistance: () => 'upstream fallback' } };
    const view = vm.runInNewContext(
        `${timeZoneOffset};${compareDate};${difference};${time};({compactTime:uG,replyTime:n$a,absoluteTime:vG})`, context);
    await verifyHubChecks(t, 'conversation-time', { view, FixedDate, now });
});

test('[hub-upgrade:conversation-controls] official agy 1.5.22 localizes conversation and overview controls without changing IDs', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const title = vm.runInNewContext(`${fragment(candidate, 'function _agZhAccumulatedSectionTitle(', 'function UCd(')};_agZhAccumulatedSectionTitle`);
    await verifyHubChecks(t, 'conversation-controls', { candidate, title, pinIcon: 'l5', pinVar: 'C', pinSessionVar: 'K' });
});

test('[hub-upgrade:tool-cards] official agy 1.5.22 renders tool summaries, elapsed time, approval and failure', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const duration = fragment(candidate, 'xG=a=>{a=Math.max(1,Math.floor(a/1E3))', ';const q$a=');
    const workLabel = fragment(candidate, 'function hrc(', 'function irc(');
    const files = fragment(candidate, 'function Zrc(', 'function $rc(');
    const summaryLabel = fragment(candidate, 'function m9c(', 'function n9c(');
    const runText = fragment(candidate, 'runCommand:function(a){var b=eg(a);if(b.step.case!=="runCommand")', ',mcpTool:function');
    const mcpText = fragment(candidate, 'mcpTool:function(a){var b=eg(a);if(b.step.case!=="mcpTool")', '},') + '}';
    const stateLabel = fragment(candidate, 'var Cnd=', ';var Dnd=');
    const approvalCard = fragment(candidate, 'var Hld=({sourceTrajectoryStepInfo:', ';var e5=');
    const backgroundLabel = fragment(candidate, 'function Pxd({taskTitles:', ';function Qxd(');
    const operations = [];
    const status = { CANCELED: 1, INTERRUPTED: 2, ERROR: 3 };
    const view = vm.runInNewContext([
        `const ${duration};`, workLabel, files, summaryLabel, stateLabel, approvalCard, backgroundLabel,
        `({workLabel:hrc,summary:m9c,state:Cnd,approvalCard:Hld,duration:xG,background:Pxd,${runText},${mcpText}})`,
    ].join('\n'), {
        F: { createElement, Fragment: 'fragment', useCallback: callback => callback },
        zK: 'button', E3c: 'error', M: { CortexStepStatus: status }, tc: (schema, data) => data,
        YP: () => false, Pg: block => block.step.case, l9c: () => '处理中',
        eg: value => value, jY: () => false, iY: value => value.category,
        Urc: value => value.step.case === 'viewFile', COb: value => [value.step.value.absolutePathUri],
        Yrc: uri => uri, Rg: uri => uri, DOb: () => false, V3: () => '', XP: () => false,
    });
    const toolBindings = { fileCard: 'YM', commandStatus: 'I', permissionNames: 'gPc' };
    await verifyHubChecks(t, 'tool-cards', { view, status, operations, candidate, toolBindings });
});

test('[hub-upgrade:model-quota] official agy 1.5.22 renders recognized quota groups and refresh durations', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const localized = compileSample();
    const quotaView = fragment(localized, 'const _agZhQuotaGroups=', ';var agc=');
    const render = vm.runInNewContext(`${quotaView};$fc`, {
        F: { createElement, useId: () => 'tooltip' }, zV: 'section', xV: 'card', Zfc: 'bucket',
        lA: 'icon', xK: 'tooltip',
        vwa: bucket => ({ remainingFraction: bucket.remaining, refreshText: bucket.description, disabled: false }),
    });
    await verifyHubChecks(t, 'model-quota', { render });
});

test('[hub-upgrade:composer-menus] official agy 1.5.22 localizes built-in composer menu descriptions and preserves invocation data', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const localized = compileSample();
    const commands = fragment(localized, 'const EDb=', 'function HDb(');
    const commandMenu = vm.runInNewContext(`${commands};({options:GDb,search:iO})`, {
        H: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        M: { McpPromptSpecSchema: 'prompt', WorkflowSpecSchema: 'workflow' },
        Ki: 'command', qc: (item, kind) => item.kind === kind, tc: (schema, data) => data,
        G6a: items => items, CDb: query => query,
        yDb: (option, query, flag, fields) => {
            const index = fields.getItemDescription(option)?.indexOf(query) ?? -1;
            return { score: index < 0 ? 0 : 1, descriptionMatch: index < 0 ? undefined : [{ start: index }] };
        },
        gO: function Option(data, options, description, label) {
            return { data, description, label, getRenderInfo: () => ({ description: { text: description } }) };
        },
    });
    const categories = fragment(localized, 'const _agZhMentionTriggers=', 'function ');
    const MentionCategory = vm.runInNewContext(`${categories};T4`, { RCb: class {} });
    const mentionBindings = { triggers: 'Dsd', descriptions: 'Esd', categories: 'O' };
    await verifyHubChecks(t, 'composer-menus', { commandMenu, MentionCategory, candidate: localized, mentionBindings });
});

test('[hub-upgrade:keyboard-profiles] actual shortcut panel preserves both platform bindings and scheme actions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const raw = fs.readFileSync(samplePath, 'utf8');
    const localized = compileSample();
    const scope = {
        F: { createElement, useId: () => 'keyboard', useState: v => [v, () => {}],
            useEffect() {}, useCallback: f => f },
        wV: 'settingsPage', zV: 'settingsGroup', zhc: 'schemeGroup', Fhc: 'scheme', lA: 'icon',
        xV: 'settingsCard', zK: 'button', bH: () => () => {},
    };
    const render = (source, isMac, actions) => vm.runInNewContext(fragment(source, 'const Hhc=[{value:', 'function Jhc(') + ';Ihc', {
        ...scope,
        vp: () => ({
            async setKeybindingScheme({ scheme }) { actions.push(scheme); },
            async openKeyboardShortcuts() { actions.push('open'); },
        }),
    })({ isMac });
    await verifyHubChecks(t, 'keyboard-profiles', { render, raw, candidate: localized });
});

test('[hub-upgrade:quick-search] actual fast picker retains stable IDs, bilingual category scoring and user content', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const selected = [];
    const filters = feature => ({ codeSearchFeature: {}, codeSearchPalette: { enabled: true } })[feature];
    const context = {
        F: { createElement, useMemo: fn => fn(), useRef: current => ({ current }),
            useCallback: fn => fn, useContext() {}, useEffect() {} },
        A: 'command chord', B: 'file chord', C: 'project chord', D: 'conversation chord', E: 'code chord', f: true,
        q: option => selected.push(option.title), L_: () => ({
            state: { currentInput: '' }, events: { select: (_, id) => selected.push(id) },
        }),
        Dk: () => ({ get: filters }), bHc: {}, HU: 'prefixSelect', IU: 'prefixTrigger', JU: 'prefixOptions',
        KU: 'prefixOption', zK: 'button', lA: 'icon', Dac: 'pickerInputWrapper', fbc: 'pickerInput',
        vH: 'searchIcon', Gac: 'item', ZK: 'match', gHc: 'action', Ij: (...classes) => classes.join(' '),
        SQc: (_, groups) => ({ groups }), M_: 'palette', CQc: 'warning',
        tQc: ranges => ranges, uQc: snippet => ({ snippet }), vQc: hit => hit.cascadeId,
        sQc: 'conversationIcon', AQc: 'subtitle', rQc: 'rightMenu',
    };
    const categories = fragment(candidate, 'var O=(0,F.useMemo)(()=>[{id:"default_group"',
        'P=(0,F.useCallback)(R=>{var S=Object.values(YZ)').trimEnd().slice(0, -1);
    const view = vm.runInNewContext([
        fragment(candidate, 'var YZ={Commands:', 'function JAc('),
        fragment(candidate, 'function nHc(', 'const O_='),
        fragment(candidate, 'var hHc=({item:', 'const iHc='),
        fragment(candidate, 'const lHc=({placeholder:', 'var mHc='),
        fragment(candidate, 'function zQc(', 'function BQc('),
        fragment(candidate, 'function KQc(', 'function SQc('),
        fragment(candidate, 'const $Qc=({query:', 'var bRc='),
        categories,
        ';({metadata:YZ,groups:O,item:hHc,prefix:lHc,defaultResults:KQc,unifiedResults:RQc,searchHit:zQc,palette:$Qc})',
    ].join('\n'), context);
    await verifyHubChecks(t, 'quick-search', { view, selected });
});

test('[hub-upgrade:plugin-permissions] actual permission UI preserves raw grants and the revoke callback', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const fixture = {
        F: { createElement, useState: value => [value, () => {}] }, zK: 'button', lA: 'icon',
        CK: 'confirmDialog', e: value => value, jkc: action => action,
    };
    const view = vm.runInNewContext(fragment(candidate, 'function kkc(', 'function skc(') +
        ';({ row:nkc,group:okc,page:rkc })', fixture);
    await verifyHubChecks(t, 'plugin-permissions', { view, candidate });
});

test('[hub-upgrade:plugin-marketplace] actual personalization marketplace localizes shelves, ranking and verified catalog descriptions', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.22 HTTP frontend required');
    const candidate = compileSample();
    const fixture = marketplaceFixture();
    const { more, unknown, developer, entries, categories, selections, log } = fixture;
    const scope = {
        F: { createElement, Fragment: 'fragment', useState: value => [value, () => {}], useEffect() {},
            useRef: current => ({ current }), useCallback: fn => fn, useId: () => 'card-id' },
        lN: () => fixture.controls, BM: () => ({ product: { isGoogleInternal: false } }), y5: () => fixture.query, Qrd: () => ({
            shelves: [more, unknown, developer], featuredCards: [], catalogEntries: entries,
            categories, searchBundles: [], rankedMarketplace: true, selectCategory: value => selections.push(value),
        }),
        D4: () => ({ installedPlugins: [], processingIds: new Set() }), I4: () => ({}), OBd: () => false,
        $dd: () => ({ isRemoteThreeP: false, beginRemoteInstallAuth: () => undefined }),
        wX: () => ({ remotePluginInfos: [], isFetching: false, plugins: [] }),
        aX: () => undefined, vX: () => undefined, NW: () => false, MW: entry => entry.id,
        o_: entry => ({ to: '/customizations/plugins/$pluginId', params: { pluginId: entry.id },
            search: { marketplace: entry.marketplace } }),
        E4: () => ({ installedSkills: [] }), Dk: () => new Map(), Zj: () => false, qX: () => ({ states: {} }),
        fm: value => value, $W: entry => entry.id,
        $rd: () => ({ unmatched: [], disconnect: () => {} }), Oed: () => undefined, Ped: () => undefined,
        tBd: () => new Set(), lAd: () => ({ unmatched: [] }),
        F4: () => ({ logShowMore: (...args) => log.push(args), logCategoryFilter: (...args) => log.push(args) }),
        UT: () => () => {}, p4c: () => false, IX: () => false, EX: () => false, HX: () => false,
        w4: 'error', C4: 'setup', O5: 'showMore', ddd: 'install', m3: 'logo', wo: 'link',
        A4: 'highlight', fdd: 'new', jdd: 'userCount', z4: 'badge', y4: 'section',
        Dfd: 'featured', NBd: 'empty', hAd: 'unmatched', RBd: 'skeleton', gAd: 'banner', zBd: 'shelf', Qed: 'modal', cgd: 'footer',
        CP: 'menu', DP: 'menuTrigger',
        zK: 'button', lA: 'icon', EP: 'menuContent', FP: 'menuAction', o4c: values => values, IP: 'group', JP: 'menuLabel', GP: 'menuOption', KP: 'menuRadio', LP: 'menuRadioGroup',
        Jdd: () => [], Kdd: () => false, VW: () => false, RW: () => false, UW: () => false, Xfd: () => false,
        Ij: (...classes) => classes.join(' '),
    };
    const view = vm.runInNewContext([
        fragment(candidate, 'const _agZhHubCatalogDescriptions=', ';const '),
        fragment(candidate, 'const _agZhHubMarketShelves=', 'function RBd('),
        fragment(candidate, 'function WBd(', ';const '),
        fragment(candidate, 'function Zvb(', 'function $vb('),
        fragment(candidate, 'function L4({name:a,sources:', ';function '),
        ';({ market:QBd, actions:L4, card:B4, filter:WBd, description:_agZhHubCatalogDescription, policy:Zvb })',
    ].join('\n'), scope);
    fixture.view = view;
    await verifyHubChecks(t, 'plugin-marketplace', fixture, 'agy_hub_web_1522');
});
