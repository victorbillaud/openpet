# Profile of `pnpm mutate` on slice-6a-attention, against main

Written by `node scripts/mutate-report/summary.mjs data/slice-6a.jsonl.gz data/main.jsonl.gz`. The last section compares with main.

## Totals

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

Vitest ran with 14 workers. Verdicts: 289 caught. Whole-project reruns: 0.

## Distribution of the time per mutation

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

## By the projects a mutation lists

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

## By the file a mutation edits

|                                                          | Mutations | Total, s | Mean, s | Mean until the first failure, s | Mean wait after the verdict, s | Share of the time |
| -------------------------------------------------------- | --------- | -------- | ------- | ------------------------------- | ------------------------------ | ----------------- |
| packages/core/src/attention.ts                           | 40        | 410.4    | 10.3    | 8.4                             | 1.9                            | 29%               |
| packages/core/src/engine.ts                              | 45        | 253.8    | 5.6     | 1.3                             | 3.8                            | 18%               |
| packages/core/src/affect.ts                              | 48        | 242.9    | 5.1     | 1.1                             | 3.5                            | 17%               |
| packages/core/src/moments.ts                             | 15        | 145.3    | 9.7     | 0.3                             | 9.3                            | 10%               |
| packages/core/src/runtime.ts                             | 7         | 75.8     | 10.8    | 0.2                             | 6.5                            | 5%                |
| packages/core/src/selection.ts                           | 13        | 54.8     | 4.2     | 0.3                             | 3.9                            | 4%                |
| packages/behaviors/src/breathing.ts                      | 3         | 39.2     | 13.1    | 0.3                             | 6.3                            | 3%                |
| packages/behaviors/src/gaze.ts                           | 12        | 37.6     | 3.1     | 1.0                             | 2.2                            | 3%                |
| packages/behaviors/src/blink.ts                          | 13        | 34.6     | 2.7     | 1.9                             | 0.7                            | 2%                |
| packages/renderer-canvas/src/renderer.ts                 | 11        | 26.3     | 2.4     | 0.6                             | 0.3                            | 2%                |
| demos/creature.ts                                        | 2         | 12.3     | 6.2     | 1.5                             | 2.0                            | 1%                |
| packages/contract/src/index.ts                           | 3         | 11.7     | 3.9     | 0.2                             | 3.7                            | 1%                |
| packages/behaviors/src/smile.ts                          | 1         | 10.7     | 10.7    | 0.1                             | 6.7                            | 1%                |
| packages/agent-kit/src/parser.ts                         | 11        | 8.5      | 0.8     | 0.1                             | 0.4                            | 1%                |
| packages/renderer-text-face/src/index.ts                 | 6         | 7.5      | 1.2     | 0.1                             | 0.0                            | 1%                |
| packages/core/src/affect.ts, packages/core/src/engine.ts | 1         | 7.2      | 7.2     | 0.6                             | 6.5                            | 1%                |
| packages/renderer-canvas/src/face.ts                     | 9         | 6.8      | 0.8     | 0.1                             | 0.0                            | 0%                |
| packages/core/src/feel.ts                                | 1         | 6.4      | 6.4     | 0.4                             | 5.7                            | 0%                |
| tests/attention/anti-patterns.ts                         | 2         | 5.2      | 2.6     | 0.1                             | 2.6                            | 0%                |
| packages/behaviors/src/reaction.ts                       | 4         | 4.9      | 1.2     | 0.1                             | 1.1                            | 0%                |
| eslint.config.mjs                                        | 5         | 2.4      | 0.5     | 0.4                             | 0.1                            | 0%                |
| demos/web/play.ts                                        | 7         | 1.3      | 0.2     | 0.2                             | 0.0                            | 0%                |
| packages/host-web/src/index.ts                           | 8         | 0.8      | 0.1     | 0.1                             | 0.0                            | 0%                |
| scripts/reduce-session.mjs                               | 11        | 0.7      | 0.1     | 0.1                             | 0.0                            | 0%                |
| demos/web/marks.ts                                       | 5         | 0.6      | 0.1     | 0.1                             | 0.0                            | 0%                |
| demos/web/url.ts                                         | 5         | 0.3      | 0.1     | 0.1                             | 0.0                            | 0%                |
| packages/renderer-canvas/src/interpolate.ts              | 1         | 0.1      | 0.1     | 0.1                             | 0.0                            | 0%                |

## The 20 slowest mutations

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

## What Vitest was finishing after the verdict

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

## What catches the mutations

321 first failures, one per listed project, come from 40 test files. 1 of them are test timeouts. Mutations with a project whose every recorded failure is a timeout: 0.

| Test file that fails first                         | Project     | Mutations |
| -------------------------------------------------- | ----------- | --------- |
| packages/core/test/attention.test.ts               | unit        | 30        |
| packages/core/test/affect.test.ts                  | unit        | 28        |
| packages/core/test/moments.test.ts                 | unit        | 24        |
| packages/core/test/selection.test.ts               | unit        | 23        |
| packages/behaviors/test/gaze.test.ts               | unit        | 15        |
| tests/determinism/replay.test.ts                   | determinism | 14        |
| packages/behaviors/test/blink.test.ts              | unit        | 14        |
| packages/core/test/mixer.test.ts                   | unit        | 11        |
| packages/core/test/runtime.test.ts                 | unit        | 11        |
| scripts/test/reduce-session.test.ts                | scripts     | 11        |
| tests/fidelity/canvas.test.ts                      | fidelity    | 10        |
| packages/core/test/intents.test.ts                 | unit        | 10        |
| packages/renderer-canvas/test/face.test.ts         | unit        | 9         |
| packages/renderer-canvas/test/renderer.test.ts     | unit        | 9         |
| tests/attention/replays.test.ts                    | attention   | 9         |
| packages/core/test/engine.test.ts                  | unit        | 7         |
| tests/demo/web-marks.test.ts                       | demo        | 7         |
| packages/agent-kit/test/parser.test.ts             | unit        | 7         |
| tests/intents/look.test.ts                         | intents     | 7         |
| packages/host-web/test/host.test.ts                | unit        | 6         |
| packages/renderer-text-face/test/text-face.test.ts | unit        | 6         |
| tests/demo/web-play.test.ts                        | demo        | 5         |
| tests/demo/web-url.test.ts                         | demo        | 5         |
| tests/intents/observed.test.ts                     | intents     | 5         |
| scripts/test/purity.test.ts                        | scripts     | 5         |

First failures with a diff over 20,000 characters:

| Mutation                                                          | Test                                                                                                                                                | Diff, characters | Test time, s |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------ |
| appraisal entries are looked up through the prototype             | packages/core/test/affect.test.ts › events that do nothing > an event type named like an Object property                                            | 1237350          | 3.3          |
| a look overrides a pending approval                               | packages/core/test/attention.test.ts › the look intent > changes nothing while an approval is pending                                               | 715792           | 2.2          |
| the engine applies an undeclared look                             | packages/core/test/attention.test.ts › the look intent > at a target the creature doesn't declare, or to a creature declaring none, changes nothing | 466045           | 0.6          |
| a tool event opens a turn                                         | packages/core/test/attention.test.ts › a turn open > ignores tool events, during the turn and after it                                              | 267591           | 0.3          |
| the web host passes its clock in microseconds                     | tests/determinism/web-host.test.ts › the web host > gives the recorded timeline at jittered display frames                                          | 133226           | 0.2          |
| the step keeps a feel for an emotion the creature doesn't declare | packages/core/test/intents.test.ts › a dropped intent leaves the state as it was > an emotion the creature doesn't declare                          | 80247            | 0.2          |
| runtime.send drops the event                                      | tests/determinism/replay.test.ts › replaying approval-wait with the demo creature > matches the stored timeline                                     | 46508            | 0.0          |
| the runtime sends each event again at every tick                  | tests/determinism/replay.test.ts › replaying approval-wait with the demo creature > matches the stored timeline                                     | 46508            | 0.0          |
| a held impulse never falls until released, stored as Infinity     | tests/determinism/replay.test.ts › replaying approval-wait with the demo creature > matches the stored timeline                                     | 32642            | 0.0          |

## The warm run, with no mutation

| Project     | Test files | Tests | Importing and collecting, s | Running tests, s |
| ----------- | ---------- | ----- | --------------------------- | ---------------- |
| determinism | 4          | 79    | 14.5                        | 12.6             |
| aliveness   | 5          | 213   | 22.0                        | 3.1              |
| unit        | 26         | 632   | 7.5                         | 8.4              |
| fidelity    | 2          | 73    | 7.8                         | 2.5              |
| budget      | 1          | 1     | 0.1                         | 8.6              |
| attention   | 2          | 58    | 4.4                         | 3.4              |
| intents     | 8          | 58    | 0.2                         | 1.5              |
| scripts     | 4          | 195   | 0.3                         | 0.8              |
| demo        | 3          | 26    | 0.3                         | 0.3              |

| Slowest test files                    | Project     | Importing and collecting, s | Tests, s |
| ------------------------------------- | ----------- | --------------------------- | -------- |
| tests/determinism/replay.test.ts      | determinism | 4.5                         | 11.1     |
| tests/aliveness/creature.test.ts      | aliveness   | 9.7                         | 2.3      |
| tests/determinism/web-replay.test.ts  | determinism | 9.9                         | 0.8      |
| packages/core/test/attention.test.ts  | unit        | 5.7                         | 4.4      |
| tests/budget/tick.test.ts             | budget      | 0.1                         | 8.6      |
| tests/aliveness/affect.test.ts        | aliveness   | 7.6                         | 0.5      |
| tests/attention/replays.test.ts       | attention   | 4.3                         | 3.4      |
| tests/fidelity/canvas.test.ts         | fidelity    | 3.3                         | 2.2      |
| tests/fidelity/text-face.test.ts      | fidelity    | 4.5                         | 0.3      |
| tests/aliveness/blink.test.ts         | aliveness   | 3.0                         | 0.1      |
| tests/aliveness/breathing.test.ts     | aliveness   | 1.6                         | 0.2      |
| packages/behaviors/test/gaze.test.ts  | unit        | 0.0                         | 1.7      |
| packages/behaviors/test/blink.test.ts | unit        | 0.0                         | 1.3      |
| packages/behaviors/test/yawn.test.ts  | unit        | 1.1                         | 0.1      |
| tests/determinism/heartbeat.test.ts   | determinism | 0.1                         | 0.6      |

| Slowest tests                                                                                                                                                                         | Seconds |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| tests/budget/tick.test.ts › no tick of the demo creature through any replay fixture does more work than its baseline                                                                  | 8.6     |
| tests/determinism/replay.test.ts › resuming session-c > from a state saved as JSON every 1000 ticks, before each skipped gap, or at every tick of one fixture gives the same timeline | 3.0     |
| tests/determinism/replay.test.ts › replaying session-c with the demo creature > gives a byte-identical timeline twice                                                                 | 2.1     |
| tests/attention/replays.test.ts › replaying session-c > no gaze stares: none holds one spot longer than the longest look and a shift                                                  | 1.7     |
| packages/behaviors/test/gaze.test.ts › in the engine > a yawn's claim leaves it untouched                                                                                             | 1.4     |
| packages/core/test/attention.test.ts › idle for an hour, seed 1 > looks at spots inside the away region, on both sides, each apart from the last                                      | 1.4     |
| tests/determinism/replay.test.ts › resuming session-a > from a state saved as JSON every 1000 ticks, before each skipped gap, or at every tick of one fixture gives the same timeline | 1.3     |
| packages/core/test/attention.test.ts › idle for an hour, seed 2 > looks at spots inside the away region, on both sides, each apart from the last                                      | 1.3     |
| packages/core/test/attention.test.ts › idle for an hour, seed 3 > looks at spots inside the away region, on both sides, each apart from the last                                      | 1.2     |
| tests/determinism/replay.test.ts › resuming session-b > from a state saved as JSON every 1000 ticks, before each skipped gap, or at every tick of one fixture gives the same timeline | 1.0     |
| packages/behaviors/test/blink.test.ts › a large gaze shift > cues a blink under a yawn's claim too                                                                                    | 1.0     |
| tests/aliveness/creature.test.ts › the breath never holds still when swell, at size 1.5, lands anywhere on a deep sigh                                                                | 0.9     |

## Against the earlier profile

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

| Test file                             | Project     | Earlier, s | Now, s |
| ------------------------------------- | ----------- | ---------- | ------ |
| packages/core/test/attention.test.ts  | unit        | new        | 10.1   |
| tests/attention/replays.test.ts       | attention   | new        | 7.7    |
| tests/determinism/replay.test.ts      | determinism | 13.4       | 15.5   |
| packages/behaviors/test/gaze.test.ts  | unit        | new        | 1.7    |
| packages/behaviors/test/blink.test.ts | unit        | 0.0        | 1.4    |
| tests/determinism/web-replay.test.ts  | determinism | 9.4        | 10.7   |
| tests/aliveness/affect.test.ts        | aliveness   | 7.0        | 8.1    |
| tests/budget/tick.test.ts             | budget      | 7.6        | 8.7    |
| tests/aliveness/creature.test.ts      | aliveness   | 11.0       | 12.0   |
| tests/fidelity/canvas.test.ts         | fidelity    | 4.8        | 5.5    |
| tests/fidelity/text-face.test.ts      | fidelity    | 4.1        | 4.8    |
| packages/behaviors/test/yawn.test.ts  | unit        | 1.1        | 1.2    |
| tests/attention/anti-patterns.test.ts | attention   | new        | 0.1    |
| tests/intents/moments.test.ts         | intents     | 0.3        | 0.4    |
| tests/intents/look.test.ts            | intents     | new        | 0.1    |
