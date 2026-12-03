# @openpet/core

The openpet engine, affect, mixer and runtime.

**Layer:** Core (engine, affect, mixer, runtime). See [contributing/architecture.md](../../contributing/architecture.md).

The engine advances one fixed tick at a time: behaviors propose channel values and the mixer combines them into a frame. The runtime owns engine time and the tick loop, dispatches each frame to attached renderers, and detaches a renderer that fails. Core ships the builder skill in `skills/openpet`. Planned: lifecycle events and intents move the affect, the engine produces events next to frames, and core holds the creature manifest schema.

**Never:** I/O, reading a clock or knowing renderers. The runtime never changes what the creature does.

## What exists

- **The engine step.** Pure and synchronous: one tick from the state to the next state and a frame. Each behavior draws from its own seeded stream.
- **The mixer.** Blends each channel's proposals by its blend mode, add or min so far, and clamps to its range. A behavior can claim some of its channels for a takeover: their other writers are frozen until the claim ends, and the base layer can't be claimed.
- **Channels.** A body profile's channel must carry the profile's metadata. Every other channel sits under `body.*`. Core re-exports the face profile, since behaviors import only core.
- **The runtime.** Turns readings of the host's clock into whole ticks, skips a long gap instead of simulating it, and gives every frame to every renderer.

All of it is experimental. Affect, appraisal, memory, events and the manifest schema come later. See [src/](src/).
