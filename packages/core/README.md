# @openpet/core

The openpet engine, affect, mixer and runtime.

**Layer:** Core (engine, affect, mixer, runtime). See [contributing/architecture.md](../../contributing/architecture.md).

The engine advances one fixed tick at a time: intents move the affect, behaviors propose channel values, and the mixer combines them into a frame and events. The runtime owns engine time and the tick loop, dispatches frames and events to attached renderers, and detaches a renderer that fails. Core also holds the creature manifest schema, and ships the builder skill in `skills/openpet`.

**Never:** I/O, reading a clock or knowing renderers. The runtime never changes what the creature does.

## What exists

- **The engine step.** Pure and synchronous: one tick from the state to the next state and a frame. Each behavior draws from its own seeded stream.
- **The mixer.** Blends each channel's proposals by its blend mode, add or min, and clamps to its range. A behavior can claim some of its channels for a takeover: their other writers are frozen until the claim ends, and the base layer can't be claimed.
- **The runtime.** Turns readings of the host's clock into whole ticks, skips a long gap instead of simulating it, and gives every frame to every renderer.

All of it is experimental. Affect, appraisal, memory, events and the manifest schema come later. See [src/](src/).
