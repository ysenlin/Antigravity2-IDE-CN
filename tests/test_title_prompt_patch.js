'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const prompts = require('../title_prompt_patch');

function syntheticPE() {
    const bytes = Buffer.alloc(4096);
    bytes.write('MZ'); bytes.writeUInt32LE(64, 0x3c); bytes.write('PE\0\0', 64);
    bytes.writeUInt16LE(240, 84); bytes.writeUInt16LE(0x20b, 88);
    bytes.writeUInt32LE(4080, 232); bytes.writeUInt32LE(16, 236);
    Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS).copy(bytes, 512);
    Buffer.from(prompts.SUBAGENT_ROLE_DESCRIPTION).copy(bytes, 1100);
    Buffer.from(prompts.TOOL_SUMMARY_DESCRIPTION).copy(bytes, 1400);
    Buffer.from(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION).copy(bytes, 1650);
    bytes.fill(0x53, 4080);
    return bytes;
}

function syntheticPartialTitleOnlyPE(original = syntheticPE()) {
    const partial = Buffer.from(original);
    prompts.padTarget(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS, prompts.LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS).copy(partial, 512);
    return partial;
}

test('exact equal-length pure transform patches all 4 prompts, preserves surrounding bytes, upgrades partial patches, and rejects ambiguous templates', () => {
    for (const [orig, loc] of prompts.PROMPT_PAIRS) {
        const padded = prompts.padTarget(orig, loc);
        assert.equal(padded.length, Buffer.byteLength(orig, 'utf8'));
    }
    const original = syntheticPE(), candidate = prompts.createTitlePromptCandidate(original);
    assert.equal(candidate.length, original.length);
    assert.deepEqual(prompts.restoreTitlePromptOriginal(candidate), original);
    assert.deepEqual(candidate.subarray(0, 512), original.subarray(0, 512));
    assert.deepEqual(candidate.subarray(512 + Buffer.byteLength(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS), 1100),
        original.subarray(512 + Buffer.byteLength(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS), 1100));
    assert.deepEqual(candidate.subarray(1100 + Buffer.byteLength(prompts.SUBAGENT_ROLE_DESCRIPTION), 1400),
        original.subarray(1100 + Buffer.byteLength(prompts.SUBAGENT_ROLE_DESCRIPTION), 1400));
    assert.deepEqual(candidate.subarray(1400 + Buffer.byteLength(prompts.TOOL_SUMMARY_DESCRIPTION), 1650),
        original.subarray(1400 + Buffer.byteLength(prompts.TOOL_SUMMARY_DESCRIPTION), 1650));
    assert.deepEqual(candidate.subarray(1650 + Buffer.byteLength(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION)),
        original.subarray(1650 + Buffer.byteLength(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_SUBAGENT_ROLE_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_TOOL_SUMMARY_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.COMMAND_TOOL_SUMMARY_FIELD + prompts.LOCALIZED_COMMAND_TOOL_SUMMARY_DESCRIPTION)));

    const candidateInspection = prompts.inspectTitlePromptBytes(candidate);
    assert.equal(candidateInspection.ok, true);
    assert.equal(candidateInspection.isPatched, true);
    assert.equal(candidateInspection.isFullyPatched, true);
    assert.equal(candidateInspection.isPartiallyPatched, false);

    // Partial binary with only prompt 1 patched
    const partial = syntheticPartialTitleOnlyPE(original);
    const partialInspection = prompts.inspectTitlePromptBytes(partial);
    assert.equal(partialInspection.ok, true);
    assert.equal(partialInspection.isPatched, true);
    assert.equal(partialInspection.isFullyPatched, false);
    assert.equal(partialInspection.isPartiallyPatched, true);
    assert.deepEqual(prompts.createTitlePromptCandidate(partial), candidate);
    assert.deepEqual(prompts.restoreTitlePromptOriginal(partial), original);

    // Ambiguous / unknown sibling templates rejected
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, original])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, candidate])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from('You are a conversation title generator. Unknown template.')])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from("A 2-5 word description of the subagent's role. Unknown role variant.")])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS + '\0json:"Role" jsonschema:"required" jsonschema_description:"Unknown Role."')).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from('Brief 2-5 word noun phrase describing the specific task. Unknown summary.')])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from(prompts.COMMAND_TOOL_SUMMARY_FIELD + 'Unknown command summary.')])).ok, false);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.from('unknown')).ok, false);
    assert.throws(() => prompts.createTitlePromptCandidate(candidate), /already modified/);
    assert.throws(() => prompts.padTarget('a', 'longer'), /exceeds/);
});

test('agy 1.5.9 keeps abbreviations and restores the full attachment title template', () => {
    const previous = syntheticPE();
    const original = Buffer.from(previous);
    const template = prompts.CONVERSATION_TITLE_PROMPT_ATTACHMENTS.replace('Do not include markdown',
        "Keep abbreviations and acronyms from the USER's request as-is rather than guessing what they stand for. Do not include markdown");
    original.fill(0, 512, 1100);
    original.write(template, 384, 'utf8');
    assert.equal(prompts.inspectTitlePromptBytes(original).originalCount, 4);
    const candidate = prompts.createTitlePromptCandidate(original);
    assert.equal(candidate.length, original.length);
    assert.ok(candidate.includes(Buffer.from("Preserve the USER's abbreviations and acronyms verbatim without guessing their meaning.")));
    assert.equal(prompts.inspectTitlePromptBytes(candidate).isFullyPatched, true);
    assert.deepEqual(prompts.restoreTitlePromptOriginal(candidate), original);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([original, Buffer.from(template)])).ok, false);
});

test('agy 1.6.5 patches the new conversation title prompt, sibling subagent role, and standalone command toolSummary with exact round-trip', () => {
    const bytes = Buffer.alloc(6144);
    bytes.write('MZ');
    Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_165).copy(bytes, 128);
    Buffer.from('json:"Role" jsonschema:"required" jsonschema_description:"' + prompts.SUBAGENT_ROLE_DESCRIPTION).copy(bytes, 2500);
    Buffer.from('json:"Role" jsonschema:"required" jsonschema_description:"' + prompts.SUBAGENT_SIBLING_ROLE_DESCRIPTION).copy(bytes, 3000);
    Buffer.from(prompts.TOOL_SUMMARY_DESCRIPTION).copy(bytes, 3400);
    Buffer.from(prompts.COMMAND_TOOL_SUMMARY_DESCRIPTION).copy(bytes, 3800);

    const before = prompts.inspectTitlePromptBytes(bytes);
    assert.equal(before.ok, true);
    assert.equal(before.originalCount, 5);
    assert.equal(before.localizedCount, 0);

    const candidate = prompts.createTitlePromptCandidate(bytes);
    assert.equal(candidate.length, bytes.length);
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_CONVERSATION_TITLE_PROMPT_165)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_SUBAGENT_SIBLING_ROLE_DESCRIPTION)));
    assert.ok(candidate.includes(Buffer.from(prompts.LOCALIZED_COMMAND_TOOL_SUMMARY_DESCRIPTION)));
    const after = prompts.inspectTitlePromptBytes(candidate);
    assert.equal(after.ok, true);
    assert.equal(after.isFullyPatched, true);
    assert.deepEqual(prompts.restoreTitlePromptOriginal(candidate), bytes);
    assert.equal(prompts.inspectTitlePromptBytes(Buffer.concat([bytes, Buffer.from(prompts.CONVERSATION_TITLE_PROMPT_165)])).ok, false);
});
