'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {
    CONVERSATION_TITLE_PROMPT_PLAIN,
    CONVERSATION_TITLE_PROMPT_ATTACHMENTS,
    padTarget,
    inspectBinaryTitlePrompt,
    patchBinaryTitlePrompt,
    revertBinaryTitlePrompt
} = require('../title_prompt_patch');

test('padTarget produces exact same byte length as original', () => {
    const orig = CONVERSATION_TITLE_PROMPT_ATTACHMENTS;
    const targ = "Localized short prompt";
    const padded = padTarget(orig, targ);
    assert.equal(padded.length, Buffer.from(orig, 'utf8').length);
    assert.ok(padded.toString('utf8').startsWith(targ));
    assert.equal(padded[padded.length - 1], 0x20);
});

test('inspect, patch and revert binary title prompt works end-to-end', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-test-title-prompt-'));
    const fakeBinary = path.join(tmpDir, 'agy_fake');
    try {
        const dummyPrefix = Buffer.from('BINARY_HEADER_DATA_123456');
        const promptBuf = Buffer.from(CONVERSATION_TITLE_PROMPT_ATTACHMENTS, 'utf8');
        const dummySuffix = Buffer.from('BINARY_FOOTER_DATA_789012');
        const binaryContent = Buffer.concat([dummyPrefix, promptBuf, dummySuffix]);
        fs.writeFileSync(fakeBinary, binaryContent);

        // 1. 检查初始状态
        const initial = inspectBinaryTitlePrompt(fakeBinary);
        assert.equal(initial.ok, true);
        assert.equal(initial.isPatched, false);

        // 2. 打补丁
        const patchRes = patchBinaryTitlePrompt(fakeBinary);
        assert.equal(patchRes.ok, true);
        assert.equal(patchRes.patched, true);

        // 验证文件总字节大小完全不变
        assert.equal(fs.statSync(fakeBinary).size, binaryContent.length);

        // 3. 再次检查，已处于 patched 状态
        const afterPatch = inspectBinaryTitlePrompt(fakeBinary);
        assert.equal(afterPatch.ok, true);
        assert.equal(afterPatch.isPatched, true);

        // 4. 幂等性测试
        const idempotency = patchBinaryTitlePrompt(fakeBinary);
        assert.equal(idempotency.ok, true);
        assert.equal(idempotency.alreadyPatched, true);

        // 5. 回滚还原
        const revertRes = revertBinaryTitlePrompt(fakeBinary);
        assert.equal(revertRes.ok, true);
        assert.equal(revertRes.reverted, true);

        // 验证回滚后内容与最初原始字节 100% 相同
        assert.deepEqual(fs.readFileSync(fakeBinary), binaryContent);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
