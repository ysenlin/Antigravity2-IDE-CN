# T57 · agy 1.5.22 前端适配与 macOS 中文 locale 归属校验修复

> 角色：coder
> 负责人：HTTP 前端适配与核心 loader 缺陷修复
> 状态：源码与双端样本门禁完成，待用户授权实装与 Git 同步
> 风险等级：L2
> 审查策略：独立 reviewer 复核 `hub_loader.js`、`managed_agy_profiles.js` 与 `agy_hub_web_1522` 变更

## 目标

1. 修复本机 macOS `Antigravity IDE` 在 `LANG=zh_CN.UTF-8` 下触发 `owner_before_rejected` → `decision_native` 导致中文前端被拒并回退原生英文的根因缺陷。
2. 适配官方最新 `agy 1.5.22`（`1.5.22-5241614164164608`）HTTP 前端，继承 11 项基线场景与插件市场专项，保留 1.5.18 及全部历史前端身份。

## 根因与实现

- **macOS `owner_before_rejected` 根因**：`Antigravity IDE` 主进程携带 `LANG=zh_CN.UTF-8`，`hub_loader.js` 调用 `/bin/ps -ww -p <pid> -o ppid=,lstart=,comm=` 未固定 C locale，导致 `lstart` 输出本地化中文日期（如 `三 12月/ 2 15:30:36 2026`），不匹配英文日期正则。在 `hub_loader.js` 中显式传入 `env: { ...(process.env || {}), LC_ALL: 'C', LANG: 'C' }`，并在 `tests/test_hub_loader.js` 增加对应回归测试。
- **双平台 `agy 1.5.22` 原文核验**：
  - macOS arm64 官方归档 SHA-512 `0c48778d...423e2f80` 匹配官方清单，解压后 `antigravity` 通过 Google Developer ID (`EQHXZ8M8AV`) 严格验签；
  - Windows x64 官方 EXE SHA-512 `635c1024...55f9b824` 匹配官方清单；
  - 两端经 `extractMainJS` 提取的 `main.js` 逐字节相同，均为 13,551,804 bytes，SHA-256 `1de3598e166228ceb8bd93c38342e646e82c93aab444ffe3030a384ac191ca3d`。
- **规则与映射**：新增 `translations/rules/agy_hub_web_1522/`（30 分片 / 1,274 条精确规则），`rulesSha256` 为 `80da9945909ba09052a604cd7442e012a4fa7ae2f29cdf68aaacc3ceb3bd81b1`，`cacheSha256` 为 `ae622f3592fa657e2503c4748d362f6f3af948ab1cabe38afb249fb46fd9c9e4`。注册至 `translations/rules/index.json`、`rules_loader.js`、`managed_agy_profiles.js` 与 `tests/test_hub_1522.js`。

## 范围边界

- 本次仅完成源码修改、单元测试与双端官方干净样本门禁；未执行真实 IDE 安装/更新、未结束 IDE 进程、未执行真实 UI 截图验收，也未执行 Git 提交或推送。
