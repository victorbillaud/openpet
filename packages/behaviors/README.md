# @openpet/behaviors

The official behaviors for openpet creatures.

**Layer:** Behaviors. See [contributing/architecture.md](../../contributing/architecture.md).

Each behavior owns one aspect of being alive, with its parameters and rules. It reads its state from the previous tick and writes proposals for the mixer. V1 adds startle and wake-up. Reactions are clips, which a creature declares and the engine plays, so none lives here.

**Never:** Knowing renderers, hosts or wall-clock time.

## What exists

- **Breathing.** A reflex, always on: a smooth cycle whose period changes from breath to breath. Each breath reads the shown energy when it starts and breathes faster when it is higher, never changing speed partway.
- **Blink.** A reflex: irregular intervals between blinks, drawn within bounds, also during a yawn. While attention is on the work, the creature is focused and blinks less often. A creature with gaze can turn on a cue by setting `gazeShiftThreshold`, as the demo creature does: a jump of attention's spot farther than it brings the next blink forward to that tick, unless the eyes are mid-blink or have just reopened. The cued blink replaces the pending one: the blink after it comes a drawn interval after the pending one was due, and never more than the longest interval after the cued one. The cue is off by default.
- **Gaze.** The eyes follow the spot attention looks at, never choosing one: an eased shift to each new spot, from wherever the eyes are, taking longer the farther it goes, then small darts around it at irregular intervals.
- **Sigh.** Now and then, a deeper breath added on top of breathing, with the eyes drooping. It overlays and never takes a channel over.
- **Lipsync.** The mouth of babble: it opens the mouth with each syllable babble planned, on the syllable's first tick, higher for an emphasized or ending syllable and with more energy, and holds it parted through the utterance, so a yawn waits for the utterance to end. It overlays and never takes a channel over.
- **Smile.** The mouth curves with the shown pleasantness: a smile when pleasant, a frown when not, easing into a limit short of the channel's edge. A creature content at rest smiles slightly.
- **Yawn.** Now and then, the eyes close and the mouth opens wide, then both return to rest. It claims the eyes and the mouth, so it waits for a sigh to end and sighs wait for it. Blink is a reflex, so it goes on blinking.

They write the face profile's channels. Smile, breathing and lipsync read the affect the previous frame showed, never the mood or the impulses. Gaze reads the look the previous tick picked, and lipsync what babble had planned by it. Each one draws its durations in whole ticks from its own seeded stream. Its bounds can be tuned but not switched off. All of it is experimental. See [src/](src/).
