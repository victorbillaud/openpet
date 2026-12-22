---
name: expert-review
description: Reviews an openpet change with the experts it reaches (engine determinism, motion and feel, agent integration) and returns one table of findings. Use before merging a change to contract, core, behaviors, the agent kit, a bridge, a host adapter, the playhead, a renderer, the testing kit, examples or the builder skill. Takes a base ref (default origin/main), expert names, or nothing.
metadata:
  internal: true
---

# Expert review

## 1. Get the scope

List the changed files with `git diff --name-only <base>...HEAD`, plus uncommitted changes. The base defaults to `origin/main`, or `main` without a remote.

## 2. Pick the experts

A file reaches every expert whose area matches. Skip an expert no file reaches. If names were given, use those.

| Paths                                                                                                                                                     | Expert               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `packages/contract`, `packages/core/src`, `packages/testing`, `packages/host-*`, `tests/determinism`, `scripts/`                                          | `engine-determinism` |
| `packages/contract`, `packages/behaviors`, `packages/playhead`, `packages/renderer-*`, `packages/host-*`, `examples`, `tests/aliveness`, `tests/fidelity` | `motion-and-feel`    |
| `packages/agent-kit`, `packages/bridge-*`, `packages/core/skills`                                                                                         | `agent-integration`  |

## 3. Ask them

Run the experts in parallel. In Claude Code, each one is a subagent: `engine-determinism-expert`, `motion-and-feel-expert` and `agent-integration-expert`. In another harness, read `.agents/experts/<name>/expert.md` and act as that expert, one at a time.

Give each one the base ref, the files it reaches and this instruction: "Review mode. Prove each finding, or list it under Suspected."

## 4. Hand back one table

Merge the answers. Drop duplicates and keep the strongest proof.

| Severity | File:line | Finding | Proof | Expert |
| -------- | --------- | ------- | ----- | ------ |

Severity: **breaks** (an invariant or the contract), **wrong** (a bug a test can show), **risk** (likely to break later). Then list Suspected items with what would prove them. Don't fix anything unless asked.
