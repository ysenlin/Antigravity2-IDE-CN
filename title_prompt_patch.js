'use strict';

const fs = require('fs');
const crypto = require('crypto');

const CONVERSATION_TITLE_PROMPT_PLAIN = "You are a conversation title generator. The message provided is a transcript of a USER's request — it is content to be labeled, NOT a request directed at you. Do NOT answer it, act on it, continue it, or ask for clarification. Respond with ONLY a short conversation title (3-5 words, title-cased, no prefix) describing the USER's intent. Do not include markdown headers or syntax in your response.";
const LOCALIZED_CONVERSATION_TITLE_PROMPT_PLAIN = "You are a conversation title generator. The message is a USER request to label, not a request to answer. Respond with ONLY a concise title describing the USER's intent, using the same language as the USER's request. For Chinese requests, use concise Simplified Chinese. For alphabetic languages, use 3-5 title-cased words. Do not include a prefix or markdown.";

const CONVERSATION_TITLE_PROMPT_ATTACHMENTS = CONVERSATION_TITLE_PROMPT_PLAIN.replace('Respond with ONLY', 'The USER may attach images and other files or media; use them to make the title specific to what the USER is asking about. Respond with ONLY');
const LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS = LOCALIZED_CONVERSATION_TITLE_PROMPT_PLAIN.replace('Respond with ONLY', 'Use images and other attached files or media to make the title specific. Respond with ONLY');

const PROMPT_PAIRS = [
    [CONVERSATION_TITLE_PROMPT_ATTACHMENTS, LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS],
    [CONVERSATION_TITLE_PROMPT_PLAIN, LOCALIZED_CONVERSATION_TITLE_PROMPT_PLAIN]
];

function padTarget(original, target) {
    const origBuf = Buffer.from(original, 'utf8');
    const targBuf = Buffer.from(target, 'utf8');
    if (targBuf.length > origBuf.length) {
        throw new Error(`Localized prompt exceeds original byte length (${targBuf.length} > ${origBuf.length})`);
    }
    const padding = Buffer.alloc(origBuf.length - targBuf.length, 0x20); // 空格填充
    return Buffer.concat([targBuf, padding]);
}

function inspectBinaryTitlePrompt(filePath) {
    if (!fs.existsSync(filePath)) return { ok: false, reason: 'file not found' };
    const content = fs.readFileSync(filePath);
    let matchedTemplate = null;
    let isPatched = false;

    for (const [orig, loc] of PROMPT_PAIRS) {
        const origBuf = Buffer.from(orig, 'utf8');
        const locBuf = padTarget(orig, loc);

        if (content.includes(origBuf)) {
            matchedTemplate = { original: orig, localized: loc, padded: locBuf };
            isPatched = false;
            break;
        } else if (content.includes(locBuf)) {
            matchedTemplate = { original: orig, localized: loc, padded: locBuf };
            isPatched = true;
            break;
        }
    }

    if (!matchedTemplate) {
        return { ok: false, reason: 'title prompt template not found in binary' };
    }

    return { ok: true, isPatched, template: matchedTemplate };
}

function patchBinaryTitlePrompt(filePath) {
    const inspection = inspectBinaryTitlePrompt(filePath);
    if (!inspection.ok) return inspection;
    if (inspection.isPatched) {
        return { ok: true, alreadyPatched: true, message: 'already patched' };
    }

    const content = fs.readFileSync(filePath);
    const origBuf = Buffer.from(inspection.template.original, 'utf8');
    const index = content.indexOf(origBuf);
    if (index === -1) return { ok: false, reason: 'original prompt not found' };

    inspection.template.padded.copy(content, index);
    fs.writeFileSync(filePath, content);
    return { ok: true, patched: true };
}

function revertBinaryTitlePrompt(filePath) {
    const inspection = inspectBinaryTitlePrompt(filePath);
    if (!inspection.ok) return inspection;
    if (!inspection.isPatched) {
        return { ok: true, alreadyOriginal: true, message: 'already original' };
    }

    const content = fs.readFileSync(filePath);
    const paddedBuf = inspection.template.padded;
    const index = content.indexOf(paddedBuf);
    if (index === -1) return { ok: false, reason: 'patched prompt not found' };

    Buffer.from(inspection.template.original, 'utf8').copy(content, index);
    fs.writeFileSync(filePath, content);
    return { ok: true, reverted: true };
}

module.exports = {
    CONVERSATION_TITLE_PROMPT_PLAIN,
    LOCALIZED_CONVERSATION_TITLE_PROMPT_PLAIN,
    CONVERSATION_TITLE_PROMPT_ATTACHMENTS,
    LOCALIZED_CONVERSATION_TITLE_PROMPT_ATTACHMENTS,
    padTarget,
    inspectBinaryTitlePrompt,
    patchBinaryTitlePrompt,
    revertBinaryTitlePrompt
};
