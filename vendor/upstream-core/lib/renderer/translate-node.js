    // Grouped rule contract: null means no rule matched. A matching rule may return value unchanged.
    function translateDynamicText(valNorm, originalVal) {
        const announcementResult = translateAnnouncementRules(valNorm);
        if (announcementResult !== null) return announcementResult === valNorm ? originalVal : announcementResult;

        const quotaResult = translateQuotaSettingsRules(valNorm, originalVal);
        if (quotaResult !== null) return quotaResult === valNorm ? originalVal : quotaResult;

        const countResult = translateCountTimeRules(valNorm);
        if (countResult !== null) return countResult === valNorm ? originalVal : countResult;

        const bundleResult = translatePluginBundleText(valNorm, originalVal);
        if (bundleResult !== null) return bundleResult;

        const labelResult = runtimeLabels.translateLabel(originalVal);
        if (labelResult !== null) return labelResult;

        const activityResult = translateActivityErrorRules(valNorm, originalVal);
        return activityResult === valNorm ? originalVal : activityResult;
    }
    let localizationTraversalVisited = null;
    const _baseTranslateAttributeValue = translateAttributeValue;
    translateAttributeValue = function (val) {
        const res = _baseTranslateAttributeValue(val);
        if (res !== val || typeof val !== 'string') return res;
        const fb = translateDomFallback2370(norm(val));
        return fb !== null ? fb : val;
    };
    function withLocalizationTraversalBatch(callback) {
        if (localizationTraversalVisited) return callback();
        return withLocalizationGuardCache(() => {
            localizationTraversalVisited = new WeakSet();
            try { return callback(); }
            finally { localizationTraversalVisited = null; }
        });
    }

    function translateNode(node) {
        try {
            if (!node) return;
            // A pruned ancestor must not suppress independently delivered descendants.
            if (localizationTraversalVisited) {
                if (localizationTraversalVisited.has(node)) return;
                localizationTraversalVisited.add(node);
            }
            if (isInLocalizationSkipZone(node, true)) return;
            if (isInLocalizationSkipZone(node)) {
                if (!isInBlockedZone(node)) {
                    translateUserMessageControlLabel(node);
                    if (node.nodeType === 3) {
                        const originalVal = node.nodeValue;
                        if (originalVal && originalVal.trim().length >= 1) {
                            let isActionBar = false;
                            for (let p = node.parentElement || node.parentNode; p; p = p.parentElement || p.parentNode) {
                                if (p.getAttribute?.('data-screenshot-volatile') !== null
                                    || p.getAttribute?.('data-testid') === 'user-message-actions'
                                    || (typeof p.className === 'string' && p.className.includes('user-message-actions'))) {
                                    isActionBar = true;
                                    break;
                                }
                                if (p.getAttribute?.('data-testid') === 'user-input-step') break;
                            }
                            if (isActionBar && translatedValues.get(node) !== originalVal) {
                                const leading = (originalVal.match(/^\s*/) || [''])[0];
                                const trailing = (originalVal.match(/\s*$/) || [''])[0];
                                const trimmed = originalVal.slice(leading.length, originalVal.length - trailing.length);
                                const relTime = translateRelativeTime(trimmed);
                                if (relTime !== null) {
                                    const newVal = leading + relTime + trailing;
                                    translatedValues.set(node, newVal);
                                    node.nodeValue = newVal;
                                }
                            }
                        }
                    }
                    if (node.nodeType === 11) observer.observe(node, obsOpts);
                    if (node.shadowRoot) translateNode(node.shadowRoot);
                    for (const child of node.childNodes || []) translateNode(child);
                }
                return;
            }

            if (node.nodeType === 11) {
                observer.observe(node, obsOpts);
                for (const child of node.childNodes) translateNode(child);
                return;
            }

            // Preserve plain DIV/Markdown payload without blocking descendant
            // control roots such as the inline comment editor.
            if (isFileViewerPayload(node)) {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    if (node.shadowRoot) translateNode(node.shadowRoot);
                    for (const child of node.childNodes) translateNode(child);
                }
                return;
            }

            if (node.nodeType === Node.ELEMENT_NODE) {
                const tag = node.tagName.toUpperCase();
                if (translateFastpickShowMoreElement(node)) {
                    translateAttributes(node);
                    return;
                }
                // 1. 快速排除基础禁止标签
                if (BLOCKED_TAGS.includes(tag)) {
                    // 对于 INPUT 和 TEXTAREA，虽然不翻译其子元素或内容，但需要翻译其 placeholder 等属性
                    if (tag === 'INPUT' || tag === 'TEXTAREA') {
                        translateAttributes(node, isInBlockedZone(node.parentElement) ? 'blocked' : 'unmatched');
                    }
                    return;
                }

                if (node.getAttribute('contenteditable') === 'true') {
                    translateAttributes(node, isInBlockedZone(node.parentElement) ? 'blocked' : 'unmatched');
                    return;
                }

                // 2. 只有当确实不在禁区时，才翻译其属性
                translateAttributes(node, isInBlockedZone(node) ? 'blocked' : 'unmatched');
                translateSplitCountSuffix(node);

                if (node.shadowRoot) translateNode(node.shadowRoot);
                for (const child of node.childNodes) translateNode(child);

            } else if (node.nodeType === Node.TEXT_NODE) {
                let originalVal = node.nodeValue;
                if (!originalVal || originalVal.trim().length < 1) return;

                // 核心：在处理文本节点前，必须确认其不在“禁止区”。
                // 候选框中的少量固定 UI 文案采用精确白名单，避免放开代码补全内容。
                const normalizedOriginal = norm(originalVal);
                if (isInBlockedZone(node) && !isAllowedBlockedUiText(normalizedOriginal)) {
                    recordMissingTranslation(originalVal, 'text', 'blocked');
                    return;
                }

                if (translatedValues.get(node) === originalVal) return;

                let newVal = originalVal;
                const valNorm = normalizedOriginal;
                const valLower = valNorm.toLowerCase();
                keepPickerLabelOnOneLine(node, valNorm);
                let candidate;

                // 只翻译稳定文字前缀，原样保留数量和平台快捷键等动态后缀。
                // plan 提示句：可返回原文以保留 / 、 plan 命令名，并阻止落入订阅计划短键。
                if (node.parentElement?.closest?.('[data-testid="schedule-time"],[data-testid="schedule-time-option"]')
                    && (candidate = translateScheduleClock(originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if (node.parentElement?.tagName === 'P'
                    && /(?:^|\s)entrance-step(?:\s|$)/.test(node.parentElement.className)
                    && (candidate = translatePersonaGreeting(originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitRuntimeFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitSendAllFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateConversationSearchNoticeFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitPlanHintFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitMoreLinesFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateScheduledModelSplitFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSettingsOverrideFragment(node, originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if ((candidate = translateSplitDeleteMcpFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitDeleteProjectFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translatePermissionsSplitFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitProjectExistsFragment(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateSplitTaskActivityText(node, originalVal)) !== null) {
                    newVal = candidate;
                } else if ((candidate = translateAskedQuestionText(node, originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if ((candidate = translateSplitSeeAllFragment(node, originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if ((candidate = translateThinkingPrefix(originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if (isSplitThinkingDuration(node, originalVal)) {
                    newVal = translateThinkingDurationText(originalVal);
                } else if ((candidate = translateStablePrefix(originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if ((candidate = translateQueueShortcutTooltip(originalVal)) !== originalVal) {
                    newVal = candidate;
                // 1. 精确匹配（含大小写自动纠正）
                } else if (map.has(valNorm)) {
                    newVal = map.get(valNorm);
                } else if (lowerMap.has(valLower)) {
                    newVal = lowerMap.get(valLower);
                } else if ((candidate = translateScheduledModelSentence(valNorm)) !== valNorm) {
                    newVal = candidate;
                } else if ((candidate = translateTaskActivityText(node, originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if ((candidate = translateCompositeErrorText(originalVal)) !== originalVal) {
                    newVal = candidate;
                } else if (/^(?:%[0-9a-f]{2}){3,}$/i.test(valNorm)) {
                    try {
                        const decoded = decodeURIComponent(valNorm);
                        if (decoded !== valNorm) newVal = decoded;
                    } catch (e) {}
                } else if (/^Updated\s+(.+)$/i.test(valNorm)) {
                    const prefix = map.get('Updated') || lowerMap.get('updated') || 'Updated';
                    newVal = valNorm.replace(/^Updated\s+/i, prefix + ' ');
                } else if (translateModelLevelLabel(valNorm) !== valNorm) {
                    newVal = translateModelLevelLabel(valNorm);
                } else if (/^(?:Rules|Skills|Mcp Tools):\s*[\d,]+\s+tokens?$/i.test(valNorm)) {
                    newVal = translateAttributeValue(valNorm);
                } else {
                    const groupedResult = translateDynamicText(valNorm, originalVal);
                    if (groupedResult !== null) newVal = groupedResult;
                    else {
                        const fallback2370 = translateDomFallback2370(valNorm);
                        if (fallback2370 !== null) newVal = fallback2370;
                    }
                }

                if (newVal !== originalVal) {
                    translatedValues.set(node, newVal);
                    node.nodeValue = newVal;
                } else {
                    recordMissingTranslation(originalVal, 'text');
                }
            }
        } catch (e) {}
    }
