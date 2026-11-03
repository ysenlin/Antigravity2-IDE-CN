'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadRuleSet } = require('../rules_loader');

const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
const disclaimerRule = rules.find(([source]) => source.startsWith('function Dhc('));
const helpers = disclaimerRule[1].slice(0, disclaimerRule[1].indexOf('function Dhc('));
const statement = 'Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Antigravity instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here:';
const translated = 'Google 不控制第三方开发者工具的可用性或功能。您连接到 Antigravity 实例的第三方开发者工具中的数据可能会与 Google 共享。Google 将根据 Google 隐私政策保护此类数据，政策见：';

test('official marketplace shelf labels translate only exact display values', () => {
    const label = vm.runInNewContext(helpers + ';_agZhHubMarketLabel');
    assert.equal(label('Developer Tools'), '开发者工具');
    assert.equal(label('Business'), '业务');
    assert.equal(label('APIs, services, and tools to build, test, secure, and run your apps.'), '用于构建、测试、保护和运行应用的 API、服务和工具。');
    assert.equal(label('Payments, CRM, accounting, data, identity, customer support, marketing, and workflow automation.'), '支付、CRM、会计、数据、身份管理、客户支持、营销和工作流自动化。');
    for (const value of [null, undefined, 'Developer Tools extra', 'WordPress', 'Auth0', 'Base44', 'Browserbase', 'CodeRabbit', 'Context7', 'CrowdStrike Falcon', 'Bigin', 'Databricks', 'Intercom', 'Semrush', 'Stripe', 'Wispr Flow', 'Google Calendar', 'Third party description']) {
        assert.equal(label(value), value);
    }
    const section = rules.find(([source]) => source.startsWith('return B.createElement("section",{key:Na.id'));
    const shelf = { id: 'unchanged-id', displayName: 'Developer Tools', description: 'APIs, services, and tools to build, test, secure, and run your apps.' };
    const original = JSON.stringify(shelf);
    const result = vm.runInNewContext(helpers + ';(()=>{' + section[1] + ')})()', {
        Na: shelf, B: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
    });
    assert.equal(result.props['aria-label'], '开发者工具');
    assert.equal(result.children[0].children[0].children[0], '开发者工具');
    assert.equal(result.children[0].children[1].children[0], label(shelf.description));
    assert.equal(JSON.stringify(shelf), original, 'catalog payload remains unchanged');
    const expansion = rules.find(([source]) => source.startsWith('label:Xa?`See more in ${Na.displayName}`'));
    for (const expanded of [true, false]) {
        const text = vm.runInNewContext(helpers + ';({' + expansion[1] + '}).label', { Na: shelf, Xa: expanded });
        assert.equal(text, expanded ? '在 开发者工具 中查看更多' : '在 开发者工具 中收起');
    }
    const download = rules.find(([source]) => source.includes('ck:()=>x(A)},E?"Downloading...":"Download"'));
    const downloadLabel = download[1].match(/E\?"[^"]*":"[^"]*"/)[0];
    for (const busy of [true, false]) assert.equal(vm.runInNewContext(downloadLabel, { E: busy }), busy ? '正在下载...' : '下载');
});

test('real sample preserves third party catalog data and privacy link behavior', t => {
    const sample = process.env.ANTIGRAVITY_HUB_SAMPLE;
    if (!sample) return t.skip('explicit original HTTP frontend path required');
    const source = fs.readFileSync(sample, 'utf8');
    const start = source.indexOf('function Dhc(');
    const original = source.slice(start, source.indexOf(';function O3(', start));
    assert.ok(start >= 0 && original.includes(disclaimerRule[0]));
    const patched = original.replace(disclaimerRule[0], disclaimerRule[1]);
    const callback = () => {};
    const render = code => vm.runInNewContext(code + ';Dhc', {
        B: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
        KD: 'link', kWa: () => callback, Qi: (...args) => args.filter(Boolean).join(' '),
    });
    const before = render(original), after = render(patched);
    for (const suffix of ['', ' ', ' {privacyPolicyLink}']) {
        const input = { text: statement + suffix, className: 'test-class' };
        const oldNode = before(input), node = after(input);
        assert.equal(node.children[0], translated + (suffix === ' {privacyPolicyLink}' ? ' ' : suffix + ' '));
        assert.equal(JSON.stringify(node.children[1]), JSON.stringify(oldNode.children[1]));
        assert.equal(node.children[1].children[0].props.href, 'https://policies.google.com/privacy');
        assert.equal(node.children[1].children[0].props.onClick, callback);
        assert.equal(input.text, statement + suffix);
    }
    for (const text of ['Unknown third party statement {privacyPolicyLink}', statement + ' changed', 'https://policies.google.com/privacy']) {
        assert.equal(JSON.stringify(after({ text })), JSON.stringify(before({ text })));
    }
    for (const fragment of [
        '({id:ka.id,displayName:ka.displayName,description:ka.description,items:ka.memberIds.map',
        'name:lb,description:Na.description,logo:Na.logo',
        'description:L.description?.trim()||"No description available."',
    ]) assert.ok(source.includes(fragment), 'dynamic catalog payload is sourced directly from service: ' + fragment);
});
