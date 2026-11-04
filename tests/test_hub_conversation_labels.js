'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { loadRuleSet } = require('../rules_loader');
const { replaceExact } = require('../patch_core');
const rules = loadRuleSet(path.resolve(__dirname, '..')).rules.agy_hub_web;
const fixture = {
    "header": "r.push({type:\"section-header\",id:\"section-standalone\",title:\"Conversations\",headerActions:k,isCollapsed:D,isCollapsible:!0,collapseId:\"standalone\"})",
    "anc": "var anc=({title:a,actions:b,headerActions:c,surface:d=\"sidebar\",className:f,isCollapsible:g=!0,isCollapsed:h=!1,onToggle:k,revealActionsOnHover:l=!1,isHovered:m=!1,\"data-testid\":n})=>{var p=dO();b=b??c;return B.createElement(\"div\",{\"data-testid\":n,className:Qi(\"group/section-header flex items-center justify-between pl-2 pr-1.5 h-6 select-none\",d===\"background\"?\"bg-background\":\"bg-sidebar\",f)},B.createElement(\"h2\",{className:\"text-xs opacity-50 font-medium select-none m-0 min-w-0 flex-1 flex items-center\"},\ng?B.createElement(\"button\",{type:\"button\",\"aria-expanded\":!h,onClick:k,className:\"flex min-w-0 items-center gap-0.5 border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring\"},B.createElement(\"span\",{className:\"truncate\"},a),B.createElement(Us,{name:\"chevron_right\",size:14,className:Qi(\"shrink-0 transition-[opacity,transform] duration-150\",!h&&\"rotate-90\",h||p?\"opacity-50\":\"opacity-0 group-hover/section-header:opacity-50 group-focus-within/section-header:opacity-50\")})):\nB.createElement(\"span\",{className:\"truncate\"},a)),b&&B.createElement(\"div\",{className:Qi(\"flex items-center justify-end gap-1 shrink-0\",l&&(m||p?\"opacity-100\":\"opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100\")),onClick:r=>{r.stopPropagation()}},b))}",
    "hover": "var Mmc=({cascadeId:a,sections:b})=>{var c=k0(a),d=PG(a),f=DY(a),g=hvb(a),h=BOb(a),k=d?.forkParentConversationId||void 0,l=i5a(k);h=(Sj().get(\"vcsWorkspaceCreation\")?.worktrees??!1)&&h;f=f??\"\";var m=k5a(a),n=l5a(a),p=L7b(a),r=d?.status??K.CascadeRunStatus.UNSPECIFIED,u=HG(a),t=zl(A=>Xp(A)===a);t=M7b(a,t);var {isBackgroundWorking:v,isSubagentOnlyWorking:w,isWorking:x}=im(d,u),y=d?.backgroundTaskCount??0;p=(p&&!v||x)&&!(t&&w);u=!m&&r!==K.CascadeRunStatus.CANCELING&&!p&&(v||!t&&y>0);y=Math.max(y,1);\ny=m?\"Action required\":r===K.CascadeRunStatus.CANCELING?\"Canceling\":p?\"Working\":u?`${y} task${y===1?\"\":\"s\"} running`:t?\"Unread\":null;var z=(0,B.useMemo)(()=>{var A=d?.lastUserInputTime||d?.trajectoryMetadata?.createdAt;if(A)try{let E=Qe(A);if(!isNaN(E.getTime())){var D=E.toLocaleTimeString(void 0,{hour:\"numeric\",minute:\"2-digit\"});return E.toDateString()===(new Date).toDateString()?`Updated ${D}`:`Updated ${E.toLocaleDateString(void 0,{month:\"short\",day:\"numeric\"})}, ${D}`}}catch{}},[d?.lastUserInputTime,\nd?.trajectoryMetadata?.createdAt]);return B.createElement(B.Fragment,null,B.createElement(\"div\",{className:\"flex flex-col gap-1.5 p-3\"},B.createElement(\"div\",{className:\"text-sm text-foreground line-clamp-3 leading-snug break-words\"},c),B.createElement(\"div\",{className:\"flex flex-col gap-1.5\"},g&&B.createElement(u4,{icon:B.createElement(G7b,{conversationId:a})},g),h&&B.createElement(u4,{icon:B.createElement(Us,{name:\"call_split\",size:14})},f),k&&B.createElement(u4,{icon:B.createElement(Us,{name:\"fork_left\",\nsize:14})},l?`Forked from ${l}`:\"Forked conversation\"),z&&B.createElement(u4,{icon:B.createElement(Us,{name:\"schedule\",size:14})},z),y&&B.createElement(u4,{icon:B.createElement(B_,{isPendingUserInteraction:m,toolName:n?.metadata?.toolCall?.name,isLoading:r===K.CascadeRunStatus.CANCELING||p,isBackgroundWorking:u,isUnread:t,size:14})},y))),b)}",
    "row": "var u4=({icon:a,children:b})=>B.createElement(\"div\",{className:\"flex items-center gap-1 text-xs text-muted-foreground\"},B.createElement(\"span\",{className:\"shrink-0 flex items-center\"},a),B.createElement(\"span\",{className:\"truncate\"},b))"
};
function transform(source) { return replaceExact(source, rules).content; }
function elements(type, props, ...children) { return typeof type === 'function' ? type({ ...props, children: children.length === 1 ? children[0] : children }) : { type, props, children }; }
function leaves(node) { if (typeof node === 'string') return [node]; if (!node || typeof node !== 'object') return []; return (node.children || []).flatMap(leaves); }
const B = { Fragment: 'fragment', createElement: elements, useMemo: fn => fn() };
function renderHeader(title, onToggle) {
    const source = transform(fixture.anc);
    const anc = vm.runInNewContext(source + ';anc', { B, Qi: (...a) => a.filter(Boolean).join(' '), Us: 'icon', dO: () => false });
    return anc({ title, onToggle });
}
test('standalone conversation header reaches the final React leaf and retains its action', () => {
    const rows = [], action = () => {};
    vm.runInNewContext(transform(fixture.header), { r: rows, k: action, D: false });
    assert.equal(rows[0].title, '会话');
    const tree = renderHeader(rows[0].title, action);
    assert.ok(leaves(tree).includes('会话'));
    assert.equal(tree.children[0].children[0].props.onClick, action);
    assert.ok(leaves(renderHeader('Conversations', action)).includes('Conversations'));
});
test('hover translates only the outside-project identity, preserving dynamic values', () => {
    for (const [id, project, expected] of [['outside-of-project', 'Outside of Project', '项目外'], ['user-project', 'Outside of Project', 'Outside of Project'], ['user-project', 'Conversations', 'Conversations'], ['user-project', 'https://example.invalid/Outside of Project', 'https://example.invalid/Outside of Project'], [undefined, 'Outside of Project', 'Outside of Project']]) {
        const title = 'Conversations', timestamp = new Date(2020, 0, 2, 12, 34);
        const ctx = { B, k0: () => title, PG: () => ({ lastUserInputTime: timestamp }), DY: () => '', hvb: () => project, pS: () => id, BOb: () => false, i5a: () => '', Sj: () => ({ get: () => ({}) }), k5a: () => false, l5a: () => null, L7b: () => false, K: { CascadeRunStatus: { UNSPECIFIED: 0, CANCELING: 1 } }, HG: () => null, zl: () => false, M7b: () => false, im: () => ({}), Qe: x => x, G7b: 'folder', Us: 'icon', B_: 'status' };
        const hover = vm.runInNewContext(transform(fixture.row + ';' + fixture.hover) + ';Mmc', ctx);
        const text = leaves(hover({ cascadeId: 'id', sections: null }));
        assert.equal(text[0], title);
        assert.equal(text[1], expected);
        assert.ok(text[2].includes(timestamp.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })));
    }
});
test('explicit official sample has matching source snippets and valid transformed syntax', t => {
    const file = process.env.ANTIGRAVITY_HUB_SAMPLE;
    if (!file) return t.skip('set ANTIGRAVITY_HUB_SAMPLE to the fixed original HTTP frontend');
    const source = fs.readFileSync(file, 'utf8');
    assert.equal(crypto.createHash('sha256').update(source).digest('hex'), 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913');
    for (const snippet of Object.values(fixture)) assert.ok(source.includes(snippet));
    new vm.Script(transform(source));
});
