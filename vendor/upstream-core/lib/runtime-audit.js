// Serialized into both renderer and main-process injections; keep self-contained.
function createMissingTranslationAudit(limit = 1000) {
    const items = new Map();
    let enabled = false;
    let includeBlocked = false;
    let truncated = false;
    return {
        setEnabled(value, options = {}) {
            enabled = value === true;
            includeBlocked = options.includeBlocked === true;
            if (!enabled) this.clear();
        },
        clear() { items.clear(); truncated = false; },
        record(rawText, source = 'text', category = 'unmatched') {
            if (!enabled || (category === 'blocked' && !includeBlocked) || typeof rawText !== 'string') return;
            const text = rawText.replace(/\s+/g, ' ').trim();
            if (text.length < 3 || text.length > 4096 || !/[a-zA-Z]/.test(text)) return;
            // Never collect paths, URLs, email addresses or settings search indexes.
            if (/(?:[a-z][a-z0-9+.-]*:\/\/|\b[a-z]:\\|(?:^|\s)\/\S+|\b[\w.+-]+@[\w.-]+\.[a-z]{2,})/i.test(text)) return;
            if (/^[\w-]+(?: [\w-]+){0,2}(?:\s*;\s*[\w-]+(?: [\w-]+){0,2})+$/.test(text)) return;
            const key = category + '\0' + text;
            const existing = items.get(key);
            if (existing) {
                existing.count++;
                if (!existing.sources.includes(source)) existing.sources.push(source);
            } else if (items.size < limit) {
                items.set(key, { text, category, sources: [source], count: 1 });
            } else {
                truncated = true;
            }
        },
        dump() {
            return { version: 1, enabled, limit, truncated, items: Array.from(items.values(), item => ({ ...item, sources: [...item.sources] })) };
        },
    };
}

module.exports = { createMissingTranslationAudit };
