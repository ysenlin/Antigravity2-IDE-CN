'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = '1a7fbd2adc26cf69664c07a42e872e5265fca34e11f9cd5f06d4376ce522e45d';
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1516;

function fragment(content, first, next) {
    const start = content.indexOf(first);
    const end = content.indexOf(next, start + first.length);
    assert.ok(start >= 0 && end > start, first);
    return content.slice(start, end);
}

test('agy 1.5.16 has a distinct frontend identity and an indexed rule digest', () => {
    assert.equal(profile?.rulesModule, 'agy_hub_web_1516');
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.equal(FRONTEND_PROFILES.find(entry => entry.sourceSha256 ===
        'f039eca519f153aeac9a0f1d10abc7afd8ff4b8009ef78d684669a3c7955f54d')?.rulesModule, 'agy_hub_web_1515');
});

test('official agy 1.5.16 compiles and preserves model, search and shortcut behavior', t => {
    const samplePath = process.env.ANTIGRAVITY_HUB_1516_SAMPLE;
    if (!samplePath) return t.skip('explicit clean agy 1.5.16 HTTP frontend required');
    const raw = fs.readFileSync(samplePath);
    assert.throws(() => compileHubSource(raw.subarray(1), rules, sourceSha256), /source identity/);
    const candidate = compileHubSource(raw, rules, sourceSha256, rules.map(() => 1));
    assert.equal(sha(candidate), profile.cacheSha256);
    const localized = candidate.toString('utf8');
    new vm.Script(localized);

    function choices(bundle, isMac) {
        const declaration = bundle.match(/const zYb=(\[\{value:"vscode"[^]*?\}\]);\nfunction AYb/);
        assert.ok(declaration, 'real shortcut choices declaration');
        return vm.runInNewContext('(' + declaration[1] + ').map(({ description, ...choice }) => '
            + '({ ...choice, text: description(isMac) }))', { isMac });
    }
    for (const isMac of [true, false]) {
        const before = choices(raw.toString('utf8'), isMac);
        const after = choices(localized, isMac);
        const bindings = options => Array.from(options, option => [option.value, option.recommended]);
        assert.deepEqual(bindings(after), bindings(before));
        const shortcut = isMac ? '⌘⇧O' : 'Ctrl+Shift+O';
        assert.ok(before[1].text.includes(shortcut));
        assert.ok(after[1].text.includes(shortcut));
        assert.match(after[0].text, /沿用 VS Code 标准快捷键/);
        assert.match(after[1].text, /使用 Antigravity 独立版组合键/);
        assert.doesNotMatch(after[1].text, /, Settings/);
    }
    assert.match(localized, /"aria-label":"环境范围","data-testid":"credentials-scope-filter"/);
    assert.match(localized, /onSubmit:\(\)=>\{E\(\)\},title:"删除网络密钥"/);
    assert.match(localized, /null,B\?\.label\),"吗？仅写入的密钥在删除后无法恢复。"/);

    const models = vm.runInNewContext([
        fragment(localized, 'const YVb=[', ',UV=a=>') + ';',
        fragment(localized, 'const mWb=/', 'function cW('),
        fragment(localized, 'function _agZhModelEffort(', 'function nWb('),
        fragment(localized, 'function _agZhHubUsageLabel(', 'const hbd='),
        '({ name: _agZhModelName, badge: I5 })',
    ].join('\n'), {
        G: { Model: { OPENAI_GPT_OSS_120B_MEDIUM: 342, PLACEHOLDER_M670: 1670 } },
        F: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
        fN: () => 'fixture-tooltip', Ty: 'icon', BK: 'tooltip',
    });
    const allowedModel = { modelId: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' };
    assert.equal(models.name(allowedModel), 'Gemini 4 Neon（高）');
    assert.equal(models.name({ ...allowedModel, isCustom: true }), allowedModel.label);
    const unavailableModel = { value: 1670, disabled: true, modelId: 'gemini-4-carbon-disabled', label: 'Gemini 4 Carbon',
        tagTitle: 'Unavailable', tagDescription: 'Gemini 4 Carbon is currently available to Ultra plan subscribers.' };
    assert.match(JSON.stringify(models.badge({ option: unavailableModel })), /不可用/);
    assert.match(JSON.stringify(models.badge({ option: { ...unavailableModel, isCustom: true } })), /Unavailable/);

    const search = vm.runInNewContext([
        fragment(localized, 'var u0={Commands:', 'function usc('),
        fragment(localized, 'var z0={score:', 'const A0='),
        '({ title: _agZhFastPickTitle(u0.Commands), filter: _agZhFastPickCategoryScorer.filter,'
            + ' alias: _agZhFastPickText, category: _agZhFastPickCategory })',
    ].join('\n'));
    assert.equal(search.title, '命令');
    const commandCategory = { label: 'Commands', [search.alias]: '命令', [search.category]: true };
    assert.ok(search.filter('命令', commandCategory));
    assert.ok(search.filter('Commands', commandCategory));
    assert.equal(search.filter('命令', { label: 'Commands' }), false);

    const settingsLabel = vm.runInNewContext([
        fragment(localized, 'var NPb=[', 'function OPb('),
        fragment(localized, 'const PPb=', 'var bV='),
        'aV',
    ].join('\n'));
    assert.equal(settingsLabel('Side Panel Preview'), '侧边面板预览');
    assert.equal(settingsLabel('External settings name'), 'External settings name');
});
