'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const moduleName = 'agy_hub_web_1515';
const sourceSha256 = 'f039eca519f153aeac9a0f1d10abc7afd8ff4b8009ef78d684669a3c7955f54d';
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules[moduleName];

function fragment(content, first, next) {
    const start = content.indexOf(first);
    const end = content.indexOf(next, start + first.length);
    assert.ok(start >= 0 && end > start, first);
    return content.slice(start, end);
}

test('agy 1.5.15 is selected by its source identity and exact rule digest', () => {
    assert.equal(profile?.rulesModule, moduleName);
    assert.equal(profile.rulesSha256, sha(JSON.stringify(rules)));
    assert.notEqual(profile.cacheSha256, sourceSha256);
    assert.equal(FRONTEND_PROFILES.find(entry => entry.sourceSha256 ===
        '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61')?.rulesModule, 'agy_hub_web_1514');
});

test('official agy 1.5.15 consumes every exact rule and localizes its actual display branches', t => {
    const sample = process.env.ANTIGRAVITY_HUB_1515_SAMPLE;
    if (!sample) return t.skip('explicit clean agy 1.5.15 HTTP frontend required');
    const source = fs.readFileSync(sample);
    assert.throws(() => compileHubSource(source.subarray(1), rules, sourceSha256), /source identity/);
    const candidate = compileHubSource(source, rules, sourceSha256, rules.map(() => 1));
    assert.equal(sha(candidate), profile.cacheSha256);
    const localized = candidate.toString('utf8');
    new vm.Script(localized, { filename: 'official-agy-1.5.15-candidate.js' });

    const scope = {
        E: {
            Fragment: 'fragment',
            createElement: (tag, props, ...children) => ({ tag, props, children }),
            useState: value => [value, () => {}],
            useEffect() {},
        },
        lJ: 'button',
        sx: 'icon',
    };
    const originalRow = vm.runInNewContext(fragment(source.toString('utf8'), 'function ZZb(', 'function $Zb(') + ';ZZb', scope);
    const localizedRow = vm.runInNewContext(fragment(localized, 'function ZZb(', 'function $Zb(') + ';ZZb', scope);
    const grant = Object.freeze({ scope: 2, projectName: 'Project / English', grant: 'plugin:write:project-123',
        description: 'User-supplied grant description', anyResource: true });
    const revoked = [];
    const onRevoke = async value => { revoked.push(value); };
    const original = originalRow({ grant, onRevoke });
    const translated = localizedRow({ grant, onRevoke });
    assert.equal(original.children[0].children[0].children[0], 'Any resource');
    assert.equal(translated.children[0].children[0].children[0], '任意资源');
    assert.equal(translated.children[0].children[1].children[0], '在 Project / English 中允许');
    assert.equal(translated.props.title, original.props.title);
    const originalButton = original.children[1];
    const localizedButton = translated.children[1];
    assert.equal(localizedButton.props['aria-label'], '撤销：User-supplied grant description');
    localizedButton.props.onClick();
    originalButton.props.onClick();
    assert.equal(revoked.length, 2);
    assert.ok(revoked.every(value => value === grant));
    const thirdParty = localizedRow({ grant: { ...grant, resourceName: 'Custom resource name' }, onRevoke });
    assert.equal(thirdParty.children[0].children[0].children[0], 'Custom resource name');

    const runtime = vm.runInNewContext([
        fragment(localized, 'function _agZhModelEffort(', 'function tVb('),
        'const ' + fragment(localized, 'eVb={low:', 'const TV='),
        fragment(localized, 'const sVb=/', 'function aW('),
        '({ name: _agZhModelName, tag: _agZhModelTag })',
    ].join('\n'), { G: { Model: { OPENAI_GPT_OSS_120B_MEDIUM: 342, PLACEHOLDER_M670: 1670 } }, YV: () => false });
    const model = { modelId: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)',
        tagDescription: 'For most deep reasoning and complex problems' };
    assert.equal(runtime.name(model), 'Gemini 4 Neon（高）');
    assert.equal(runtime.tag(model), '适合需要深入推理和解决复杂问题的多数任务。');
    assert.equal(runtime.name({ ...model, isCustom: true }), model.label);
    assert.equal(runtime.tag({ ...model, isCustom: true }), model.tagDescription);

    const renderSection = vm.runInNewContext([
        fragment(localized, 'var aPb=[', 'function bPb('),
        fragment(localized, 'const cPb=', 'var $U='),
        fragment(localized, 'var bV=({title:', 'var dV='),
        'bV',
    ].join('\n'), scope);
    function findHeading(node) {
        if (node?.tag === 'h3') return node.children[0];
        return node?.children?.map(findHeading).find(value => value !== undefined);
    }
    assert.equal(findHeading(renderSection({ title: 'Browser Subagent', children: 'payload' })), '浏览器子智能体');
    assert.equal(findHeading(renderSection({ title: 'Custom title' })), 'Custom title');

    const background = vm.runInNewContext(fragment(localized, 'function Sfd(', 'function Tfd(') + ';Sfd');
    assert.equal(background({ taskTitles: [], subagents: 'uncounted' }), '后台工作');
    assert.equal(background({ taskTitles: ['Index A', 'Watch /repo', 'third task'], subagents: 2 }),
        '2 个子智能体 和 3 项后台任务：Index A, Watch /repo，另有 1 项');
    t.diagnostic(JSON.stringify({ rules: rules.length, sourceBytes: source.length, cacheBytes: candidate.length, ...profile }));
});
