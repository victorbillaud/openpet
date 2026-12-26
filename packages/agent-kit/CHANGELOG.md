# @openpet/agent-kit

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.
- Updated dependencies [f1815f8]
  - @openpet/contract@0.1.1
  - @openpet/core@0.1.1

## 0.1.0

### Minor Changes

- 8745153: A creature can feel from the emoji its mind writes. `intents.emoji` takes `"default"` or your own map from emoji to emotion and level, and `emojiDisplay` keeps the emoji in the shown text or strips them. A creature without `intents.emoji` behaves as before.
- f9772e7: First version on npm: ES modules with types, for Node 22 and later and for browsers.
- 92b7537: Breaking: `StepInput` now requires `intents`, and `Runtime` gains `express`, which queues an intent for the next tick and drops it at a `session.start` or a skipped gap. Adds the `feel` intent: the SDK's emotions and levels, a creature's declared `intents.feel`, and a feel impulse on the reaction that never moves the mood, refreshes instead of stacking and can't override the observed affect. Adds `createIntentParser` to the agent kit, which strips `feel`, `look` and `do` tags from streamed text, anchors each declared `feel` to its offset in the stripped text and reports what it dropped.
- 40db5d1: Breaking: a behavior's step input now carries `attention`, the look the previous tick picked, `Intent` is now a `feel` or a `look`, a creature may declare `intents.look`, and `createState` rejects a behavior named `attention`. The text face is two columns wider. Adds the face profile's `face.gazeX` and `face.gazeY`, attention, the layer that picks where the creature looks, the `look` intent, its targets as `lookTargets`, and its `<look target/>` tag, and the gaze behavior, which moves the eyes there. `Behavior.base` marks a reflex that no claim freezes, and blink is one: it blinks through a yawn. Its gaze cue, off by default and turned on by `gazeShiftThreshold`, brings the pending blink forward on a large gaze shift, replacing it rather than adding one. After a claim releases, no claim on its channels is granted for `claimDefaults.gapMs`. The canvas renderer moves both eyes by gaze, and the text face moves its eyes and mouth a column by `face.gazeX`.
- 16a36c9: Breaking: reactions are clips. `Behavior` loses `reaction` and the step input's `cue`, `SelectionState` loses `cue`, and `@openpet/behaviors` no longer exports `wince`, `relief` or `brighten`. A pool now lists clips by name, and `createState` rejects one that names anything else. Adds `Creature.clips`, the `Clip`, `ClipKey` and `Clips` types, `clipDefaults` and `smoothstep`. A clip is data: keys per body profile channel, offsets from rest eased with smoothstep, and the direction on the affect it expresses. The engine plays one clip at a time, in `EngineState.player`, under the clip's name and in name order with the behaviors, sized by the live feel and never closing the eyes below `clipDefaults.eyeFloor`. No clip is eligible while one plays. `createState` rejects a clip that can't play, that moves the gaze, or that shares its name with a behavior, `selection` or `attention`.

  Each play draws one factor on its size from the player's own random stream, `EngineState.player.seed`, within `clipDefaults.factorBounds`, so no two plays of a clip look the same. The factor never changes a play's timing, and the eye floor holds at the size times the factor. `createState` rejects a behavior or a clip named `player`.

  The mind's third verb, `do`, plays a clip the creature declares in `intents.do`. Adds the `DoIntent` type to `Intent` and the `do` fact kind to `FactKey`. `EngineState.player` gains `doSeed`, the stream a `do`'s factor draws from, keyed `do`, so a `do` never shifts a reaction's factor. The engine drops a `do` while a clip plays, while the pause after a reaction or a `do` holds, while a claim holds one of the clip's channels, or when the observed affect pulls against the clip by more than the creature's "slightly". A `do` that plays pauses later `do`s, never selection. `createState` rejects a behavior or a clip named `do` and a `do` of something that isn't a clip. `createIntentParser` reads `<do clip/>`: a clip the creature doesn't declare is undeclared, and `<do/>`, two words, an attribute or `</do>` are malformed.

- 43e08c1: Use `createReveal` to express intents as text appears. Connect an AG-UI thread with `createLifecyclePort` and `bridgeAgUi`, and test a bridge's transitions and transport exits with `bridgeConformance`.
- dcf9367: Use `contractPrompt` with the same declared intents as the parser. After `end()`, the parser returns empty text with no intents or drops for late chunks.

### Patch Changes

- Updated dependencies [07a6d62]
- Updated dependencies [5c7ff6b]
- Updated dependencies [5c7ff6b]
- Updated dependencies [8745153]
- Updated dependencies [65513ac]
- Updated dependencies [4d8784a]
- Updated dependencies [23af067]
- Updated dependencies [07a6d62]
- Updated dependencies [f9772e7]
- Updated dependencies [6501661]
- Updated dependencies [a324598]
- Updated dependencies [83492d8]
- Updated dependencies [7ec27ad]
- Updated dependencies [92b7537]
- Updated dependencies [311d106]
- Updated dependencies [72be0d6]
- Updated dependencies [ca2ffb2]
- Updated dependencies [40db5d1]
- Updated dependencies [16a36c9]
- Updated dependencies [b142bec]
- Updated dependencies [41f9b54]
- Updated dependencies [031f6a6]
- Updated dependencies [c671459]
- Updated dependencies [212cc65]
  - @openpet/contract@0.1.0
  - @openpet/core@0.1.0
