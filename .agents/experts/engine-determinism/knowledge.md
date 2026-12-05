# Engine determinism: knowledge

Part 1 is what holds for any deterministic simulation in JavaScript. Part 2 is how it applies to openpet. Part 3 is the checklist a review walks. When the engine's code changes, update part 2.

## 1. Deterministic simulation

### Fixed step

- A fixed-step loop advances the simulation by a constant step, whatever the display rate. The host's variable frame time goes into an accumulator, and the loop takes as many whole steps as the accumulator holds.
- Rendering interpolates between the last two states by the leftover fraction. That's why a frame can be skipped and still look smooth.
- A loop that tries to catch up after a long stall can spiral: each catch-up step makes the next frame later. The usual guard is a cap on steps per frame. openpet goes further: long gaps are not simulated at all.

### Sources of nondeterminism in JavaScript

- **Clocks.** `Date.now()`, `performance.now()` and timer callbacks differ between runs.
- **Unseeded randomness.** `Math.random()` can't be seeded or replayed.
- **Floating point.** Basic arithmetic (`+ - * /`, `Math.sqrt`) is exactly rounded under IEEE 754, so it gives the same bits everywhere for the same order of operations. `Math.sin`, `cos`, `exp`, `log`, `pow` and friends are "implementation-approximated" in the ECMAScript spec, and can differ in the last bits between V8, JavaScriptCore and Hermes. Over many steps those bits can grow into visible drift, which matters for "the same timeline on every host".
- **Order.** Reordering a sum changes its bits. Object keys iterate in insertion order, except integer-like keys, which come first in ascending order. `Map` and `Set` iterate in insertion order. `Array.prototype.sort` is stable, but an inconsistent comparator gives engine-dependent results.
- **Shared mutable state.** A module variable or a shared object mutated by one step and read by the next makes the result depend on history outside the state.
- **Asynchrony.** Promise and microtask timing depends on what else the host is doing.

### Seeded randomness

- A seeded generator is a pure function from a state to a value and the next state. Its state must live in the simulation state so a snapshot can resume it.
- Common families include xorshift variants, PCG and splitmix. They differ in speed, period, quality and how cheaply they split into independent streams.
- If every consumer draws from one stream, adding or removing a consumer shifts every later draw. Splitting streams by a stable key keeps consumers independent.

### Timed events

- An event planned for a future time needs a stable id, so it can be cancelled until it happens.
- Two events at the same time need a deterministic tiebreak, such as the order they were planned.
- Planning a constant horizon ahead gives downstream consumers time to compensate their latency. The horizon must not depend on who is listening, or the timeline changes with the listeners.

### Replay

- An input log records every input with the tick it applied at. Replaying the log from the same seed reproduces the timeline.
- Inputs that arrive between ticks apply at a tick boundary. Applying them mid-step makes replay depend on wall-clock arrival.
- A timeline snapshot (every frame and event over a run) is the strongest determinism test: run twice, diff, then compare against the stored snapshot.

## 2. In openpet

- **Where.** The engine, affect, mixer and runtime live in `packages/core`. The contract in `packages/contract`. The recorder and conformance tests in `packages/testing`. What exists, all experimental: the pure engine step, the seeded generator with one stream per behavior keyed by its name, and the runtime, which derives whole ticks from host time, catches up any gap shorter than its long-gap threshold and skips a longer one. Engine state keys each behavior's state by its name, like its random stream, and the step throws when an entry is missing. The step rejects a channel its behavior doesn't declare and any value that isn't finite, and freezes each frame. Frames carry an integer tick, and time is the tick times the tick duration, never accumulated. The mixer blends proposals per channel by blend mode (add in name order then clamp, or min). A behavior may claim its declared channel group for whole ticks; other writers of held channels are frozen, except reflexes (`base: true`), which keep stepping and drawing from their streams, and whose proposals combine with the holder's in name order. `EngineState.released` keeps, for each channel a claim released, the lived tick from which it may be claimed again, so the gap after a release counts skipped ticks and outlasts `session.start`. Body profiles live in the contract: the engine holds a profile channel to its profile's metadata and every other channel to `body.*`. The runtime gives every frame of a catch-up to every renderer, and the canvas renderer replays a backlog on its own clock, so a stall changes neither engine time nor the frames. The web host advances the runtime on each display frame and gets none in a hidden tab, so the runtime skips that gap. Every behavior's step gets one frozen copy of the affect the previous frame showed, taken before any behavior steps, so none sees this tick's affect or another's change, and writing to it throws. On the first tick that is the clamped baseline, and after a skipped gap the last frame before it. A behavior that reads the affect at one moment keeps what it read in its state: breathing paces a drawn breath on its first step, so its state is a drawn or a paced breath, told apart by whether `inhale` is present, and its draws happen where they did before it read energy. `inputsOf` lives in `tests/replay/inputs.ts`, which the web demo bundles. Its player sends inputs due by host time before each advance, matching `replay()` on a 50 ms host clock; at display rate inputs land on other ticks. The step takes the lifecycle events of its tick and the number of ticks skipped before it, and reports its work, every loop iteration, for the tick budget. Lived time is on the engine state: the step computes it once, the previous lived tick plus the ticks skipped, and both the affect and memory read it. The affect lives in engine state on lived time: impulses store the lived ticks they were born and start falling, so a skipped gap ages every impulse, attack and hold exactly, in one step with no loop over the gap. It moves the mood toward the aged net of the impulses that aren't held by the whole gap's rate, before the tick's events. A held impulse never moves the mood. Ticking through would not match that: the mood would follow the impulses as they fell. The frame combines mood and impulses per dimension, by sign, with only comparisons and sums. Only the rate cap on the frame's affect ignores skipped ticks. `runtime.send` queues an event for the next tick, and `runtime.express` an intent, applied after that tick's events. A `session.start` drops the intents queued before it, and so does a skipped gap. A `feel` intent the creature declares becomes a feeling: an impulse on lived time with the appraisal envelope, kept apart from appraisal impulses so it never moves the mood. Feelings combine per dimension by the strongest pull each way, and where they pull opposite ways the newest wins, by its lived birth tick; two born on the same tick sum, so the order of a tick's intents never matters, and the step ignores an undeclared one without touching the state. Replay fixtures in `tests/replay` drive the runtime on a virtual clock; their snapshots hold the timeline's sha256. A fixture's `text` streams through the agent kit's parser and shows at a constant rate in host time, so an intent's tick depends on its offset in the stripped text, never on how the text was chunked. Turn, tool and approval events carry an id. A held impulse lasts until its matching end event or its entry's `holdCapMs`, 2 min by default. Memory is a list of facts in engine state, each with the lived tick it is gone at, so one filter ages them over any gap. The step runs memory before the affect: for each event in order it writes a fact if a moment counts the event's type, then tries the moments that event can fire in name order, never in declaration order. A moment that fires writes two facts: that it fired recently, which lasts as long as an event's and replaces an older one, and its cooldown, which gates firing again. Memory returns the moments that fired, in firing order. A releasing moment forgets the facts it counted and hands them to the affect, which releases the impulses with the same event type and id after all of the tick's events: each falls to zero over a fixed release on lived time. `session.start` clears memory and drops the releases and the moments fired before it in its tick. Events queued over a skipped gap all land on the wake tick: they move the affect, but memory writes no fact for them, so they fire no moment, while a `session.start` among them still clears memory. `momentsOf` in `tests/replay` re-steps a fixture and reads the moment facts that appear. Selection runs last in the step, after memory, the affect and the claims for the next tick, and keeps its state in `EngineState.selection`: its own seed, keyed `selection`, which no behavior may be named, each pool's bag once it has played this session, and the cue it hands the picked behavior on the next tick. The step drops that cue on a wake tick, so a reaction picked just before a skipped gap never plays, while its pause and bag stay spent. Its pause is a `reaction` fact in memory. It draws nothing when no reaction is eligible. `reactionsOf` in `tests/replay` reads each play.
- **Invariants you own:** 1 (deterministic engine), 2 (the engine owns time), 3 (data flows one way), 6 (behavior order never matters), 7 (long gaps are not simulated) and 9 (failures stay local) in [architecture.md](../../../contributing/architecture.md#invariants).
- **Time.** The host adapter gives one monotonic clock. Only the runtime turns it into engine time. Synced events are planned a constant horizon ahead. Startles are published at once, unplanned. Planned events are cancelled when the user interrupts or the answer stops.
- **Purity.** ESLint bans clocks, `Math.random`, timers, I/O, asynchrony, module-level `let`/`var`, the `Math` functions engines may round differently and `**` in contract, core and behaviors ([code.md](../../../contributing/code.md#purity)). `Math.sqrt` stays allowed. Lint can't see a shared object mutated across steps. Determinism tests catch that.
- **Not settled:** tick rate, horizon, the generator and how behaviors draw from it, the input log format. See [Not settled yet](../../../contributing/architecture.md#not-settled-yet). Point out the trade-offs, but don't pick.

## 3. Review checklist

1. Does any code in contract, core or behaviors read a clock, a global or anything outside its arguments?
2. Does every random draw come from the seed in the state, and does the step return the advanced seed?
3. Does any result depend on the order behaviors run, or on iteration order that isn't guaranteed?
4. Does anything depend on which renderers are attached?
5. Can every planned event be cancelled by id, and do events at the same time have a stable order?
6. Do inputs apply at tick boundaries, and are they recorded so replay reproduces them?
7. After a long gap, does the creature wake up instead of catching up?
8. Does a failing renderer get detached without touching engine state?
9. Is there a test that replays the same inputs twice and compares timelines?
