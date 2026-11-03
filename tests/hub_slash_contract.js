'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');

module.exports = function checkHubSlashDescriptions(body) {
    const helperStart = body.indexOf('function _agZhHubContextDescription(');
    const converterStart = body.indexOf('function zjb(a)', helperStart);
    const converterEnd = body.indexOf('function Ajb(', converterStart + 'function zjb(a)'.length);
    assert.ok(helperStart >= 0 && converterStart > helperStart && converterEnd > converterStart,
        'production Hub slash item converter and localized description helper exist');

    const builtins = [
        ['goal', 'Run until the specified goal is completely finished.', '运行至指定目标彻底完成。'],
        ['compact', 'Compact the conversation now (summarize history to free up the context window).', '立即压缩对话并总结历史记录，以释放上下文窗口空间。'],
        ['schedule', 'Run an instruction on a recurring schedule or as a one-time timer.', '按周期计划运行指令，或设置一次性定时器。'],
        ['browser', 'Invoke a browser agent for web tasks.', '调用浏览器智能体处理网页任务。'],
        ['plan', 'Plan carefully before executing a task.', '执行任务前先周密规划。'],
        ['grill-me', 'Interview me to align on a plan.', '通过访谈与我对齐计划。'],
        ['teamwork', 'Invoke a team of agents to autonomously tackle large projects.', '调用多个团队智能体自主完成大型项目。'],
        ['learn', 'Reflect on recent successes or corrections to capture reusable skills or rules.', '回顾近期成功经验或修正内容，提炼可复用的技能或规则。'],
        ['boost', 'Invoke the Boost multi-agent orchestrator for complex tasks.', '调用 Boost 多智能体编排器处理复杂任务。'],
    ];
    const skills = [
        ['agy-customizations', 'agy-customizations', 'Comprehensive guide and reference for the Antigravity Customization System. Use to explain how customizations work, their loading priority, discovery mechanisms, and to guide the creation of skills, rules, plugins, hooks, and MCP servers.', 'Antigravity 自定义系统的综合指南与参考资料。用于说明自定义项的工作方式、加载优先级和发现机制，并指导创建技能、规则、插件、钩子和 MCP 服务器。'],
        ['antigravity-guide', 'antigravity_guide', 'Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity (AGY), including the Antigravity CLI (agy), Antigravity 2.0, Antigravity IDE, Python SDK, slash commands, keybindings, and customizations (skills, rules, MCP, sidecars). Activate this skill when the user asks questions about how to use, configure, or customize Antigravity, AGY, the agy CLI, the Antigravity IDE, or Antigravity 2.0.', 'Google Antigravity（AGY）的综合指南、快速参考和站点地图，涵盖 Antigravity CLI（agy）、Antigravity 2.0、Antigravity IDE、Python SDK、斜杠命令、快捷键和自定义项（技能、规则、MCP、sidecar）。当用户询问如何使用、配置或自定义 Antigravity、AGY、agy CLI、Antigravity IDE 或 Antigravity 2.0 时启用此技能。'],
    ];
    const K = { McpPromptSpecSchema: {}, WorkflowSpecSchema: {} };
    const ei = {};
    const Rb = (item, schema) => schema === ei ? item.kind === 'slash' :
        schema === K.McpPromptSpecSchema ? item.kind === 'prompt' :
            item.kind === 'workflow' || item.$typeName === 'exa.cortex_pb.WorkflowSpec';
    const B = { createElement: (type, props, ...children) => ({ type, props, children }) };
    const env = {
        B, C: { ContextScopeItemSchema: {}, SlashCommandType: { SKILL: 2 } }, K, ei, Rb,
        Wb: (_schema, value) => value,
        WO: class { constructor(item) { this.item = item; } },
        Us: () => null, aE: () => null,
        If: value => ({ toString: () => value }),
        Ff: uri => ({ fsPath: uri }), bg: { dirname: () => ({ fsPath: '.' }) },
    };
    const yoStart = body.indexOf('var YO=class extends WO{');
    const yoEnd = body.indexOf('};function', yoStart) + 2;
    assert.ok(yoStart >= 0 && yoEnd > yoStart, 'production menu item renderer exists');
    env.YO = vm.runInNewContext(body.slice(yoStart, yoEnd) + ';YO', env);
    const converter = vm.runInNewContext(body.slice(helperStart, converterEnd) + ';zjb', env);
    const providerStart = body.indexOf('var ia=[...(N.data??[]),...(P.data??[]),...(R.data??[])]');
    const providerEnd = body.indexOf('return ia}', providerStart);
    assert.ok(providerStart >= 0 && providerEnd > providerStart, 'side question menu provider');
    const menuItems = vm.runInNewContext('(function(N,P,R,D,c,F){' +
        body.slice(providerStart, providerEnd) + 'return ia})', env);
    const addBtw = (enabled, workflow) => menuItems({ data: workflow ? [workflow] : [] }, {}, {}, enabled, true, { sideQuestion: true });
    const [btw] = addBtw(true);
    assert.equal(addBtw(false).length, 0);
    const customBtw = { ...btw };
    const [builtinItem, userItem] = converter(addBtw(true, customBtw));
    assert.equal(builtinItem.getRenderInfo().description.text, '提出一个简短问题，不打断主对话。');
    assert.equal(userItem.getRenderInfo().description.text, 'Ask a quick question without interrupting the main conversation.');
    assert.deepEqual(builtinItem.item.scopeItem, userItem.item.scopeItem, 'only the built-in display differs');
    assert.equal(builtinItem.item.scopeItem.value.recipeId, 'btw');
    assert.equal(builtinItem.item.scopeItem.value.systemPrompt, '');
    const before = item => JSON.stringify(item);
    function render(item) {
        const snapshot = before(item);
        const node = converter([item])[0];
        assert.equal(before(item), snapshot, 'menu conversion does not mutate command data');
        return node.getRenderInfo();
    }

    for (const [name, english, chinese] of builtins) {
        const item = { kind: 'slash', title: name, description: english,
            info: { name, type: 1, title: name } };
        const rendered = render(item);
        assert.equal(rendered.label, name, `/${name} identifier is unchanged`);
        assert.equal(rendered.description.text, chinese, `/${name} menu description`);
    }
    for (const [name, folder, english, chinese] of skills) {
        for (const product of ['antigravity', 'antigravity-ide', 'antigravity-cli']) {
            let definitionPath = `C:/Users/redacted/.gemini/${product}/builtin/skills/${folder}/SKILL.md`;
            if (product === 'antigravity-cli') definitionPath = definitionPath.replaceAll('/', '\\');
            const item = { kind: 'slash', title: name, description: english, info: { name, type: 2, definitionPath } };
            assert.equal(render(item).description.text, chinese, `${name} built-in skill description from ${product}`);
        }
    }

    const passThrough = [
        { kind: 'slash', title: 'goal', description: builtins[0][1], info: { name: 'goal', type: 2, definitionPath: 'C:/workspace/.agents/skills/goal/SKILL.md' } },
        { kind: 'slash', title: 'goal', description: builtins[0][1], info: { name: 'goal', type: 1, definitionPath: 'C:/workspace/.gemini/commands/goal.toml' } },
        { kind: 'slash', title: 'run goal', description: builtins[0][1], info: { name: 'goal', type: 1 } },
        { kind: 'slash', title: 'goal', description: builtins[0][1], info: { name: 'goal', type: 1, plugin: { name: 'user-plugin' } } },
        { kind: 'slash', title: 'goal', description: 'Run until the specified goal is completely finished. Updated.', info: { name: 'goal', type: 1 } },
        { kind: 'slash', title: 'future-command', description: 'Future description.', info: { name: 'future-command', type: 1 } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/Users/redacted/xgemini/antigravity/builtin/skills/agy-customizations/SKILL.md' } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/workspace/.agents/skills/agy-customizations/SKILL.md' } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/workspace/builtin/skills/agy-customizations/SKILL.md' } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/Users/redacted/workspace/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md' } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'D:/AntigravityProfile/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md' } },
        { kind: 'slash', title: 'another-skill', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/Users/redacted/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md' } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2], info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/Users/redacted/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md', plugin: { name: 'same-name-plugin' } } },
        { kind: 'slash', title: 'agy-customizations', description: skills[0][2] + ' Updated.', info: { name: 'agy-customizations', type: 2, definitionPath: 'C:/Users/redacted/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md' } },
    ];
    for (const item of passThrough) assert.equal(render(item).description.text, item.description, 'non-built-in or changed data stays intact');

    const userWorkflow = { kind: 'workflow', name: 'goal', path: '/workspace/goal.md', description: builtins[0][1], content: 'Preserve workflow prompt.' };
    const workflowNode = converter([userWorkflow])[0];
    assert.equal(workflowNode.customDescription, builtins[0][1], 'same-name user workflows keep their description');
    assert.equal(workflowNode.item.scopeItem.value.systemPrompt, userWorkflow.content, 'workflow command content remains unchanged');
};
