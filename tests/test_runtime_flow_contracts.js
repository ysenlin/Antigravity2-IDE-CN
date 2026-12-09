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
    'extensions/agy/dist/extension.js',
    'extensions/agy/vscode/extension.js',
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
        ae: DisposableStore,
        ge: DisposableStore,
        H: Emitter,
        te: Emitter,
        Fe: listen,
        Ze: listen,
        bt: disposable,
        Pt: disposable,
    };

    return {
        Notification: MockNotification,
        context,
    };
}

test('production notification candidate preserves localization and browser notification contracts', async (t) => {
    if (!SAMPLE_DIR) {
        t.skip('set ANTIGRAVITY_SAMPLE_DIR to run against a clean 2.10.0 source sample');
        return;
    }

    const sampleRoot = path.resolve(SAMPLE_DIR);
    for (const relative of REQUIRED_FILES) {
        assert.ok(fs.statSync(path.join(sampleRoot, relative)).isFile(), `sample file missing: ${relative}`);
        assert.doesNotMatch(fs.readFileSync(path.join(sampleRoot, relative), 'utf8'), /zh-hans-patched/, `sample is contaminated: ${relative}`);
    }
    const product = JSON.parse(fs.readFileSync(path.join(sampleRoot, 'product.json'), 'utf8'));
    assert.equal(product.ideVersion, '2.10.0', 'sample version');
    assert.equal(product.commit, 'e712547946e22d9e25f4b8d2c262da5f6862ac8b', 'sample commit');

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
        { out_main: 0, jetski_main: 0, workbench: 0, antigravity_extension: 0, agy_vscode_extension: 0 },
    );

    const workbench = candidate.files[WORKBENCH_PATH].toString('utf8');
    const jetski = candidate.files[JETSKI_PATH].toString('utf8');
    const messages = JSON.parse(candidate.files[NLS_PATH].toString('utf8'));

    await t.test('signed-out status and accessibility labels preserve commands, regions and shortcut placeholders', () => {
        const extension = candidate.files['extensions/agy/vscode/extension.js'].toString('utf8');
        const signedOut = extension.match(/signedOut:(\{text:"\$\(sign-in\)[^}]+\})/);
        assert.ok(signedOut);
        const status = vm.runInNewContext('(' + signedOut[1] + ')');
        assert.equal(status.text, '$(sign-in) Antigravity：登录');
        assert.equal(status.tooltip, '尚未登录 Antigravity。点击登录。');
        assert.equal(status.command, 'antigravity.signIn');
        assert.ok(extension.includes('signedIn:{text:"Antigravity",tooltip:"Antigravity",command:"antigravity.statusMenu"}'));
        assert.ok(workbench.includes('role:"region","aria-live":"polite","aria-atomic":!1,"aria-relevant":"additions text","aria-label":"通知"'));
        assert.ok(workbench.includes('screen:"Notifications"'), 'internal screen IDs stay unchanged');
        const originals = JSON.parse(fs.readFileSync(path.join(sampleRoot, NLS_PATH), 'utf8'));
        const positions = originals.flatMap((value, index) => value === 'Show All Recent Folders {0}' ? [index] : []);
        assert.equal(positions.length, 2);
        for (const index of positions) assert.equal(messages[index], '显示所有最近使用的文件夹 {0}');
        const languagePack = JSON.parse(candidate.externalFiles[activeLanguagePackPath].toString('utf8'));
        for (const module of ['vs/workbench/browser/parts/editor/editorGroupAntigravityWelcome',
            'vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted']) {
            assert.equal(languagePack.contents[module]['show more recents'], '显示所有最近使用的文件夹 {0}');
        }
    });

    await t.test('artifact policy resolves actual 2.10.0 option values without changing unknown semantics', () => {
        const { rules } = require('../rules_loader').loadRuleSet(PROJECT_ROOT);
        for (const [module, relative, optionsName, enumName] of [
            ['out_main', 'out/main.js', 'sYe', 'qh'],
            ['jetski_main', JETSKI_PATH, 'Rct', 'Lu'],
            ['workbench', WORKBENCH_PATH, 'Qgn', 'm_'],
        ]) {
            const raw = fs.readFileSync(path.join(sampleRoot, relative), 'utf8');
            const patched = candidate.files[relative].toString('utf8');
            const enumInit = raw.match(new RegExp(`function\\(([et])\\)\\{([^{}]*)\\}\\)?\\(${enumName}\\|\\|\\(${enumName}=\\{\\}\\)\\)`));
            assert.ok(enumInit, `${module} real enum initialization`);
            const [source, target] = rules[module].find(([source]) => source.startsWith('resolveOptionToString:') && source.includes(`${optionsName}.find`));
            const sourceOptions = raw.match(new RegExp(`${optionsName}=(\\[\\{value:${enumName}\\.TURBO,[\\s\\S]*?\\}\\])`));
            const targetOptions = patched.match(new RegExp(`${optionsName}=(\\[\\{value:${enumName}\\.TURBO,[\\s\\S]*?\\}\\])`));
            assert.ok(sourceOptions && targetOptions, `${module} real options`);
            assert.ok(raw.includes(source) && patched.includes(target), `${module} production resolver`);
            const evaluate = (options, resolver) => vm.runInNewContext(`var ${enumName};(function(${enumInit[1]}){${enumInit[2]}})(${enumName}||(${enumName}={}));const ${optionsName}=${options};({options:${optionsName},resolve:({${resolver}}).resolveOptionToString})`);
            const before = evaluate(sourceOptions[1], source);
            const after = evaluate(targetOptions[1], target);
            assert.deepEqual(Array.from(before.options, option => option.value), [2, 1]);
            assert.deepEqual(Array.from(after.options, option => option.value), [2, 1]);
            assert.equal(before.resolve(2), 'Always Proceed');
            assert.equal(before.resolve(1), 'Always Ask');
            assert.equal(after.resolve(2), after.options[0].label, module);
            assert.ok(['始终继续', '始终运行'].includes(after.resolve(2)), module);
            assert.equal(after.resolve(1), after.options[1].label, module);
            assert.ok(['请求审查', '始终询问'].includes(after.resolve(1)), module);
            for (const value of [0, 3, 99, null, undefined, '2']) {
                assert.equal(before.resolve(value), 'Request Review');
                assert.equal(after.resolve(value), '请求审查', `${module} unknown ${value}`);
            }
        }
    });

    await t.test('permission prompts translate all official actions and preserve custom verbatim reasons', () => {
        for (const [relative, mapName, formatter] of [
            ['out/main.js', 'aNa', 'sNa'],
            [JETSKI_PATH, 'Oja', 'Yja'],
            [WORKBENCH_PATH, 'RYd', 'AYd'],
        ]) {
            const raw = fs.readFileSync(path.join(sampleRoot, relative), 'utf8');
            const patched = candidate.files[relative].toString('utf8');
            const extract = content => {
                const start = content.indexOf(`${mapName}={read_file:`);
                assert.ok(start > 0, `${relative} permission action map`);
                const match = content.slice(start, start + 3000).match(new RegExp(`^(${mapName}=\\{[^{}]*\\},${formatter}=[\\s\\S]*?\\}),\\w+=new Map`));
                assert.ok(match, `${relative} actual map and prompt formatter`);
                return vm.runInNewContext(`const ${match[1]};({actions:${mapName},prompt:${formatter}})`);
            };
            const before = extract(raw), after = extract(patched);
            assert.deepEqual(Object.keys(after.actions), Object.keys(before.actions));
            assert.equal(Object.keys(after.actions).length, 8);
            for (const action of Object.keys(before.actions)) {
                assert.ok(isChinese(after.actions[action]), `${relative} ${action}`);
                for (const always of [false, true]) {
                    const prompt = after.prompt(action, always);
                    assert.ok(isChinese(prompt), `${relative} ${action} ${always}`);
                    assert.ok(prompt.includes(after.actions[action]));
                    assert.equal(prompt.includes('保存规则'), always);
                    assert.doesNotMatch(prompt, /read access|write access|running this command|administrator \(UAC\) elevation/);
                }
            }
            for (const always of [false, true]) {
                assert.ok(isChinese(after.prompt('unknown-action', always)));
                const reason = 'Keep C:\\private\\report.txt https://example.test/?q=%2F#fragment.';
                for (const action of ['command', 'unsandboxed', 'custom']) {
                    assert.equal(after.prompt(action, false, reason, { verbatim: true }), reason);
                    const normalized = reason.charAt(0).toLowerCase() + reason.slice(1, -1);
                    assert.ok(after.prompt(action, always, reason).includes(normalized));
                    assert.ok(before.prompt(action, always, reason).includes(normalized));
                }
            }
        }
    });

    await t.test('extension notification buttons preserve all actions, cancellation, and dynamic arguments', async () => {
        const relative = 'extensions/agy/vscode/extension.js';
        const raw = fs.readFileSync(path.join(sampleRoot, relative), 'utf8');
        const patched = candidate.files[relative].toString('utf8');
        const uri = { fsPath: 'C:\\workspace\\report.txt', toString: () => 'file:///C:/workspace/report.txt' };
        const dynamicPath = 'C:\\workspace\\report.txt https://example.test/?q=%2F#payload';
        const extract = content => ({
            auto: content.match(/var g=b\(await c\(l\.window\.showInformationMessage\("(?:Inline diffs|内联差异)[\s\S]*?(?=\}\}\}finally)/)?.[0],
            port: content.match(/sa\(await Na\(l\.window\.showInformationMessage\("(?:Changing the Antigravity|更改 Antigravity)[\s\S]*?executeCommand\("workbench\.action\.reloadWindow"\)/)?.[0],
            proxy: content.match(/sa\(await Na\(l\.window\.showInformationMessage\("(?:Changing proxy or CA certificate|更改代理或 CA 证书)[\s\S]*?executeCommand\("workbench\.action\.reloadWindow"\)/)?.[0],
            disk: content.match(/Promise\.resolve\(l\.window\.showWarningMessage\(b\?`\$\{d\}[\s\S]*?\.catch\(g=>\{console\.warn\("\[Antigravity\] Error handling the file change notice:",g\)\}\)/)?.[0],
            portFallback: content.match(/this\.notifiedPortFallbackFor!==\s*a&&[\s\S]*?\)\)(?=\}async resolveStartupPort)/)?.[0],
            diagnostics: content.match(/g\(await h\(l\.window\.showInformationMessage\("(?:A diagnostics report|过去 24 小时)[\s\S]*?g\(await h\(Mh\(a,b,c,\{force:!0\}\)\)\)/)?.[0],
            review: content.match(/try\{var g=l\.window\.showInformationMessage\(b,[\s\S]*?\}\)\(\)(?=\}\}async onChatSent)/)?.[0],
        });
        const original = extract(raw), translated = extract(patched);
        for (const kind of ['auto', 'port', 'proxy', 'disk', 'portFallback', 'diagnostics', 'review']) {
            assert.ok(original[kind] && translated[kind], `${kind} actual notification branch`);
            const choices = kind === 'auto' ? [0, 1, 2, undefined] : kind === 'disk' ? [0, 1, undefined] : [0, undefined];
            for (const choice of choices) {
                const run = async snippet => {
                    const calls = [], notices = [];
                    const identity = value => value;
                    const context = {
                        a: kind === 'auto' ? { hasActiveDiffs: () => true } : uri,
                        b: kind === 'auto' ? identity : true, c: identity, d: kind === 'auto' ? uri : dynamicPath,
                        sa: identity, Na: identity,
                        g: identity, h: identity,
                        Mh: (a, b, c, options) => {
                            assert.deepEqual(Object.keys(options), ['force']);
                            calls.push(['diagnostics', a, b, c, options.force]);
                        },
                        ja: document => calls.push(['autoSaveOff', document]),
                        ka: document => calls.push(['autoSaveOff', document]),
                        f: { asyncContextStart: () => function resume(value) { return arguments.length === 0 || value === 1 ? resume : value; } },
                        l: {
                            ConfigurationTarget: { Global: 1 },
                            window: {
                                showInformationMessage: (...args) => { notices.push(args); return Promise.resolve(args[choice === undefined ? -1 : choice + 1]); },
                                showWarningMessage: (...args) => { notices.push(args); return Promise.resolve(args[choice === undefined ? -1 : choice + 1]); },
                            },
                            workspace: {
                                getConfiguration: section => ({ update: (...args) => calls.push(['config', section, ...args]) }),
                                openTextDocument: document => { calls.push(['open', document]); return { isDirty: true, uri: document }; },
                            },
                            commands: { executeCommand: (...args) => calls.push(['command', ...args]) },
                        },
                    };
                    const receiver = {
                        globalState: { update: (...args) => calls.push(['globalState', ...args]) },
                        forceReloadFromFile: document => calls.push(['reload', document]),
                        safeSaveDocument: document => calls.push(['save', document.uri]),
                        revealDocument: (...args) => calls.push(['reveal', ...args]),
                        renderer: { focusExistingZone: document => calls.push(['focus', document]) },
                    };
                    if (kind === 'portFallback') Object.assign(context, { a: 42100, b: 42101 });
                    if (kind === 'diagnostics') Object.assign(context, { b: dynamicPath, c: 'report-id-unchanged' });
                    if (kind === 'review') Object.assign(context, { b: dynamicPath, d: uri });
                    const awaitedSnippet = kind === 'disk' || kind === 'portFallback' ? `await (${snippet})`
                        : kind === 'review' ? snippet.replace('}(async()=>', '}await (async()=>') : snippet;
                    await vm.runInNewContext(`(async function(){${awaitedSnippet}})`, context).call(receiver);
                    return { calls, notices };
                };
                const before = await run(original[kind]), after = await run(translated[kind]);
                assert.deepEqual(after.calls, before.calls, `${kind} choice ${choice}`);
                assert.equal(after.calls.length > 0, choice !== undefined, `${kind} cancel/action`);
                assert.ok(after.notices[0].slice(kind === 'review' ? 1 : 0).every(isChinese), `${kind} displayed message and buttons`);
                if (['port', 'proxy'].includes(kind) && choice !== undefined) assert.deepEqual(after.calls, [['command', 'workbench.action.reloadWindow']]);
                if (kind === 'disk') assert.ok(after.notices[0][0].includes(dynamicPath));
                if (kind === 'portFallback') {
                    assert.ok(after.notices[0][0].includes('42100') && after.notices[0][0].includes('42101'));
                    if (choice !== undefined) assert.deepEqual(after.calls, [['command', 'workbench.action.openSettings', 'antigravity.serverPort']]);
                }
                if (kind === 'diagnostics' && choice !== undefined) assert.deepEqual(after.calls, [['diagnostics', uri, dynamicPath, 'report-id-unchanged', true]]);
                if (kind === 'review') {
                    assert.equal(after.notices[0][0], dynamicPath);
                    if (choice !== undefined) assert.deepEqual(after.calls, [['reveal', uri, false], ['focus', uri]]);
                }
            }
        }
    });

    await t.test('session and terminal notification fixed text is Chinese with format arguments preserved', () => {
        const sourceMessages = JSON.parse(fs.readFileSync(path.join(sampleRoot, NLS_PATH), 'utf8'));
        const expectedMessages = new Map([
            [5669, ['Chat: {0}', '会话：{0}']],
            [5670, ['Untitled Chat', '未命名会话']],
            [5671, ['New chat response.', '收到新的会话回复。']],
            [5720, ['Chat: {0}', '会话：{0}']],
            [5721, ['Untitled Chat', '未命名会话']],
            [5722, ['Approval needed to continue.', '需要批准才能继续。']],
            [12381, ['Task "{0}" finished in {1}.', '任务“{0}”已完成，耗时 {1}。']],
            [12382, ['Task finished in {0}.', '任务已完成，耗时 {0}。']],
            [12383, ['{0}m {1}s', '{0} 分 {1} 秒']],
            [12384, ['{0}m', '{0} 分']],
            [12385, ['{0}s', '{0} 秒']],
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
        assert.match(workbench, /C&&S\?n\?\.sendNotification\(\{id:`agent-input-needed-\$\{s\}`/);
        assert.match(workbench, /C&&b&&!l&&n\?\.sendNotification\(\{id:`agent-finished-responding-\$\{s\}`/);
        assert.match(workbench, /dismissNotification\?\.\(`agent-input-needed-\$\{s\}`\)/);
        assert.match(workbench, /dismissNotification\?\.\(`agent-finished-responding-\$\{s\}`\)/);
        assert.match(workbench, /document\.hasFocus\(\)&&n\?\.dismissNotification\?\.\(f\)/);
    });

    await t.test('tool summary production mapping keeps unknown notification details and URL payloads intact', () => {
        const toolMap = jetski.match(/RPa=(\{plannerResponse:e=>e\.response\|\|null,[\s\S]*?gitCommit:\(\)=>"[^"]+"\})/);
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
        const helper = workbench.match(/function XEs\(t\)\{[^{}]*\}async function cUi\(t,e\)\{[\s\S]*?\}var HEs;/);
        assert.ok(helper, 'production Notification.requestPermission helper was not found');
        const runtime = createNotificationRuntime();
        let notify;
        assert.doesNotThrow(() => {
            notify = vm.runInNewContext(`${helper[0].replace(/var HEs;$/, '')}; cUi`, runtime.context);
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
