# Antigravity release gates

Use this checklist as evidence, not as a substitute for user authorization. Keep separate rows for source, temporary copy, real install, UI, and Git.

## Preflight and identity

- [ ] Source worktree/HEAD is recorded; unrelated changes remain untouched.
- [ ] `Antigravity IDE.exe` was discovered dynamically and resolves to one `resources/app` directory.
- [ ] `product.json` parses and exactly matches the version/internal commit pair declared by `patch_core.js`.
- [ ] `out/main.js`, `out/jetskiAgent/main.js`, `out/vs/workbench/workbench.desktop.main.js`, `out/nls.messages.json`, and intended extension manifests exist.
- [ ] The executable path, install path, version, commit, and original SHA-256 inventory are recorded.
- [ ] The install is unpacked `resources/app`; `app.asar`, unknown versions, foreign markers, partial markers, and uncertain process state fail closed.

## Candidate and source delivery

- [ ] Build and test in a temporary copy; do not modify the live install during offline work.
- [ ] All exact translation rules match; no fuzzy or broad replacement is accepted.
- [ ] For a Hub version upgrade, run the [localization upgrade check](../../auditing-antigravity-localization/SKILL.md) on official clean frontend samples extracted independently on macOS and Windows. Identical source digests use the same rules module.
- [ ] JSON parses, `node --check` passes, marker appears exactly once per patched bundle, and a second run is byte-identical.
- [ ] Existing `product.json.checksums` keys are updated only for their existing targets; unrelated keys and fields remain unchanged.
- [ ] The reviewed source revision contains the wrappers, CLI, loader, indexed rule shards, and extension translations needed for direct script installation.
- [ ] Delivery uses the tag's platform-provided source archive or checkout; no custom runtime ZIP build or upload is required.

## Install, backup, and rollback

- [ ] User authorized real install/revert and any IDE start/stop; all matching executable processes are absent before a write.
- [ ] Backup root is external and version/commit-bound; manifest includes exact targets, file set, original hashes, patched hashes, and patch version.
- [ ] Existing manifest/backup is reused only when version, commit, patch version, absolute targets, file set, and hashes all match. Stale or partial state stops without overwrite.
- [ ] Candidate generation completes before any replacement; replacement is atomic per file and manifest is written last.
- [ ] A forced failure proves this transaction restores originals and reports partial rollback if restoration fails.
- [ ] Revert accepts only exact current patched hashes and exact backup hashes; it refuses an official upgrade or changed file.
- [ ] After install/revert, recompute all target hashes and run a second idempotency/revert check on the temporary copy.

## Runtime and release evidence

- [ ] BAT and macOS `.command` wrappers use source-directory-relative paths, handle spaces, set/clear `ELECTRON_RUN_AS_NODE`, and propagate the CLI exit code; macOS process detection matches the exact app executable and fails closed if `ps` cannot be trusted.
- [ ] `node --test` and syntax/JSON checks are labeled offline evidence only.
- [ ] Real launch observes window, background processes, crash/black-screen symptoms, and user-visible settings/chat/errors/MCP shell separately.
- [ ] For a Hub version upgrade, record the candidate gate for each platform before any authorized real install. Carry the IDE version and commit, agy version, and candidate cache digest into the install and live UI records. Record the UI result for each required surface, including keyboard shortcuts, quick search, plugin permissions, and the personalization marketplace. A surface blocked by sign-in or feature availability stays pending with the reason. Use the Windows VM for its own window evidence when that is the designated test environment.
- [ ] Git staging is task-only; `git diff --check` is clean; annotated tag peeled commit equals the intended release HEAD.
- [ ] Commit/tag/push are individually authorized. Historical `v2.1.1` remains untouched.

## Hash provenance and embedded resources

- Record IDE version/commit, listener process and executable SHA-512, original HTTP response SHA-256, served candidate SHA-256, and each manifest file's original/patched digest separately. Record platform, artifact origin and byte length with each digest. A matching frontend hash alone cannot identify the process serving it.
- For any additional executable hash, reproduce the transformation from a trusted original on a copy, verify the original signature, measure the transformed signature and prove byte-exact restoration. Authenticode can retain the publisher name while reporting a hash mismatch. macOS ad-hoc signing changes bytes again. Treat unknown or unverifiable combinations as blocking for that platform.
- Distinguish a loader bootstrapped by the IDE runtime from executable signing. On macOS, run the OS ad-hoc signer followed by strict verification on the signed candidate. For a Windows local-only binary edit, pin the signed original and deterministic output, disclose the modified Authenticode status, and require exact original bytes and a valid signature after restore. If valid signatures on modified bytes are a release requirement, verify that policy separately. Installing a trust root is a separate permission change.
- Compare indexed rules with the configuration embedded in the **installed candidate**. Fetch the production loader's response, parse it as a complete script and evaluate representative rendered branches. Record fixture ownership, real HTTP delivery and live-window observation separately.
- Trace both one-click entry points through install and revert, including process handling, locale configuration, external executables and signing. Isolate the user profile as well as the IDE during rehearsal. For each write, cover backup ownership, idempotence, foreign state, failure and recovery. Never infer CLI safety from a successful core-only transaction.
- Test a clean extraction of the intended Git tree with a separate working directory. Verify the tag peels to the tested commit. Keep a failed gate visible and resolve it before assigning the formal tag.
