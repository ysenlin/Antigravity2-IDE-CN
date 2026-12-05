    const observer = new MutationObserver(mutations => {
        withLocalizationTraversalBatch(() => {
            for (const m of mutations) {
                if (m.type === 'childList') {
                    for (const n of m.addedNodes) translateNode(n);
                } else if (m.type === 'characterData') {
                    translateNode(m.target);
                } else if (m.type === 'attributes') {
                    if (isTranslatableAttribute(m.attributeName)
                        || m.attributeName === 'value' || m.attributeName === 'type') translateNode(m.target);
                }
            }
        });
    });

    const obsOpts = {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        // MutationObserver filters cannot express a data-tooltip* prefix.
        // Filter in the callback so future tooltip suffixes are also observed.
    };

    const startEngine = () => {
        const target = document.body || document.documentElement;
        if (target) {
            try {
                observer.observe(target, obsOpts);
                withLocalizationTraversalBatch(() => translateNode(target));
            } catch (e) {}
        }
    };

    const origAttachShadow = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function() {
        const sr = origAttachShadow.apply(this, arguments);
        try { observer.observe(sr, obsOpts); } catch(e) {}
        return sr;
    };

    // 强力多阶段触发绑定
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startEngine);
    } else {
        startEngine();
    }
    window.addEventListener('load', startEngine);
    setTimeout(startEngine, 100);
    setTimeout(startEngine, 300);
    setTimeout(startEngine, 1000);
    setTimeout(startEngine, 3000);
    setTimeout(startEngine, 6000);
