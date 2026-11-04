'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadRuleSet } = require('../rules_loader');

const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
function rule(startsWith) {
    const matches = rules.filter(([source]) => source.startsWith(startsWith));
    assert.equal(matches.length, 1, `expected one rule starting with ${startsWith}`);
    return matches[0];
}

const targets = [
    rule('l?.createdAtMs&&l?.lastModifiedAtMs?`Worked for'),
    rule('headerText:`Worked for'),
    rule('B.createElement(CB,{variant:"ghost",size:"icon",onClick:J,'),
    rule('B.createElement(AB,{id:f,place:"top-end"}'),
    rule('B.createElement(CB,{variant:"ghost",\nsize:"icon",onClick:()=>{L("positive")}'),
    rule('B.createElement(CB,{variant:"ghost",size:"icon",onClick:()=>{L("negative")}'),
    rule('B.createElement(AB,{id:g,place:"top-end"}'),
    rule('QGa=a=>'),
    rule('function H_(a,b){'),
];

const elapsedSource = targets[8][1].slice(0, targets[8][1].indexOf('function _agZhHubActivityPrefix('));
const elapsedFormatter = vm.runInNewContext(elapsedSource + ';_agZhHubWorked');

function applyTargetRules(source) {
    for (const [before, after] of targets) {
        const count = source.split(before).length - 1;
        assert.equal(count, 1, `target must occur once in original sample: ${before.slice(0, 70)}`);
        source = source.replace(before, after);
    }
    return source;
}

function evaluate(source, values) {
    return vm.runInNewContext(source, {
        AB: 'Tooltip', CB: 'Button', g: 'positive-tip', d: 'negative-tip', f: 'copy-tip',
        B: { Fragment: 'Fragment', createElement: (type, props, ...children) => ({ type, props, children }) },
        _agZhHubWorked: elapsedFormatter,
        ...values,
    });
}

function extractXw(source) {
    const start = source.indexOf('xw=a=>');
    const end = source.indexOf(';const UGa=', start);
    assert.ok(start >= 0 && end > start);
    return vm.runInNewContext(`(${source.slice(start, end)})`);
}

test('reply actions render localized labels and preserve click and pressed state', () => {
    const copyAria = targets[2];
    const copyTooltip = targets[3];
    const click = () => {};
    for (const [copied, label] of [[false, '复制'], [true, '已复制']]) {
        const button = evaluate(`${copyAria[1]},className:"copy"})`, { J: click, F: copied });
        assert.equal(button.props['aria-label'], label);
        assert.equal(button.props.onClick, click);
        assert.equal(evaluate(copyTooltip[1], { F: copied }).children[0], label);
    }

    const callback = [];
    for (const [index, state, label, action] of [[4, 'positive', '好评', 'positive'], [5, 'negative', '差评', 'negative']]) {
        const button = evaluate(`${targets[index][1]},className:"vote"})`, {
            L: value => callback.push(value), x: state,
        });
        assert.equal(button.props['aria-label'], label);
        assert.equal(button.props['aria-pressed'], true);
        button.props.onClick();
        assert.equal(callback.at(-1), action);
    }
    const tooltips = evaluate(`B.createElement(B.Fragment,null,${targets[6][1]})`, {});
    assert.deepEqual(tooltips.children.map(tooltip => tooltip.children[0]), ['好评', '差评']);
});

test('elapsed labels preserve the entire official sentence for an unknown formatter output', () => {
    for (const raw of ['1h unknown 2m', 'NaNh', '1.5h', '2w', '1h ']) {
        const values = { xw: () => raw, l: { createdAtMs: 1, lastModifiedAtMs: 2 }, d: 1 };
        assert.equal(evaluate(targets[0][1], values), 'Worked for ' + raw);
        assert.equal(evaluate('({' + targets[1][1] + '}).headerText', values), 'Worked for ' + raw);
    }
});

test('real sample renders elapsed and relative times with only the targeted rules', t => {
    const sample = process.env.ANTIGRAVITY_HUB_SAMPLE;
    if (!sample) return t.skip('set ANTIGRAVITY_HUB_SAMPLE to the explicit original HTTP frontend');
    const original = fs.readFileSync(sample, 'utf8');
    assert.equal(crypto.createHash('sha256').update(original).digest('hex'), 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913');
    const candidate = applyTargetRules(original);
    new vm.Script(candidate);

    const xw = extractXw(candidate);
    const durationTemplates = targets.slice(0, 2).map(([_, after]) => after.match(/_agZhHubWorked\(xw\([^)]*\)\)/)[0]);
    for (const template of durationTemplates) {
        const render = duration => vm.runInNewContext(template.replace(/xw\([^)]*\)/, `xw(${duration})`), {
            xw, _agZhHubWorked: elapsedFormatter, l: { lastModifiedAtMs: duration, createdAtMs: 0 }, d: duration,
        });
        assert.equal(render(2160000), '已工作 36 分钟');
        assert.equal(render(90061000), '已工作 1 天 1 小时 1 分钟');
        assert.equal(render(30000), '已工作 30 秒');
    }
    const originalXw = extractXw(original);
    for (const duration of [0, 2160000, 90061000]) assert.equal(xw(duration), originalXw(duration), 'shared xw output remains unchanged');

    const vwStart = candidate.indexOf('var vw=a=>');
    const qgaStart = candidate.indexOf('QGa=a=>', vwStart);
    const qgaEnd = candidate.indexOf(';const RGa=', qgaStart);
    assert.ok(vwStart >= 0 && qgaStart > vwStart && qgaEnd > qgaStart);
    const vw = vm.runInNewContext(`(${candidate.slice(vwStart + 4, candidate.indexOf(',QGa=', vwStart))})`, { EFa: value => value });
    const qga = vm.runInNewContext(`(${candidate.slice(qgaStart, qgaEnd).replace(/^QGa=/, '')})`, { vw });
    for (const [input, expected] of [
        ['less than 10 seconds', '刚刚'], ['1 minute', '1分钟前'], ['2 minutes', '2分钟前'],
        ['1 hour', '1小时前'], ['2 hours', '2小时前'], ['1 day', '1天前'], ['2 days', '2天前'],
        ['1 week', '1周前'], ['2 weeks', '2周前'], ['1 month', '1个月前'], ['2 months', '2个月前'],
        ['1 year', '1年前'], ['2 years', '2年前'], ['about 1 hour', '约1小时前'],
        ['half a minute', '半分钟前'], ['almost 2 years', '接近2年前'], ['spam', 'spam ago'],
    ]) assert.equal(qga(input), expected, input);
});
