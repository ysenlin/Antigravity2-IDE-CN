---
name: codegraph-navigation
description: 当 Codegraph MCP 可用且需要理解代码区域、定位符号、追踪调用链、分析修改影响或扫描同类实现时使用。
---

# Codegraph 代码导航

## 目标

用预构建代码图快速建立可靠的静态结构上下文，减少盲目 grep、漏查调用方和只修复单个样例。

## 按意图选工具

- 理解功能、缺陷或架构区域：先用 `codegraph_context`。
- 查找符号位置：用 `codegraph_search`。
- 追踪从入口到目标的完整路径：优先用一次 `codegraph_trace`。
- 查看调用方或被调用方：用 `codegraph_callers` / `codegraph_callees`。
- 修改前评估爆炸半径：用 `codegraph_impact`。
- 批量查看相关符号源码：用一次 `codegraph_explore`。
- 查看目录结构：用 `codegraph_files`。

## 强制流程

1. 涉及代码结构的任务，如果 Codegraph 工具未直接出现在工具列表中，先使用 `tool_search` 搜索 `codegraph context trace impact`。
2. 在手工搜索前调用最匹配的 Codegraph 工具。
3. 实现前用调用链或影响分析确定允许修改范围和同类影响面。
4. 返修时用影响分析检查审查样例之外的等价路径。
5. Codegraph 标记索引过期时，只读取提示中的待同步文件确认最新内容。

## 禁止事项

- 不用 `codegraph_search` + 多次 node/callers 手工拼接本可由 `codegraph_context` 或 `codegraph_trace` 一次完成的结果。
- 不用 grep 重复验证 Codegraph 已返回的符号关系。
- 不把 Codegraph 静态结果描述为运行态行为已通过。
- 不用 Codegraph 替代 `git diff`、语法检查、测试、干净样本、安装或 UI 验证。
- Codegraph 不可用或项目未初始化时，明确记录并使用最小范围的 `rg` / 文件读取回退。
