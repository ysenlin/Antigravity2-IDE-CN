'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { loadRuleSet } = require('../rules_loader');

const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;

test('screenshot display mappings preserve unknown payloads and non-string children', () => {
    const target = rules.find(rule => rule[1].includes('function _agZhHubUsageLabel'))[1];
    const helper = target.slice(target.indexOf('function _agZhHubUsageLabel'), target.indexOf(';var E0='));
    const translate = vm.runInNewContext('(' + helper + ')');
    assert.equal(translate('Gemini Models'), 'Gemini 模型');
    assert.equal(translate('Claude and GPT models'), 'Claude 和 GPT 模型');
    assert.equal(translate('Weekly Limit Remaining'), '每周剩余额度');
    assert.equal(translate('Five Hour Limit Remaining'), '5 小时剩余额度');
    assert.equal(translate('Gemini 4 Argon Weekly Limit'), 'Gemini 4 Argon 每周额度');
    assert.equal(translate('You have used some of your weekly limit,it will fully refresh in 1 day,16 hours'), '您已使用部分每周额度，将在 1 天 16 小时后完全恢复。');
    assert.equal(translate('You have used some of your weekly limit, it will fully refresh in 1 day, 16 hours.'), '您已使用部分每周额度，将在 1 天 16 小时后完全恢复。');
    assert.equal(translate('You have used some of your weekly limit, it will fully refresh in 5 days, 16 hours.'), '您已使用部分每周额度，将在 5 天 16 小时后完全恢复。');
    assert.equal(translate('You can upgrade to a Google AI Ultra plan to receive higher rate limits.'), '您可以升级至 Google AI Ultra 套餐，获得更高的使用额度。');
    for (const value of [undefined, null, { type: 'span' }, 'Gemini 4 Argon', '/tmp/Low', 'Weekly Limit Remaining unknown', 'You have used some of your weekly limit,it will fully refresh in unknown']) {
        assert.equal(translate(value), value);
    }
});

test('real HTTP sample consumes every rule without overlap and parses as classic JS', t => {
    const sample = process.env.ANTIGRAVITY_HUB_SAMPLE;
    if (!sample) return t.skip('explicit original HTTP frontend path required');
    const source = fs.readFileSync(sample, 'utf8');
    assert.equal(crypto.createHash('sha256').update(source).digest('hex'), 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913');
    const matches = [];
    for (const [index, rule] of rules.entries()) {
        let offset = -1, count = 0;
        while ((offset = source.indexOf(rule[0], offset + 1)) >= 0) {
            matches.push({ start: offset, end: offset + rule[0].length, index });
            count++;
        }
        assert.ok(count, `rule ${index} must match original source`);
    }
    matches.sort((a, b) => a.start - b.start || b.end - a.end);
    let output = '', end = 0;
    for (const match of matches) {
        assert.ok(match.start >= end, `rule ${match.index} must not overlap`);
        output += source.slice(end, match.start) + rules[match.index][1];
        end = match.end;
    }
    output += source.slice(end);
    new vm.Script(output);
    assert.ok(output.includes('M4={low:"低",medium:"中",high:"高"'));
    assert.ok(!output.includes('本地检出'));
    const compound = rules.find(([source]) => source.startsWith('B.createElement("span",null,"Type"," "'));
    const render = expression => vm.runInNewContext(expression + ')', {
        B: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
    });
    const before = render(compound[0]), after = render(compound[1]);
    assert.deepEqual(after.children.filter(child => child?.tag === 'code').map(child => JSON.stringify(child)),
        before.children.filter(child => child?.tag === 'code').map(child => JSON.stringify(child)));
    assert.equal(after.children.map(child => typeof child === 'string' ? child : child.children.join('')).join(''),
        '输入 / 并选择 plan ，让智能体生成计划。');
    const deleteLabel = rules.find(([source]) => source.startsWith('kQ,{label:`Delete ${A.capitalized}`'));
    const deleteButton = rules.find(([source]) => source.startsWith('rightElement:B.createElement("button",{"data-testid":"delete-project-button"'));
    for (const entity of ['Project', 'Workspace', 'Unknown entity', '__proto__', 'constructor']) {
        const expected = '删除' + (entity === 'Project' ? '项目' : entity === 'Workspace' ? '工作区' : entity);
        const label = deleteLabel[1].match(/label:(.*),description:/s)[1];
        assert.equal(vm.runInNewContext(label, { A: { capitalized: entity } }), expected);
        for (const disabled of [false, true]) {
            const calls = [];
            const context = { A: { capitalized: entity }, p: disabled, x: value => calls.push(value),
                B: { createElement: (tag, props, ...children) => ({ tag, props, children }) } };
            const buttonBefore = vm.runInNewContext('({' + deleteButton[0] + '}).rightElement', context);
            const buttonAfter = vm.runInNewContext('({' + deleteButton[1] + '}).rightElement', context);
            assert.equal(buttonAfter.children.join(''), expected);
            assert.equal(JSON.stringify(buttonAfter.props), JSON.stringify(buttonBefore.props));
            buttonBefore.props.onClick(); buttonAfter.props.onClick();
            assert.deepEqual(calls, [true, true], 'only the displayed labels change');
        }
    }
    const prefix = rules.find(([source]) => source.includes('"data-testid":"fastpick-prefix-trigger"'))[1];
    const prefixLabel = prefix.match(/whitespace-nowrap"\},(.*?)\),B\.createElement/s)[1];
    const choices = { Conversations: { title: 'Conversations' } };
    assert.equal(vm.runInNewContext(prefixLabel, { c: choices.Conversations, fX: choices }), '会话');
    assert.equal(vm.runInNewContext(prefixLabel, { c: { title: 'Conversations' }, fX: choices }), 'Conversations');
    const option = rules.find(([source]) => source.startsWith('n.map(v=>B.createElement(VQ,{key:v.title'))[1];
    const optionLabel = option.slice(option.indexOf('v===fX.Conversations'), -2);
    assert.equal(vm.runInNewContext(optionLabel, { v: choices.Conversations, fX: choices }), '会话');
    assert.equal(vm.runInNewContext(optionLabel, { v: { title: '用户项目名' }, fX: choices }), '用户项目名');
    t.diagnostic(JSON.stringify({ rules: rules.length, consumed: matches.length, sourceBytes: Buffer.byteLength(source), candidateBytes: Buffer.byteLength(output) }));
});
