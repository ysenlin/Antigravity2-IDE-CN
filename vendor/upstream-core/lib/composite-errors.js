// Shared by renderer and Electron main-process notifications.

function translateCompositeErrorText(text) {
    // Match fixed labels without rewriting whitespace or quotes inside parameters.
    const normalized = String(text || '').trim();
    const branchMatch = normalized.match(/^Branch\s+(\S+)$/i);
    if (branchMatch) {
        return `分支 ${branchMatch[1]}`;
    }
    const allChangesMatch = normalized.match(/^All changes since\s+(\S+)$/i);
    if (allChangesMatch) {
        return `自 ${allChangesMatch[1]} 以来的所有更改`;
    }
    const pushCommitsMatch = normalized.match(/^Push\s+(\d+)\s+commits?\s+to\s+(\S+)$/i);
    if (pushCommitsMatch) {
        return `将 ${pushCommitsMatch[1]} 个提交推送到 ${pushCommitsMatch[2]}`;
    }
    const pushedCommitsMatch = normalized.match(/^Pushed\s+(\d+)\s+commits?\s+to\s+(.+?)(?:\.)?$/i);
    if (pushedCommitsMatch) {
        const target = pushedCommitsMatch[2].replace(/\.+$/, '').trim();
        return `已将 ${pushedCommitsMatch[1]} 个提交推送到 ${target}。`;
    }
    const pushedToMatch = normalized.match(/^Pushed to\s+(.+?)(?:\.)?$/i);
    if (pushedToMatch) {
        const target = pushedToMatch[1].replace(/\.+$/, '').trim();
        return `已推送到 ${target}。`;
    }
    const committedToMatch = normalized.match(/^Committed to\s+(.+?)(?:\.)?$/i);
    if (committedToMatch) {
        const target = committedToMatch[1].replace(/\.+$/, '').trim();
        return `已提交到 ${target}。`;
    }
    const amendedCommitMatch = normalized.match(/^Amended commit on\s+(.+?)(?:\.)?$/i);
    if (amendedCommitMatch) {
        const target = amendedCommitMatch[1].replace(/\.+$/, '').trim();
        return `已修改 ${target} 上的提交。`;
    }
    const publishedToOriginMatch = normalized.match(/^Published\s+(.+?)\s+to origin(?:\.)?$/i);
    if (publishedToOriginMatch) {
        const target = publishedToOriginMatch[1].replace(/\.+$/, '').trim();
        return `已将 ${target} 发布到 origin。`;
    }
    const fileLimitMatch = normalized.match(/^File exceeds the (\d+(?:\.\d+)?)\s*MB display limit \((\d+(?:\.\d+)?)\s*MB\)\.$/i);
    if (fileLimitMatch) {
        return `文件超过 ${fileLimitMatch[1]} MB 显示上限（${fileLimitMatch[2]} MB）。`;
    }
    const recordingLimitMatch = normalized.match(/^Recording exceeds (\d+(?:\.\d+)?)\s*MB limit \((\d+(?:\.\d+)?)\s*MB\)\.$/i);
    if (recordingLimitMatch) {
        return `录音超过 ${recordingLimitMatch[1]} MB 上限（${recordingLimitMatch[2]} MB）。`;
    }
    const wslDistroMissingMatch = normalized.match(/^The WSL distro "(.+)" is no longer installed\.$/i);
    if (wslDistroMissingMatch) {
        return `WSL 发行版 "${wslDistroMissingMatch[1]}" 已不存在。`;
    }
    const wslDistroMismatchMatch = normalized.match(/^This folder belongs to the WSL distro "(.+)", but this window is connected to "(.+)"\.$/i);
    if (wslDistroMismatchMatch) {
        return `此文件夹属于 WSL 发行版 "${wslDistroMismatchMatch[1]}"，但当前窗口已连接到 "${wslDistroMismatchMatch[2]}"。`;
    }
    const wslLocationMatch = normalized.match(/^This location cannot be opened in WSL:\s*(.+)$/i);
    if (wslLocationMatch) {
        return `无法在 WSL 中打开此位置：${wslLocationMatch[1]}`;
    }
    const wslInstallServerMatch = normalized.match(/^Failed to install the server into WSL distro "(.+)":\s*(.+)$/i);
    if (wslInstallServerMatch) {
        return `无法将服务安装到 WSL 发行版 "${wslInstallServerMatch[1]}"：${wslInstallServerMatch[2]}`;
    }
    const pdfLoadMatch = normalized.match(/^Unable to load PDF:\s*(.*)$/i);
    if (pdfLoadMatch) {
        return pdfLoadMatch[1] ? `无法加载 PDF: ${pdfLoadMatch[1]}` : '无法加载 PDF';
    }
    const pdfFetchMatch = normalized.match(/^Failed to fetch PDF:\s*(.*)$/i);
    if (pdfFetchMatch) {
        return pdfFetchMatch[1] ? `获取 PDF 失败: ${pdfFetchMatch[1]}` : '获取 PDF 失败';
    }
    const mermaidRenderMatch = normalized.match(/^Failed to render Mermaid diagram:\s*(.*)$/i);
    if (mermaidRenderMatch) {
        return mermaidRenderMatch[1] ? `渲染 Mermaid 图表失败：${mermaidRenderMatch[1]}` : '渲染 Mermaid 图表失败';
    }
    const pageLoadFailMatch = normalized.match(/^Page\s+(\d+)\s+failed to load$/i);
    if (pageLoadFailMatch) {
        return `第 ${pageLoadFailMatch[1]} 页加载失败`;
    }
    const match = normalized.match(/^(?:([^:\n]+):\s*)?failed to get (tools|resources|prompts):\s*calling\s+"([^"]+)":(?:\s*([A-Z][A-Z0-9_]+):)?\s*(.+)$/i);
    if (!match) return text;

    const nouns = {
        tools: '工具',
        resources: '资源',
        prompts: '提示词',
    };
    const codeDescriptions = {
        CONFIGURATION_ERROR: '配置错误',
        INTERNAL_ERROR: '内部错误',
        CONNECTION_ERROR: '连接错误',
        AUTHENTICATION_ERROR: '身份验证错误',
        PERMISSION_DENIED: '权限不足',
        UNAVAILABLE: '服务不可用',
        TIMEOUT: '超时',
    };
    const detailTranslations = {
        'rust mcp request failed': 'Rust MCP 请求失败',
        'request failed': '请求失败',
        'connection refused': '连接被拒绝',
        'connection reset': '连接被重置',
        'connection closed': '连接已关闭',
        'context deadline exceeded': '请求超时（context deadline exceeded）',
        'i/o timeout': 'I/O 超时（i/o timeout）',
        'invalid request': '无效请求',
        'authentication failed': '身份验证失败',
        'permission denied': '权限不足',
        'remote service unavailable': '远程服务不可用',
        'service unavailable': '服务不可用',
        'server unavailable': '服务器不可用',
        'service not found': '未找到服务',
        'task not found': '未找到任务',
        'endpoint unavailable': '服务端点不可用',
        'timeout': '超时',
    };

    const serverPrefix = match[1] ? `${match[1]}: ` : '';
    const noun = nouns[match[2].toLowerCase()] || match[2];
    const method = match[3];
    const code = match[4];
    const rawDetail = match[5].trim();
    const detail = detailTranslations[rawDetail.toLowerCase()] || rawDetail;

    if (code) {
        const codeDescription = codeDescriptions[code.toUpperCase()];
        const localizedCode = codeDescription ? `${code}（${codeDescription}）` : code;
        return `${serverPrefix}获取${noun}失败：调用 "${method}" 时发生 ${localizedCode}：${detail}`;
    }

    return `${serverPrefix}获取${noun}失败：调用 "${method}"：${detail}`;
}

module.exports = {
    translateCompositeErrorText
};
