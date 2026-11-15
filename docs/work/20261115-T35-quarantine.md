# T35 · macOS 首次安装 quarantine 冲突

## 失败现场

**事实。** IDE 2.7.0 官方签名 app 在日常安装路径首次执行生产 `update-managed`，返回 `partial: true`、`rollbackDeferred: true`，报错 `external quarantine changes block managed recovery`。主控保留失败 app，移回原 2.6.0 app 并核对其原有库存。调查只读失败副本及仍处于 `prepared` 的 2.7.0 journal。

- 45 条文件记录中，失败副本及外部备份有 43 条匹配候选字节，2 条匹配原状态。29 个 app 字节写入都已发生。
- 19,126 条 quarantine 记录中，19,097 条仍精确等于 `before`。其余 29 条全部对应上述被替换的普通 app 文件，包括五个主 bundle、扩展 manifest、签名文件和框架可执行文件。每条的 `after` 均为空。冲突的原值和当前值均以标记 `0083` 开头、长度 51 bytes，完整摘要不同。
- `Contents/Resources/app/out/main.js` 原值 SHA-256 为 `8ca459f95762fa176ddf6d03b391472bf46b73b5f59838a2fa5a2097619a8aa4`，失败副本为 `ac81121592b30aaf6eee17ccd2233185780d8f66d10066090ba5535fb62ef80c`。同父目录的原始 quarantine SHA-256 为 `5f6dba8b738f48c551355e48cb30623a0031aec4766fb50807ac0f1d7241382b`，与冲突当前值不同。属性原文留在私有证据中。

## 根因与反证

**事实。** `runInstallation('update-managed')` 经 `runManagedInstallation` 构建签名候选并创建 journal。修复前 macOS 的核心文件经 `patch_core.writeAtomic` 替换，其他 app 文件经 `managed_agy.atomic` 替换。两者都会使用 `/bin/cp -p` 将原文件复制到同目录暂存文件，再写入候选字节并 rename。全部字节写入后才发布候选 quarantine 状态。

**事实。** 将失败 journal 中记录的完整 quarantine 复制到隔离 fixture 后，逐段验证 `/bin/cp -p`、覆盖内容、`fsync`、rename，以及直接调用生产 `patch_core.writeAtomic`。属性在 `cp -p` 完成时就已改变。后续写入和 rename 保留了 cp 生成的值。真实属性对照仅发现第二字段变化，受控字段不同的合成 fixture 还观察到 agent 字段变化。自定义 xattr 保留。

**反证。** 去除父目录 quarantine 后，`cp -p` 仍造成同类变化。当前 APFS 上 `cp -cp` 这次保留了属性。对暂存文件用 `xattr -wx` 重放受验证的原属性能得到完全相同的字节，后续写入、`fsync` 和 rename 都保持该值。没有将 APFS 克隆行为作为产品契约。

**高置信度根因。** macOS 的普通文件复制重写了 quarantine 属性。两个原子写路径把该中间值随文件 rename 发布，导致它既不等于 journal 的完整原值，也不等于签名候选的目标值。发布和恢复正确拒绝了这个未声明的第三状态。原生测试此前先重签被测 app，清除了此入口条件。

## 修复及验证

- macOS 受管核心写沿用既有 `beforeAtomicReplace` 守卫并复用受管 `replaceAtomic` 事务写入。受管替换只在待发布的暂存文件上恢复目标当前的 quarantine 字节，校验暂存属性后再同步。直接检查目标 quarantine 在复制期间保持原值，并沿用 journal 的前后值门禁。恢复也逐项应用该门禁。
- 实际 Electron 测试保留复制后被测输入的 quarantine。macOS 可在复制挂载 DMG 中的 app 时赋予属性，因此挂载点缺少 quarantine 无法证明测试副本只有单个属性。一次直接使用挂载样本的标准测试在复制后生成 43 条文件记录及 19,126 条 quarantine 记录。仅当复制完的核心文件确实缺少该属性时，测试才为该隔离文件添加完整格式的 fixture 属性。独立同名参考副本经本地重签构建还原库存，校验签名不会改变原始资源。
- 修复前两个本机 xattr 回归均失败。第一个捕获 cp 重写 quarantine。第二个捕获替换路径此前未在写入目标之前拒绝已发生的外部变化。修复后补充直接竞态，复制期间由测试对目标分别应用 journal 的另一个已知值和真正第三值，验证发布、恢复均保留外部属性和原字节并保持 fence。

```bash
node --test --test-name-pattern='macOS atomic replacement|macOS publication and recovery reject quarantine drift|quarantine publication|atomic replacement|publication deletion|publication, recovery|shared atomic journal guard' tests/test_managed_agy.js
git diff --check -- managed_agy.js patch_cli.js tests/test_managed_agy.js
```

以上定向测试 8 通过、0 失败、0 跳过，`git diff --check` 通过。`node --test tests/test_managed_agy.js tests/test_managed_runtime.js` 共 97 项，62 通过、0 失败、35 跳过，跳过项依赖真实样本参数或 Windows 环境。

完整官方 quarantine 工件使用真实 Electron 调用同一个 `bundledElectronCLIProbe`。进程退出 0，实耗 292.188 秒，安装、重复安装、恢复、严格签名、原资源和本地签名完整库存、用户属性及 quarantine 恢复断言均通过。旧测试的子进程 280 秒预算在恢复末段触发 `ETIMEDOUT`。按实际样本耗时将该测试的宿主外层和子进程预算分别调为 620 秒和 600 秒。私有证据为 `native-official-probe-v2-proof.json` 和 `quarantine-native-v2.log`。

实机重试由主控另行验收。原失败 journal 的第三值依原契约继续拒绝，失败文件与原 journal 由主控留存。
