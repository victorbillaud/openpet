# @openpet/behaviors

Reference behaviors for openpet creatures.

**Layer:** Behaviors. See [contributing/architecture.md](../../contributing/architecture.md).

Each behavior owns one aspect of being alive, with its parameters and rules. It reads the previous tick's state and the affect, and writes proposals for the mixer. V1 ships about six: breathing, blink, gaze, startle, babble and wake-up.

**Never:** Knowing renderers, hosts or wall-clock time.

## What exists

- **Breathing.** Always on, a smooth cycle whose period changes from breath to breath.
- **Blink.** Irregular intervals between blinks, drawn within bounds.
- **Sigh.** Now and then, a deeper breath added on top of breathing, with the eyes drooping. It overlays and never takes a channel over.

Each one draws its durations in whole ticks from its own seeded stream. Its bounds can be tuned but not switched off. All of it is experimental. See [src/](src/).
