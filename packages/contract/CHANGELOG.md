# @openpet/contract

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.

## 0.1.0

### Minor Changes

- 07a6d62: Breaking: `createCanvasRenderer` and `createPlayhead` no longer take `tickHz`. The playhead presents on frame time: engine time T at T plus the offset it learns between engine time and its clock plus `presentationDelayMs`, never earlier. After a stall it jumps to the present instead of replaying the backlog faster, so a blink inside the stall is not drawn. Across a skipped gap it holds the last frame, then cuts to the wake frame at that frame's time. Adds `presentationDelayMs` to the contract, provisional.
- 07a6d62: Breaking: `Frame` gains `timeMs`, the frame's engine time in ms on lived time: its lived tick times 1000, then divided by the tick rate, computed for each frame and never accumulated. Engine time and the host's clock differ by one constant for the creature's whole life, a skipped gap included. A renderer can read its timing from the frames. Code that builds frames by hand must set it.
- f9772e7: First version on npm: ES modules with types, for Node 22 and later and for browsers.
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
- 7ec27ad: Breaking: `step` returns `{ state, frame, work }` and takes an optional input of lifecycle events and skipped ticks, `Runtime` gains `send`, and every frame carries `affect.pleasantness` and `affect.energy`, which only the engine writes. Adds the affect, a creature's character and appraisal, and a provisional list of lifecycle events. The purity lint now bans the `Math` functions engines may round differently, and `**`.
- 311d106: Behaviors read the affect. `Behavior.step`'s input gains `affect`, the shown affect of the previous frame, the same frozen object for every behavior. The face profile gains `face.mouthCurve`, from −1 (frown) to 1 (smile). The new `smile` behavior writes it from pleasantness through `pleasantnessGain`. Breathing paces each breath by the shown energy when it starts, through `energyGain`, within the new `shortestPeriodMs` and `longestPeriodMs`. The canvas bends the mouth's corners by the curve, and a neutral closed mouth is now a straight line. The text face picks a closed mouth's smile, neutral line or frown by the curve, so a creature without `smile` now shows a neutral mouth, `_`, instead of `‿`.
- 40db5d1: Breaking: a behavior's step input now carries `attention`, the look the previous tick picked, `Intent` is now a `feel` or a `look`, a creature may declare `intents.look`, and `createState` rejects a behavior named `attention`. The text face is two columns wider. Adds the face profile's `face.gazeX` and `face.gazeY`, attention, the layer that picks where the creature looks, the `look` intent, its targets as `lookTargets`, and its `<look target/>` tag, and the gaze behavior, which moves the eyes there. `Behavior.base` marks a reflex that no claim freezes, and blink is one: it blinks through a yawn. Its gaze cue, off by default and turned on by `gazeShiftThreshold`, brings the pending blink forward on a large gaze shift, replacing it rather than adding one. After a claim releases, no claim on its channels is granted for `claimDefaults.gapMs`. The canvas renderer moves both eyes by gaze, and the text face moves its eyes and mouth a column by `face.gazeX`.
- b142bec: Breaking: `Renderer.render` takes the tick's events beside its frame, `render(frame, events)`, so every hand-written `render` call changes. A renderer declared as `render(frame)` still type-checks. The contract adds the `TimedEvent` union of `SyllableEvent` and `CancelEvent`, and their payloads `Syllable` and `Cancel`, with `SyllableRole`. A syllable carries its presentation time, its length, its role and a pitch step, never a sound. A cancel names the event it cancels. The canvas and text-face renderers take the new signature and ignore the events.

  Breaking for core: `step` returns `events` beside the frame, `StepInput` requires `shown`, a list of `ShownText`, `EngineState` requires `babble`, a `BabbleState`, a behavior's step input carries `babble`, the frozen `Babble` plan, and `createState` rejects a behavior or a clip named `babble`. The runtime gains `showText(codeUnits)`, which takes the UTF-16 code units of stripped text shown since the last call and throws a `RangeError` on anything but a whole number from 0, and `endText()`. It hands their sum to the next tick, split where a text ends, drops them on a `session.start`, drops the code units on a skipped gap but keeps one end if the gap dropped any, and passes every tick's events to every renderer, a catch-up's included. A creature opts in to babble with `Creature.babble: true`: it then publishes syllables `planningHorizonMs` ahead as text shows, at the rate, cap, lengths and silence chances in `babbleDefaults`, with energy shortening each syllable by at most a cap per role and never below a floor, and cancels the ones a `session.start` or a skipped gap cuts. Each syllable it plans leaves a `spoke` fact, a new `FactKey` kind, which pauses babble only, and a wake tick that cancels syllables takes it back to the last syllable not cancelled.

  `@openpet/behaviors` adds `lipsync`, with `lipsyncDefaults` and `LipsyncOptions`: it opens `face.mouthOpenness` with each syllable from its first tick and holds the mouth parted through an utterance.

  `@openpet/testing` adds `Timeline.events`, each event with the tick of the frame it arrived beside, which `record` keeps, and `serializeEvents`. `serializeTimeline` still writes frames only.

### Patch Changes

- 41f9b54: Babble never repeats a syllable and never overlaps itself. A syllable no longer has the role and the pitch step of the syllable before it, the last one published and not cancelled, whatever utterance or session published it: when the role matches, babble draws the pitch step from the steps left, in one draw. `BabbleState` gains `last`, that syllable's role and pitch step, which a `session.start` keeps and a cancel takes back to the one before. An utterance starts no earlier than the end of the last syllable still sounding, so the opening after a `session.start` no longer overlaps a syllable that had started. The same seed and inputs give other pitch steps than before, and the same roles and lengths.

  The `Syllable` doc comment in the contract now says the payload has no variant number: which sound plays within a role is the renderer's choice, and a renderer that picks among recordings must pick repeatably and never play the same one twice in a row.
