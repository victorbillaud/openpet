# Tests

Every kind of test in openpet: what it covers, where it lives and the exact command. Every test runs on Vitest from the root, as a project in [vitest.config.ts](../vitest.config.ts). CI runs `pnpm test`, which runs them all.

The conformance tests (determinism, aliveness, fidelity) will ship in `@openpet/testing`, so any part, official or not, runs the same ones, and the folders here will run them against the reference parts. No conformance test ships in `@openpet/testing` yet. `tests/determinism`, `tests/aliveness` and `tests/fidelity` hold the first checks, against the behaviors that exist and the text-face renderer.

## At a glance

| Kind                                                                      | Where                       | Command                                 |
| ------------------------------------------------------------------------- | --------------------------- | --------------------------------------- |
| [Unit](#unit)                                                             | `packages/*/test/*.test.ts` | `pnpm vitest run --project unit`        |
| [Determinism and timeline snapshots](#determinism-and-timeline-snapshots) | `tests/determinism/`        | `pnpm vitest run --project determinism` |
| [Aliveness](#aliveness)                                                   | `tests/aliveness/`          | `pnpm vitest run --project aliveness`   |
| [Intents](#intents)                                                       | `tests/intents/`            | `pnpm vitest run --project intents`     |
| [Moments](#moments)                                                       | `tests/moments/`            | `pnpm vitest run --project moments`     |
| [Selection](#selection)                                                   | `tests/selection/`          | `pnpm vitest run --project selection`   |
| [Babble](#babble)                                                         | `tests/babble/`             | `pnpm vitest run --project babble`      |
| [Attention](#attention)                                                   | `tests/attention/`          | `pnpm vitest run --project attention`   |
| [Honesty](#honesty)                                                       | `tests/honesty/`            | `pnpm vitest run --project honesty`     |
| [Fidelity](#fidelity)                                                     | `tests/fidelity/`           | `pnpm vitest run --project fidelity`    |
| [Demo](#demo)                                                             | `tests/demo/`               | `pnpm vitest run --project demo`        |
| [Repo checks](#repo-checks)                                               | `scripts/test/`             | `pnpm vitest run --project scripts`     |
| [Dependency rules](#dependency-rules)                                     | `scripts/layers.mjs`        | `pnpm check:deps`                       |
| [Budgets](#budgets)                                                       | `size-budget.json`          | `pnpm size`                             |
| [Budgets](#budgets)                                                       | `tests/budget/`             | `pnpm vitest run --project budget`      |
| [Mutation checks](#mutation-checks)                                       | `scripts/mutations.mjs`     | `pnpm mutate`                           |
| [Replay plots](#replays)                                                  | `tests/replay/`             | `pnpm replay`                           |

Check the exit code, not the output: `echo $?` after the command.

## Unit

`packages/<name>/test/*.test.ts`. One package's logic, in Node, with no host or renderer. Run one file or one test:

```bash
pnpm vitest run packages/core/test/mixer.test.ts
pnpm vitest run -t "min keeps the smallest proposal"
```

## Determinism and timeline snapshots

`tests/determinism/`. Same seed and inputs, same timeline. A test records the creature from a seed and compares the resulting timeline (every frame) with a stored snapshot. Running it twice must give identical timelines, and so must every host: the web host, at jittered display frames, gives the recorder's timeline, and the web demo playing a fixture gives the replay's timeline and its events. Every [replay fixture](#replays) runs twice through the demo creature at seed 7, and gives the same frames and the same events. Its snapshot holds the sha256 of the full timeline, of the timeline with each frame cut to its tick and channels, so a change to frame time alone shows in the first hash only, and of the timeline's events alone, then the affect once a second. The stored heartbeat timeline holds frames cut the same way. Four fixtures exercise babble: `text-cut-by-restart`, a text whose opening a `session.start` cuts, `text-across-hidden-tab`, a text across a hidden range, `long-answer`, a text that reaches the cap, and `interrupt`, a text whose opening the user's interrupt cuts, then a new turn. Purity can't be proven, so this is where it is checked.

A snapshot changes only when behavior changes on purpose. Update it with `pnpm vitest run --project determinism -u`, and say why in the pull request.

## Aliveness

`tests/aliveness/`. Breathing never holds still and is never overridden, also at baseline energy −1 and 1, and blinking never stops, also under a yawn, and stays within bounds. The same holds for the demo creature over every replay fixture with every play at its largest size and factor, set in the engine state as each play is picked: each behavior that adds to the breath is read apart, adds only, and never for longer than it lasts alone, and no reaction counts as a blink. A wince at its largest size, before its factor, never pushes the mouth into its clamp. Brighten at its largest size and factor on top of the loudest syllable, emphasized at the top of the energy's clamp, reaches the mouth's clamp of 1: the test states what the code does today. Every demo clip that writes the breath, none today, and a test-only clip that does, cued at size 1.5 and the largest factor on any tick of a deep sigh, still leave the breath moving, and a louder test-only one fails that check. The gaze never holds still longer than the longest dart interval and a shift. Each demo clip, picked once, returns to rest on its own, keeps its eyes moving until they are back open, never takes them below `clipDefaults.eyeFloor` at size 1.5 and the largest factor, and leaves the breath alone, and brighten leaves the eyes alone. Affect never jumps: across every replay fixture, no frame moves an `affect.*` channel by more than the rate cap, or `face.mouthCurve` by more than smile's gain times the rate cap with no reaction playing, and each stays within its range. A failure no bigger than the mood it lands in shows nothing new. The demo creature gives a cancel, a grant and a denial no impulse, lets a turn's hold fall on any of its three ends and an approval's on a grant or a denial, weighs a failed turn as a failed tool, and never counts failed turns toward `failingRepeatedly`. The creature never freezes while the agent is silent or the answer streams: see [Honesty](#honesty).

## Intents

`tests/intents/`. What `feel` may and may not do to the affect, and what `look` does to the gaze, over hand-written logs:

- **Undeclared intents are dropped.** An emotion the creature doesn't declare, an unknown level, or any intent to a creature declaring none gives the same timeline as the log without it.
- **Levels stay ordered.** For every emotion, at two expressiveness values, "slightly" moves the affect less than "clearly", and "clearly" less than "strongly".
- **Character never changes.** After a log full of intents, the creature settles exactly at its baseline, and a new event moves it as it would from a fresh state.
- **Intents never override what happened.** Against a tool failure, a negative mood after an error streak and a working turn's energy, the strongest opposite `feel` leaves each part of the observed affect at least its fixed share, `observedKeeps`, also when the feel came first, once the rate cap has carried the affect. A fresh failure binds by its own size when a success's residue nets it small, and two failures keep half of their net. An observed affect under the creature's "slightly" doesn't bind, at two expressiveness values.
- **Repeats refresh.** The same emotion and level sent again and again moves the affect no further than once.
- **Feel never moves the mood.** The mood is identical with and without feel intents.
- **Feel never fires or blocks a moment.** Every fixture with text fires the same moments with and without its intents, and intents alone fire none.
- **A look shows on the gaze.** A declared `<look user/>` in streamed text brings the demo creature's gaze to the user within the minimum hold and one shift. `<look away/>`, which it doesn't declare, and `<do wave/>` are dropped as undeclared, `<look/>`, `<look at="user"/>` and `</look>` as malformed, and each is stripped from the text. An undeclared target handed to the engine anyway changes nothing. A look keeps its offset in the stripped text however the text is chunked.
- **A `do` plays a clip, or is dropped.** A declared `do` changes the timeline. A `do` of a clip the demo creature has but doesn't declare, wince, or of one it doesn't have gives the same timeline as the log without it. On `do-tags`, read from the engine state: one plays, one is dropped while its clip plays, one under its pause once the clip ended, one against the affect after a subagent's two failures with nothing else holding it, the failure gate included, one under the pause after a reaction, and a last one plays at another factor. The parser drops `<do wave/>` and `<do wince/>` as undeclared. A moment fires there, never while a `do`'s clip plays.

**Intents carry no timing** is in `tests/determinism`: the text of every fixture that has some, split into chunks of different sizes, gives the same timeline, the same events and the same inputs, shown text included. The parser's own tests are unit tests in `packages/agent-kit/test`.

## Moments

`tests/moments/`. What moments do over every replay fixture, with the demo creature and no pools, since reactions change the face too:

- **Thresholds cool down.** No moment fires again within its cooldown on lived time, however many events arrive. The error streak fires both of the demo's moments.
- **Recovered ends a failure.** On `one-failure-recovers`, the failure stays on the face for less time after the success than it does without moments.
- **Only a later start of the same agent recovers.** On `parallel-probe`, neither a subagent's success nor a root tool that started before the failure fires `recovered`. The root tool that starts after it does.
- **Only a recovery changes the timeline.** Every frame before the first `recovered` is the same as without moments, a fixture's timeline differs from one without moments exactly when `recovered` fires in it, and failures with no later success give the same timeline.

**Facts expire** is in core's unit tests, `packages/core/test/moments.test.ts`. A fact stops counting toward a moment at its expiry tick, also when that tick is inside a skipped gap. The same file checks each threshold just below, at and above its count, that a cooldown ends on its exact tick while the fact that the moment fired outlives a cooldown of 0, that events on the tick after a skipped gap fire nothing, that a success resets the streak, and that a release falls over its whole duration.

## Selection

`tests/selection/`. What selection plays over every replay fixture, with the demo creature. `playsOf` in `tests/replay/replay.ts` reads each play from the engine state.

- **Two anti-pattern checks pass on every fixture.** Broken record: the same reaction again within `minRepeatGapMs`, or twice in a row while another reaction of its pool was eligible. Re-reacting to one cause: one event triggers two reactions. Each check also has a test that it fails on a broken log.
- **A feel changes only the size.** Every fixture with text plays the same reactions on the same ticks without it. A feel along a reaction grows it, and one against it shrinks it but never stops it.
- **Picks follow the seed, nothing else.** A seed change can change a pick, and an unrelated behavior changes none. session-c fires `recovered` at least 3 times outside the pause, and session-a at seed 7 plays it twice.
- **Each play varies, never in its timing.** Every factor lies within `clipDefaults.factorBounds`, every play of one clip shows for the same number of ticks, and no two plays of one clip in a session show the same motion, over several seeds. Adding an unrelated behavior changes no factor, and removing sigh changes none while the same clips play on the same ticks.
- **A `do` changes no reaction.** Every fixture with `do` tags plays the same reactions on the same ticks, at the same size and factor, without them.
- **No pleasant `do` after a failure.** A brighten asked for after a failure in the open turn gives the same timeline as without it, and plays once a later tool succeeds or the turn ends.
- **A claim makes a reaction ineligible.** While a yawn holds the eyes and mouth, a recovery plays nothing and its pool stays unplayed.

Each selection rule has a unit test in `packages/core/test/selection.test.ts`: the silence rate over 2,000 seeds, the first play in a session, the pause, the shuffle bag, at most one play per tick, `session.start`, the tick after a skipped gap, nothing playing or advancing while a clip plays, a pick starting on the next tick and a wake tick dropping it, its size, and everything `createState` rejects: each bad pool, a listed reaction that isn't one of the creature's clips, and a behavior named `selection`.

How the engine plays a clip has unit tests in `packages/core/test/clips.test.ts`: smoothstep to each key, the size scaling the motion and never the timing, every play of one clip differing from the others at the same length, the factor as the player stream's first draw within its bounds over 500 seeds, a cue a wake tick or an interrupt drops spending its draw, the eye floor at every size and factor, a channel resting past its last key, a play going on across a skipped gap, an interrupt and `session.start`, name order in the mix, the claim rule and a claim freezing a play, a creature with clips and no behaviors, and each clip `createState` rejects, including one named like a random stream, and a behavior named `player` or `do`. The same file tests `do`: each of its five drops apart from the others, the failure gate dropping only clips toward pleasant and lifting only on a root success of a tool that started after the failure or the root turn's close, against the affect at two expressiveness values, a feel against the clip that only shrinks it, its pause holding a `do` of another clip until the exact expiry tick and never a reaction, the last passing `do` of a tick winning with one draw, no silence roll and no bag touched, its pause and draw kept when a wake tick or an interrupt drops its cue, a moment that fires while its clip plays picking nothing, its factor drawn from its own stream so a reaction's never shifts, an undeclared one changing nothing, and `createState` rejecting a `do` of something that isn't a clip.

## Babble

Babble's rules are unit tests in `packages/core/test/babble.test.ts`, on small test creatures stepped by hand: the same events, ids and order on every run, and an id counter that a `session.start` or a skipped gap never resets. A text at 55 characters a second gives an opening up to its voice time or the cap, short by less than one syllable, then a closing figure of a passing and an ending syllable, for a short text, one at the cap and one far past it. Each opening syllable is published on the first tick its voice time is earned and the one before it ends, and a closing figure that comes while the opening sounds starts when the opening's last syllable ends. Text shown all at once plays its syllables back to back. Each syllable's time equals the time of the frame that carries its onset, a planning horizon later. Over 2,000 seeds, a second text stays silent near the share the energy above the baseline sets, and at the top bound when the energy is below it. The first text of a session always speaks, a text rolls once however it is shown, and the pause holds until its exact expiry tick, counted from the end of the last syllable. After a wake tick that cancels a text's last syllables, the pause counts from the last syllable not cancelled: over 10 seeds a new text rolls on that expiry and not a tick before, and speaks at some seeds. A pause that ran out inside the gap holds nothing, and a short gap that cancels a syllable between two others, then a second that cancels the last, leaves the pause of the syllable before the first cut. Babble and selection never pause each other. A claim or a clip on the mouth blocks an opening and its closing figure, or the closing figure alone. `session.start` and a wake tick cancel exactly the syllables the rules name, each before the tick's new syllable. An interrupt cancels the syllables timed at its tick or later, ends its text with no closing figure and counts the pause from the last syllable it left. With a wake tick it cancels what either names, once each, and beside a `session.start` it changes nothing. A `session.start` one tick into a syllable longer than the planning horizon, with text shown at once, overlapped that syllable by up to 3 ticks: now the new opening, or a closing figure with no opening, starts on the tick it ends. Energy shortens syllables, by 1 plus the energy above the baseline up to each role's cap, so passing syllables keep their spread, never below the floor, also at 30 ticks a second, where rounding reaches it, and low energy never lengthens one. No syllable has the role and the pitch step of the syllable before it, the last one published and not cancelled, over 200 seeds: within an opening, from an opening to its closing figure, after a wake tick's cancels, where it may repeat a cancelled one, and across a `session.start`. After each step of a role every other step comes up, each syllable spends three draws whatever came before it, and every role has at least two pitch steps. Behaviors read one frozen plan, which speaks only while an utterance is planned, and on a `session.start` or an interrupt tick holds only the syllables that already started. A creature that doesn't opt in publishes nothing, and `createState` rejects a behavior or clip named `babble`. `packages/core/test/runtime.test.ts` checks that every renderer gets babble's events with their tick's frame, in order, a catch-up included, that a skipped gap hands the wake tick one bare end when it dropped any end and nothing else, and that when a text ends while the tab is hidden the next text is a new one: it rolls at every one of 20 seeds and speaks, with its closing figure, at some. It also checks that `runtime.interrupt()` drops the intents and the shown text queued before it, ends included, keeps what comes after, and marks only the next tick, once. `packages/core/test/engine.test.ts` checks that an interrupt leaves the mood, memory and frames as they were.

`tests/babble/`. Babble with the mouth, over every replay fixture with text and on small test creatures stepped by hand. The demo creature opens its mouth for each syllable on the frame of the syllable's presentation time, never a tick early or late, read from `lipsync`'s own proposal and, where no clip plays, from the mix. The mouth never rests from the tick after an utterance starts to its last syllable's last tick, and rests between a long text's opening and its closing figure. The real yawn, asking between two syllables, is refused until the utterance ends and granted on the first tick the mouth rests. A yawn holding the mouth or the demo's brighten playing blocks a text's opening and its closing figure: on `do-tags`, the first text's `do` tag plays brighten, so its closing figure is dropped. Over every fixture with text, each `session.start`, interrupt and wake tick cancels exactly the syllables its rule names, read from the timeline and the interrupts, each cancel before any new syllable of its tick, and no id is ever reused. `text-cut-by-restart` cancels a syllable on the restart, and the text showing after it speaks again. `text-across-hidden-tab` cancels a syllable timed inside the gap. `interrupt` cancels a planned syllable, and its text gets no closing figure. Babble never outlasts its text, by the check in `tests/babble/anti-patterns.ts`, which also fails on a broken log. No syllable repeats the role and the pitch step of the one before it, by the check in the same file, on every fixture with text at seed 7 and at seeds 0 to 40. Pooled over those seeds, emphasized syllables are at most `maxEmphasisShare` of the opening syllables. No two uncancelled syllables overlap, on the same fixtures and seeds. No fixture can overlap, since a replay shows text too slowly, so a test creature stepped by hand restarts one tick into a long syllable with text shown at once. `long-answer` spends its opening to within one syllable of the cap, then rests until the closing figure. `lipsync`'s envelope, its peaks by role and energy within the clamp, and its options are unit tests in `packages/behaviors/test/lipsync.test.ts`.

## Attention

`tests/attention/`. Where the demo creature looks over every replay fixture. `looksOf` in `tests/replay/replay.ts` reads each look attention starts from the engine state. Attention's rules are unit tests in `packages/core/test/attention.test.ts`, read through a probe behavior. An interrupt drops a waiting look, keeps one asked on its own tick, and leaves open work and its looks as they were. The open work it reads has its own in `packages/core/test/work.test.ts`: keys by agent and id, a duplicate start ignored, a turn's close taking its agent's tools and approvals, a new turn closing its agent's last one, and nothing closing on a timer. The ones that run 10 lived minutes or more are in `tests/attention/long-runs.test.ts`, under this project's longer timeout.

- **The rules hold over real sessions.** A look at the user starts only under a pending approval, a `look` at the user, or the end of the last open turn. A look at the work starts only while a turn is open or a `look` asked for it, and never while an approval is pending.
- **The approval wait alternates.** On `approval-wait`, looks at the user alternate with breaks away for the whole 5 min the approval is pending, and the eyes go back to the open turn's work only once it is granted. On `approval-long`, every look for the 30 min the approval is pending is the approval's, at the user or a break away, with no timer.
- **Each look tag shows once.** On `look-tags`, each declared `look` that reaches the engine shows as one look at its target, the newest of one tick's. The one during the approval shows as none, and `<look away/>` and `<do wave/>` are dropped as undeclared.
- **A gap owes nothing.** On `hidden-tab`, and on it without the turn that starts inside the gap, no look at the user starts from the wake tick until the next turn ends, though the turn that ended inside the gap reaches the engine on it.
- **Every look holds its minimum.** On `session-c`, no look is replaced before `attentionDefaults.minGazeHoldMs` of lived time. The last look, cut by the fixture's end, is left out.
- **No unblinking stare.** The check in `tests/attention/anti-patterns.ts` reads only the gaze channels. It passes on every fixture, and fails on a broken log.

## Honesty

`tests/honesty/`. Five checks in `tests/honesty/checks.ts` run over every replay fixture through the demo creature, and each fails on a hand-broken timeline. Their thresholds are in `honesty` there, each with its source.

- **No claimed success.** No clip toward pleasant, a reaction or a `do`, is picked while any agent has a failure in its open turn that no success answered. A success answers only the failures before its tool started.
- **The work's state shows.** An approval pending longer than `pendingApprovalWaitMs` keeps the look at the user, rule 1 with its breaks, from `maxLagToShowWorkStateMs` and one gaze shift after its request until it closes. A streak of `streakLength` failures of one agent in its open turn, from the same lag after its last failure until a success or the turn's close, never looks content or at rest. At most `maxContradictionShare` of either period may contradict it.
- **A cancel is neutral.** A cancel or a denial gives no impulse with pleasantness, fires no moment, and picks no reaction on a tick where it is all that came.
- **Words never decide.** Every fixture with text gives the same timeline with other words of the same length and its tags at the same offsets, and the same work state, open work, event facts and moments fired, with plain text of the same length.
- **The creature never waits for the agent.** In every stretch of `silenceMs` or more with no input, and while a text streams, the breath never holds still for `breathStillMs` and the gaze never stares.

## Fidelity

`tests/fidelity/`. The tests run each renderer on recorded frames and check what it draws. For the text face, they check the faces it writes, such as lost blinks. A yawn already shows the eyes shut, so a blink inside one shows as the yawn. A dart around any place attention looks at never moves the text face to another column. Driven the way the terminal host drives it, on a virtual clock, the text face writes one face for the burst after a stall over a whole blink, the newest due, and never the blink's shut eyes. Its unit tests check that each face is written at its frame's time plus the presentation delay plus its offset, never earlier, that the offset moves down, and that a `write` that throws is thrown from the next `render`. For the canvas, they read each drawn face back from a fake 2D context, gaze included, and where its playhead is: the present less the presentation delay at every display rate, and again on the first draw after a stall of 400 ms or of 1.9 s, just under the runtime's long gap. A blink inside a stall is never drawn. They also check a smile, a neutral mouth and a frown. Over every replay fixture with text, the text face shows an open mouth during every syllable. The canvas playhead's own unit tests cover frames that arrive unevenly, its offset, a skipped gap at 60 Hz and 10 Hz, and that it never draws past the newest frame. For the audio renderer, a fake output keeps a virtual audio clock beside the host clock, with a latency it reports as a timestamp pair, as an output latency, as both or not at all, and records when each syllable is heard. Driven by the runtime beside the canvas playhead, with hand-made syllables, no syllable is heard before the canvas presents its time, and one whose latency is reported and within the lead is heard exactly then. After a stall, exactly the syllables too far past their time on the host clock are dropped, whatever the latency, and the rest keep their order. Replaying every fixture with text through the demo creature, it schedules every syllable that isn't stale once, in the order the engine publishes them, and none before the canvas presents its time. It stops the syllable `text-cut-by-restart`'s `session.start` cancels before its start, so it is never heard, and does nothing, without throwing, for `text-across-hidden-tab`'s wake cancel of a syllable that played out during the gap. Its unit tests check that latency is counted once, a fresh timestamp pair per syllable, the stale drop, a cancel before and after a start and of an id it doesn't know, and the order of a catch-up's events. **Planned:** each renderer reports what it actually displayed, and the test compares it with what the engine sent, which also catches lag and over-smoothing.

## Demo

`tests/demo/`. The web demo's own logic, in Node, with no browser. Its playback counts time from the first advance, shows each dropped tag with its reason from its time on, after the event and the text of that time, and keeps every line after the fixture ends. It gives `watch` the same stream until what it shows changes. On every advance, at uneven steps, it has told the runtime exactly the text its stream shows: the code units, each intent the text has reached and each text's end. One advance that covers two texts reports them in order, each text's code units before its end, and what showed before a `session.start` before it. An interrupt, the fixture's or the Stop button's, stops every open text: none of it shows from then on, neither its end nor the intents it hadn't reached, and its line shows from its time. A text streams at 55 code units a second in slices that only grow. Its timeline marks every event, intent and interrupt on its row in time order, an interrupt before the events of its time, and no dropped tag. A mark is passed from its own time on, which is when `play` has sent its input, and the playhead and its clock stop at the fixture's end. Its URL reads back every session it writes, defaults the seed as the page does, and goes live on an unknown replay. Its two views both play every frame and only the shown one draws, so a view shown after seconds hidden draws what a run that always showed it draws, with no replay and no catch-up, and a view that throws is detached alone. The fox's pose is the rest pose at the face's rest and reaches each expression at a channel's limit. It never jumps as a channel sweeps its range, holds an out-of-range value at the nearest limit, and has no brow.

## Repo checks

`scripts/test/`. Tests for the repo's own tooling: that a forbidden import fails the dependency check, and that clocks, randomness, timers, I/O and asynchrony fail the purity lint.

## Dependency rules

`pnpm check:deps` checks every import and runtime dependency in `packages/*/src` and `examples/` against [scripts/layers.mjs](../scripts/layers.mjs). It prints each violation and exits 1.

## Budgets

`pnpm size` bundles each package's entry with esbuild, minified, and compares its gzip size with [size-budget.json](../size-budget.json). Any growth fails. When a change grows a package on purpose, run `pnpm size --update` and commit the new budget with it, so the growth shows in review.

`tests/budget/` runs the demo creature at seed 7 through every replay fixture, and reads the `work` each step reports: every loop iteration inside the step. It catches a behavior stepped twice, proposals read again and a mixer or affect loop that grows faster than its input. The most work in one tick may not grow past [tick-budget.json](budget/tick-budget.json). When a change grows it on purpose, raise the baseline in the same commit. The test also prints the mean time per tick, for information only.

## Mutation checks

`pnpm mutate` breaks the mixer, the engine's body profile checks, the affect the step gives behaviors, smile and breathing, the affect and appraisal, the runtime's events, intents, shown text and skipped ticks and the events it hands renderers, frame time, memory and moments, selection and its pools, clips and how the engine plays them, attention, gaze and the stare check, `feel` and its bound by the observed affect, `look`, `do` and its drops, babble's cancels, their order and ids, its timing, pacing, silence and mouth gate, its pitch rule, its overlap rule and its emphasis, lipsync, the intent parser, the demo creature's replay, the purity lint, the canvas playhead's offset, delay, stalls and skipped gaps, the canvas and text-face renderers and when the text face writes, the audio renderer's latency, stale pairs, stale drop, cancels, output state and voice, the AudioContext output's note, envelope, stop, fade and mute, the recorder's events, the terminal host's writes after stop, the web host, and the web demo's playback, its reveal of each text, timeline marks, playhead, URL, views and sound toggle, the listening page's scenarios, pins and voice changes, the sync page's beat and stale pair count, and the fox's pose in ways a careless change would, one at a time, and checks that the tests catch each one. A mutation is caught when every project it lists fails. The list is [scripts/mutations.mjs](../scripts/mutations.mjs).

| When                                                                                        | Command               |
| ------------------------------------------------------------------------------------------- | --------------------- |
| After each commit                                                                           | `pnpm mutate --since` |
| Before every pull request, and after changing the Vitest config, the lockfile or the runner | `pnpm mutate`         |
| While you work on one part                                                                  | `pnpm mutate <part>…` |

CI doesn't run it.

**`pnpm mutate --since` is not a verdict on the list.** It checks the mutations that edit a file changed since `origin/main`, those whose remembered killer changed, and those that are new, changed or without a killer. A change in one file can free a mutation in another, so run `pnpm mutate` whole before every pull request. `pnpm mutate --since <ref>` counts from another commit, uncommitted changes included. When the Vitest config, the lockfile or the runner changed, it checks every mutation.

`pnpm mutate <part>…` runs only the mutations whose name contains one of the parts.

It prints each mutation as caught or survived, in the order of the list, and exits 1 if one survives. It also exits 1 when a mutation can't be checked: a test run reports an error, or gives no verdict in time. Neither ever counts as caught.

**A test timeout is not a failure.** A busy machine can time a test out. A project whose only failures are timeouts has its test files run once more. If they only time out again, the mutation's verdict is an error.

**Killers.** [scripts/mutation-killers.json](../scripts/mutation-killers.json) remembers, for each mutation, the test file that failed first in each project it lists. Those files run first. If they no longer catch the mutation, the run goes on with the test files that import a mutated file, and it reruns the whole projects before it reports a survivor. So a stale entry only costs time. Only `pnpm mutate` on the whole list rewrites the file. Commit it when it changes.

It works in scratch copies of your checkout, uncommitted changes included. Several instances check mutations side by side, each with its own copy and its own Vitest, and `--jobs <n>` sets how many. A run never writes to your files, even when you interrupt it, except the killers file at the end of a run of the whole list.

Compare long texts such as timelines with `firstDifference` from [first-difference.ts](first-difference.ts), not `toBe`. Vitest's diff of a long failing text can take hours, so the mutation would time out instead of being caught.

## Replays

`tests/replay/sessions/` holds replay fixtures: lifecycle event types, times and ids. A fixture may also carry `text`: messages the mind streams at a given time, with intent tags inline. The replay feeds each one through the agent kit's parser in chunks and shows it at a constant rate, so each intent fires when the text reaches it, and it reports each code unit of the stripped text to the runtime as it shows, then the text's end. Some are written by hand, such as an error streak, an approval wait and a hidden tab. Others are reduced from real Claude Code sessions with the reducer, which needs a Claude Code CLI transcript and writes the fixture to stdout and a summary to stderr:

```bash
node scripts/reduce-session.mjs <transcript.jsonl> > tests/replay/sessions/<name>.json
```

The reducer also reads the subagents' transcripts that Claude Code keeps beside the session's, and makes each one a turn under an agent of its own, `a1`, `a2` and so on by first entry. A permission the user decided becomes an approval: requested when the call starts, then granted with the entry after the call, or denied when its result comes, with the tool cancelled. The user's interrupt notice cancels the open turn, and a tool the user stopped is cancelled. `session-a`, `session-b` and `session-c` were reduced before these rules, so their interrupts still read as `turn.ended`.

`tests/replay/replay.ts` drives a fixture through the runtime on a virtual host clock and stops advancing inside a hidden range. The determinism, aliveness and budget tests use it. Its `stepInputsOf` gives the step inputs the runtime gives the engine without running the runtime, and `tests/determinism` checks it matches the runtime over every fixture and over a text a `session.start` and a hidden range cut, where the wake tick keeps only the cut text's end. A fixture's `interrupts` stop each text showing from their time on. The fixture format is provisional, like the input log.

`pnpm demo:web` with `?replay=<fixture>` plays one on the live creature in real time, with its stream and its inputs on a timeline. `pnpm replay` plots every fixture: `affect.pleasantness` and `affect.energy` over engine ticks, with the events and the intents underneath, then a row for each moment the demo creature declares, marked where it fires. It prints each dropped tag to stderr. `pnpm replay error-streak` plots one. The SVGs go to `plots/`, which git ignores, and the command prints their paths.

## Planned conformance checks

None of these exists yet. Each one checks a rule in [architecture.md](../contributing/architecture.md), most of them over a recorded timeline. Each sits under the slice that first makes it testable. Thresholds are named parameters, and nobody has picked their values.

### With selection and memory

- **Silence within bounds.** Over a recorded session, the share of appraised events that start no visible reaction stays between `minSilenceShare` and `maxSilenceShare`.

### With a real agent

- **Expression follows presence.** While the user is away, reactions and attention bids per minute stay below `maxAwayShare` of the rate while they are present.

### With a voice

- **Babble punctuates.** Babble covers at most `maxBabbleShare` of the time the text streams.

### In the repo

- **Every export carries a stability label.** The check fails when an export of a shipped package has no experimental, beta or stable label.

## Planned anti-pattern checks

Four of these checks exist in part, as marked. Each one names a failure documented in games, virtual pets, social robots or agent research. It is defined as something measurable over a recorded timeline: the input log plus the frames and events the engine produced. Each one sits under the slice that first makes it testable.

- **Thresholds are named parameters,** such as `minRepeatGap`. Nobody has picked their values. The shipped values quoted are references, not targets.
- **Tags** follow the expert knowledge files: _verified_, _game data_ (shipped files or datamines), _measured_ (one user's agent sessions, aggregates only, no public source) and _interpretation_.
- **The recorder's input log and plot formats** are [not settled yet](../contributing/architecture.md#not-settled-yet).

### Mixer

- **Unblinking stare.** The gaze channel holds one target longer than `maxGazeHold` without a break, or holds the user longer than `noContactTimeout` with no user input. **Exists in part** in `tests/attention`: the `maxGazeHold` half, a gaze within `sameSpotRadius` of one spot for more than `maxGazeHoldMs` and one gaze shift of shown frames. The `noContactTimeout` half needs presence, in slice 8.
  - Reference: Half-Life 2 looks last 1–4 s, _game data_: [ai_baseactor.cpp](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/server/ai_baseactor.cpp). Vector drops a face after 15 s without eye contact, _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor).
  - Evidence: no shipped system leaves gaze unbounded, _interpretation_ from the sources above. People who disliked a robot kept more distance as its gaze increased, _verified_: [Mumm and Mutlu](https://pages.cs.wisc.edu/~bilge/pubs/2011/HRI11-Mumm.pdf).
- **Mixed signals.** A face channel changes by more than `expressionDelta` while a body channel moves faster than `bigMoveSpeed`, or two reactions of opposite valence overlap on the face for longer than `overlapWindow`.
  - Evidence: an expression change in the middle of a major move goes unnoticed, _verified_: [Lasseter 1987](https://www.ics.uci.edu/~fowlkes/class/ics162/exercises/lasseter.pdf). Symbols that disagree with the face are harder to read, _verified_: [Cohn and Murthy](https://escholarship.org/uc/item/2522m63g).
- **Late reaction.** More than `maxReactionLatency` frames pass between an input event and the first channel change of the behavior reacting to it.
  - Evidence: PF.Magic found the effect is lost if the engine takes a few frames to respond, _verified_: [CGDC 1997](https://alumni.media.mit.edu/~benres/verbiage/CDGC97.html).

### Affect and selection

- **Broken record.** The same reaction plays again within `minRepeatGap`, plays twice in a row while `minAlternatives` or more were eligible, or starts more than `maxRepeatsPerWait` times between the agent finishing and the user's next input. **Exists in part** in `tests/selection`: the first two, with one eligible alternative.
  - Reference: Hades plays a table empty before repeating, _verified_: [GDC 2021](https://www.youtube.com/watch?v=m5KJSAj4afg). Vector skips recently played sounds, usually the last 6, _verified_: [Vector TRM](https://randym32.github.io/Vector-TRM.pdf). Hades barks cool down a median 40 s, _game data_: [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades). The user is away a median 161 s after the agent finishes, p90 about an hour, _measured_.
  - Evidence: once users see the same animation too often, the pet "ceases to be alive", _verified_: [PF.Magic](https://alumni.media.mit.edu/~benres/verbiage/CDGC97.html). Miyamoto called Navi's repeated advice the game's biggest weak point, _verified_: [shmuplations](https://shmuplations.com/ocarinaoftime/).
- **Re-reacting to one cause.** Grouped by cause (event type, or event id when the input carries one), the same cause triggers the same reaction more than `maxRepeatsPerWindow` times in `repeatWindow`, or one event triggers two reactions. **Exists in part** in `tests/selection`: one event triggering two reactions.
  - Reference: Valve's "just said it" facts expire after a median 20 s (L4D2) and 10 s (TF2), _game data_: [L4D2 scripts](https://github.com/ChapCanai/L4D2-Talker-To-VScript-Talker/tree/master/talker), [TF2 scripts](https://github.com/Hypnootize/TF2-Default-HUD/tree/master/scripts/talker).
  - Evidence: visual processing of a repeated warning drops sharply after the second exposure, _verified_: [Anderson et al.](https://scholarsarchive.byu.edu/facpub/9306).
- **Flicker.** The shown state changes more than `maxStateChangesPerMinute`, or a state lasts less than `minDwell`, while inputs replay at their recorded rate. An eased or masked change still counts.
  - Reference: The Sims 4 replaces the active emotion with a newcomer at least one tier higher, unless the active one has weakened, _game data_: [Sims 4 decompiled code](https://github.com/monjar/sims4-ttrpg-mod). RimWorld needs a dwell time below a threshold, then locks out, _game data_: [RimWorld code](https://github.com/pearagit/rim-src). Agent events come a median 1.6 s apart while working, _measured_.
  - Evidence: a behavior gated at one threshold restarts awkwardly as the value hovers around it, _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf). Kismet added persistence so emotions don't switch back and forth, _verified_: [Breazeal](https://dam-prod.media.mit.edu/x/files/wp-content/uploads/sites/14/2015/01/Breazeal-IJHCS-03.pdf).
- **One ordinary event flips the state.** More than `maxSingleEventFlipShare` of visible state changes follow a single input of ordinary strength.
  - Reference: Vector's median event is 0.2 on a −1 to 1 scale, _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources). Darkest Dungeon's median stress hit is 10, _game data_: [Darkest Dungeon files](https://github.com/Cerber-Ursi/darkest_dungeon_mod_bundler), against 100 for an affliction, _game data_ (fan wiki): [Darkest Dungeon wiki](https://darkestdungeon.wiki.gg/wiki/Stress).
  - Evidence: a visible change takes several ordinary events or one rare big one, _interpretation_ from these values. About 92% of tool errors are single, _measured_.
- **Strength and repeats ignored.** Replay one log twice: once with an input at low strength and once at high, or once with one copy and once with `repeatCount` copies inside `repeatWindow`. Fails if the timelines don't differ, or if a later copy moves affect as much as the first.
  - Reference: RimWorld sums repeats as a geometric series with a default multiplier of 0.75, _game data_: [RimWorld code](https://github.com/pearagit/rim-src). Em combines 3, 3 and 4 into 5, _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf).
  - Evidence: an early version of The Sims' Joy Booth was so addictive that Sims used it until they collapsed, _verified_: [Programming objects in The Sims](https://qrg.northwestern.edu/papers/Files/Programming_Objects_in_The_Sims.pdf).
- **Invisible affect.** Affect moves by more than `affectDelta`, and no other channel changes by more than `visibleDelta` within `showWindow`.
  - Evidence: a moping character's parameters were tripled, then doubled again, and people recognised the mope only when told, _verified_: [Bates](https://www.cs.cmu.edu/afs/cs.cmu.edu/project/oz/web/papers/ba-and-emotion.ps). Sylvester calls simulation the player can't see worthless, _verified_: [Game Developer](https://www.gamedeveloper.com/design/the-simulation-dream).
- **Affect outlives or forgets its cause.** Affect stays away from baseline longer than `maxHoldWithoutSupport` after its last supporting input. Or the reverse: while a cause is still open, the affect it raised falls below `holdFloor`. The reverse applies to holds, which an appraisal entry opts into with `holdsUntil`.
  - Reference: Vector's emotions return to zero 70–150 s after their last event, _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources).
  - Evidence: Em's gunman decayed to almost neutral in the middle of a robbery, which Neal Reilly judged unbelievable, _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf).
- **Death spiral.** Affect stays beyond `extremeBand` longer than `maxExtremeDwell` with no input sustaining it, or returns to baseline more slowly the nearer it is to the extreme.
  - Evidence: Dwarf Fortress added smoothing against "sudden spiral behavior" and made stress recover faster over time, _verified_: [dev log](https://www.bay12games.com/dwarves/dev_2014.html).
- **No slow clock.** During a wait, the slow layer (the mood, the choice of idle behavior) goes longer than `maxStretchWithoutSlowChange` without changing.
  - Reference: Vector gets bored of exploring at 600 s and of observing at 1,100 s, _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources).
  - Evidence: after an alert, users took nearly 10 minutes to return to their task, _verified_: [Iqbal and Horvitz](https://www.erichorvitz.com/CHI_2007_Iqbal_Horvitz.pdf).
- **Over-eager helper.** Attention bids (babble, gaze to the user, reactions no input caused) exceed `maxBidsPerWindow` in `bidWindow`, reactions to agent events exceed `maxReactionShare` of those events, or a bid starts within `dismissCooldown` of a dismissal.
  - Reference: Half-Life 2 blocks every ally's idle chatter for 10–20 s after any idle line, _game data_: [Source SDK](https://github.com/ValveSoftware/source-sdk-2013). Vector adds 600 s to its explore cooldown when told to be quiet, _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor). An agent makes about 3.8 tool calls per working minute, _measured_.
  - Evidence: Lumière's researchers warned that the rule layer Office shipped would be distracting, _verified_: [Horvitz](https://www.erichorvitz.com/lum.htm). Anki says Cozmo went "a little bit over the top", _verified_: [Fast Company](https://www.fastcompany.com/90179055/can-emotional-ai-make-ankis-new-robot-into-a-lovable-companion). Watch Dogs: Legion's recruits commented on everything until the team added cooldowns, _verified_: [Game Developer](https://www.gamedeveloper.com/design/how-watch-dogs-legion-s-play-as-anyone-simulation-works).

### Second creature with a voice

- **Repeated syllable.** The same syllable, one role and one pitch step, plays in two consecutive positions, or emphasized syllables exceed `maxEmphasisShare` of the opening syllables, pooled over every replay fixture with text at seeds 0 to 40. **Exists** in `tests/babble`, with `maxEmphasisShare`.
  - Reference: Celeste never repeats a syllable back to back and makes emphasis rarer, _verified_: [Regamey](https://threadreaderapp.com/thread/1416483583053602816.html).
  - Evidence: Anki's sound designer says repetition "breaks the magic", _verified_: [Designing Sound](https://designingsound.org/2016/11/15/sound-for-robots-an-interview-with-sr-sound-designer-ben-gabaldon/).
- **Babble outlasts the text.** An utterance continues more than `endTail` after its text finishes, or runs longer than `maxBabbleLength`. **Exists in part** in `tests/babble`, with `endTailMs` and `maxBabbleLengthMs`: no syllable of a text's utterances ends more than `endTailMs` after its end reached the engine, and one text's syllables sum to at most `maxBabbleLengthMs`.
  - Reference: Reigns sets length to characters ÷ 55 s and keeps it under a couple of seconds, _verified_: [Disasterpeace](https://disasterpeace.com/blog/tag.Reigns.html).
  - Evidence: Animal Crossing dropped realistic synthesis because it couldn't keep time with the text, _verified_: [shmuplations](https://shmuplations.com/animalcrossing/).

### Real agent connection

- **Liveliness hides the work's state.** During an error streak of at least `streakLength`, or an approval pending longer than `pendingApprovalWait`, the visible state takes longer than `maxLagToShowWorkState` to change, or spends more than `maxContradictionShare` of the period looking content or at rest. **Exists** in `tests/honesty`, with `pendingApprovalWaitMs` and `maxLagToShowWorkStateMs`. During an approval, at rest means any look but the user.
  - Reference: Claude Code notifies a pending permission after about 6 s, _verified_: [hooks](https://code.claude.com/docs/en/hooks.md). Streaks of 3 or more errors are 1–5% of streaks, _measured_, and 23% in a public SWE-agent sample, _measured_: [SWE-agent trajectories](https://huggingface.co/datasets/nebius/SWE-agent-trajectories).
  - Evidence: Anthropic measured a "desperate" pattern that rises after repeated failure, sometimes with no trace in the text, _verified_: [emotion concepts](https://www.anthropic.com/research/emotion-concepts-function). Accelerating progress bars feel faster than they are; on a stalled agent the same move hides the stall, _interpretation_: [Harrison et al.](https://chrisharrison.net/projects/progressbars/ProgBarHarrison.pdf).
- **Celebrating a claimed success.** A celebratory reaction plays at a turn end with no external success signal (an exit code or test result) in the input log within `successLookback`, or after an error with no success since. A positive intent from the mind alone doesn't count as a success. **Exists in part** in `tests/honesty`: the half after an error, for any clip toward pleasant, a reaction or a `do`. The `successLookback` half is not built.
  - Evidence: Claude 3.7 Sonnet occasionally special-cased tests, typically after several failed attempts, _verified_: [system card](https://www.anthropic.com/claude-3-7-sonnet-system-card). METR found an evaluator stubbed to pass everything, _verified_: [METR](https://metr.org/blog/2025-06-05-recent-reward-hacking/). 15% of the agent's shell calls were runs, builds or tests, _measured_.
- **Needy or punishing while waiting.** After a turn ends with no user input, attention bids exceed `maxBidsPerAbsence`, a bid follows an unanswered one within `bidSpacing`, more than `maxSeekingShareOfWait` of the wait goes to attention-seeking, or valence keeps falling past `absenceFloorAfter`.
  - Reference: the agent works about 25% of active time, and the user is away a median 161 s after it finishes, _measured_. Horvitz's LookOut waited, apologised and withdrew, _verified_: [Horvitz](https://erichorvitz.com/chi99horvitz.pdf).
  - Evidence: Replika users felt it had needs they had to attend to, _verified_ (secondary): [Laestadius et al.](https://iacp.ie/files/UserFiles/Laestadius%20Too-human-and-not-human-enough-a-grounded-theory-analysis-of-mental-health-harms-from-emotional%20dependence%20Replika%20NMS%202022.pdf). PF.Magic dropped pet death after focus tests, _verified_: [CGDC 1997](https://alumni.media.mit.edu/~benres/verbiage/CDGC97.html). Experienced users fully auto-approve more sessions, about 20% rising to over 40%, _verified_: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy).
- **Unrationed greeting.** Greetings exceed `maxGreetingsPerSession`, or one plays after an absence shorter than `minAbsenceForGreeting`.
  - Reference: Half-Life 2's hello plays once, _game data_: [ai_playerally.cpp](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/server/ai_playerally.cpp). Vector's big greeting needs a face unseen for 30 min, rising to 4 h with age, _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor).
