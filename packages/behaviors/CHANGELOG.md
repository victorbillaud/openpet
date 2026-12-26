# @openpet/behaviors

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.
- Updated dependencies [f1815f8]
  - @openpet/core@0.1.1

## 0.1.0

### Minor Changes

- 65513ac: The engine runs the breath, blink and gaze timing for every creature, and a bridge can say that a tool returned.

  - Breaking: `breathing()`, `blink()` and `gaze()` take no options. Tune the timing on the creature instead, with the new `breathing`, `blink` and `gaze` fields: the same names, defaults and checks, which `createState` runs. `breathingDefaults`, `blinkDefaults`, `gazeDefaults` and their option types move from `@openpet/behaviors` to `@openpet/core`. With the same options a creature moves as before.
  - A behavior's step input gains `breath`, `eyeOpenness` and `gaze`, computed on the same tick in the face channels' units. `EngineState` gains `rhythms`, so a stored state from before doesn't load.
  - `createState` now rejects a duration of the three rhythms that isn't a finite number of ticks. `gazeShiftThreshold: Infinity` stays valid and means no cue. `blink` leaves at least one open tick between two blinks, also for very short options, which can then exceed `maxIntervalMs`. Before, such options could keep the eyes from ever closing.
  - Adds the lifecycle event `tool.ended`: the tool returned, and nobody typed how it went. It closes the tool, is no success and clears no failure.
  - A hold ends when its own work closes, whichever end closed it. A `holdsUntil` that lists only `approval.granted` now also ends on a denial.
  - The AG-UI bridge sends `tool.ended` for a tool result, and for a tool message without a string error if its call is still open. One `tool.failed` may follow it for the same call.
  - Behavior change in the AG-UI bridge: it finds who called a tool by the call's id. An error on a subagent's call that names no agent, or one that never had the call, was ignored. It is now that subagent's `tool.failed`.

- 4d8784a: Feel tuning. Every new value is provisional.

  - `smile` eases `face.mouthCurve` into a new `limit`, 0.7 by default, instead of clamping it at ±1. The curve follows the gain up to twice the limit less 1 and reaches the limit with a flat slope where the gain alone would reach the edge. A limit at or past the edge, or under half of it, throws.
  - A long approval calms down: once a pending approval passes its hold cap, its agent's turn stops holding energy up, and a grant or a denial holds the turn again with a fresh cap. Attention is unchanged.
  - A remembered event holds a feel back: the fact of an event a moment counts binds a feel against its appraisal, at least by the creature's "slightly", until the fact expires or a moment releases it, not only while its impulse lives. With feels, a creature's moments now change its timeline before any of them fires.
  - `attentionDefaults.approvalLookMs` is new: while an approval waits, a look at the user lasts 3 to 4 s instead of 1 to 4 s, so the creature looks away about 12 times a minute instead of 15.
  - `gaze` times each shift by its distance: `shiftMs` is now 50 ms before distance counts, and the new `shiftPerUnitMs` adds 50 ms per gaze unit, so user to work takes 85 ms and the farthest jump about 150 ms instead of 100 ms for any jump. Darts reach 0.045 from the spot instead of 0.03.
  - The text face opens the mouth from 0.15 instead of 0.3, so every syllable lipsync plays shows an open mouth at any energy. Lipsync's parted rest, 0.04, stays closed.
  - `breathing`'s `energyGain` drops from 2 to 1, so a working turn and a pending approval no longer breathe at the fastest bound.
  - A feel sizes a play within the new `clipDefaults.sizeBounds`, 0.75 to 1.25 instead of 0.5 to 1.5, and `clipDefaults.factorBounds` narrows from 0.85–1.15 to 0.9–1.1.
  - `blink` blinks less under focus: while attention is on the work, each interval is the longer of two draws instead of the shorter, and a gaze cue needs the shortest interval of rest instead of a double's gap. The bounds don't change.
  - `blink`: a gaze cue inside a double blink's gap adds to the debt the gap carries instead of replacing it, so blinks after a cued double keep their time.

- f9772e7: First version on npm: ES modules with types, for Node 22 and later and for browsers.
- 83492d8: Breaking: the behaviors' channels move from `body.*` to the face profile's `face.*`, and channel metadata now requires an interpolation. A channel outside a body profile must sit under `body.*`. Adds the face profile, renderer capabilities, the canvas renderer and the web host.
- 311d106: Behaviors read the affect. `Behavior.step`'s input gains `affect`, the shown affect of the previous frame, the same frozen object for every behavior. The face profile gains `face.mouthCurve`, from −1 (frown) to 1 (smile). The new `smile` behavior writes it from pleasantness through `pleasantnessGain`. Breathing paces each breath by the shown energy when it starts, through `energyGain`, within the new `shortestPeriodMs` and `longestPeriodMs`. The canvas bends the mouth's corners by the curve, and a neutral closed mouth is now a straight line. The text face picks a closed mouth's smile, neutral line or frown by the curve, so a creature without `smile` now shows a neutral mouth, `_`, instead of `‿`.
- ca2ffb2: Selection. A creature may declare `pools`, keyed by moment name, each listing reactions by behavior name and an optional `silence`. When a moment fires, the engine plays one reaction or none: the first firing in a session plays unless the pause holds or none of its reactions is eligible, later ones stay silent at the pool's chance, a shuffle bag plays every reaction before repeating one, and a 20 s pause after any play holds every pool. A behavior that declares `reaction: { toward }` gets `cue: { size }` in its step input on the tick after it is picked, unless that tick ends a skipped gap, sized from 0.5 to 1.5 by the live feel along `toward`. Adds the `wince`, `relief` and `brighten` reactions. Experimental API changes: `EngineState` gains `selection`, a fact key may be a `cooldown` or a `reaction`, a moment's fact that it fired now lasts as long as an event's whatever its cooldown, and events on the tick after a skipped gap fire no moment. Core exports `selectionDefaults` and the `Pool`, `Pools` and `SelectionState` types.
- 40db5d1: Breaking: a behavior's step input now carries `attention`, the look the previous tick picked, `Intent` is now a `feel` or a `look`, a creature may declare `intents.look`, and `createState` rejects a behavior named `attention`. The text face is two columns wider. Adds the face profile's `face.gazeX` and `face.gazeY`, attention, the layer that picks where the creature looks, the `look` intent, its targets as `lookTargets`, and its `<look target/>` tag, and the gaze behavior, which moves the eyes there. `Behavior.base` marks a reflex that no claim freezes, and blink is one: it blinks through a yawn. Its gaze cue, off by default and turned on by `gazeShiftThreshold`, brings the pending blink forward on a large gaze shift, replacing it rather than adding one. After a claim releases, no claim on its channels is granted for `claimDefaults.gapMs`. The canvas renderer moves both eyes by gaze, and the text face moves its eyes and mouth a column by `face.gazeX`.
- 16a36c9: Breaking: reactions are clips. `Behavior` loses `reaction` and the step input's `cue`, `SelectionState` loses `cue`, and `@openpet/behaviors` no longer exports `wince`, `relief` or `brighten`. A pool now lists clips by name, and `createState` rejects one that names anything else. Adds `Creature.clips`, the `Clip`, `ClipKey` and `Clips` types, `clipDefaults` and `smoothstep`. A clip is data: keys per body profile channel, offsets from rest eased with smoothstep, and the direction on the affect it expresses. The engine plays one clip at a time, in `EngineState.player`, under the clip's name and in name order with the behaviors, sized by the live feel and never closing the eyes below `clipDefaults.eyeFloor`. No clip is eligible while one plays. `createState` rejects a clip that can't play, that moves the gaze, or that shares its name with a behavior, `selection` or `attention`.

  Each play draws one factor on its size from the player's own random stream, `EngineState.player.seed`, within `clipDefaults.factorBounds`, so no two plays of a clip look the same. The factor never changes a play's timing, and the eye floor holds at the size times the factor. `createState` rejects a behavior or a clip named `player`.

  The mind's third verb, `do`, plays a clip the creature declares in `intents.do`. Adds the `DoIntent` type to `Intent` and the `do` fact kind to `FactKey`. `EngineState.player` gains `doSeed`, the stream a `do`'s factor draws from, keyed `do`, so a `do` never shifts a reaction's factor. The engine drops a `do` while a clip plays, while the pause after a reaction or a `do` holds, while a claim holds one of the clip's channels, or when the observed affect pulls against the clip by more than the creature's "slightly". A `do` that plays pauses later `do`s, never selection. `createState` rejects a behavior or a clip named `do` and a `do` of something that isn't a clip. `createIntentParser` reads `<do clip/>`: a clip the creature doesn't declare is undeclared, and `<do/>`, two words, an attribute or `</do>` are malformed.

- b142bec: Breaking: `Renderer.render` takes the tick's events beside its frame, `render(frame, events)`, so every hand-written `render` call changes. A renderer declared as `render(frame)` still type-checks. The contract adds the `TimedEvent` union of `SyllableEvent` and `CancelEvent`, and their payloads `Syllable` and `Cancel`, with `SyllableRole`. A syllable carries its presentation time, its length, its role and a pitch step, never a sound. A cancel names the event it cancels. The canvas and text-face renderers take the new signature and ignore the events.

  Breaking for core: `step` returns `events` beside the frame, `StepInput` requires `shown`, a list of `ShownText`, `EngineState` requires `babble`, a `BabbleState`, a behavior's step input carries `babble`, the frozen `Babble` plan, and `createState` rejects a behavior or a clip named `babble`. The runtime gains `showText(codeUnits)`, which takes the UTF-16 code units of stripped text shown since the last call and throws a `RangeError` on anything but a whole number from 0, and `endText()`. It hands their sum to the next tick, split where a text ends, drops them on a `session.start`, drops the code units on a skipped gap but keeps one end if the gap dropped any, and passes every tick's events to every renderer, a catch-up's included. A creature opts in to babble with `Creature.babble: true`: it then publishes syllables `planningHorizonMs` ahead as text shows, at the rate, cap, lengths and silence chances in `babbleDefaults`, with energy shortening each syllable by at most a cap per role and never below a floor, and cancels the ones a `session.start` or a skipped gap cuts. Each syllable it plans leaves a `spoke` fact, a new `FactKey` kind, which pauses babble only, and a wake tick that cancels syllables takes it back to the last syllable not cancelled.

  `@openpet/behaviors` adds `lipsync`, with `lipsyncDefaults` and `LipsyncOptions`: it opens `face.mouthOpenness` with each syllable from its first tick and holds the mouth parted through an utterance.

  `@openpet/testing` adds `Timeline.events`, each event with the tick of the frame it arrived beside, which `record` keeps, and `serializeEvents`. `serializeTimeline` still writes frames only.

### Patch Changes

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
  - @openpet/core@0.1.0
