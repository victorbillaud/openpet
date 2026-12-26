# @openpet/renderer-text-face

## 0.1.1

### Patch Changes

- Updated dependencies [f1815f8]
  - @openpet/contract@0.1.1

## 0.1.0

### Minor Changes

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

- 6501661: A body with no face can show the creature: every frame carries what the agent is doing, the breath, the blinks and the gaze, and every clip that plays gives an event.

  - Breaking: a renderer states the contract version it was written against, as a literal: `contract: 1`. `createRuntime` throws when it is missing or isn't `contractVersion`. Only a breaking change of the contract bumps the version.
  - Breaking: `Capabilities` requires `events`, the kinds of event a renderer presents. A renderer that presents none lists none, and `cancel` is never listed.
  - Breaking: `createState` rejects a clip that lasts more than 10 s, `clipDefaults.maxLengthMs`, with keys or with a length, because no other clip plays meanwhile. The limit is provisional.
  - Breaking: `EngineState` gains `agent`, `EngineState.player` gains `ids` and an open tool gains `inTurn`, so a stored state from before doesn't load.
  - Breaking for code that reads events: `TimedEvent` gains the kind `clip`, a `ClipEvent`: the clip's name, its size within `clipSizeRange` and its length as authored, on the first tick the clip shows. An `else` that took every event but `cancel` for a syllable no longer type-checks.
  - Breaking for code that reads clips: `Clip` is now a union, and `Clip.keys` may be missing. A clip may declare `lengthMs` instead of `keys`. It moves no channel, and a body draws it its own way from the event.
  - Every frame carries eight new channels, which only the engine writes. `createState` rejects a behavior that declares one.
    - `agent.waiting`, `agent.speaking`, `agent.working` and `agent.thinking`, from 0 to 1: what the agents are doing, from the lifecycle events and the shown text. Each rises in 250 ms and falls over 1 s, both provisional. A renderer may name the state in words or icons, never show it as a number, a bar or a gauge.
    - `reflex.breath`, from −1 to 1, and `reflex.blink`, 0 open and 1 closed.
    - `attention.x` and `attention.y`, from −1 to 1.

  The face and the voice are unchanged.

- 83492d8: Breaking: the behaviors' channels move from `body.*` to the face profile's `face.*`, and channel metadata now requires an interpolation. A channel outside a body profile must sit under `body.*`. Adds the face profile, renderer capabilities, the canvas renderer and the web host.
- 311d106: Behaviors read the affect. `Behavior.step`'s input gains `affect`, the shown affect of the previous frame, the same frozen object for every behavior. The face profile gains `face.mouthCurve`, from −1 (frown) to 1 (smile). The new `smile` behavior writes it from pleasantness through `pleasantnessGain`. Breathing paces each breath by the shown energy when it starts, through `energyGain`, within the new `shortestPeriodMs` and `longestPeriodMs`. The canvas bends the mouth's corners by the curve, and a neutral closed mouth is now a straight line. The text face picks a closed mouth's smile, neutral line or frown by the curve, so a creature without `smile` now shows a neutral mouth, `_`, instead of `‿`.
- 40db5d1: Breaking: a behavior's step input now carries `attention`, the look the previous tick picked, `Intent` is now a `feel` or a `look`, a creature may declare `intents.look`, and `createState` rejects a behavior named `attention`. The text face is two columns wider. Adds the face profile's `face.gazeX` and `face.gazeY`, attention, the layer that picks where the creature looks, the `look` intent, its targets as `lookTargets`, and its `<look target/>` tag, and the gaze behavior, which moves the eyes there. `Behavior.base` marks a reflex that no claim freezes, and blink is one: it blinks through a yawn. Its gaze cue, off by default and turned on by `gazeShiftThreshold`, brings the pending blink forward on a large gaze shift, replacing it rather than adding one. After a claim releases, no claim on its channels is granted for `claimDefaults.gapMs`. The canvas renderer moves both eyes by gaze, and the text face moves its eyes and mouth a column by `face.gazeX`.
- b142bec: Breaking: `Renderer.render` takes the tick's events beside its frame, `render(frame, events)`, so every hand-written `render` call changes. A renderer declared as `render(frame)` still type-checks. The contract adds the `TimedEvent` union of `SyllableEvent` and `CancelEvent`, and their payloads `Syllable` and `Cancel`, with `SyllableRole`. A syllable carries its presentation time, its length, its role and a pitch step, never a sound. A cancel names the event it cancels. The canvas and text-face renderers take the new signature and ignore the events.

  Breaking for core: `step` returns `events` beside the frame, `StepInput` requires `shown`, a list of `ShownText`, `EngineState` requires `babble`, a `BabbleState`, a behavior's step input carries `babble`, the frozen `Babble` plan, and `createState` rejects a behavior or a clip named `babble`. The runtime gains `showText(codeUnits)`, which takes the UTF-16 code units of stripped text shown since the last call and throws a `RangeError` on anything but a whole number from 0, and `endText()`. It hands their sum to the next tick, split where a text ends, drops them on a `session.start`, drops the code units on a skipped gap but keeps one end if the gap dropped any, and passes every tick's events to every renderer, a catch-up's included. A creature opts in to babble with `Creature.babble: true`: it then publishes syllables `planningHorizonMs` ahead as text shows, at the rate, cap, lengths and silence chances in `babbleDefaults`, with energy shortening each syllable by at most a cap per role and never below a floor, and cancels the ones a `session.start` or a skipped gap cuts. Each syllable it plans leaves a `spoke` fact, a new `FactKey` kind, which pauses babble only, and a wake tick that cancels syllables takes it back to the last syllable not cancelled.

  `@openpet/behaviors` adds `lipsync`, with `lipsyncDefaults` and `LipsyncOptions`: it opens `face.mouthOpenness` with each syllable from its first tick and holds the mouth parted through an utterance.

  `@openpet/testing` adds `Timeline.events`, each event with the tick of the frame it arrived beside, which `record` keeps, and `serializeEvents`. `serializeTimeline` still writes frames only.

- 07a6d62: `createTextFaceRenderer` writes on frame time: a frame's face at its time plus the offset it learns between engine time and its clock plus `presentationDelayMs`, never earlier. Of the frames due at once, such as after a stall, it writes only the newest, so a blink inside the stall is not written. It takes an optional `{ now, schedule }`, defaulting to `performance.now` and `setTimeout`. A `write` that throws is thrown again from the next `render`, so the runtime detaches the renderer. The terminal host's `write` does nothing after `stop`.

### Patch Changes

- Updated dependencies [07a6d62]
- Updated dependencies [07a6d62]
- Updated dependencies [f9772e7]
- Updated dependencies [6501661]
- Updated dependencies [83492d8]
- Updated dependencies [7ec27ad]
- Updated dependencies [311d106]
- Updated dependencies [40db5d1]
- Updated dependencies [b142bec]
- Updated dependencies [41f9b54]
  - @openpet/contract@0.1.0
