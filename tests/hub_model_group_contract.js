'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function checkModelGroups(body, original) {
    function renderer(script) {
        const begin = script.indexOf('function vtb({group:a})');
        const end = script.indexOf(';var wtb=', begin);
        assert.ok(begin >= 0 && end > begin);
        const usage = script.indexOf('function _agZhHubUsageLabel(');
        const helpers = usage === -1 ? '' : script.slice(usage, script.indexOf(';var E0=', usage));
        return vm.runInNewContext(helpers + ';' + script.slice(begin, end) + ';vtb', {
            B: { useId: () => 'tip-id', Fragment: 'fragment', createElement: (tag, props, ...children) => ({ tag, props, children }) },
            lQ: 'group', jQ: 'rows', kQ: 'detail', AB: 'tooltip', Us: 'icon', utb: 'bucket', Gma: bucket => bucket,
        });
    }
    const before = renderer(original), after = renderer(body);
    for (const [description, expected] of [
        ['Models within this group: Gemini Flash, Gemini Pro', '本组模型：Gemini Flash, Gemini Pro'],
        ['Models within this group: Claude Opus, Claude Sonnet, GPT-OSS', '本组模型：Claude Opus, Claude Sonnet, GPT-OSS'],
        ['Models within this group: A/B, 模型-X (preview)', '本组模型：A/B, 模型-X (preview)'],
        ['Models within this group: ', 'Models within this group: '],
        ['Other models: Gemini Pro', 'Other models: Gemini Pro'],
    ]) {
        for (const hasBuckets of [true, false]) {
            const bucket = Object.freeze({ bucketId: 'model/ID-1', displayName: 'Gemini Flash', remainingFraction: 0.8 });
            const group = Object.freeze({ displayName: '模型-X (preview)', description, buckets: Object.freeze(hasBuckets ? [bucket] : []) });
            const first = before({ group }), last = after({ group });
            assert.equal(last.props.title.children[0].children[0], group.displayName);
            if (hasBuckets) {
                const tip = node => node.props.title.children[1].children[1];
                assert.equal(tip(first).children[0], description);
                assert.equal(tip(last).children[0], expected);
                assert.equal(tip(last).props.id, tip(first).props.id);
                assert.equal(JSON.stringify(last.children), JSON.stringify(first.children));
            } else {
                const label = node => node.children[0].children[0].props.label.children[0];
                assert.equal(label(first), description);
                assert.equal(label(last), expected);
            }
        }
    }
    checkPlanDescription(body, original);
};

function modelPage(script, userStatus) {
    const begin = script.indexOf('var xtb=');
    const end = script.indexOf(';function ytb(', begin);
    assert.ok(begin >= 0 && end > begin, 'official Models & Usage provider');
    const usage = script.indexOf('function _agZhHubUsageLabel(');
    const helpers = usage === -1 ? '' : script.slice(usage, script.indexOf(';var E0=', usage));
    return vm.runInNewContext(helpers + ';' + script.slice(begin, end) + ';xtb({isActive:false})', {
        B: { createElement: (tag, props, ...children) => ({ tag, props, children }),
            useRef: () => ({ current: 0 }), useState: value => [value, () => {}],
            useCallback: fn => fn, useMemo: fn => fn(), useEffect: () => {} },
        VB: () => () => {}, Nl: () => ({}), wtb: () => () => {},
        sJ: () => ({ product: { nameShort: 'Antigravity IDE' } }),
        iu: 'user', rl: 'auth', Pt: 'credits',
        zl: key => key === 'user' ? userStatus : key === 'auth' ? { state: 'signedIn', context: {} } : {},
        Grb: new Map([['useAICredits', {}]]),
        gQ: 'page', lQ: 'section', jQ: 'rows', kQ: 'detail', CB: 'button', Us: 'icon', fx: 'spinner', vtb: 'group',
        ZC: (uri, key, value) => uri + '?' + key + '=' + value,
    });
}

function checkPlanDescription(body, original) {
    const message = 'You can upgrade to a Google AI Ultra plan to receive higher rate limits.';
    for (const [description, expected] of [
        [message, '您可以升级至 Google AI Ultra 套餐，获得更高的使用额度。'],
        [message + ' Enterprise terms apply.', message + ' Enterprise terms apply.'],
        ['Custom plan description / 保留', 'Custom plan description / 保留'],
        ['', ''],
    ]) for (const uri of ['https://example.invalid/upgrade', '']) {
        const userTier = Object.freeze({ description: 'Raw plan / 套餐', upgradeSubscriptionText: description,
            upgradeSubscriptionUri: uri, upgradeButtonText: 'Custom upgrade / 保留' });
        const status = Object.freeze({ userTier });
        const before = modelPage(original, status).children[0].children[0].children[0];
        const after = modelPage(body, status).children[0].children[0].children[0];
        assert.equal(before.props.description, description);
        assert.equal(after.props.description, expected);
        assert.equal(after.props.label.children[0], '您的套餐：');
        assert.equal(after.props.label.children[1], userTier.description);
        assert.equal(JSON.stringify(after.props.rightElement), JSON.stringify(before.props.rightElement));
        assert.equal(userTier.upgradeSubscriptionText, description);
    }
    assert.equal(modelPage(body, undefined).children[0], modelPage(original, undefined).children[0]);
}
