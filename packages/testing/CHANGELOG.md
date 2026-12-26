# @openpet/testing

## 0.1.1

### Patch Changes

- Updated dependencies [f1815f8]
  - @openpet/contract@0.1.1
  - @openpet/core@0.1.1

## 0.1.0

### Minor Changes

- b142bec: Breaking: `Renderer.render` takes the tick's events beside its frame, `render(frame, events)`, so every hand-written `render` call changes. A renderer declared as `render(frame)` still type-checks. The contract adds the `TimedEvent` union of `SyllableEvent` and `CancelEvent`, and their payloads `Syllable` and `Cancel`, with `SyllableRole`. A syllable carries its presentation time, its length, its role and a pitch step, never a sound. A cancel names the event it cancels. The canvas and text-face renderers take the new signature and ignore the events.

  Breaking for core: `step` returns `events` beside the frame, `StepInput` requires `shown`, a list of `ShownText`, `EngineState` requires `babble`, a `BabbleState`, a behavior's step input carries `babble`, the frozen `Babble` plan, and `createState` rejects a behavior or a clip named `babble`. The runtime gains `showText(codeUnits)`, which takes the UTF-16 code units of stripped text shown since the last call and throws a `RangeError` on anything but a whole number from 0, and `endText()`. It hands their sum to the next tick, split where a text ends, drops them on a `session.start`, drops the code units on a skipped gap but keeps one end if the gap dropped any, and passes every tick's events to every renderer, a catch-up's included. A creature opts in to babble with `Creature.babble: true`: it then publishes syllables `planningHorizonMs` ahead as text shows, at the rate, cap, lengths and silence chances in `babbleDefaults`, with energy shortening each syllable by at most a cap per role and never below a floor, and cancels the ones a `session.start` or a skipped gap cuts. Each syllable it plans leaves a `spoke` fact, a new `FactKey` kind, which pauses babble only, and a wake tick that cancels syllables takes it back to the last syllable not cancelled.

  `@openpet/behaviors` adds `lipsync`, with `lipsyncDefaults` and `LipsyncOptions`: it opens `face.mouthOpenness` with each syllable from its first tick and holds the mouth parted through an utterance.

  `@openpet/testing` adds `Timeline.events`, each event with the tick of the frame it arrived beside, which `record` keeps, and `serializeEvents`. `serializeTimeline` still writes frames only.

- 43e08c1: Use `createReveal` to express intents as text appears. Connect an AG-UI thread with `createLifecyclePort` and `bridgeAgUi`, and test a bridge's transitions and transport exits with `bridgeConformance`.
- c671459: Pass a presence schedule to `record` to capture changes by engine tick. The timeline and its JSON Lines header include only the levels that changed. Omit the schedule to keep the previous format.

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
