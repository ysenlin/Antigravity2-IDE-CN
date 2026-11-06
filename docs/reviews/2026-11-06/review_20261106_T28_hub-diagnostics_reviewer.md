# T28 Hub 最小诊断候选独立审查

## 结论

通过本次源码和隔离候选范围的独立审查，未发现 P0/P1 阻塞项，也未发现需记录的 P2/P3 问题。本结论不包括真实 IDE 安装、真实主进程日志落盘或真实 UI，不能称英文回退根因已定位或修复。L3 最终验收仍由主控负责。

## 范围与依据

- 独立 reviewer，未参与四文件实现；对照 T28 任务最后的“后续最小诊断候选”契约审查实际 diff，而非只引用 coder 自检。
- 审查范围仅为相对 `HEAD` 的 `hub_loader.js`、`patch_core.js`、`tests/test_hub_loader.js`、`tests/test_hub_integration.js`。基线 `HEAD` 为 `5cc50995172ec9a38938915e0dea1ced0f61091a`；四文件合计 194 行新增、33 行删除。
- 已读取根目录、tests/docs/scripts 规则、reviewer 角色和 code-review-checklist、implementation-verification、git-workflow。仓库无 `.codegraph/`，使用定向源码/调用链检查。
- 工作区存在其他 T28 适配改动；未修改、暂存或撤销这些文件。本 reviewer 仅新增本报告，不修改产品或测试。

审查文件内容 SHA-256：

| 文件 | SHA-256 |
|---|---|
| `hub_loader.js` | `7759b8a03aadddf0426cd196517936fc4443f2c175a25eb7fdeba0693caa655b` |
| `patch_core.js` | `7d1f3f350e350cfa1e8b85c1d20752ebea3a1f67b5617d01307b769ae9d1cdb4` |
| `tests/test_hub_loader.js` | `a19adc98aaa68d8de91fb17a637d867869b9c42490384d311989a15334fe2f06` |
| `tests/test_hub_integration.js` | `821e2970b7c905934935855f48e8888c803243ff183c0446af2f4baf41d7762c` |

## 问题

无 P0-P3 发现。

## 关键契约复核

| 契约 | 当前证据 |
|---|---|
| 原生拒绝先于 Hub | 注入仍只替换原生最终允许分支；显式干净样本抽取真实 handler，三类原生拒绝保持 `cancel: true` 且不进入 Hub。新增 arrow 沿用原 handler 的词法 `this`，原 handler 已通过同一 `this.logService` 记录原生错误。 |
| 目标与 frame 边界 | 规范 `http://127.0.0.1:<port>/main.js` 的完整字符串条件保持；先判断目标，再判断 method/type 和 frame。非目标只可能触发一次 `hook_active`。frame missing、invalid URL、origin mismatch 分别报告；成功路径 frame 和 frame.url 各读取一次。 |
| 日志隐私 | sink 仅接受固定 stage 白名单和有限、取整、非负毫秒数；未将 URL、端口、路径、frame/owner 标识、异常文本、头、正文或哈希交给 reporter。已有 console 缓存摘要未转入新 sink。 |
| 日志异常不改变业务 | `reportStage` 仅包围 reporter 调用并隔离其同步异常；`measured` 继续重新抛出原业务校验错误。正向交付及 acquire/owner-before/revalidate/owner-after 拒绝均保持原决策。 |
| 缺省 reporter | API 第三参数可省略。独立 VM 将 `process.hrtime` 设为访问即抛错的 getter，重定向与静态 200/503 均完成，getter 读取次数为 0。 |
| singleflight 与 deadline | 同源并发仍共享一次 acquire 和 job 的验证阶段，各等待请求分别发出最终 decision。超时晚到结果只触发一次 callback、一次 timeout 和一次 native decision，不产生晚到 redirect。 |
| 静态交付 | 每次合法静态请求继续 acquire、owner-before、revalidate、owner-after；成功报告 200，失败保留 503/no-store。修改随机路由继续 404。30 秒有效期、随机路径、dispose、原编译器最长规则优先逻辑没有改变。 |
| 交付边界 | 未新增 TTL timer、sidecar、依赖或规则源；未改 835 条新词典及 profiles；未操作真实 IDE、active、用户配置或进程。 |

## 实际独立验证

以下命令均在仓库根执行，退出码均为 0。显式样本取 T28 任务记录的临时证据根下 `clean-260.app/Contents/Resources/app`，仅只读提取原文并在内存中生成候选。

| 命令/检查 | 实际结果 | 证据层级 |
|---|---|---|
| `node --test tests/test_hub_loader.js` | 25 tests；19 passed、0 failed、6 skipped、0 cancelled、0 todo；6 项均为 Windows 平台条件跳过 | 合成 fixture、隔离回环 HTTP、macOS owner probe 定向检查 |
| `ANTIGRAVITY_SAMPLE_DIR=<上述显式样本> node --test --test-name-pattern='actual main safety handler' tests/test_hub_integration.js` | 1 test、1 passed、0 failed、0 skipped；包含注入后的完整 ESM 语法检查 | 干净真实样本的安全 seam 与内存候选 |
| 四文件分别 `node --check` | 全部通过 | 源码语法 |
| `git diff --check -- hub_loader.js patch_core.js tests/test_hub_loader.js tests/test_hub_integration.js` | 无格式错误 | 定向 diff |
| 独立一次性 Node/VM 反证 harness | 缺省 reporter 的 redirect/200/503 均成功完成；`hrtime` getter 0 次，details.frame getter 1 次、frame.url getter 1 次。抛错 reporter 调用 25 次，redirect、HTTP 200、HTTP 503 和 native refusal 不变；两个 redirect 请求各回调一次 | 与生产自包含工厂相同函数的隔离反证，不是真实 UI |

一次性反证 harness 未写入仓库。其核心方法是把 `createHubLoader.toString()` 放入独立 VM，注入仅含 platform 且 `hrtime` getter 立即抛错的 process，随后使用合成 managed/owner 适配器完成 redirect、静态 200 和 revalidate 拒绝 503；另在正常工厂注入每次立即抛错的 reporter，重复成功交付及拒绝流程并严格计数 callback。原生模块和 HTTP 客户端仍用宿主 Node，不把其内部计时混入被审工厂计数。

## 证据缺口与未执行项

- 未写入、启动或停止真实 IDE，未变更 active/generation、用户配置、共享 agy、备份或 Git refs；未提交、推送、打标签或发布。
- 未执行 Windows 原生运行态；6 项平台跳过不计为通过。没有用 macOS 证据替代 Windows 实机验收。
- 未重跑主控负责的 bundled Electron 完整临时 CLI 安装/幂等/恢复；本报告的“候选”仅指内存注入及完整 ESM 验证，不能替代安装事务证据。
- 未扩大到全量测试、835 规则重审或已在 HEAD 复现的旧 CLI 合成样本失败。本阶段四文件没有改变这些范围。
- 真实英文回退仍待后续已授权诊断实装后取证；当前只能确认候选增加了安全的可观察性，不能证明真实日志 sink 已实际收到或持久化。
