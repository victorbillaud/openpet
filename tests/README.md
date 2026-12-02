# Tests

Every kind of test in openpet: what it covers, where it lives and the exact command. Every test runs on Vitest from the root, as a project in [vitest.config.ts](../vitest.config.ts). CI runs `pnpm test`, which runs them all.

The conformance tests (determinism, aliveness, fidelity) ship in `@openpet/testing`, so any part, official or not, runs the same ones. The folders here run them against the reference parts. No conformance test ships in `@openpet/testing` yet. `tests/determinism` and `tests/aliveness` hold the first checks, against breathing and blink. `tests/fidelity` appears with its first test.

## At a glance

| Kind                                                                      | Where                       | Command                                 |
| ------------------------------------------------------------------------- | --------------------------- | --------------------------------------- |
| [Unit](#unit)                                                             | `packages/*/test/*.test.ts` | `pnpm vitest run --project unit`        |
| [Determinism and timeline snapshots](#determinism-and-timeline-snapshots) | `tests/determinism/`        | `pnpm vitest run --project determinism` |
| [Aliveness](#aliveness)                                                   | `tests/aliveness/`          | `pnpm vitest run --project aliveness`   |
| [Fidelity](#fidelity)                                                     | `tests/fidelity/`           | `pnpm vitest run --project fidelity`    |
| [Repo checks](#repo-checks)                                               | `scripts/test/`             | `pnpm vitest run --project scripts`     |
| [Dependency rules](#dependency-rules)                                     | `scripts/layers.mjs`        | `pnpm check:deps`                       |
| [Budgets](#budgets)                                                       | `size-budget.json`          | `pnpm size`                             |

Check the exit code, not the output: `echo $?` after the command.

## Unit

`packages/<name>/test/*.test.ts`. One package's logic, in Node, with no host or renderer. Run one file or one test:

```bash
pnpm vitest run packages/core/test/mixer.test.ts
pnpm vitest run -t "decays toward baseline"
```

## Determinism and timeline snapshots

`tests/determinism/`. Same seed and inputs, same timeline. A test replays an input log through the engine and compares the resulting timeline (every frame and event) with a stored snapshot. Running it twice must give identical timelines, and so must every host. Purity can't be proven, so this is where it is checked.

A snapshot changes only when behavior changes on purpose. Update it with `pnpm vitest run --project determinism -u`, and say why in the pull request.

## Aliveness

`tests/aliveness/`. The creature never freezes, breathing is never overridden, blinking never stops and stays within bounds, and affect never jumps, including while the agent is silent or the answer is streaming.

## Fidelity

`tests/fidelity/`. Each renderer reports what it actually displayed, and the test compares it with what the engine sent. It catches lost blinks, lag and over-smoothing.

## Repo checks

`scripts/test/`. Tests for the repo's own tooling: that a forbidden import fails the dependency check, and that clocks, randomness, timers, I/O and asynchrony fail the purity lint.

## Dependency rules

`pnpm check:deps` checks every import and runtime dependency in `packages/*/src` and `examples/` against [scripts/layers.mjs](../scripts/layers.mjs). It prints each violation and exits 1.

## Budgets

`pnpm size` bundles each package's entry with esbuild, minified, and compares its gzip size with [size-budget.json](../size-budget.json). Any growth fails. When a change grows a package on purpose, run `pnpm size --update` and commit the new budget with it, so the growth shows in review.
