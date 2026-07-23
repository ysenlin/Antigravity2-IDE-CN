# T01 独立二审：扩展汉化覆盖

审查对象：相对 `af319df` 的当前工作树实现；对照仓库 `D:\project\antigravity2-cn` 只读。

## 问题

未发现 P0/P1/P2/P3 问题。

重点复核结果：

- `translations/patch_rules.json` 三个 bundle 模块的源串均唯一（`out_main`、`jetski_main`、`workbench` 重复数均为 0）；新增的 34 个源串均能在 Antigravity IDE 1.107.0 原始 `.bak` 样本的目标模块中精确找到。
- 全量规则按既有的长度降序语义应用到三个临时副本，结果为 `513/563`、`746/830`、`584/641`；三个输出均通过 `node --check`。未命中的是既有兼容规则对应的其他 bundle 变体，不影响本次新增规则的精确性。
- 权限模板的命令和作用域插值、`allow/ask/deny` 机器值由回归测试覆盖；NLS 两处新增词条同时存在于 JavaScript 和 Python 的 JSON 解析路径。
- Python checksum 相对路径改为 `os.path.relpath(...).replace(os.sep, '/')`，定向测试证明只更新预期 checksum 键且删除遗留 `out/` 键；未修改 `product.json`。
- 真实样本测试与本次二审均只写入 `TemporaryDirectory` 中的副本及其 `.bak`，没有写入 IDE 安装目录、对照仓库或 `product.json`。原始 `.bak` 的 SHA-256 在测试前后保持不变。

## 验证证据

| 命令/链路 | 结果 |
| --- | --- |
| `PYTHONUTF8=1 PYTHONDONTWRITEBYTECODE=1 python -m unittest discover -s tests -v` | 24 passed，0 failed/skipped（含唯一源、动态模板/机器值、NLS、checksum 与临时副本测试）。 |
| `node --check extension.js` | 退出码 0。 |
| `python -m py_compile patch_zh.py tests/test_patch_regressions.py` | 退出码 0。 |
| JSON 解析 `package.json`、`translations/main.i18n.json`、`translations/patch_rules.json` | `JSON OK`。 |
| 独立全量临时副本补丁 + `node --check` | 三模块均通过；临时副本生成 `.bak`，源 `.bak` SHA-256 未变。 |
| `git diff --check` | 退出码 0。 |

源样本 SHA-256：`out_main` `e0bb74db26d83935feba0e2eb2c952cab7fe97ec47726cafae109eb19487d303`；`jetski_main` `c4964613465269905b447be8b8d6280046560d3b218ecd61f2fb5a2dcf33fc09`；`workbench` `c4f6bb9899e90504a3fd1cf33c79f02b607fef4d508dd581d6577e27a22a8ef8`。

## 结论

通过。未发现阻塞问题，任务状态更新为 `review_passed`。

## 测试缺口

- 本次实际样本仅为 Antigravity IDE 1.107.0；84/117/57 条未命中规则用于兼容其他 bundle 变体，尚未在那些版本的原始样本上验证。
- 未启动完整 IDE 做人工交互验收；本次验证覆盖补丁结果的 JS/JSON 可解析性与隔离安全，不等同视觉回归测试。
