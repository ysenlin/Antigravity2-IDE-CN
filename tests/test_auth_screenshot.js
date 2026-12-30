'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { buildCandidates } = require('../patch_core');

const projectDir = path.resolve(__dirname, '..');
const sampleDir = process.env.ANTIGRAVITY_SAMPLE_DIR;

test('the native settings tab title keeps the dynamic brand and route query', t => {
    if (!sampleDir) return t.skip('set ANTIGRAVITY_SAMPLE_DIR for the native IDE sample');
    const candidates = buildCandidates({
        installDir: sampleDir,
        packageDir: projectDir,
        backupRoot: path.join(require('node:os').tmpdir(), 'ag-t17-must-not-write'),
        languagePacksPath: path.join(require('node:os').tmpdir(), 'ag-t17-no-languagepacks.json'),
        isProcessRunning: () => false,
    });
    assert.equal(candidates.ok, true, candidates.reason);
    const nativeOutput = candidates.files['extensions/agy/vscode/extension.js'].toString();
    assert.equal(nativeOutput.includes('b.title=`${m} Settings`'), false);
    assert.ok(nativeOutput.includes('b.title=`${m} 设置`;let n=new URLSearchParams(a.uri.query)'));
    new vm.Script(nativeOutput, { filename: 'agy-vscode-extension.js' });
});
