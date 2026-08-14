# Antigravity release gates

Use this checklist as evidence, not as a substitute for user authorization. Keep separate rows for source, artifact, temporary copy, real install, UI, and Git.

## Preflight and identity

- [ ] Source worktree/HEAD is recorded; unrelated changes remain untouched.
- [ ] `Antigravity IDE.exe` was discovered dynamically and resolves to one `resources/app` directory.
- [ ] `product.json` parses and exactly matches the version/internal commit pair declared by `patch_core.js`.
- [ ] `out/main.js`, `out/jetskiAgent/main.js`, `out/vs/workbench/workbench.desktop.main.js`, `out/nls.messages.json`, and intended extension manifests exist.
- [ ] The executable path, install path, version, commit, and original SHA-256 inventory are recorded.
- [ ] The install is unpacked `resources/app`; `app.asar`, unknown versions, foreign markers, partial markers, and uncertain process state fail closed.

## Candidate and ZIP

- [ ] Build and test in a temporary copy; do not modify the live install during offline work.
- [ ] All exact translation rules match; no fuzzy or broad replacement is accepted.
- [ ] JSON parses, `node --check` passes, marker appears exactly once per patched bundle, and a second run is byte-identical.
- [ ] Existing `product.json.checksums` keys are updated only for their existing targets; unrelated keys and fields remain unchanged.
- [ ] ZIP inventory is only the runtime allowlist and contains no VSIX, legacy extension/Python patch, tests, docs, `.agents`, cache, backup, or temp sample.
- [ ] Extracted ZIP paths stay inside the extraction root and each file has a recorded SHA-256.

## Install, backup, and rollback

- [ ] User authorized real install/revert and any IDE start/stop; all matching executable processes are absent before a write.
- [ ] Backup root is external and version/commit-bound; manifest includes exact targets, file set, original hashes, patched hashes, and patch version.
- [ ] Existing manifest/backup is reused only when version, commit, patch version, absolute targets, file set, and hashes all match. Stale or partial state stops without overwrite.
- [ ] Candidate generation completes before any replacement; replacement is atomic per file and manifest is written last.
- [ ] A forced failure proves this transaction restores originals and reports partial rollback if restoration fails.
- [ ] Revert accepts only exact current patched hashes and exact backup hashes; it refuses an official upgrade or changed file.
- [ ] After install/revert, recompute all target hashes and run a second idempotency/revert check on the temporary copy.

## Runtime and release evidence

- [ ] BAT and macOS `.command` wrappers use package-relative paths, handle spaces, set/clear `ELECTRON_RUN_AS_NODE`, and propagate the CLI exit code; macOS process detection matches the exact app executable and fails closed if `ps` cannot be trusted.
- [ ] `node --test`, syntax/JSON checks, and inventory are labeled artifact evidence only.
- [ ] Real launch observes window, background processes, crash/black-screen symptoms, and user-visible settings/chat/errors/MCP shell separately.
- [ ] Git staging is task-only; `git diff --check` is clean; annotated tag peeled commit equals the intended release HEAD.
- [ ] Commit/tag/push are individually authorized. Historical `v2.1.1` remains untouched; a user-uploaded ZIP is not uploaded by the agent.
