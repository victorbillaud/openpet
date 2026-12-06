---
name: openpet
description: Builds openpet creatures and their parts (behaviors, renderers and, once the agent kit ships, agent bridges) following the rules every part must keep, such as intents instead of channel values, determinism, aliveness, and renderers that depend only on the frame contract. Use whenever a project has an @openpet/* package installed, or the user wants a living creature for their AI agent.
---

# Build with openpet

openpet gives an AI agent a living presence: a creature with emotions, motion and a non-verbal voice. You build creatures by composing behaviors, not by writing animation timing. The product's agent, the mind, then drives the creature with intents such as "feel curious, clearly". A deterministic engine decides what the creature does, and renderers show it.

## Before you start

openpet has no released API yet. The exported types of the installed `@openpet/*` packages are the API. Read them, never compiled JavaScript. If a package you need exports nothing yet, say so and stop. Don't invent an API.

## Pick your path

1. **A creature.** Most tasks. Compose existing behaviors and tune their parameters. Today a creature is the `Creature` type from `@openpet/core`: the behaviors you hand to the runtime, and optionally its character, its appraisal of lifecycle events, its moments, named situations such as failing repeatedly that it recognizes from those events, its pools, the emotions it declares for `feel` from the SDK's vocabulary, `emotions` in `@openpet/core`, and the targets it declares for `look` from `lookTargets` in `@openpet/core`: `user`, `work` or `away`. A `look` moves the eyes only if the creature has the `gaze` behavior. A manifest, data you write with no code, comes later. To make the creature react when a moment fires, key a pool by the moment's name and list reactions in it, by behavior name: `pools: { recovered: { reactions: ["relief", "brighten"] } }`. Only a behavior that declares `reaction` can be listed. Selection plays one or none. A pool's first firing in a session plays unless the pause holds or none of its reactions is eligible, and later firings are usually silent, so don't add a pool to make every moment show. A reaction is skipped while a claim holds any channel it writes, so if a reaction must play, don't make it write a channel a takeover claims. A pool may set its own `silence`, within the bounds `createState` checks.
2. **A behavior.** One aspect of being alive, such as a blink or a breath. It reads its state from the previous tick, the affect the previous frame showed and `attention`, where the creature looked on the previous tick, and writes proposals for the mixer. A behavior that reads the affect shows it through motion, never as a number, and names its option for each dimension `<dimension>Gain`, such as `energyGain`. It writes a body profile's channels, such as the face's, with the profile's metadata, or the creature's own channels under `body.*`. Write one only when no existing behavior covers the aspect. A reaction is a behavior that declares `reaction: { toward }`, the direction on the affect it expresses. It rests until its step input carries a `cue`, then plays once from that tick and returns to rest on its own. The cue comes on the tick after selection picks it, and never on the tick after a skipped gap. `cue.size` scales how large it plays, never its timing. It ignores a cue that arrives while it plays, adds to the face instead of claiming channels, and never closes the eyes far enough to read as a blink. The official ones leave `face.breath` alone, since breathing and a full sigh can already fill it.
3. **A renderer.** One medium, such as a canvas, a terminal or a speaker. It reads frames and shows them. Events come later. It shows the channels it supports, declares them as its capabilities, ignores the rest, and imports `@openpet/contract` and nothing else.
4. **An agent bridge.** The lifecycle port doesn't ship yet, so say so and stop. `LifecycleEvent` and `runtime.send` exist in `@openpet/core`, experimental, for testing a creature's appraisal. Their list changes in slice 8. To let the mind express itself, feed its streamed text, in chunks as they arrive, to `createIntentParser` from `@openpet/agent-kit` with the creature's declared intents. Show the stripped text it returns. Offsets count UTF-16 code units of the stripped text, as `string.length` does. Call `runtime.express` with each intent once the displayed text is at or past its offset, never when its chunk arrives. An intent can arrive for text already shown; express it at once. Call `end` however the stream stops. On a user cut-off, drop the intents whose offset the display hasn't reached. Once the port ships, a bridge translates one agent stack's events into the port's standard events. Success and failure come from what the stack observed, such as exit codes and test results, never from the agent's words. It holds no creature logic.

## Rules for every path

These hold for every part, official or not. The conformance tests in `@openpet/testing` will check them. None ships yet.

- **Intents, never channel values.** An agent writes `<feel curious clearly/>`, never "set mouth curve to 0.7". Nothing an agent or bridge sends writes a channel.
- **Determinism.** Behaviors and the engine read no clock, do no I/O, are synchronous and draw randomness only from the seed in the state. The same seed and inputs give the same timeline on every host.
- **Behavior order never matters.** A behavior never reads another behavior's proposal from the same tick.
- **Aliveness.** Breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. Tune the bounds; never switch them off.
- **Feel lives in the engine.** A renderer interpolates between two consecutive frames, by each channel's interpolation, and adds nothing: no smoothing, no extra easing. Easing and overshoot belong in the channel values.
- **Renderers are read-only and independent.** A renderer never changes engine state and never talks to another renderer. It handles its own latency and, when unsure, aims late: sound may lag the image, never lead it.
- **Events are never dropped.** A renderer may skip frames. Once the contract has events, it must present every event, in order, unless the event is cancelled first.
- **Use openpet's words.** Affect, intent, channel, frame, event, presentation time, planning horizon, lifecycle port, capability, babble. Don't invent synonyms.

## You can't see the creature

Record your creature with `record` from `@openpet/testing`. It runs headless on virtual time and returns every frame. Read each channel's values over time. A run shows what a still frame hides: a flat line where breathing stopped, blinks that bunch up. Judge motion from a run, never from one frame.

## When you're done

1. **Test your part on a recorded run.** For a creature or a behavior: breathing never holds still, blinking stays within bounds, and the same seed gives the same timeline. For a renderer: it draws every frame it gets without failing. Tests decide when the work is done, not your reading of the code. The conformance tests that will make these checks standard don't ship yet, so say so in your report.
2. **Typecheck** the project.
3. **Report** each command you ran with its exit code, anything you couldn't check, and anything the types left unclear.
