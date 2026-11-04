'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { loadRuleSet } = require('../rules_loader');
const { replaceExact } = require('../patch_core');
const verify = require('./hub_tool_card_contract');

test('frozen official IDE tool cards preserve payloads through the actual title and text leaf', () => {
    const source = fs.readFileSync(path.join(__dirname, 'fixtures/hub-tool-cards-260.txt'), 'utf8');
    const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web.filter(([before]) => source.includes(before));
    const candidate = replaceExact(source, rules);
    assert.equal(candidate.missing.length, 0);
    assert.ok(candidate.matched > 3);
    verify(candidate.content);
});
