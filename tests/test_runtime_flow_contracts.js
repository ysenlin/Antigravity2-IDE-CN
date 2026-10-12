'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SAMPLE_DIR = process.env.ANTIGRAVITY_SAMPLE_DIR;
const WORKBENCH_PATH = 'out/vs/workbench/workbench.desktop.main.js';
const JETSKI_PATH = 'out/jetskiAgent/main.js';
const NLS_PATH = 'out/nls.messages.json';
const REQUIRED_FILES = [
    'product.json',
    'out/main.js',
    'out/jetskiAgent/main.js',
    WORKBENCH_PATH,
    NLS_PATH,
    'extensions/antigravity/dist/extension.js',
];

function isChinese(value) {
    return /[\u3400-\u9fff]/u.test(value);
}

function createNotificationRuntime() {
    class MockNotification {
        static permission = 'granted';
        static permissionRequests = 0;
        static instances = [];

        static async requestPermission() {
            this.permissionRequests += 1;
            return this.permission;
        }

        constructor(title, options) {
            this.title = title;
            this.options = options;
            this.listeners = new Map();
            this.closed = false;
            MockNotification.instances.push(this);
        }

        addEventListener(type, listener) {
            const listeners = this.listeners.get(type) || new Set();
            listeners.add(listener);
            this.listeners.set(type, listeners);
        }

        removeEventListener(type, listener) {
            this.listeners.get(type)?.delete(listener);
        }

        dispatch(type) {
            for (const listener of [...(this.listeners.get(type) || [])]) listener();
        }

        listenerCount() {
            return [...this.listeners.values()].reduce((count, listeners) => count + listeners.size, 0);
        }

        close() {
            if (this.closed) return;
            this.closed = true;
            this.dispatch('close');
        }
    }

    class DisposableStore {
        constructor() {
            this.disposables = [];
            this.disposed = false;
        }

        add(disposable) {
            if (this.disposed) disposable.dispose();
            else this.disposables.push(disposable);
            return disposable;
        }

        dispose() {
            if (this.disposed) return;
            this.disposed = true;
            for (const disposable of this.disposables.splice(0)) disposable.dispose();
        }
    }

    class Emitter {
        constructor() {
            this.listeners = new Set();
            this.event = listener => {
                this.listeners.add(listener);
                return { dispose: () => this.listeners.delete(listener) };
            };
        }

        fire() {
            for (const listener of [...this.listeners]) listener();
        }
    }

    const listen = (target, type, listener) => {
        target.addEventListener(type, listener);
        return { dispose: () => target.removeEventListener(type, listener) };
    };

    const disposable = dispose => ({ dispose });
    const context = {
        Notification: MockNotification,
        ge: DisposableStore,
        te: Emitter,
        Ze: listen,
        Pt: disposable,
    };

    return {
        Notification: MockNotification,
        context,
    };
}

test('production notification candidate preserves localization and browser notification contracts', async (t) => {
    if (!SAMPLE_DIR) {
        t.skip('set ANTIGRAVITY_SAMPLE_DIR to run against a clean 2.5.5 source sample');
        return;
    }

    const sampleRoot = path.resolve(SAMPLE_DIR);
    if (!REQUIRED_FILES.every(relative => fs.existsSync(path.join(sampleRoot, relative)))) {
        t.skip('ANTIGRAVITY_SAMPLE_DIR is missing required 2.5.5 files');
        return;
    }
    if (fs.readFileSync(path.join(sampleRoot, 'out/main.js'), 'utf8').startsWith('/* zh-hans-patched')) {
        t.skip('ANTIGRAVITY_SAMPLE_DIR is already patched; use a clean source sample');
        return;
    }

    const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-runtime-flow-contracts-'));
    t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
    const languagePacksPath = path.join(temporaryRoot, 'languagepacks.json');
    const activeLanguagePackPath = path.join(temporaryRoot, 'languagepack.json');
    const originalContents = {
        'vs/workbench/contrib/chat/browser/chatAccessibilityService': { existingKey: 'preserve-chat' },
        'vs/workbench/contrib/chat/browser/chatContentParts/chatConfirmationWidget': { existingKey: 'preserve-approval' },
        'vs/workbench/contrib/tasks/browser/abstractTaskService': { existingKey: 'preserve-task' },
        'unrelated/module': { keep: 'preserve-unrelated' },
    };
    fs.writeFileSync(languagePacksPath, JSON.stringify({
        'zh-cn': { hash: 'runtime-flow-contracts', translations: { vscode: activeLanguagePackPath } },
    }));
    fs.writeFileSync(activeLanguagePackPath, JSON.stringify({ contents: originalContents }));

    const { buildCandidates } = require('../patch_core');
    const candidate = buildCandidates({
        installDir: sampleRoot,
        packageDir: PROJECT_ROOT,
        backupRoot: path.join(temporaryRoot, 'unused-backups'),
        languagePacksPath,
    });
    assert.equal(candidate.ok, true, candidate.reason);
    assert.deepEqual(
        Object.fromEntries(Object.entries(candidate.ruleResults).map(([name, result]) => [name, result.missing.length])),
        { out_main: 0, jetski_main: 0, workbench: 0, antigravity_extension: 0 },
    );

    const workbench = candidate.files[WORKBENCH_PATH].toString('utf8');
    const jetski = candidate.files[JETSKI_PATH].toString('utf8');
    const messages = JSON.parse(candidate.files[NLS_PATH].toString('utf8'));

    await t.test('session and terminal notification fixed text is Chinese with format arguments preserved', () => {
        const sourceMessages = JSON.parse(fs.readFileSync(path.join(sampleRoot, NLS_PATH), 'utf8'));
        const expectedMessages = new Map([
            [5668, ['Chat: {0}', '会话：{0}']],
            [5669, ['Untitled Chat', '未命名会话']],
            [5670, ['New chat response.', '收到新的会话回复。']],
            [5719, ['Chat: {0}', '会话：{0}']],
            [5720, ['Untitled Chat', '未命名会话']],
            [5721, ['Approval needed to continue.', '需要批准才能继续。']],
            [12378, ['Task "{0}" finished in {1}.', '任务“{0}”已完成，耗时 {1}。']],
            [12379, ['Task finished in {0}.', '任务已完成，耗时 {0}。']],
            [12380, ['{0}m {1}s', '{0} 分 {1} 秒']],
            [12381, ['{0}m', '{0} 分']],
            [12382, ['{0}s', '{0} 秒']],
        ]);

        for (const [index, [source, translated]] of expectedMessages) {
            assert.equal(sourceMessages[index], source, `clean sample NLS[${index}] changed`);
            assert.equal(messages[index], translated, `candidate NLS[${index}] changed or lost a format argument`);
        }
    });

    await t.test('active language-pack notification modules merge the exact keys and retain existing contents', () => {
        const patchedLanguagePack = JSON.parse(candidate.externalFiles[activeLanguagePackPath].toString('utf8'));
        const expectedTranslations = {
            'vs/workbench/contrib/chat/browser/chatAccessibilityService': {
                chatTitle: '会话：{0}',
                'chat.untitledChat': '未命名会话',
                notificationDetail: '收到新的会话回复。',
            },
            'vs/workbench/contrib/chat/browser/chatContentParts/chatConfirmationWidget': {
                chatTitle: '会话：{0}',
                'chat.untitledChat': '未命名会话',
                notificationDetail: '需要批准才能继续。',
            },
            'vs/workbench/contrib/tasks/browser/abstractTaskService': {
                'task.longRunningTaskCompletedWithLabel': '任务“{0}”已完成，耗时 {1}。',
                'task.longRunningTaskCompleted': '任务已完成，耗时 {0}。',
                'task.longRunningTaskDurationMinutesSeconds': '{0} 分 {1} 秒',
                'task.longRunningTaskDurationMinutes': '{0} 分',
                'task.longRunningTaskDurationSeconds': '{0} 秒',
            },
        };

        for (const [module, translations] of Object.entries(expectedTranslations)) {
            const actual = patchedLanguagePack.contents[module];
            assert.deepEqual(Object.keys(actual).sort(), [...Object.keys(translations), 'existingKey'].sort(), module);
            assert.equal(actual.existingKey, originalContents[module].existingKey, `${module} existing key was lost`);
            for (const [key, value] of Object.entries(translations)) assert.equal(actual[key], value, `${module}.${key}`);
        }
        assert.deepEqual(patchedLanguagePack.contents['unrelated/module'], originalContents['unrelated/module']);
    });

    await t.test('special-event notification keeps per-session ids and localizes fixed title and bodies', () => {
        const inputNeeded = workbench.match(/id:`agent-input-needed-\$\{s\}`,title:"([^"]+)",body:"([^"]+)"/);
        const responseFinished = workbench.match(/id:`agent-finished-responding-\$\{s\}`,title:"([^"]+)",body:"([^"]+)"/);
        assert.ok(inputNeeded, 'user-input notification call or per-session id is missing');
        assert.ok(responseFinished, 'response-finished notification call or per-session id is missing');
        const sourceWorkbench = fs.readFileSync(path.join(sampleRoot, WORKBENCH_PATH), 'utf8');
        const sourceInputNeeded = sourceWorkbench.match(/id:`agent-input-needed-\$\{s\}`,title:"([^"]+)",body:"([^"]+)"/);
        const sourceResponseFinished = sourceWorkbench.match(/id:`agent-finished-responding-\$\{s\}`,title:"([^"]+)",body:"([^"]+)"/);
        assert.deepEqual(sourceInputNeeded?.slice(1), ['Gemini Coder', 'User input is needed.']);
        assert.deepEqual(sourceResponseFinished?.slice(1), ['Gemini Coder', 'Agent response finished.']);
        for (const [title, body, expectedBody] of [
            [inputNeeded[1], inputNeeded[2], '需要用户输入。'],
            [responseFinished[1], responseFinished[2], '智能体回复已完成。'],
        ]) {
            assert.equal(title, 'Gemini Coder', 'fixed product/brand title must remain unchanged');
            assert.equal(body, expectedBody, 'fixed notification body must match the approved Chinese translation');
            assert.ok(isChinese(body), `fixed notification body is not Chinese: ${body}`);
        }
        assert.match(workbench, /e\?\.enableNotificationsForSpecialEvents\?\?!1/);
        assert.match(workbench, /_&&C\?n\?\.sendNotification\(\{id:`agent-input-needed-\$\{s\}`/);
        assert.match(workbench, /_&&b&&!l&&n\?\.sendNotification\(\{id:`agent-finished-responding-\$\{s\}`/);
        assert.match(workbench, /dismissNotification\?\.\(`agent-input-needed-\$\{s\}`\)/);
        assert.match(workbench, /dismissNotification\?\.\(`agent-finished-responding-\$\{s\}`\)/);
        assert.match(workbench, /document\.hasFocus\(\)&&n\?\.dismissNotification\?\.\(f\)/);
    });

    await t.test('tool summary production mapping keeps unknown notification details and URL payloads intact', () => {
        const toolMap = jetski.match(/Pms=(\{plannerResponse:e=>e\.modifiedResponse\|\|null,[\s\S]*?gitCommit:\(\)=>"[^"]+"\})/);
        assert.ok(toolMap, 'production tool-summary mapping was not found in the candidate');
        const summarize = vm.runInNewContext(`(${toolMap[1]})`, {});
        const dynamicDetail = 'Open /workspace/private/report.txt and https://example.test/path?q=unchanged#section';
        assert.equal(summarize.notifyUser({ notificationContent: dynamicDetail }), dynamicDetail);
        assert.equal(summarize.notifyUser({ notificationContent: '' }), null);
        const dynamicUrl = 'https://example.test/workspace/report.txt?path=%2Fworkspace%2Fprivate#details';
        const browserSummary = summarize.openBrowserUrl({ url: dynamicUrl });
        assert.ok(browserSummary.includes(dynamicUrl), `tool summary changed URL payload: ${browserSummary}`);
        assert.ok(isChinese(browserSummary), `tool summary fixed text is not Chinese: ${browserSummary}`);
    });

    await t.test('production browser notification helper gates permission and preserves options, payload, click, and disposal', async () => {
        const helper = workbench.match(/function hjs\(t\)\{[^{}]*\}async function Aan\(t,e\)\{[\s\S]*?\}var fjs;/);
        assert.ok(helper, 'production Notification.requestPermission helper was not found');
        const runtime = createNotificationRuntime();
        let notify;
        assert.doesNotThrow(() => {
            notify = vm.runInNewContext(`${helper[0].replace(/var fjs;$/, '')}; Aan`, runtime.context);
        });
        assert.equal(typeof notify, 'function');

        runtime.Notification.permission = 'denied';
        assert.equal(await notify('需要用户输入', { detail: 'approval' }), undefined);
        assert.equal(runtime.Notification.instances.length, 0, 'denied permission must not construct a notification');

        runtime.Notification.permission = 'granted';
        const title = 'Chat: /workspace/project/src/a.ts';
        const detail = 'Inspect /workspace/project/src/a.ts and https://example.test/path?q=keep#section';
        const first = await notify(title, { detail, sticky: true });
        assert.equal(runtime.Notification.permissionRequests, 2, 'each call must request current permission');
        assert.equal(runtime.Notification.instances.length, 1);
        const firstInstance = runtime.Notification.instances[0];
        assert.equal(firstInstance.title, title, 'dynamic title path must remain unchanged');
        assert.equal(firstInstance.options.body, detail, 'dynamic path and URL in body must remain unchanged');
        assert.equal(firstInstance.options.requireInteraction, true, 'sticky option must reach the native Notification');

        let clicked = 0;
        first.onClick(() => { clicked += 1; });
        firstInstance.dispatch('click');
        assert.equal(clicked, 1, 'native click must fire the returned click event');
        firstInstance.dispatch('close');
        assert.equal(firstInstance.closed, true);
        assert.equal(firstInstance.listenerCount(), 0, 'native close must release event listeners');

        const second = await notify('另一个会话', { detail: '第二次调用' });
        assert.equal(runtime.Notification.instances.length, 2, 'sequential calls must create separate native notifications');
        const secondInstance = runtime.Notification.instances[1];
        assert.equal(secondInstance.options.requireInteraction, undefined);
        second.dispose();
        assert.equal(secondInstance.closed, true, 'disposing the handle must close the native notification');
        assert.equal(secondInstance.listenerCount(), 0, 'dispose must release event listeners');
    });
});
