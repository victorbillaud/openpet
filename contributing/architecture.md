# Architecture

How openpet is shaped: the layers, what each one owns, the rules that keep them swappable, and what isn't decided yet. Read it before you write code in any package.

Everything above the frame contract decides what the creature does. Everything below it decides how the creature is shown.

## Layers

Each layer has one job. The "never" column keeps layers swappable.

| Layer             | Where                          | Owns                                                                                        | Never                                                                 |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Frame contract    | `packages/contract`            | Channel shapes and metadata, events, capabilities, version                                  | Logic or dependencies                                                 |
| Engine            | `packages/core`                | One fixed tick: affect, behaviors, mixer, timed events and their cancellation               | I/O, reading a clock, knowing renderers                               |
| Runtime           | `packages/core`                | Engine time, the tick loop, attached renderers, dispatch, isolating failures                | Changing what the creature does                                       |
| Behaviors         | `packages/behaviors`           | One aspect of aliveness, with its parameters and rules                                      | Knowing renderers, hosts or wall-clock time                           |
| Creature manifest | `examples/`                    | Behaviors and parameters, intents, body channels                                            | Code or rendering details                                             |
| Agent kit         | `packages/agent-kit`           | Lifecycle port, intent parsing and placement, contract prompt, snapshots                    | Setting channels or bypassing the engine                              |
| Agent bridges     | `packages/bridge-*`            | Translating one agent stack into lifecycle events                                           | Creature logic                                                        |
| Host adapter      | `packages/host-*`              | Clock, tick scheduler, inputs                                                               | Creature state or logic                                               |
| Renderer          | `packages/renderer-*`          | One medium, on its own clock, compensating its own latency                                  | Writing engine state, talking to other renderers, smoothing away feel |
| Testing kit       | `packages/testing`             | Recorder (attached like a renderer: input log, replay, channel plots) and conformance tests | Production paths                                                      |
| Skill and docs    | `packages/core/skills/openpet` | Teaching builders the rules, from reference code                                            | Replacing the tests                                                   |

**Tie-breaker.** If two renderers must agree on something, it belongs in the engine. If it is style, it belongs in the renderer. A syllable's timing is engine; its timbre is renderer.

## The engine step

At every fixed tick, intents move the affect, behaviors propose channel values, and the mixer decides.

- **Affect** is the creature's emotional state: mood, energy, attention. Intents push it. It moves at a capped rate and decays toward the creature's baseline.
- **Behaviors** read the previous tick's state and the affect, then write proposals, so their order never matters.
- **The mixer** combines proposals per channel by the channel's blend mode: add or min. For a takeover, a behavior claims a group of its channels for a while. The other behaviors writing them are frozen until the claim ends. Breathing sits on the base layer, which no claim can take.

## Frames and events

- A **frame** holds every channel's value at one tick. Only the latest matters: a renderer that draws less often skips frames and interpolates between the last two. `affect.*` channels are the shared core every renderer understands. `body.*` channels are the ones a creature declares for its own body.
- An **event** happens at a precise moment, such as a syllable or a startle. Events are ordered and never dropped. Events that must line up across renderers carry a presentation time and an id, so they can be cancelled until presented.

## Time

The engine owns time. The host adapter provides one monotonic clock and the runtime turns it into engine time. Synced events are planned a constant planning horizon ahead, which never depends on the attached renderers. Each renderer converts presentation time to its own clock and subtracts its own latency, aiming late when unsure. Reactions such as a startle are published at once, unplanned. Planned events are cancelled when the user interrupts or the agent's answer stops.

Sound is not the master clock: that would let one renderer steer the engine.

## Invariants

Breaking one of these is a design change, not an implementation detail.

1. **The engine is deterministic.** Each step maps the state and inputs to a new state, a frame and events. Randomness comes from a seed kept in the state. Steps are synchronous, with no I/O and no outside references. Purity can't be proven, so the determinism tests check it.
2. **The engine owns time.** Only the runtime knows engine time. One clock per creature. A constant planning horizon.
3. **Data flows one way.** Inputs go in, frames and events come out. Nothing a renderer does changes the engine.
4. **Renderers are read-only and independent.** They never change engine state or coordinate with each other, and each handles its own latency.
5. **Agents send intents, never channel values.**
6. **Behavior order never matters.**
7. **Long gaps are not simulated.** Affect decays toward baseline, and a returning creature plays a wake-up reaction.
8. **One writer per output medium per host,** such as a terminal's text stream.
9. **Failures stay local.** A failing renderer is detached. Everything else keeps running.

**Aliveness invariants**, checked by the conformance tests: breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent.

**Fixed for every part, official or not:** the contract's structure, intents instead of channel values, determinism, and the aliveness rules of included behaviors. Bounds can be tuned, not switched off.

## Dependency rules

The table lives in [scripts/layers.mjs](../scripts/layers.mjs), and `pnpm check:deps` checks every import and runtime dependency against it. Why the rules are shaped this way:

- **Renderers import only the contract.** Anyone can write one for any platform without touching the engine.
- **The contract imports nothing.** It is the one thing every part agrees on.
- **The agent kit imports only types from core.** It reads the creature's shape but can't reach into the engine.
- **Only host adapters use the platform.** Everything above them runs on any host.
- **Manifests import only core's schema.** A creature is data.

Shipped packages have zero runtime dependencies. Purity for contract, core and behaviors is in [code.md](code.md#purity).

## Glossary

| Term              | Meaning                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| Affect            | The creature's emotional state (mood, energy, attention). Intents feed it, behaviors read it         |
| Blend mode        | How the mixer combines proposals for one channel: add or min                                         |
| Claim             | A behavior taking over some of its channels for a while, freezing their other writers                |
| Intent            | What the agent wants expressed, such as "feel curious at 0.6"                                        |
| Channel           | One normalized output with metadata, in the shared `affect.*` core or a creature's `body.*`          |
| Frame             | Every channel's value at one tick. Renderers read the latest                                         |
| Event             | Something at a precise moment, such as a syllable. Ordered, never dropped, cancellable while planned |
| Presentation time | Engine time at which an event must be perceived                                                      |
| Planning horizon  | The constant time by which synced events are planned ahead                                           |
| Lifecycle port    | The small, fixed set of events through which any agent stack reports its activity                    |
| Capability        | A channel or event a renderer declares it can show                                                   |
| Builder           | Coding agent that writes creatures and their parts                                                   |
| Mind              | Agent driving a creature at run time                                                                 |
| Babble            | Non-verbal speech: short sounds following the text's rhythm and the emotion                          |

## Not settled yet

Nobody has decided these. Don't pick one in passing. Settle it in code with a maintainer's sign-off, then delete the line.

- **Numbers.** The tick rate, the planning horizon, the affect's rate cap and decay, the blink bounds and the babble buffer size.
- **Randomness.** The seeded generator's algorithm, and how behaviors draw from it.
- **Contract shape.** The full list of blend modes, the interpolation kinds, channel metadata beyond range, interpolation and blend mode, the shared `affect.*` channel names, and how the contract version is written and compared.
- **Manifests.** The file format, the schema technology, and what customization levels 1 to 5 are. Levels 1 to 3 are data and levels 4 and 5 are code, but the levels themselves aren't defined.
- **Intents.** The inline tag syntax and how the contract prompt is phrased.
- **Lifecycle port.** The payload of each of the six events.
- **Runtime.** Whether any part of the runtime needs an exception to the purity rules. Today it has none, and gets its clock and scheduler from the host adapter.
- **Testing kit.** The recorder's input log and plot formats, and the report a renderer gives for fidelity.
- **Labels.** How a part earns official, verified or community.
- **Build and publish.** How packages are built for npm. They stay `private` until this is settled.
- **Coverage.** A check that every behavior and renderer has its conformance tests.
