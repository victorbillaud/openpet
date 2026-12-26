# @openpet/core

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.
- Updated dependencies [f1815f8]
  - @openpet/contract@0.1.1

## 0.1.0

### Minor Changes

- 5c7ff6b: Breaking: `createState` throws `RangeError` when any clip's name doesn't match `^[a-z][a-z0-9-]{0,31}$`, whether or not `intents.do` declares it. Rename affected clips and their references.
- 8745153: A creature can feel from the emoji its mind writes. `intents.emoji` takes `"default"` or your own map from emoji to emotion and level, and `emojiDisplay` keeps the emoji in the shown text or strips them. A creature without `intents.emoji` behaves as before.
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

- 23af067: Breaking: `turn.started` and `turn.ended` now carry an id, like tool and approval events, so a turn's end can release the impulse its start held. Adds `holdCapMs` to an appraisal entry that holds, to replace the 2 min default cap. `createState` rejects a cap that is below 0, doesn't fit in a finite number of ticks, or names no event types in `holdsUntil`. A held impulse no longer moves the mood: the mood follows only impulses that aren't held, so a long turn or wait doesn't leave a mood behind.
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
- 92b7537: Breaking: `StepInput` now requires `intents`, and `Runtime` gains `express`, which queues an intent for the next tick and drops it at a `session.start` or a skipped gap. Adds the `feel` intent: the SDK's emotions and levels, a creature's declared `intents.feel`, and a feel impulse on the reaction that never moves the mood, refreshes instead of stacking and can't override the observed affect. Adds `createIntentParser` to the agent kit, which strips `feel`, `look` and `do` tags from streamed text, anchors each declared `feel` to its offset in the stripped text and reports what it dropped.
- 311d106: Behaviors read the affect. `Behavior.step`'s input gains `affect`, the shown affect of the previous frame, the same frozen object for every behavior. The face profile gains `face.mouthCurve`, from −1 (frown) to 1 (smile). The new `smile` behavior writes it from pleasantness through `pleasantnessGain`. Breathing paces each breath by the shown energy when it starts, through `energyGain`, within the new `shortestPeriodMs` and `longestPeriodMs`. The canvas bends the mouth's corners by the curve, and a neutral closed mouth is now a straight line. The text face picks a closed mouth's smile, neutral line or frown by the curve, so a creature without `smile` now shows a neutral mouth, `_`, instead of `‿`.
- 72be0d6: Memory and moments. A creature may declare `moments`: each fires when an event of type `on` arrives and the remembered events of type `counts`, that one included, reach `atLeast`, then cools down for `cooldownMs` of lived time. A moment with `releases` ends the affect of the events it counted, which falls to zero over 1 s, and forgets them. Experimental API changes: `EngineState` gains `lived`, moved from `AffectState`, and `memory`, a list of `Fact`. Core exports the `Fact`, `FactKey`, `Moment` and `Moments` types.
- ca2ffb2: Selection. A creature may declare `pools`, keyed by moment name, each listing reactions by behavior name and an optional `silence`. When a moment fires, the engine plays one reaction or none: the first firing in a session plays unless the pause holds or none of its reactions is eligible, later ones stay silent at the pool's chance, a shuffle bag plays every reaction before repeating one, and a 20 s pause after any play holds every pool. A behavior that declares `reaction: { toward }` gets `cue: { size }` in its step input on the tick after it is picked, unless that tick ends a skipped gap, sized from 0.5 to 1.5 by the live feel along `toward`. Adds the `wince`, `relief` and `brighten` reactions. Experimental API changes: `EngineState` gains `selection`, a fact key may be a `cooldown` or a `reaction`, a moment's fact that it fired now lasts as long as an event's whatever its cooldown, and events on the tick after a skipped gap fire no moment. Core exports `selectionDefaults` and the `Pool`, `Pools` and `SelectionState` types.
- 40db5d1: Breaking: a behavior's step input now carries `attention`, the look the previous tick picked, `Intent` is now a `feel` or a `look`, a creature may declare `intents.look`, and `createState` rejects a behavior named `attention`. The text face is two columns wider. Adds the face profile's `face.gazeX` and `face.gazeY`, attention, the layer that picks where the creature looks, the `look` intent, its targets as `lookTargets`, and its `<look target/>` tag, and the gaze behavior, which moves the eyes there. `Behavior.base` marks a reflex that no claim freezes, and blink is one: it blinks through a yawn. Its gaze cue, off by default and turned on by `gazeShiftThreshold`, brings the pending blink forward on a large gaze shift, replacing it rather than adding one. After a claim releases, no claim on its channels is granted for `claimDefaults.gapMs`. The canvas renderer moves both eyes by gaze, and the text face moves its eyes and mouth a column by `face.gazeX`.
- 16a36c9: Breaking: reactions are clips. `Behavior` loses `reaction` and the step input's `cue`, `SelectionState` loses `cue`, and `@openpet/behaviors` no longer exports `wince`, `relief` or `brighten`. A pool now lists clips by name, and `createState` rejects one that names anything else. Adds `Creature.clips`, the `Clip`, `ClipKey` and `Clips` types, `clipDefaults` and `smoothstep`. A clip is data: keys per body profile channel, offsets from rest eased with smoothstep, and the direction on the affect it expresses. The engine plays one clip at a time, in `EngineState.player`, under the clip's name and in name order with the behaviors, sized by the live feel and never closing the eyes below `clipDefaults.eyeFloor`. No clip is eligible while one plays. `createState` rejects a clip that can't play, that moves the gaze, or that shares its name with a behavior, `selection` or `attention`.

  Each play draws one factor on its size from the player's own random stream, `EngineState.player.seed`, within `clipDefaults.factorBounds`, so no two plays of a clip look the same. The factor never changes a play's timing, and the eye floor holds at the size times the factor. `createState` rejects a behavior or a clip named `player`.

  The mind's third verb, `do`, plays a clip the creature declares in `intents.do`. Adds the `DoIntent` type to `Intent` and the `do` fact kind to `FactKey`. `EngineState.player` gains `doSeed`, the stream a `do`'s factor draws from, keyed `do`, so a `do` never shifts a reaction's factor. The engine drops a `do` while a clip plays, while the pause after a reaction or a `do` holds, while a claim holds one of the clip's channels, or when the observed affect pulls against the clip by more than the creature's "slightly". A `do` that plays pauses later `do`s, never selection. `createState` rejects a behavior or a clip named `do` and a `do` of something that isn't a clip. `createIntentParser` reads `<do clip/>`: a clip the creature doesn't declare is undeclared, and `<do/>`, two words, an attribute or `</do>` are malformed.

- b142bec: Breaking: `Renderer.render` takes the tick's events beside its frame, `render(frame, events)`, so every hand-written `render` call changes. A renderer declared as `render(frame)` still type-checks. The contract adds the `TimedEvent` union of `SyllableEvent` and `CancelEvent`, and their payloads `Syllable` and `Cancel`, with `SyllableRole`. A syllable carries its presentation time, its length, its role and a pitch step, never a sound. A cancel names the event it cancels. The canvas and text-face renderers take the new signature and ignore the events.

  Breaking for core: `step` returns `events` beside the frame, `StepInput` requires `shown`, a list of `ShownText`, `EngineState` requires `babble`, a `BabbleState`, a behavior's step input carries `babble`, the frozen `Babble` plan, and `createState` rejects a behavior or a clip named `babble`. The runtime gains `showText(codeUnits)`, which takes the UTF-16 code units of stripped text shown since the last call and throws a `RangeError` on anything but a whole number from 0, and `endText()`. It hands their sum to the next tick, split where a text ends, drops them on a `session.start`, drops the code units on a skipped gap but keeps one end if the gap dropped any, and passes every tick's events to every renderer, a catch-up's included. A creature opts in to babble with `Creature.babble: true`: it then publishes syllables `planningHorizonMs` ahead as text shows, at the rate, cap, lengths and silence chances in `babbleDefaults`, with energy shortening each syllable by at most a cap per role and never below a floor, and cancels the ones a `session.start` or a skipped gap cuts. Each syllable it plans leaves a `spoke` fact, a new `FactKey` kind, which pauses babble only, and a wake tick that cancels syllables takes it back to the last syllable not cancelled.

  `@openpet/behaviors` adds `lipsync`, with `lipsyncDefaults` and `LipsyncOptions`: it opens `face.mouthOpenness` with each syllable from its first tick and holds the mouth parted through an utterance.

  `@openpet/testing` adds `Timeline.events`, each event with the tick of the frame it arrived beside, which `record` keeps, and `serializeEvents`. `serializeTimeline` still writes frames only.

- 41f9b54: Babble never repeats a syllable and never overlaps itself. A syllable no longer has the role and the pitch step of the syllable before it, the last one published and not cancelled, whatever utterance or session published it: when the role matches, babble draws the pitch step from the steps left, in one draw. `BabbleState` gains `last`, that syllable's role and pitch step, which a `session.start` keeps and a cancel takes back to the one before. An utterance starts no earlier than the end of the last syllable still sounding, so the opening after a `session.start` no longer overlaps a syllable that had started. The same seed and inputs give other pitch steps than before, and the same roles and lengths.

  The `Syllable` doc comment in the contract now says the payload has no variant number: which sound plays within a role is the renderer's choice, and a renderer that picks among recordings must pick repeatably and never play the same one twice in a row.

- 031f6a6: Breaking: the lifecycle events are final for now, twelve types with the outcome in the name. `approval.resolved` is now `approval.granted`, and `turn.failed`, `turn.cancelled`, `tool.cancelled` and `approval.denied` are new. Every event but `session.start` carries an `id` and an optional `agent`, missing for the root agent. `runtime.send` copies only the known fields and throws a `TypeError` on a malformed event: an unknown type, or an id or agent that isn't a non-empty string. It never throws on a duplicate, which the engine ignores.

  Breaking for core: `EngineState` requires `work`, a `WorkState`, exported with `Open` and `Unanswered`: the open turns, tools and approvals, keyed by kind, agent and id, from events alone and with no timer. The first start wins. A turn closes silently when its agent starts another, and a closing turn takes its agent's open tools and approvals. `AttentionState` no longer keeps `turns` and `approvals`, and an open turn or approval no longer ends at a cap: attention reads the open work, so an approval pending for 30 minutes keeps the eyes on the user for the whole wait. An impulse's `cause` and a fact keep the event's agent, holds and releases match on agent and id, and a release ends only its own agent's failures that came before the succeeding tool started. A `do` whose clip leans toward pleasant is dropped while any agent's open turn has a failure with no success since, kept per agent in `WorkState.unanswered`. A turn end that closes no open turn owes no look at the user. Impulses, feelings, the facts of observed events and each list of open work keep at most 64, and the step drops the oldest first.

  `runtime.interrupt()` is the user's stop, a hard cut on the next tick, which `StepInput.interrupted` marks. It drops the queued intents and shown text, cancels the syllables at or after its tick, ends the open text with no closing figure, and drops a waiting look and a clip picked but not yet started. A clip already showing, the mood, memory and the open work are kept.

- c671459: Hosts can report availability with `runtime.presence`. Only the last change reaches the tick in `StepInput.presence`. While the user is away, reactions and babble use their highest chances of silence, even on the first play. Existing utterances finish.

  Implementations of `Runtime` now need the method. `EngineState` keeps the current `Presence` across sessions and gaps.

  Attention looks at the user during an open text, with breaks, even without babble. Repeated requests leave a look and its breaks intact. User requests lapse after enough time looking at the user without contact. The creature saves an owed look while the user is away. `AttentionState` now requires `speaking` and `engagement`. Rule 6 identifies speaking.

- 212cc65: Breaking: `createState` throws `RangeError` when a name in `intents.do` is not a string matching `^[a-z][a-z0-9-]{0,31}$`. Rename affected clips and their references.

### Patch Changes

- 5c7ff6b: New package. `createCssRenderer({ element })` writes a creature on any HTML or SVG element: each shared channel on a CSS variable such as `--openpet-reflex-breath`, the clip that shows on `--openpet-clip`, `--openpet-clip-progress` and `--openpet-clip-size`, and the agent's state on `data-openpet-agent`. Your CSS moves the art. Pass `channels` to write a creature's own channels too. Each draw writes back what the page erased, and `stop()` takes the renderer's names off the element and leaves the rest of its style alone.

  The builder skill shows how to use it: move a part of a drawing with a line, draw a reaction and test it, and let the user pause the creature.

- a324598: Breaking: `createPlayhead` and `interpolate` move from `@openpet/renderer-canvas` to a new package, `@openpet/playhead`, which any renderer may import. `createPlayhead` now takes `channels`, a record from channel id to its metadata, and plays those channels instead of the face profile's. Pass `faceProfile.channels` to play the face as before. A channel the frame lacks starts from its rest: the value of its range closest to 0 when its blend mode is `add`, the top of its range when it is `min`. The timing is unchanged, and so is what the canvas renderer draws.

  The builder skill says that a renderer may import the contract and the playhead, and nothing else of openpet.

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
