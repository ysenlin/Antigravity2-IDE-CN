---
name: releasing-antigravity-localization
description: Use when switching a Windows or macOS Antigravity IDE 2.5.2+ install to the script-only Chinese patch, installing or reverting a real IDE, or preparing a source Git/tag release; also trigger when a running process, stale backup, unknown version, partial marker, or source-only evidence could make the release unsafe.
---

# Releasing Antigravity Localization

## Core contract

Treat the release as a version-bound file transaction, not as a VSIX build. The 2.5.2 cutover uses `patch_cli.js`/`patch_core.js`; the historical 2.1.1 VSIX/tag is not rewritten. Fail closed on ambiguity. A one-click wrapper or explicit `--stop-running` may stop only processes whose executable path exactly matches the selected installation; never kill broadly by process name.

## Authorization gates

Separate these actions and ask for the missing authorization instead of inferring it:

| Action | Default | Required evidence/authorization |
|---|---|---|
| Read source, inspect an install, build a temp copy | allowed | no live write |
| Write a real install or external backup | user approval | IDE closed and preflight green |
| Start/close IDE or perform real revert | user approval | report the exact path and impact first |
| `git commit`, tag, push, or upload | separate approval | only task files staged |

Never write while the target IDE is still running. A failed/unknown process query is not “probably closed”; stop. Process termination is allowed only through the exact-executable-path rule above; do not overwrite another version or silently upload an artifact.

## Workflow

Choose evidence by the actual change before following this workflow. A small deterministic localization fix uses its existing source/diff evidence; publishing it does not require another full suite, live reinstall or startup benchmark. Reuse unchanged validated code and install evidence. Full testing belongs to major version changes or an explicit user request; steps below apply only to the authorized delivery scope.

1. **Preflight.** Start from a known source revision with a clear, scoped diff; unrelated dirty files may remain unstaged and must not enter the candidate. Dynamically locate `Antigravity IDE.exe` and derive `resources/app`; if discovery is ambiguous, require `--install-dir`. Parse `product.json` and bind the candidate to the supported IDE version and internal commit. Record target paths and SHA-256 hashes. Reject `app.asar`, missing `resources/app`, unknown/foreign versions, missing files, foreign/partial markers, or indeterminate process state.
2. **Offline candidate.** Use a temporary copy of `resources/app`, never the live directory. Generate all bundle/NLS/extension-manifest candidates; every exact rule must match or already be translated. Preserve dynamic third-party/MCP payloads. Update only checksum keys that already exist in `product.json`. Check marker uniqueness, JSON and Node syntax, and second-run byte equality.
3. **Source delivery.** Publish the reviewed source revision through an authorized Git tag. Users obtain the platform-provided source archive or check out that tag, then run the scripts from the complete source directory. No custom runtime ZIP build or upload is required. Wrappers and tests must load the CLI, loader, indexed rule shards, and extension translations from their own source directory regardless of the caller's working directory. macOS wrappers invoke the bundled Electron runtime with `ELECTRON_RUN_AS_NODE=1`; document `bash ./<script>.command` as the installation entry point.
4. **Install.** After explicit approval, re-check the exact executable path and all matching processes. Build candidates first, validate the external version/commit-bound backup manifest, then write backups and atomically replace all targets. Write the manifest last. Any failure must restore this transaction's originals and report whether rollback was complete. Start the IDE only after all checks pass.
5. **Idempotency.** Run `--check` and a second install against the same temp copy. “Already current” is success only when every target byte and the version-bound manifest agree; a marker without its manifest is an error. Never reuse a `.bak` or manifest from another version, path, commit, patch version, file set, or hash.
6. **Revert.** With approval and the IDE closed, require the current marker, exact manifest version/commit/patch version, exact file set/targets, current patched hashes, and original backup hashes. Refuse to restore if the IDE was officially upgraded, the marker disappeared, or any current hash changed; make a new clean baseline instead. Verify every original SHA-256 after a successful revert.
7. **Release.** Run the checks in [references/release-gates.md](references/release-gates.md), then report source HEAD/tag, IDE version/commit, offline tests, temp install/idempotency/revert, and real UI status separately. `node --test`, a source archive, or checksum evidence never claims UI correctness or a successful real install. Stage only task files, run `git diff --check`, create an annotated tag only when authorized, verify its peeled commit, and push only after separate approval. Do not alter historical `v2.1.1`.

## Red flags

- “The window is probably closed” or “the old `.bak` looks right” → stop and run the corresponding gate.
- A wide replacement, repeated helper, or a second marker → reject the candidate; this is a black-screen risk.
- A source or offline test reported as an installation/UI result → relabel it with its actual evidence level.
- A frontend-only refresh retries optional title modification or signing → reuse the verified runtime/title through the existing generation mechanism, including both applied and not_applied states; do not change backend bytes to update a label.
- A local extraction mangles Chinese entrypoint names → compare archive headers and extraction encoding first; correct the temporary extraction, not product filenames. Git attributes may normalize line endings; distinguish that from source drift.

## Git-only follow-up

When the user asks only for commit/push, handle the scoped diff and requested branches. Preserve tag objects and use an expected-old-value lease only when tag migration is explicitly requested. Main-targeted tags must peel to the verified main commit; use fast-forward branch updates and verify remote refs after pushing. A later documentation/skill push without tag migration leaves all tags untouched. Keep backup artifacts outside the source tree, and do not launch product tests or reinstall solely because Git refs are changing.

## Minimal handoff

```text
Target: <exe> / <resources/app>
IDE: <supported version> / <commit>    Patch: <patch version>
Source: <HEAD/tag>
Offline: <tests, rules, syntax>
Temp copy: <install/idempotency/revert result>
Real install/UI: <not authorized | result>
Git: <not requested | commit/tag/push evidence>
```
