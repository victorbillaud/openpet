# @openpet/behaviors

The official behaviors for openpet creatures.

**Layer:** Behaviors. See [contributing/architecture.md](../../contributing/architecture.md).

Each behavior owns one aspect of being alive, with its parameters and rules. It reads its state from the previous tick and writes proposals for the mixer. V1 adds gaze, startle, babble and wake-up. Selection is planned here too: pools of authored reactions, picked by chance, cooldowns, shuffle bags and habituation, with silence as the default.

**Never:** Knowing renderers, hosts or wall-clock time.

## What exists

- **Breathing.** Always on, a smooth cycle whose period changes from breath to breath. Each breath reads the shown energy when it starts and breathes faster when it is higher, never changing speed partway.
- **Blink.** Irregular intervals between blinks, drawn within bounds.
- **Sigh.** Now and then, a deeper breath added on top of breathing, with the eyes drooping. It overlays and never takes a channel over.
- **Smile.** The mouth curves with the shown pleasantness: a smile when pleasant, a frown when not. A creature content at rest smiles slightly.
- **Yawn.** Now and then, the eyes close and the mouth opens wide, then both return to rest. It claims the eyes and the mouth, so it waits for a blink or a sigh to end, and blinks and sighs wait for it.

They write the face profile's channels. Smile and breathing read the affect the previous frame showed, never the mood or the reaction. Each one draws its durations in whole ticks from its own seeded stream. Its bounds can be tuned but not switched off. All of it is experimental. See [src/](src/).
