---
name: openpet
description: Builds openpet creatures and their parts (creature manifests, behaviors, renderers and agent bridges) following the rules every part must keep, such as intents instead of channel values, determinism, aliveness, and renderers that depend only on the frame contract. Use whenever a project has an @openpet/* package installed, or the user wants a living creature for their AI agent.
---

# Build with openpet

openpet gives an AI agent a living presence: a creature with emotions, motion and a non-verbal voice. You build creatures by composing behaviors, not by writing animation timing. The product's agent, the mind, then drives the creature with intents such as "feel curious, clearly". A deterministic engine decides what the creature does, and renderers show it.

## Before you start

openpet has no released API yet. The exported types of the installed `@openpet/*` packages are the API. Read them, never compiled JavaScript. If a package you need exports nothing yet, say so and stop. Don't invent an API.

## Pick your path

1. **A creature.** Most tasks. A creature is a manifest: data that lists its behaviors and their parameters, the intents it accepts and the body channels it drives. Write no code. Compose existing behaviors and tune their parameters.
2. **A behavior.** One aspect of being alive, such as a blink or a breath. It reads its state from the previous tick and writes proposals for the mixer. Write one only when no existing behavior covers the aspect.
3. **A renderer.** One medium, such as a canvas, a terminal or a speaker. It reads frames and events and shows them. It shows the channels it supports, ignores the rest, and imports `@openpet/contract` and nothing else.
4. **An agent bridge.** Translates one agent stack's events into the lifecycle port's standard events. Success and failure come from what the stack observed, such as exit codes and test results, never from the agent's words. It holds no creature logic.

## Rules for every path

These hold for every part, official or not. A part that breaks one fails the conformance tests.

- **Intents, never channel values.** An agent says "feel joy, clearly", never "set mouth curve to 0.7". Nothing an agent or bridge sends writes a channel.
- **Determinism.** Behaviors and the engine read no clock, do no I/O, are synchronous and draw randomness only from the seed in the state. The same seed and inputs give the same timeline on every host.
- **Behavior order never matters.** A behavior never reads another behavior's proposal from the same tick.
- **Aliveness.** Breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. Tune the bounds; never switch them off.
- **Feel lives in the engine.** A renderer interpolates between the last two frames and adds nothing: no smoothing, no extra easing. Easing and overshoot belong in the channel values.
- **Renderers are read-only and independent.** A renderer never changes engine state and never talks to another renderer. It handles its own latency and, when unsure, aims late: sound may lag the image, never lead it.
- **Events are never dropped.** A renderer may skip frames. It must present every event, in order, unless the event is cancelled first.
- **Use openpet's words.** Affect, intent, channel, frame, event, presentation time, planning horizon, lifecycle port, capability, babble. Don't invent synonyms.

## You can't see the creature

Attach the recorder from `@openpet/testing` and read its channel plots over time. A plot shows what a still frame hides: a flat line where breathing stopped, blinks that bunch up, an affect curve that jumps. Judge motion from plots, never from one frame.

## When you're done

1. **Run the conformance tests** from `@openpet/testing` on your part: aliveness and determinism for creatures and behaviors, fidelity for renderers. They decide when the work is done, not your reading of the code.
2. **Typecheck** the project.
3. **Report** each command you ran with its exit code, anything you couldn't check, and anything the types left unclear.
