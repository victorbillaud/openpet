# Why `pnpm mutate` is slow, and what to build

Phase 1 report for the maintainer: where the time goes, what each lead would save, and the choices to make before phase 2. Nothing in `scripts/mutate.mjs` has changed.

**The short version.** More than half of a run is spent waiting for Vitest after the verdict is already known. Stopping the workers at once takes a full run from 1,403 s to 527 s with the same 289 verdicts. Running the known killer files first and several instances side by side takes it to 182 s on this machine, and to 282 s with 4 workers in all, the closest this machine gets to 4 cores.

## How this was measured

- **Machine.** Apple M5 Pro, 15 cores (5 performance, 10 efficiency), 24 GB, macOS, Node 24.21.0, Vitest 5.1.2.
- **Not quiet.** Other sessions ran Blender renders, a video render and a Rust build the whole time. The load average is in the table. I could not stop them, so read the absolute numbers as upper bounds and trust the ratios more.
- **Not the target machine.** Nothing here ran on 4 cores. PR #18 reports about 45 minutes for the same 289 mutations that take 23 minutes here.
- **Branch.** `perf/mutate-rethink`, cut from `slice-6a-attention` at `800b805` because PR #18 is still open. Main is `6601010`.
- **Tool.** [profile.mjs](profile.mjs) is a copy of the runner with timers. It writes one JSON line per mutation. [summary.mjs](summary.mjs) turns a profile into tables. The experiments are flags of the profiler, not changes to the runner.
- **Every run on slice 6a printed the same 289 verdict lines** as the current runner: [data/verdicts-current-runner.txt](data/verdicts-current-runner.txt).

| Run                                       | Mutations | Wall, s | CPU in user mode, s | Load average at start and end |
| ----------------------------------------- | --------- | ------- | ------------------- | ----------------------------- |
| Current runner                            | 289       | 1,403   | 3,235               | 4.6, 5.3                      |
| Current runner with timers                | 289       | 1,424   | 3,154               | 4.8, 12.6                     |
| Current runner with timers, on main       | 189       | 377     | 924                 | 10.9, 8.4                     |
| Stop at once                              | 289       | 527     | 1,717               | 7.7, 11.9                     |
| Stop at once, killers first               | 289       | 504     | 688                 | 10.1, 5.2                     |
| The same, 4 instances with 3 workers each | 289       | 182     | not recorded        | 4.5, 5.6                      |
| The same, 2 instances with 2 workers each | 289       | 282     | not recorded        | 4.8, 3.1                      |

The first two rows are the two runs of the current runner. They differ by 1.5%, so the timers cost nothing that shows. The first row overlapped a 70 s test of the profiler. Each experiment ran once.

## The profile

All tables: [profile.md](profile.md). The current runner, 289 mutations, 14 workers.

| Part                                                           | Seconds | Share of the mutations' time |
| -------------------------------------------------------------- | ------- | ---------------------------- |
| Copy, start Vitest, list the tests                             | 0.1     |                              |
| Warm run of every listed project                               | 15.6    |                              |
| 289 mutations                                                  | 1408.0  | 100%                         |
| · Write, select and restore                                    | 0.2     | 0%                           |
| · Until the first failure                                      | 510.6   | 36%                          |
| · From the first failure until every listed project has failed | 137.1   | 10%                          |
| · After the verdict is known, until Vitest returns             | 760.1   | 54%                          |
| · Whole-project reruns                                         | 0.0     | 0%                           |

- **No whole-project rerun happened.** Every mutation was caught on the first run.
- **Writing the mutated file and choosing the tests cost 0.2 s in total.**
- **The time until every listed project has failed** is mostly test files importing: the replay test files replay every fixture in their `describe` bodies, before any test can fail.

### Distribution

| Fastest | 10% | Median | Mean | 90% | Slowest |
| ------- | --- | ------ | ---- | --- | ------- |
| 0.1     | 0.1 | 4.1    | 4.9  | 9.8 | 42.7    |

| Seconds     | Mutations | Their total, s | Share of the time |
| ----------- | --------- | -------------- | ----------------- |
| 0 to 1      | 74        | 12.5           | 1%                |
| 1 to 2      | 19        | 26.8           | 2%                |
| 2 to 3      | 10        | 24.0           | 2%                |
| 3 to 5      | 103       | 428.1          | 30%               |
| 5 to 8      | 40        | 270.2          | 19%               |
| 8 to 12     | 26        | 250.4          | 18%               |
| 12 to 20    | 8         | 124.9          | 9%                |
| 20 to 40    | 8         | 228.4          | 16%               |
| 40 and more | 1         | 42.7           | 3%                |

### By the projects a mutation lists

|                            | Mutations | Total, s | Mean, s | Mean until the first failure, s | Mean wait after the verdict, s | Share of the time |
| -------------------------- | --------- | -------- | ------- | ------------------------------- | ------------------------------ | ----------------- |
| unit                       | 192       | 984.9    | 5.1     | 2.0                             | 3.1                            | 70%               |
| unit, determinism          | 10        | 122.1    | 12.2    | 0.2                             | 6.2                            | 9%                |
| attention                  | 10        | 84.6     | 8.5     | 5.4                             | 3.0                            | 6%                |
| unit, aliveness            | 5         | 46.5     | 9.3     | 0.3                             | 2.2                            | 3%                |
| determinism                | 7         | 41.5     | 5.9     | 2.6                             | 3.4                            | 3%                |
| unit, fidelity             | 10        | 34.0     | 3.4     | 0.1                             | 0.3                            | 2%                |
| aliveness                  | 2         | 28.2     | 14.1    | 12.5                            | 1.6                            | 2%                |
| unit, intents              | 4         | 22.6     | 5.6     | 0.3                             | 5.1                            | 2%                |
| unit, intents, determinism | 1         | 16.0     | 16.0    | 0.3                             | 6.3                            | 1%                |
| budget                     | 1         | 7.1      | 7.1     | 7.1                             | 0.0                            | 1%                |
| fidelity                   | 2         | 5.4      | 2.7     | 2.7                             | 0.0                            | 0%                |
| attention, intents         | 1         | 5.4      | 5.4     | 0.1                             | 0.0                            | 0%                |
| intents                    | 11        | 4.4      | 0.4     | 0.3                             | 0.1                            | 0%                |
| scripts                    | 16        | 3.1      | 0.2     | 0.2                             | 0.0                            | 0%                |
| demo                       | 17        | 2.1      | 0.1     | 0.1                             | 0.0                            | 0%                |

### The 20 slowest

| Mutation                                                           | Projects                   | Total, s | Test files run of the projects' | First failure, s | Verdict known, s | Wait after it, s | What the wait was for                | Rerun, s |
| ------------------------------------------------------------------ | -------------------------- | -------- | ------------------------------- | ---------------- | ---------------- | ---------------- | ------------------------------------ | -------- |
| a threshold's comparison is flipped                                | unit                       | 42.7     | 20 of 26                        | 0.5              | 0.5              | 42.3             | packages/core/test/attention.test.ts |          |
| a look at the place already looked at keeps an older waiting look  | unit                       | 39.5     | 20 of 26                        | 26.6             | 26.6             | 12.9             | packages/core/test/attention.test.ts |          |
| the runtime sends each event again at every tick                   | unit, determinism          | 36.8     | 24 of 30                        | 0.2              | 18.8             | 18.0             | tests/determinism/web-replay.test.ts |          |
| an open turn is never needed to look at the work                   | attention                  | 34.4     | 2 of 2                          | 18.6             | 18.6             | 15.8             | tests/attention/replays.test.ts      |          |
| breathing ignores energy                                           | unit, determinism          | 27.5     | 12 of 30                        | 0.5              | 14.8             | 12.8             | tests/determinism/web-replay.test.ts |          |
| behaviors share the live shown affect instead of a frozen copy     | unit                       | 25.7     | 20 of 26                        | 0.4              | 0.4              | 25.3             | packages/core/test/attention.test.ts |          |
| a fact still counts on its expiry tick                             | unit                       | 21.6     | 20 of 26                        | 1.1              | 1.1              | 20.5             | packages/core/test/attention.test.ts |          |
| createState accepts any look target                                | unit                       | 21.6     | 20 of 26                        | 21.5             | 21.5             | 0.1              | packages/core/test/attention.test.ts |          |
| a turn starting keeps the look owed at the user                    | unit                       | 21.3     | 20 of 26                        | 18.3             | 18.3             | 3.0              | packages/core/test/attention.test.ts |          |
| the shown affect stops short of ±1                                 | aliveness                  | 19.0     | 5 of 5                          | 17.8             | 17.8             | 1.2              | tests/aliveness/creature.test.ts     |          |
| a look at the place already looked at starts a new look            | unit                       | 17.4     | 20 of 26                        | 17.4             | 17.4             | 0.0              | packages/core/test/attention.test.ts |          |
| a look's ask never clears                                          | unit                       | 16.6     | 20 of 26                        | 16.2             | 16.2             | 0.4              | packages/core/test/attention.test.ts |          |
| the step ignores intents                                           | unit, intents, determinism | 16.0     | 32 of 38                        | 0.3              | 9.7              | 6.3              | tests/determinism/web-replay.test.ts |          |
| an approval arriving keeps a waiting look                          | unit                       | 14.8     | 20 of 26                        | 14.6             | 14.6             | 0.2              | packages/core/test/attention.test.ts |          |
| a threshold fires only past its count                              | unit                       | 14.7     | 20 of 26                        | 0.7              | 0.7              | 14.0             | packages/core/test/attention.test.ts |          |
| session.start keeps open turns                                     | unit                       | 14.3     | 20 of 26                        | 13.2             | 13.2             | 1.1              | packages/core/test/attention.test.ts |          |
| the owed look at the user starts while already looking at the user | unit                       | 12.1     | 20 of 26                        | 12.0             | 12.0             | 0.1              | packages/core/test/attention.test.ts |          |
| a look overrides a pending approval                                | unit                       | 11.7     | 20 of 26                        | 11.7             | 11.7             | 0.0              |                                      |          |
| a held impulse never falls until released, stored as Infinity      | determinism                | 11.6     | 4 of 4                          | 3.6              | 3.6              | 8.0              | tests/determinism/web-replay.test.ts |          |
| a pending approval looks at the work                               | attention                  | 11.5     | 2 of 2                          | 7.8              | 7.8              | 3.7              | tests/attention/replays.test.ts      |          |

### What Vitest was finishing after the verdict

Vitest's cancel is graceful: each worker finishes the test it is running, or the file it is importing, before it stops. One synchronous test of several seconds holds the whole run.

| Last test file to end                 | Mutations | Total wait, s | Mean wait, s |
| ------------------------------------- | --------- | ------------- | ------------ |
| packages/core/test/attention.test.ts  | 140       | 586.4         | 4.2          |
| tests/determinism/web-replay.test.ts  | 15        | 91.4          | 6.1          |
| packages/behaviors/test/gaze.test.ts  | 28        | 35.4          | 1.3          |
| tests/attention/replays.test.ts       | 6         | 30.1          | 5.0          |
| tests/aliveness/creature.test.ts      | 4         | 7.1           | 1.8          |
| packages/behaviors/test/blink.test.ts | 1         | 3.8           | 3.8          |
| tests/fidelity/canvas.test.ts         | 5         | 3.4           | 0.7          |
| tests/intents/observed.test.ts        | 4         | 0.9           | 0.2          |
| tests/intents/moments.test.ts         | 4         | 0.7           | 0.2          |
| scripts/test/check-deps.test.ts       | 5         | 0.4           | 0.1          |
| packages/behaviors/test/sigh.test.ts  | 1         | 0.2           | 0.2          |
| tests/demo/web-play.test.ts           | 2         | 0.1           | 0.1          |

## Why the cost per mutation grew 2.6 times

The same profiler on main: the 189 mutations take 363 s, 1.9 s each. On slice 6a the 289 take 1,408 s, 4.9 s each. Both leave out the warm run. The brief's 3.2 s and 9.3 s come from another machine and give 2.9 times.

|         | Mutations    | Earlier, s | Now, s | Earlier mean, s | Now mean, s |
| ------- | ------------ | ---------- | ------ | --------------- | ----------- |
| In both | 181          | 335.8      | 783.4  | 1.9             | 4.3         |
| New     | 108          |            | 624.6  |                 | 5.8         |
| All     | 189 then 289 | 362.6      | 1408.0 | 1.9             | 4.9         |

| Projects, mutations in both | Mutations | Earlier mean, s | Now mean, s | Earlier wait after the verdict, s | Now wait after the verdict, s |
| --------------------------- | --------- | --------------- | ----------- | --------------------------------- | ----------------------------- |
| unit                        | 108       | 0.9             | 4.6         | 0.6                               | 4.3                           |
| unit, determinism           | 10        | 10.4            | 12.2        | 5.4                               | 6.2                           |
| determinism                 | 7         | 5.6             | 5.9         | 2.8                               | 3.4                           |
| unit, fidelity              | 8         | 2.9             | 3.6         | 0.3                               | 0.4                           |
| unit, intents               | 4         | 3.4             | 5.6         | 2.4                               | 5.1                           |
| aliveness                   | 1         | 9.3             | 19.0        | 1.2                               | 1.2                           |
| unit, aliveness             | 2         | 8.4             | 9.0         | 2.4                               | 2.5                           |
| unit, intents, determinism  | 1         | 7.9             | 16.0        | 4.6                               | 6.3                           |
| budget                      | 1         | 5.6             | 7.1         | 0.0                               | 0.0                           |
| fidelity                    | 2         | 2.7             | 2.7         | 0.0                               | 0.0                           |
| scripts                     | 16        | 0.4             | 0.2         | 0.0                               | 0.0                           |
| intents                     | 5         | 1.3             | 0.5         | 0.2                               | 0.1                           |
| demo                        | 16        | 0.1             | 0.1         | 0.0                               | 0.0                           |

Two causes, both from one file.

1. **The 181 mutations both branches have went from 336 s to 783 s.** For the 108 that list only `unit`, the wait after the verdict grew from 0.6 s to 4.3 s. Slice 6a added `packages/core/test/attention.test.ts` to the unit project. It takes 10 s in the warm run, beside the other test files. It imports core, so every core mutation selects it, and the cancel waits for it.
2. **The 108 new mutations cost 5.8 s each, 625 s in all.** 40 of them edit `attention.ts`. The same `attention.test.ts` catches 27 of those, and `tests/attention/replays.test.ts` catches 8. The first simulates hours of engine time in its `describe` bodies (5.7 s) before its first test runs, and the second replays every fixture there (4.3 s).

The new `attention` project that replays every fixture is not the cause: its 11 mutations cost 90 s of the 1,408.

## The determinism test that fails under load

It is a timeout, not a difference between two runs.

- The four files in `tests/determinism` read no clock.
- Six full `vitest run` at once, with no mutation, failed 18 to 21 tests each. All 116 failures were `TestTimeoutError`. None was an assertion. Every run included a determinism replay of session-a or session-c, at 30 to 90 s against their 30 s timeout.
- The unit project is more exposed than determinism. It keeps Vitest's 5 s default, and slice 6a gave it tests that take 1.0 to 1.4 s on a lightly loaded machine. In the profile above, 7 tests timed out in 4 mutations. Each of those mutations also had a real failure, so no verdict depended on a timeout. That is luck, not a rule. For one of them, "a look at the place already looked at keeps an older waiting look", the timeout came first and decided the verdict at 26.6 s. The real failure arrived only because the cancel waited. With workers stopped at once it would not have, so the timeout rule has to come before the stop.

So the current runner can already report a false "caught" on a busy machine, with or without parallelism. This load test also overloaded the maintainer's machine. It must not be rerun without a CPU limit.

## The leads

| Lead                           | What it changes                                                                                                                   | Gain                                                                                                                                                                                         | Risk to verdicts                                                                                                                                                         | Cost                                                                                    |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Stop at once**               | When every listed project has failed, the workers are stopped instead of left to finish.                                          | Measured: 1,403 s to 527 s, 62% less.                                                                                                                                                        | None seen: same 289 lines, no error, no process left, in 4 full runs. It uses a second `cancelCurrentRun`, which Vitest documents for a second Ctrl-C and not for this.  | About 5 lines and a test.                                                               |
| **Killers first**              | Remember which test file caught each mutation in each project, and run those files first. If they don't catch it, go on as today. | Measured: wall 527 s to 504 s, CPU 1,717 s to 688 s. All 289 were caught by their remembered files. Small alone, but it leaves the cores free for the next lead.                             | None: a file that fails alone fails in its project, the argument the runner already rests on. A stale entry only costs time.                                             | A small file of killers, about 40 lines and tests.                                      |
| **Several instances**          | Several runners side by side, each with its own scratch copy and its own share of the list.                                       | Measured, with the two leads above: 182 s with 4 instances of 3 workers, 282 s with 2 instances of 2 workers. Neither had a CPU limit.                                                       | Load makes tests time out, and a timeout counts as a failure today. No test timed out in either run. Needs the next lead to be safe.                                     | A coordinator, ordered output, Ctrl-C across children. The largest piece.               |
| **A timeout is not a failure** | A project whose only failures are test timeouts has not failed.                                                                   | No time. It removes the false "caught" above.                                                                                                                                                | It makes verdicts stricter. None of the 289 depends on a timeout in the measured run.                                                                                    | About 20 lines and tests.                                                               |
| **No diffs, short errors**     | Skip Vitest's diff of a failed assertion.                                                                                         | Measured ceiling: under 1%. Nine first failures had a diff over 20,000 characters, and their tests took 7 s together.                                                                        | None.                                                                                                                                                                    | Vitest has no switch for it. Not worth building.                                        |
| **Tests that import lazily**   | Move the simulations in `describe` bodies into `beforeAll`, so a file can fail before it has computed everything.                 | Estimate: after the first two leads, 236 of the 487 s go to 30 mutations caught by `attention.test.ts` at 7.9 s each. Up to about 150 s less. The replay test files would gain the same way. | The checks stay the same, to be proven as #13 proved `firstDifference`.                                                                                                  | A test change per file, each with its proof.                                            |
| **Finer selection**            | Choose tests by the lines they execute.                                                                                           | Estimate: nothing for a known mutation, since its killer is remembered. A new mutation's first run would gain.                                                                               | Low.                                                                                                                                                                     | High: V8 coverage per worker and source maps. Vitest's own coverage is not per project. |
| **Incremental runs**           | Cache each verdict under a hash of its inputs.                                                                                    | Estimate, simulated over the 15 commits of slice 6a: 12 would recheck 244 or more of the 289, because core is imported by nearly every killer.                                               | Real: fixtures, snapshots and the ESLint config are read without being imported, so a key built from imports is incomplete and a stale "caught" is possible.             | Medium, and it needs the two required tests.                                            |
| **Mutant switching**           | Load every mutation once behind a switch.                                                                                         | Measured ceiling: 0.2 s of 1,408. Vitest starts a fresh worker for each test file and imports everything again whatever the runner does.                                                     | 27 mutations touch module-level code and 37 edit files outside `packages/*/src`, in `eslint.config.mjs`, scripts, demos and test helpers. They would need a second path. | High.                                                                                   |
| **Stryker-JS**                 | Replace the runner.                                                                                                               | Not measured.                                                                                                                                                                                | It cannot run our list, see below.                                                                                                                                       | A new dev dependency with about 175 packages.                                           |

### Stryker-JS, honestly

From its docs, npm and issue tracker on 2026-12-06. Not installed and not run here.

- **It cannot keep the hand-written mutations.** Its plugins are test runners, reporters, checkers and ignorers. There is no way to supply a mutation's text. Our 289 named breaks would become thousands of generated ones, and the list as a spec would be gone.
- **Version 10.1.1** accepts Vitest 5 (`vitest >=2.0.0`), and is tested against Vitest 4.1.
- **It has open bugs that score a killed mutant as survived** on Vitest 5.1: issue 6335 (4 of 12 runs for its reporter), and issue 6213 when a project sets its own workers. Our config has 11 projects.
- **It forces one Vitest worker**, runs a serial dry run first, and starts a new worker for each mutant (issue 6348).
- **Its incremental mode** does not see changes outside mutated and test files, by its own docs.
- **What it has that we lack:** per-test coverage, an HTML report, and other people maintaining it.

It solves a different problem: finding untested code. Ours is proving that named tests can fail.

## Recommended

Build, in this order, each one a green commit with its tests:

1. **A timeout is not a failure.** First, since the next step would otherwise let a timeout decide alone.
2. **Stop at once.**
3. **Killers first.**
4. **Several instances.**

Leave out finer selection, incremental runs, mutant switching and Stryker.

**Against the targets.**

- **Full run within 10 minutes on 4 cores: likely, not proven.** 282 s here with 4 workers in all and no CPU limit, which is an estimate for 4 cores and not a run on them. The machine of #16 and #18 is 1.6 to 1.9 times slower per mutation than this one, by their own numbers against mine, which gives 7.5 to 9 minutes. That is an estimate with little margin. Lazy imports in `attention.test.ts` would add margin.
- **After-commit check within 2 minutes: not with a full run.** It needs a smaller check, decision 6.

## Decisions for the maintainer

1. **Stop at once.** Accept calling `cancelCurrentRun` twice, a behavior Vitest documents for Ctrl-C only? A Vitest upgrade could change it. A test would catch that.
2. **Where the killers live.** A committed file, such as `scripts/mutation-killers.json`: agents in a fresh worktree and CI start fast, and it shows in diffs. Or a cache outside git: no diffs, and every fresh checkout pays one slower run (527 s here against 504 s). I recommend the committed file.
3. **A project whose only failures are timeouts.** I recommend: it has not failed. Rerun its files alone, with nothing else running. If they still only time out, the verdict is `error`. This follows "a timeout never counts as caught" and changes what today's runner does.
4. **The unit project's timeout.** It is 5 s, and it now holds simulations of an hour of engine time. Raise it, or move those tests to a project with the replay timeout? This also decides how often `pnpm test` fails on a busy machine.
5. **Test changes.** May `packages/core/test/attention.test.ts` and the replay test files move their `describe`-body simulations into `beforeAll`, with #13's proof for each?
6. **The after-commit check.** A full run will not fit in 2 minutes on 4 cores. The candidate: `pnpm mutate --since <ref>` checks the mutations whose edited file or killer test file changed since the ref, and every new or changed mutation. Estimate over slice 6a's commits: 21 to 160 mutations, 37 to 396 s on one instance here, 9 of 15 commits under 100 s. It is not a verdict on the list: a change in one file can free a mutation in another. A full run before the pull request stays the rule. Do you want this, or a 4 to 5 minute full run after each commit?
7. **The target machine.** Which 4-core machine counts? I need one run on it, or your leave to use a container limited to 4 CPUs on this machine.
8. **CI.** One job could run the full list. Not wired. Do you want it on every pull request, nightly, or not yet?
9. **This folder.** Delete `scripts/mutate-report` before the pull request merges, or keep the profiler?
10. **The mutation list.** I propose no change to it.

## Your decision, provisional

Values I would pick if you say nothing. None is built.

| Value                        | Provisional choice                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| Instances                    | Half the cores, at most 4, set by a flag                                                         |
| Workers per instance         | 3, or 2 on 4 cores                                                                               |
| Killers file                 | `scripts/mutation-killers.json`, one test file per mutation and project, rewritten by a full run |
| A stale or missing killer    | Go on with the import selection, as today                                                        |
| A timeout-only project       | Rerun alone once, then `error`                                                                   |
| Warm run                     | Once, before the instances start                                                                 |
| Per-mutation timeout         | 120 s, as today                                                                                  |
| `--since` with no ref        | `origin/main`                                                                                    |
| A full run is still required | Before every pull request, and after any change to the Vitest config, the lockfile or the runner |

## Run it again

```bash
node scripts/mutate-report/profile.mjs --out profile.jsonl          # the current runner, with timers
node scripts/mutate-report/profile.mjs --out fast.jsonl --force-stop --killers profile.jsonl
node scripts/mutate-report/summary.mjs profile.jsonl                # the tables
```

The estimates for incremental runs, `--since` and the count of module-level mutations came from one-off scripts that are not in this folder.
