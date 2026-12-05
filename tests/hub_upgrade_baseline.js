'use strict';

const assert = require('node:assert/strict');

module.exports = {
    'login-and-environment': {
        'login-copy'({ candidate }) {
            assert.match(candidate, /继续使用 Google/);
            assert.match(candidate, /登录遇到问题/);
        },
        'environment-credentials'({ candidate, credentialBindings }) {
            const { addButton, addArgument, isVariable, removeButton, removing, deleteNotice } = credentialBindings;
            const addControl = /"add-env-var-button":"add-network-secret-button",\s*onClick:\(\)=>\s*\{([\w$]+)\(([\w$]+)\)\}\},([\w$]+)\?"\+ 添加变量":"\+ 添加密钥"/;
            assert.deepEqual(addControl.exec(candidate)?.slice(1), [addButton, addArgument, isVariable]);
            assert.ok(candidate.includes(`onSubmit:()=>{${removeButton}()},title:${removing}?.kind==="raw_secret"?"删除环境变量":"删除网络密钥"`));
            assert.ok(candidate.includes(deleteNotice ?? `null,${removing}?.label),"吗？密钥删除后无法恢复。"`));
        },
    },
    'settings-controls': {
        'labels'({ view }) {
            assert.equal(view.screen('Notifications'), '通知');
            assert.equal(view.screen('Provide Feedback'), '提交反馈');
            assert.equal(view.section('Browser Subagent'), '浏览器子智能体');
            assert.equal(view.settingLabel('Enable notifications for agent'), '启用智能体通知');
            assert.equal(view.settingLabel('Enable sounds for agent'), '启用智能体提示音');
            assert.equal(view.settingLabel('Unrecognized plugin settings'), 'Unrecognized plugin settings');
        },
        'bilingual-search'({ view }) {
            const settingsEntry = { screen: 'Browser', label: 'Browser JavaScript execution policy',
                section: 'Browser Subagent', targetSection: 'browserJsExecutionPolicy' };
            const screenEntry = { screen: 'Appearance', label: '外观' };
            assert.equal(view.search([settingsEntry, screenEntry], '浏览器 JavaScript 执行策略')[0], settingsEntry);
            assert.equal(view.search([screenEntry], 'Appearance')[0], screenEntry);
            assert.equal(view.search([screenEntry], '外观')[0], screenEntry);
            assert.equal(view.breadcrumb(settingsEntry), '浏览器 › 浏览器子智能体');
        },
        'dropdown-and-telemetry'({ view, saved, events }) {
            const optionLabels = new Map([[0, 'Disabled'], [1, 'Request Review'], [2, '已禁用']]);
            const setting = view.setting({
                settingKey: 'browserJsExecutionPolicy', label: 'Browser JavaScript execution policy',
                options: [0, 1, 2], resolveOptionToString: option => optionLabels.get(option),
            });
            assert.equal(setting.props.label, '浏览器 JavaScript 执行策略');
            const dropdownProps = setting.component(setting.props).props.rightElement.props;
            if (typeof dropdownProps.displayResolver === 'function') {
                const select = view.dropdown(dropdownProps);
                assert.equal(select.props.value, 'Disabled');
                assert.equal(select.children[0].children[0].children[0].children[0], '已禁用');
                assert.deepEqual(Array.from(select.children[1].children[0], item => [item.props.value, item.children[0]]),
                    [['Disabled', '已禁用'], ['Request Review', '请求审查'], ['已禁用', '已禁用']]);
                select.props.onValueChange('Request Review');
            } else {
                assert.equal(dropdownProps.value, '0');
                assert.deepEqual(dropdownProps.options.map(item => [item.value, item.label]),
                    [['0', '已禁用'], ['1', '请求审查'], ['2', '已禁用']]);
                dropdownProps.onValueChange('1');
            }
            assert.deepEqual(saved, [['browserJsExecutionPolicy', 1]]);
            assert.deepEqual(JSON.parse(JSON.stringify(events)),
                [['SETTING_CHANGED', { extra: { setting: 'Browser JavaScript execution policy', value: 'Request Review' } }]]);
        },
    },
    'model-selector': {
        'badges-and-custom-labels'({ view }) {
            const official = { modelId: 'gemini-4-neon-high', value: 17, label: 'Gemini 4 Neon (High)',
                tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' };
            const custom = { ...official, isCustom: true };
            const unknown = { ...official, modelId: 'provider-model-high', tagTitle: 'Leaving Soon' };
            assert.equal(view.label(official), 'Gemini 4 Neon（高）');
            assert.equal(view.badge(official).tagTitle, '新');
            assert.equal(view.badge(official).tagDescription, '适合大多数深入推理和复杂问题。');
            assert.equal(view.badge({ ...official, tagDescription: 'Other text' }).tagDescription, 'Other text');
            assert.equal(view.label(custom), custom.label);
            assert.equal(view.badge(custom), custom);
            assert.equal(view.badge(unknown), unknown);
            const carbon = { modelId: 'gemini-4-carbon-disabled', value: 1670, label: 'Gemini 4 Carbon',
                disabled: true, tagTitle: 'Unavailable',
                tagDescription: 'Gemini 4 Carbon is currently available to Ultra plan subscribers.' };
            assert.equal(view.badge(carbon).tagTitle, '不可用');
            assert.equal(view.badge({ ...carbon, value: 1 }).tagTitle, 'Unavailable');
            const sonnet = { modelId: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 Medium', tagTitle: 'New' };
            const flash = { modelId: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)', tagTitle: 'Leaving Soon' };
            const gptOss = { value: 342, label: 'GPT-OSS 120B (Medium)', tagTitle: 'Notice' };
            assert.equal(view.label(sonnet), 'Claude Sonnet 5.5（中）');
            assert.equal(view.badge(sonnet).tagTitle, '新');
            assert.equal(view.badge(flash).tagTitle, '即将下线');
            assert.equal(view.label(gptOss), 'GPT-OSS 120B（中）');
            assert.equal(view.badge(gptOss).tagTitle, '提示');
            assert.equal(view.badge({ ...gptOss, value: 0 }).tagTitle, 'Notice');
            const featuredCarbon = { modelId: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon Medium',
                tagTitle: 'New', tagDescription: 'For your hardest, long-horizon tasks' };
            assert.equal(view.badge(featuredCarbon).tagDescription, '适用于最困难的长周期任务。');
            const flashDetails = { ...flash,
                tagDescription: 'Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.' };
            assert.equal(view.badge(flashDetails).tagDescription,
                '使用 Gemini 4 Hydrogen 可获得更好的质量，同时消耗更少额度。将于 11 月 30 日下线。');
            const gptOssDetails = { ...gptOss, tagDescription: 'GPT-OSS will be removed from Antigravity on November 30, 2026.' };
            assert.equal(view.badge(gptOssDetails).tagDescription, 'GPT-OSS 将于 2026 年 11 月 30 日从 Antigravity 移除。');
            assert.equal(view.badge({ ...gptOssDetails, value: 0 }).tagDescription, gptOssDetails.tagDescription);
            assert.equal(view.badge({ ...featuredCarbon, isCustom: true }).tagDescription, featuredCarbon.tagDescription);
            const argon = { modelId: 'gemini-4-argon-medium', label: 'Gemini 4 Argon (Medium)', tagTitle: 'Leaving Soon',
                tagDescription: 'The original Gemini 4 model for advanced workflows. Leaving on Nov 30.' };
            assert.equal(view.badge(argon).tagDescription, '初代 Gemini 4 模型，适用于高级工作流。将于 11 月 30 日下线。');
            const otherDate = { ...argon, tagDescription: argon.tagDescription.replace('Nov 30', 'Dec 1') };
            assert.equal(view.badge(otherDate).tagDescription, otherDate.tagDescription);
            assert.equal(view.badge({ ...argon, isCustom: true }).tagDescription, argon.tagDescription);
        },
        'effort-and-selection'({ view, providerGroups, picked }) {
            const official = { modelId: 'gemini-4-neon-high', value: 17, label: 'Gemini 4 Neon (High)',
                tagTitle: 'New', tagDescription: 'For most deep reasoning and complex problems' };
            const custom = { ...official, isCustom: true };
            const unknown = { ...official, modelId: 'provider-model-high', tagTitle: 'Leaving Soon' };
            const flash = { modelId: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)', tagTitle: 'Leaving Soon' };
            const providerIndex = {};
            providerGroups.set(providerIndex, {
                groupsByKey: new Map([['partner', { labels: new Map([['high', 'High']]) }]]),
            });
            assert.equal(view.effort('high', providerIndex, unknown, true), 'High');
            assert.equal(view.effort('high', providerIndex, official, false), 'High');
            assert.equal(view.effort('high', providerIndex, official, true), '高');
            assert.equal(view.effort('high', providerIndex, flash, true), '高');
            assert.equal(view.effort('high', {}, custom, true), 'High');

            const menu = view.picker({ rows: [
                { kind: 'model', option: official },
                { kind: 'family', groupKey: 'gemini-4-neon', group: {
                    base: 'Gemini 4 Neon', byEffort: new Map([['high', official]]), efforts: ['high'],
                } },
            ], onPick: model => picked.push(model) });
            const [row, family] = menu.children[1];
            assert.equal(row.props['data-model-label'], official.label);
            const rowLabel = row.children.find(child => child?.component === 'span') ?? row.children[0];
            assert.equal(rowLabel.children[0], 'Gemini 4 Neon（高）');
            row.props.onClick({});
            const radioGroup = family.children[1].children[0];
            const effortOption = radioGroup.children[0][0];
            assert.equal(effortOption.props.value, 'high');
            assert.equal(effortOption.children[0].props['data-effort'], 'high');
            assert.equal(effortOption.children[0].children[0], '高');
            radioGroup.props.onValueChange('high');
            assert.deepEqual(picked, [official, official]);
            assert.equal(picked[0], official);
            assert.equal(picked[1], official);
        },
    },
    'conversation-time': {
        'relative-time'({ view: { compactTime, replyTime }, FixedDate, now }) {
            const before = milliseconds => new FixedDate(now - milliseconds);
            const beforeDays = count => {
                const date = new FixedDate(now);
                date.setDate(date.getDate() - count);
                return date;
            };
            const hour = 60 * 60 * 1000;
            assert.equal(compactTime(beforeDays(18)), '18 天');
            assert.equal(compactTime(beforeDays(19)), '19 天');
            assert.equal(replyTime(beforeDays(10)), '10 天前');
            assert.equal(compactTime(before(5000)), '刚刚');
            assert.equal(replyTime(before(5000)), '刚刚');
            assert.equal(replyTime(before(hour - 1000)), '60 分钟前');
            assert.equal(replyTime(before(hour)), '1 小时前');
            assert.equal(replyTime(beforeDays(45)), '2 个月前');
            assert.equal(replyTime(beforeDays(395)), '1 年前');
            assert.equal(replyTime(new FixedDate(now + 2 * hour)), '2 小时后');
        },
        'absolute-timezone'({ view: { absoluteTime }, FixedDate, now }) {
            assert.equal(absoluteTime.resolvedOptions().timeZone, new Intl.DateTimeFormat().resolvedOptions().timeZone);
            assert.ok(absoluteTime.format(new FixedDate(now - 3_600_000)).includes('11月25日'));
        },
    },
    'conversation-controls': {
        'overview-labels'({ candidate, title }) {
            assert.equal(title({ key: 'skill_used', title: 'Skills Used' }), '已用技能');
            assert.equal(title({ key: 'external', title: 'Skills Used' }), 'Skills Used');
            assert.equal(title({ key: 'skill_used', title: 'Provider title' }), 'Provider title');
            assert.ok(candidate.includes('label:"拉取请求",persistentKey:"conversationDecorationPullRequests"'));
            assert.ok(candidate.includes('"aria-label":"自定义栏目","data-testid":"overview-panel-customize-trigger"'));
            assert.ok(candidate.includes('type:"sideQuestionView",id:"side-question",title:"分支提问"'));
        },
        'pin-and-feedback'({ candidate, pinIcon, pinVar = 'D', pinSessionVar = 'L' }) {
            const label = 'label:`${' + pinVar + '?"取消固定":"固定"}${' + pinSessionVar + '?"此会话":""}`,';
            assert.ok(candidate.includes(label + `icon:${pinIcon}(${pinVar}?"keep_off":"keep"),testId:"conversation-pin-menu-item"`));
            assert.ok(candidate.includes('{id:f,place:"top-start"},r?"已复制":"复制"'));
            assert.ok(candidate.includes('{id:d,place:"top-start"},"差评"'));
        },
    },
    'tool-cards': {
        'duration-and-summary'({ view }) {
            const path = 'file:///tmp/English%20Fixture/probe.txt';
            const file = { category: 'other', step: { case: 'viewFile', value: { absolutePathUri: path } } };
            const command = { category: 'terminal', step: { case: 'runCommand', value: {
                commandLine: 'printf "%s" "Original payload"',
            } } };
            assert.equal(view.workLabel({ durationMs: 5000 }), '已工作 5 秒');
            assert.equal(view.workLabel({ active: true, durationMs: 5000 }), '正在工作');
            assert.equal(view.duration(60_000), '1 分钟');
            assert.equal(view.duration(3_660_000), '1 小时 1 分钟');
            assert.equal(view.duration(90_060_000), '1 天 1 小时 1 分钟');
            assert.equal(view.summary({ steps: [file, command], isRunning: false }), '已探索文件，已运行命令');
            assert.equal(view.summary({ steps: [file, { ...command, error: 'Provider error' }], isRunning: false }), '已探索文件');
            assert.equal(view.summary({ steps: [file], isRunning: true, focus: 'Provider focus' }), 'Provider focus');
            assert.equal(view.background({ taskTitles: [], subagents: 'uncounted' }), '后台工作');
            assert.equal(view.background({ taskTitles: ['Index A', 'Watch /repo', 'third task'], subagents: 2 }),
                '2 个子智能体 和 3 项后台任务：Index A, Watch /repo，另有 1 项');
        },
        'command-and-provider-payload'({ view }) {
            const command = { category: 'terminal', step: { case: 'runCommand', value: {
                commandLine: 'printf "%s" "Original payload"',
            } } };
            assert.equal(view.runCommand(command), '运行命令：`printf "%s" "Original payload"`');
            assert.equal(view.mcpTool({ step: { case: 'mcpTool', value: {
                serverName: 'Server A', toolCall: { name: 'lookup' },
            } } }), '使用 MCP 工具：Server A/lookup');
        },
        'approval-and-status'({ view, status, operations }) {
            assert.equal(view.state(status.ERROR, false), '出错');
            assert.equal(view.state(status.CANCELED, false), '已取消');
            assert.equal(view.state(status.ERROR, true), '已拒绝');
            const approval = view.approvalCard({ sourceTrajectoryStepInfo: { cascadeId: 'c', trajectoryId: 't', stepIndex: 17 },
                sendInteraction: (...args) => operations.push(args) });
            assert.match(JSON.stringify(approval), /确认是否执行此步骤/);
            const buttons = approval.children[0].children[1].children;
            assert.deepEqual(buttons.map(button => button.children[0]), ['拒绝', '确认']);
            buttons[0].props.onClick({ stopPropagation() {}, preventDefault() {} });
            buttons[1].props.onClick({ stopPropagation() {}, preventDefault() {} });
            assert.deepEqual(operations.map(([cascade, trajectory, step, interaction]) =>
                [cascade, trajectory, step, interaction.case, interaction.value.confirm]), [
                ['c', 't', 17, 'browserAction', false], ['c', 't', 17, 'browserAction', true],
            ]);
        },
        'visible-tool-text'({ candidate, toolBindings }) {
            const { fileCard, commandStatus, permissionNames } = toolBindings;
            assert.ok(candidate.includes(`prefix:k?"正在分析":"已分析",content:F.createElement(${fileCard},{className:"text-muted-foreground",fileUri:d,startLine:f,endLine:g`));
            assert.ok(candidate.includes(`(l&&${commandStatus}==="Running"?"已运行":${commandStatus})`));
            assert.ok(candidate.includes('`正在请求${' + permissionNames + '[q]??"访问"}权限：${r}`'));
            assert.ok(!candidate.includes('`Requesting permission to ${(' + permissionNames + '[q]'));
        },
    },
    'model-quota': {
        'groups-and-buckets'({ render }) {
            const english = 'You have used some of your weekly limit, it will fully refresh in 6 days, 15 hours.';
            const bucket = { bucketId: 'weekly', displayName: 'Weekly Limit Remaining', remaining: 0.98, description: english };
            const group = { displayName: 'Gemini Models', buckets: [bucket] };
            const localizedGroup = render({ group });
            assert.equal(localizedGroup.props.title.children[0].children[0], 'Gemini 模型');
            const [localizedBucket] = localizedGroup.children[0].children[1];
            assert.equal(localizedBucket.props.label, '每周剩余额度');
            assert.equal(localizedBucket.props.refreshText, '已使用部分每周额度，将在 6 天 15 小时后完全恢复。');
            assert.equal(localizedBucket.props.remainingFraction, 0.98);
            assert.equal(localizedBucket.props.key, 'weekly');
        },
        'quota-refresh-and-provider-fallback'({ render }) {
            const english = 'You have used some of your weekly limit, it will fully refresh in 6 days, 15 hours.';
            const bucket = { bucketId: 'weekly', displayName: 'Weekly Limit Remaining', remaining: 0.98, description: english };
            const group = { displayName: 'Gemini Models', buckets: [bucket] };
            const hourly = 'You have used some of your 5-hour limit, it will fully refresh in 1 hour, 1 minute.';
            const view = description => render({ group: { ...group, buckets: [{ ...bucket,
                displayName: 'Five Hour Limit Remaining', description }] } }).children[0].children[1][0].props;
            assert.equal(view(hourly).refreshText, '已使用部分五小时额度，将在 1 小时 1 分钟后完全恢复。');
            assert.equal(view(english).refreshText, english);
            assert.equal(view(hourly + '\nProvider note').refreshText, hourly + '\nProvider note');
            for (const duration of ['1 hour, 2 hours', '4 minutes, 3 days']) {
                const nonstandard = hourly.replace('1 hour, 1 minute', duration);
                assert.equal(view(nonstandard).refreshText, nonstandard);
            }
            const unknown = render({ group: { ...group, displayName: 'Custom provider' } });
            assert.equal(unknown.children[0].children[1][0].props.refreshText, english);
            assert.equal(unknown.children[0].children[1][0].props.label, bucket.displayName);
        },
    },
    'composer-menus': {
        'slash-command-and-payload'({ commandMenu }) {
            const text = 'Plan carefully before executing a task.';
            const system = { kind: 'command', title: 'plan', description: text, info: { name: 'plan', type: 1 } };
            const provider = { ...system, info: { ...system.info, plugin: { name: 'partner' } } };
            const skill = { ...system, info: { ...system.info, type: 2 } };
            const altered = { ...system, description: text + ' Custom note.' };
            const views = commandMenu.options([system, provider, skill, altered]);
            assert.equal(views[0].label, 'plan');
            assert.equal(views[0].description, '执行任务前先制定计划。');
            assert.equal(views[0].data.scopeItem.case, 'slashCommand');
            assert.equal(views[0].data.scopeItem.value.info, system.info);
            assert.equal(views[1].description, text);
            assert.equal(views[2].description, text);
            assert.equal(views[3].description, altered.description);
            assert.equal(commandMenu.search([views[0]], 'carefully', {}, false)[0], views[0]);
            assert.equal(views[0].queryMatches.description, undefined);
            assert.equal(commandMenu.search([views[0]], '制定', {}, false)[0], views[0]);
            assert.equal(views[0].queryMatches.description.length, 1);
        },
        'mention-query'({ MentionCategory }) {
            const known = Object.assign(new MentionCategory(), { trigger: 'rules', getRenderInfo: () => ({ label: '规则' }) });
            const unknown = Object.assign(new MentionCategory(), { trigger: 'partner', getRenderInfo: () => ({ label: '规则' }) });
            assert.equal(known.shouldShow('规则'), true);
            assert.equal(known.shouldShow('rule'), true);
            assert.equal(known.shouldTrigger('rules:'), true);
            assert.equal(unknown.shouldShow('规则'), false);
        },
        'mention-menu-copy'({ candidate, mentionBindings }) {
            const { triggers, descriptions, categories } = mentionBindings;
            assert.ok(candidate.includes(`this.trigger=${triggers}[this.type]}getRenderInfo(){var a=this.type===0?"文件":"文件夹"`));
            assert.ok(candidate.includes(`${descriptions}={[0]:"搜索工作区文件",[1]:"搜索工作区文件夹"}`));
            assert.ok(candidate.includes(`${categories}[0].sectionHeader="浏览"`));
            assert.ok(candidate.includes('trigger:"drive",categoryLabel:"Google Drive",categoryIconUri:"drive",description:"在“自定义”中安装或启用 Google Drive 插件，即可使用 @drive: 搜索文件，或粘贴 Google Drive 链接"'));
        },
    },
};
