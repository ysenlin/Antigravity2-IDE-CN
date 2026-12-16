'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { compileHubSource, createHubLoader } = require('../hub_loader');
const { FRONTEND_PROFILES, sha } = require('../managed_agy');
const { loadRuleSet } = require('../rules_loader');

const sourceSha256 = 'a389c23caf6e85c90bd2ecc427cd01c463abdfa788fc6a728538777e60a2619f';
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web_1531;
const profile = FRONTEND_PROFILES.find(entry => entry.sourceSha256 === sourceSha256);
const samplePath = process.env.ANTIGRAVITY_HUB_1531_SAMPLE;

function compileSample() {
    const candidate = compileHubSource(fs.readFileSync(samplePath), rules, sourceSha256, rules.map(() => 1));
    assert.equal(sha(candidate), profile.cacheSha256);
    return candidate.toString('utf8');
}

function fragment(source, start, end) {
    const from = source.indexOf(start);
    assert.ok(from >= 0, start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(to >= 0, end);
    return source.slice(from, to);
}

test('1.5.31 matches the reviewed rules and keeps the previous 1.5.30 cache identity', () => {
    assert.equal(profile.rulesModule, 'agy_hub_web_1531');
    assert.equal(sha(JSON.stringify(rules)), profile.rulesSha256);
    assert.ok(FRONTEND_PROFILES.some(p => p.rulesModule === 'agy_hub_web_1530'
        && p.cacheSha256 === '1498e488149a3cdaf37a17b24f04a7bdf56857712f9e1d034292698086be847a'));
    assert.throws(() => compileHubSource(Buffer.from('different source'), rules, sourceSha256), /source identity/);
});

test('1.5.31 injected expressions retain the verified enclosing bindings', () => {
    require('./hub_rule_identifiers')(rules, new Map([
        ['var L=(A?"Rejected":q?"Canceled":G?"Interrupted":void 0)||(l&&J==="Running"?"Ran":J);l=f?.interaction', new Set(['c', 'O', 'p', 'D'])],
        ['return H.createElement(c4,{key:Sa.id,name:ab,description:Ua.description,logo:Ua.logo,userCount:Sa.isSkill?', new Set(['h', 'g', 'hb'])],
    ]));
});

test('1.5.31 production loader serves the bound compiled bytes over loopback', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.31 HTTP frontend required');
    const candidate = Buffer.from(compileSample());
    const loader = createHubLoader({ report: false, managedRuntime: {
        acquire: async () => ({ path: samplePath, candidate }),
        revalidate: async file => assert.equal(file, samplePath),
    } }, require, { checkOwner: async () => 'fixture-owner' });
    t.after(() => loader.dispose());
    const origin = 'http://127.0.0.1:12345';
    const { redirectURL } = await new Promise(resolve => loader.redirect({
        url: origin + '/main.js?v=a389c23c', frame: { url: origin + '/settings' },
        method: 'GET', resourceType: 'script',
    }, resolve));
    const response = await fetch(redirectURL);
    assert.equal(response.status, 200);
    assert.equal(sha(Buffer.from(await response.arrayBuffer())), profile.cacheSha256);
});

test('[hub-upgrade:hardcoded-ui] official agy 1.5.31 localizes remaining hardcoded UI branches without breaking values or callbacks', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.31 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:hardcoded-ui/settings-and-presets]', () => {
        // FGc matches backend suffixes in English. Only the separate gV display path is localized.
        const modelName = vm.runInNewContext([
            fragment(candidate, 'function FGc(', 'var HGc='),
            fragment(candidate, 'function _agZhEffortLabel(', 'function QGc('),
            fragment(candidate, 'function SGc(', 'function VGc('),
            'UGc',
        ].join('\n'), {
            OGc: a => ({ name: a.label }), PGc: () => undefined, YU: () => undefined,
            ZU: new Map(), TGc: /-(none|low|medium|high|xhigh|max)$/,
            chrome: { i18n: { getMessage: id => id === '7804136739694774178' && '高' } },
        });
        for (const label of ['Unknown model High', 'Unknown model (HIGH)', 'Unknown model']) {
            assert.equal(modelName({ label, modelId: 'unknown-high' }), 'Unknown model 高');
        }
        assert.equal(modelName({ label: 'High Fidelity', modelId: 'unknown' }), 'High Fidelity');

        const workspacePresets = vm.runInNewContext(
            `${fragment(candidate, 'function CNc(', 'function ENc(')};({ label: CNc, desc: DNc })`
        );
        assert.equal(workspacePresets.label('newWorkspace'), '新建工作区');
        assert.equal(workspacePresets.label('noProject'), '无项目');
        assert.equal(workspacePresets.label('lastWorkspace'), '上次的工作区');
        assert.equal(workspacePresets.desc('noProject'), '不使用工作区开始，适合常规问题。');
        assert.ok(candidate.includes('label:"启用终端沙箱"'));
        assert.ok(candidate.includes('label:"终端命令自动执行"'));
        assert.ok(candidate.includes('label:"启用远程控制"'));
    });

    await t.test('[hub-check:hardcoded-ui/time-and-updates]', () => {
        const updateLabel = vm.runInNewContext(`${fragment(candidate, 'function fAa(', 'function gAa(')};fAa`);
        assert.equal(updateLabel('available for download'), '有可用更新');
        assert.equal(updateLabel('downloading'), '正在下载更新');
        assert.equal(updateLabel('ready'), '重启以更新');

        const relTime = vm.runInNewContext(
            `${fragment(candidate, 'var xbb=', '}};')}}} ;${fragment(candidate, 'var Cbb={code:"en-US"', ',formatLong:')}};Cbb.formatDistance`
        );
        assert.equal(relTime('xMinutes', 3, { addSuffix: true, comparison: -1 }), '3 分钟前');
        assert.equal(relTime('xHours', 2, { addSuffix: true, comparison: 1 }), '2 小时后');
    });

    await t.test('[hub-check:hardcoded-ui/side-panel-and-errors]', () => {
        const mainPart = candidate.slice(candidate.indexOf('(function(){'));
        const failure = fragment(mainPart, 'return y.success===!1?(g(fh.PLUGIN_DELETE_FAILED', '}let v=Ac(O.PluginItemSchema');
        const log = [];
        const render = vm.runInNewContext('(y)=>{' + failure + '}', {
            g: (_, error) => log.push(error.message), fh: {},
            chrome: { i18n: { getMessage: id => id === '9052080235966678387' && '未能删除插件。' } },
        });
        assert.equal(render({ success: false }), '未能删除插件。');
        assert.equal(render({ success: false, message: 'specific detail' }), 'specific detail');
        assert.equal(render({ success: true }), null);
        assert.deepEqual(log, ['Failed to delete plugin.', 'specific detail']);
        assert.equal(mainPart.split('"Failed to delete plugin."').length, 2);
        assert.ok(!mainPart.includes('"Archive Workspace"'));
        const waiting = vm.runInNewContext(fragment(mainPart, 'function dGa(', 'function eGa(') + ';dGa', {
            aq: a => a.sensitive, bq: a => a.computer, cGa: () => false,
        });
        const permission = value => waiting({ summary: { waitingSteps: [
            { step: { requestedInteraction: { interaction: { case: 'permission', value } } } },
        ] } });
        assert.deepEqual({ ...permission({ sensitive: true }) }, {
            label: '敏感操作确认', detail: '打开以审查并确认', canInlineApprove: false,
        });
        assert.equal(permission({ computer: true }).canInlineApprove, false);
        assert.deepEqual({ ...permission({ resource: { action: 'read', target: 'Docs/High' } }) }, {
            label: '权限：read', detail: 'Docs/High', canInlineApprove: true,
        });
        assert.ok(mainPart.includes('"aria-label":"放大",title:"放大",className:"zoom-button zoom-button-in","data-testid":"toolbar-zoom-in"'));
        assert.ok(mainPart.includes('prefix:l?"正在提问":"已提问",content:`${a.length} 个问题`'));
        assert.ok(!mainPart.includes('showUploadError?.("Maximum number of attachments reached")'), 'attachment limit error must be localized');
        assert.ok(!mainPart.includes('newTabLabel:"New Browser"'), 'side-panel New Browser labels must be localized');
        assert.ok(!mainPart.includes('paneTitle:"Browser"'), 'side-panel Browser paneTitle must be localized');
        assert.ok(!mainPart.includes('"Browser is disabled by administrator"'), 'browser disabled errors must be localized');
        assert.ok(mainPart.includes('title:k?a?"智能体":"浏览器":"本机"'));
        assert.ok(mainPart.includes('qo("已复制到剪贴板")'));
        assert.ok(mainPart.includes('d.push({title:"最近文件",items:t})'));
    });
});

test('[hub-upgrade:tool-cards] official agy 1.5.31 localizes tool status and summary renderers', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.31 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:tool-cards/zod-status-and-summaries]', () => {
        const toolRenderers = vm.runInNewContext(
            `({${fragment(candidate, 'runCommand:function(a){var b=ig(a);', ',generic:function')}})`,
            { ig: x => x, u3: () => '', CN: () => false }
        );
        assert.equal(
            toolRenderers.runCommand({ step: { case: 'runCommand', value: { commandLine: 'npm test' } }, metadata: { toolSummary: '运行测试' } }),
            '已运行命令：运行测试 (`npm test`)'
        );
        assert.equal(
            toolRenderers.mcpTool({ step: { case: 'mcpTool', value: { serverName: 'context7', toolCall: { name: 'query-docs' } } }, metadata: {} }),
            '已使用 MCP 工具：context7/query-docs'
        );
        assert.equal(
            toolRenderers.generateImage({ step: { case: 'generateImage', value: { prompt: 'logo' } } }),
            '已生成图片：“logo”'
        );

        // Verify the status label against O.CortexStepStatus while retaining the raw protocol value.
        const zodStatusFragment = fragment(
            candidate,
            'D=A?chrome.i18n.getMessage("8414797597294809934")',
            'l=f?.interaction'
        );
        const evalZodStatus = vm.runInNewContext(
            `(function({ A, q, G, l, J, p, c }) {
                const O = { CortexStepStatus: { RUNNING: 1, DONE: 2, CANCELED: 3, INTERRUPTED: 4 } };
                const chrome = { i18n: { getMessage: id => ({
                    '8414797597294809934': '已拒绝',
                    '2997875595118291487': '已取消',
                    '2149835216067769776': '已中断',
                    '7756960321360462856': '已运行',
                })[id] } };
                let D;
                ${zodStatusFragment}
                return { D, K: L };
            })`
        );
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Running', p: 'run_command', c: 1 }) }, { D: '正在运行命令', K: 'Running' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Ran', p: 'run_command', c: 2 }) }, { D: '已运行命令', K: 'Ran' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Read', p: 'read_file', c: 2 }) }, { D: '已读取文件', K: 'Read' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Edited', p: 'edit_file', c: 2 }) }, { D: '已编辑文件', K: 'Edited' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: false, l: false, J: 'Wrote', p: 'write_file', c: 2 }) }, { D: '已写入文件', K: 'Wrote' });
        assert.deepEqual({ ...evalZodStatus({ A: false, q: false, G: true, l: false, J: 'Running', p: 'run_command', c: 4 }) }, { D: '已中断', K: 'Interrupted' });
    });

    await t.test('[hub-check:tool-cards/step-summaries-duration-and-approvals]', () => {
        // 1. Duration formatter rA + step noun / perm helpers
        const yzFrag = fragment(candidate, '_agZhStepNoun=n=>', ';var ddb=()=>');
        const yzEnv = vm.runInNewContext(`var ${yzFrag};({ rA, _agZhStepNoun, _agZhPermNames })`);
        assert.equal(yzEnv.rA(45000), '45 秒');
        assert.equal(yzEnv.rA(300000), '5 分钟');
        assert.equal(yzEnv.rA(3900000), '1 小时 5 分钟');
        assert.equal(yzEnv.rA(90060000), '1 天 1 小时 1 分钟');
        assert.equal(yzEnv._agZhStepNoun('file'), '文件');
        assert.equal(yzEnv._agZhStepNoun('artifacts'), '产物');
        assert.equal(yzEnv._agZhPermNames.read_file, '读取文件');

        // 2. Collapsed step-group summary mCd ("Explored file, ran commands, edited file" / "Ran commands")
        const mCdFrag = fragment(candidate, 'function mCd({steps:a', 'function nCd(a)');
        const mCd = vm.runInNewContext(`${mCdFrag};mCd`, {
            kCd: () => true,
            rX: step => step.kind,
            rTc: steps => steps[0]?.noun || '',
            _agZhStepNoun: yzEnv._agZhStepNoun,
            chrome: { i18n: { getMessage: () => '已完成' } },
        });
        assert.equal(
            mCd({ steps: [{ kind: 'other', noun: 'file' }, { kind: 'terminal' }, { kind: 'terminal' }, { kind: 'edit', noun: 'file' }], isRunning: false }),
            '已探索文件、已运行命令、已编辑文件'
        );
        assert.equal(mCd({ steps: [{ kind: 'terminal' }, { kind: 'terminal' }], isRunning: false }), '已运行命令');
        assert.equal(mCd({ steps: [{ kind: 'other', noun: 'artifact' }, { kind: 'edit', noun: 'artifact' }], isRunning: false }), '已探索产物、已编辑产物');

        // 3. Complete NFd + codeAction + viewFile step summary renderers
        const tcdFrag = fragment(candidate, 'var NFd={', 'function OFd(');
        const NFd = vm.runInNewContext(`${tcdFrag};NFd`, { M3: uri => uri });
        assert.equal(NFd.grepSearch({ query: 'foo' }), '已搜索 “foo”');
        assert.equal(NFd.find({ pattern: '*.js' }), '已搜索文件：*.js');
        assert.equal(NFd.codeSearch({ query: 'bar' }), '代码搜索：“bar”');
        assert.equal(NFd.internalSearch({ query: 'baz' }), '内部搜索：“baz”');
        assert.equal(NFd.listDirectory({ directoryPathUri: 'src' }), '已列出目录 src');
        assert.equal(NFd.browserSubagent({ taskName: 'login' }), '浏览器任务：“login”');
        assert.equal(NFd.openBrowserUrl({ url: 'https://example.com' }), '已打开浏览器：https://example.com');
        assert.equal(NFd.readUrlContent({ url: 'https://example.com' }), '已读取网址：https://example.com');
        assert.equal(NFd.searchWeb({ query: 'docs' }), '已搜索网页：“docs”');
        assert.equal(NFd.invokeSubagent({ subagentName: 'reviewer' }), '已调用子智能体：reviewer');
        assert.equal(NFd.gitCommit(), 'Git 提交');

        const fileRenderers = vm.runInNewContext(
            `({${fragment(candidate, 'codeAction:function(a){a=ig(a);if(a.step.case!=="codeAction"', ',runCommand:function')}})`,
            { ig: x => x, EN: a => a.path, M3: p => p, ix: n => String(n) }
        );
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'createFile' } } } } }), '已创建 a.js');
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'deleteFile' } } } } }), '已删除 a.js');
        assert.equal(fileRenderers.codeAction({ step: { case: 'codeAction', value: { path: 'a.js', actionSpec: { spec: { case: 'edit' } } } } }), '已编辑 a.js');
        assert.equal(fileRenderers.viewFile({ step: { case: 'viewFile', value: { absolutePathUri: 'b.js', startLine: 1, endLine: 20 } } }), '已查看 b.js:1-20');

        // 4. Step progress counters, progress updates collapsible & waiting approval text
        assert.ok(candidate.includes('a=[g>0?`${f}/${g} 步`:"",k>0?`${k} 项失败`:"",h>0?`${h} 项已跳过`:""]'));
        assert.ok(candidate.includes('"aria-label":`已完成 ${P.done}/${P.total} 步`'));
        assert.ok(candidate.includes('ca=ha?`${ca} 个浏览器步骤`:FBd(ca)'));
        assert.ok(candidate.includes('q=h>n?q(`仅显示最近 ${r.length} 个浏览器步骤`):null'));
        assert.ok(candidate.includes('u=`${u} 条更新`;r=r>0?`已工作 ${rA(r)} \\u00b7 ${u}`:u;'));
        assert.ok(candidate.includes('if(b)return{text:`等待批准${_agZhPermNames[b]??"访问"}${g?.target?`：${g.target}`:""}`,action:b,toolName:a'));
    });
});

test('[hub-upgrade:dynamic-prelude] official agy 1.5.31 preserves __agFrontendText prelude and quota helpers without window side effects', async t => {
    if (!samplePath) return t.skip('explicit clean agy 1.5.31 HTTP frontend required');
    const candidate = compileSample();

    await t.test('[hub-check:dynamic-prelude/quota-and-no-side-effects]', () => {
        const prelude = candidate.slice(0, candidate.indexOf('(function(){'));
        assert.ok(prelude.includes('const __agFrontendText'), 'compiled candidate must include __agFrontendText prelude');

        const origNotification = function OrigNotification() {};
        const fakeWindow = { Notification: origNotification };
        const ctx = vm.createContext({ window: fakeWindow });
        vm.runInContext(
            `${prelude}
            globalThis.__quota = __agFrontendText.quota("Your plan's baseline quota will refresh in 2 hours.");
            globalThis.__quotaUnknown = __agFrontendText.quota("custom server message");
            globalThis.__quotaLabelDynamic = __agFrontendText.quotaLabel("Gemini Models Five Hour Limit Remaining");
            `,
            ctx
        );
        assert.equal(fakeWindow.Notification, origNotification);
        assert.equal(ctx.__quotaUnknown, 'custom server message');
        assert.match(ctx.__quotaLabelDynamic, /5 小时限额剩余/);
        assert.match(ctx.__quota, /2 小时\s*后刷新/);
    });

    await t.test('[hub-check:dynamic-prelude/model-slash-quota-plan-marketplace]', () => {
        // 1. Model effort, badge, quota groups, plan text
        const helperBlock = fragment(candidate, 'function _agZhEffortLabel(label)', 'function gV(a,b,c)');
        const helpers = vm.runInNewContext(`${helperBlock};({
            effort: _agZhEffortLabel,
            badge: _agZhModelBadge,
            quotaGroups: _agZhQuotaGroups,
            quotaDesc: _agZhQuotaDesc,
            planText: _agZhPlanText,
            upgradeBtn: _agZhUpgradeBtn,
            accTitle: _agZhAccTitle,
        })`);
        assert.deepEqual(['Low', 'Medium', 'High', 'Max', 'Custom'].map(helpers.effort), ['低', '中', '高', '最高', 'Custom']);
        assert.equal(helpers.badge({ tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' }).tagTitle, '新功能');
        assert.equal(helpers.badge({ tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' }).tagDescription, '适合大多数深入推理和复杂问题。');
        assert.equal(helpers.quotaGroups.get('Gemini Models'), 'Gemini 模型');
        assert.equal(helpers.quotaGroups.get('Claude and GPT models'), 'Claude 和 GPT 模型');
        assert.equal(helpers.quotaDesc('Models within this group: Gemini 4 Neon, Gemini 4 Carbon'), '此分组包含的模型：Gemini 4 Neon, Gemini 4 Carbon');
        assert.equal(helpers.planText('You are subscribed to the best Google AI plan.'), '您已订阅最高级别的 Google AI 套餐。');
        assert.equal(helpers.upgradeBtn('Upgrade to AI Ultra'), '升级到 AI Ultra');
        assert.equal(helpers.accTitle({ key: 'skill_used', title: 'Skills Used' }), '已用技能');
        assert.equal(helpers.accTitle({ key: 'other', title: 'Skills Used' }), 'Skills Used');

        // 2. Built-in slash command descriptions (system-only, preserves user/plugin commands)
        const slashBlock = fragment(candidate, 'const _agZhSystemCommands=new Map(', 'function iWb(a)');
        const slashFn = vm.runInNewContext(`${slashBlock};_agZhSystemCommandDescription`, {
            gWb: { getItemLabel: () => '' },
            I: { SlashCommandType: { SYSTEM: 1, SKILL: 2 } },
        });
        assert.equal(slashFn({ title: 'goal', description: 'Run until the specified goal is completely finished.', info: { name: 'goal', type: 1 } }), '持续运行，直到完成指定目标。');
        assert.equal(slashFn({ title: 'grill-me', description: 'Interview me to align on a plan.', info: { name: 'grill-me', type: 1 } }), '通过提问与我对齐计划。');
        assert.equal(slashFn({ title: 'goal', description: 'Custom user command', info: { name: 'goal', type: 1, definitionPath: '/user/goal.md' } }), 'Custom user command');

        // Execute the command factory and the actual dual-language search branch together.
        const commands = vm.runInNewContext(fragment(candidate, 'var gWb={getItemLabel:', 'function jWb(') + ';({build:iWb, search:dM})', {
            O: {}, I: { SlashCommandType: { SYSTEM: 1 } }, Mh: 'slash', vc: (_, type) => type === 'slash',
            Ac: (_, item) => item, XIb: () => null, Ahb: items => items, eWb: query => query,
            bM: class {
                constructor(item, args, description, label) { Object.assign(this, { item, description, label }); }
                getRenderInfo() { return { label: this.label, description: { text: this.description } }; }
            },
            aWb: (item, query, _, adapter) => ({ score: adapter.getItemDescription(item)?.includes(query) ? 10 : 0 }),
        });
        const info = Object.freeze({ name: 'goal', type: 1 });
        const [item] = commands.build([{ info, title: 'goal', description: 'Run until the specified goal is completely finished.' }]);
        assert.equal(item.description, '持续运行，直到完成指定目标。');
        for (const query of ['持续运行', 'specified goal']) {
            assert.equal(commands.search([item], query, {}, false)[0].item.scopeItem.value.info, info);
        }
        assert.equal(commands.search([item], 'absent', {}, false).length, 0);
    });
});
