# Architecture

How openpet is shaped: who owns what, the layers, the engine step, how an agent drives a creature, the rules that keep parts swappable, and what isn't decided yet. Read it before you write code in any package.

Everything above the frame contract decides what the creature does. Everything below it decides how the creature is shown.

Each part is marked **exists** (in the code today) or **planned** (decided, not built yet). A planned part describes the design, not an API. Its names and shape arrive with its code.

## Ownership

The SDK owns the feel. Anyone can compose.

| The SDK owns                           | Anyone can write    |
| -------------------------------------- | ------------------- |
| The engine, the contract and the mixer | Creature manifests  |
| Official behaviors                     | Authored clips      |
| Standard body profiles                 | Renderers and hosts |
| The conformance tests                  | Agent bridges       |

- **Community behaviors. Planned.** Anyone may publish a behavior. It carries the label "community" and passes the same conformance tests as official ones.
- **Promotion.** A community behavior becomes official after a review of its preview clips: recordings of it on shared standard scenarios. **Planned:** the scenarios, in `@openpet/testing`.
- **Stability.** Every export carries a label: experimental, beta or stable. A part becomes stable only if changing it later would break someone else's part, and only after two different implementations use it. **Exists:** every export today is experimental.
- What no part may change, official or not, is under [Invariants](#invariants).

## Layers

Each layer has one job. The "never" column keeps layers swappable. Each package's README says what exists in it.

| Layer             | Where                          | Owns                                                                                        | Never                                                                 | Status  |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------- |
| Frame contract    | `packages/contract`            | Channel shapes and metadata, body profiles, events, capabilities, version                   | Logic or dependencies                                                 | Partial |
| Engine            | `packages/core`                | One fixed tick: appraisal, affect, memory, selection, clips, behaviors, mixer, timed events | I/O, reading a clock, knowing renderers                               | Partial |
| Runtime           | `packages/core`                | Engine time, the tick loop, attached renderers, dispatch, isolating failures                | Changing what the creature does                                       | Exists  |
| Behaviors         | `packages/behaviors`           | One aspect of aliveness, with its parameters and rules                                      | Knowing renderers, hosts or wall-clock time                           | Partial |
| Creature manifest | `examples/`                    | Behaviors and parameters, character, appraisal, clips and their pools, intents, channels    | Code or rendering details                                             | Planned |
| Agent kit         | `packages/agent-kit`           | Lifecycle port, intent parsing and placement, contract prompt, snapshots                    | Setting channels or bypassing the engine                              | Partial |
| Agent bridges     | `packages/bridge-*`            | Translating one agent stack into lifecycle events                                           | Creature logic                                                        | Planned |
| Host adapter      | `packages/host-*`              | Clock, tick scheduler, inputs                                                               | Creature state or logic                                               | Partial |
| Renderer          | `packages/renderer-*`          | One medium, on its own clock, compensating its own latency                                  | Writing engine state, talking to other renderers, smoothing away feel | Partial |
| Testing kit       | `packages/testing`             | Recorder (attached like a renderer: input log, replay, channel plots) and conformance tests | Production paths                                                      | Partial |
| Skill and docs    | `packages/core/skills/openpet` | Teaching builders the rules, from reference code                                            | Replacing the tests                                                   | Exists  |

**Tie-breaker.** If two renderers must agree on something, it belongs in the engine. If it is style, it belongs in the renderer. A syllable's timing is engine; its timbre is renderer.

## Motion layers

What the creature shows comes from four layers.

| Layer      | What it is                                                                          | Status                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Reflexes   | Always on. No claim freezes them                                                    | Exists: breathing, blink. With its cue turned on, a large gaze shift cues a blink that replaces the pending one |
| Attention  | Where the creature looks. Gaze is its own layer, separate from affect               | Exists end to end: attention picks, gaze moves, both renderers draw                                             |
| Activities | Behaviors that come and go on their own timing, such as a sigh or a yawn            | Exists: sigh, yawn                                                                                              |
| Reactions  | Clips that selection plays when a moment fires                                      | Exists: the demo creature's wince, relief and brighten                                                          |
| Clips      | Authored motions, data only, that a manifest declares. Selection or `do` plays them | Exists: selection and `do` play them                                                                            |

- **Overlay or takeover.** A behavior either adds on top of what is running, like the sigh, or takes over a body group with a claim, like the yawn. A claim is granted only when every writer of its channels that isn't a reflex is at rest. It freezes those writers and ends on its own, so the base comes back without the behavior knowing what it paused. Reflexes keep running under it, so the eyes still blink during a yawn. After it ends, no claim on any of its channels is granted for a gap on lived time, so the base shows between two takeovers. **Exists.**
- **The mouth of babble. Exists.** `lipsync`, a behavior, moves the mouth with each syllable babble planned, as an overlay on `face.mouthOpenness`. It never returns to rest within an utterance, so the claim rule refuses a yawn until the utterance ends. An utterance starts only when no claim holds the mouth and no clip that writes the mouth is playing: a yawn or a clip on the mouth blocks an utterance from starting, and a blocked utterance is dropped and counts as silence. A reaction may start during an utterance. The mouth leaves rest on the tick after its utterance starts, parted a little, and rests between a text's opening and its closing figure. For each syllable it opens in 40 to 60 ms and peaks by the syllable's role, scaled by the shown energy through its `energyGain`, all in `lipsyncDefaults`, provisional. The first frame that shows a syllable's mouth has the syllable's presentation time. The text face shows it unchanged.
- **Clips. Exists.** A creature declares its clips by name, each with the direction on the affect it expresses. Pools name clips, and no behavior is a reaction. The SDK exports no clip: a creature owns its own.
  - _Keys:_ a clip holds keys per channel, each channel named by its id, and writes channels of a body profile only. A key's time is in ms from the cue and becomes ticks once. A key's value is a signed offset from the channel's rest, at size 1. Every channel is at rest at time 0, which a clip never writes, and its last key returns it to rest, or the clip is rejected at load. Each move to a key eases with smoothstep. An easing per key, from a small named set, comes with the first clip that needs one.
  - _A play:_ the engine plays clips itself, one at a time, and the playing clip mixes under its own name, in name order with the behaviors. It counts as a writer for the claim rule, and a claim on one of its channels freezes it until the claim ends. While a clip plays, no clip is eligible, so selection plays nothing and nothing advances. A play starts on the tick after its pick, and a wake tick drops a play that hasn't started: it counts as played unseen, so its pause and its bag stay spent. A play already showing goes on across a skipped gap and `session.start`. A play shows each channel's rest plus the offset times the play's size and its factor. The size follows how far the live feel pulls along the clip's direction, never what was observed. The factor is drawn once per play, on the tick of its pick, within `clipDefaults.factorBounds`, so no two plays look the same, and a play a wake tick drops still spends its draw. A reaction draws it from the player's own random stream and a `do` from another, so a `do` never shifts a reaction's factor. Neither changes the timing: a clip's timing never varies. On `face.eyeOpenness` the size times the factor is capped so the eyes never close far enough to read as a blink.
  - _Gaze:_ a clip that writes the gaze channels is rejected at load. **Planned:** once its bound is settled, an offset on them adds to gaze's, cues no blink, and attention never sees it.

## Channels and body profiles

- **Exists:** the face profile in the contract, the first standard body profile. A profile names a set of channels and their metadata (range, blend mode and interpolation), so a renderer that supports the profile draws any creature that uses it. The official behaviors write the face's channels. They get the profile through core, since behaviors import only core.
- **Exists:** a channel either belongs to a body profile and carries that profile's metadata exactly, or is the creature's own and sits under `body.*`, declared by each behavior that writes it. The engine rejects any other channel. Behaviors that share a channel must agree on its metadata.
- **Planned:** more body profiles.
- **Shared affect. Exists.** A minimal part of the affect, pleasantness and energy, is in every frame under `affect.*`, next to the body profiles and `body.*`. The contract defines these channels. Only the engine writes them: a behavior that declares an `affect.*` channel is rejected. Any renderer can read them to shape how the creature looks and sounds, never to display them as a meter. See honesty under [principles](../AGENTS.md#principles).

## The engine step

At every fixed tick, inputs arrive at the tick boundary and the engine turns them, with the previous state, into the next state, a frame and the tick's events.

- **Appraisal. Exists.** The creature's appraisal maps each lifecycle event type to an impulse on the affect. An event type with no entry does nothing. A repeat of the same type within its recovery time counts for less. An event with an id may hold its impulse until the end event with the same id arrives, up to a cap that the entry may set for itself. An end event with no matching start releases nothing, and its own appraisal entry still applies. Appraisal reads only observed events, so success and failure come from what happened, such as an exit code or a test result.
- **Moments. Exists.** The creature declares named moments. A moment fires when an event of its type arrives and the remembered events it counts, that one included, reach its threshold. It then cools down on lived time before it can fire again. Events that land on the tick after a skipped gap still move the affect, but memory doesn't count them, so they fire no moment. Moments that one event fires apply in name order. Only observed lifecycle events fire a moment, never `feel`. A moment may release what it counted: the affect of those events falls to zero over a short release, and the creature forgets them. This is how a success ends a recent failure. Events carry no payload yet, so any success ends every remembered failure, even an unrelated one.
- **Affect. Exists.** The creature's emotional state, pleasantness and energy, kept thin, on three clocks:
  - _Impulses:_ seconds. Each impulse eases in over a quarter second, holds, then eases to zero. Appraisal and `feel` intents push them.
  - _Mood:_ one session. It follows the impulses at a capped rate, so with no events it drifts back to the baseline. A held impulse doesn't move the mood: the frame shows it while it holds, and the mood follows only its fall. `session.start` clears the impulses and the mood.
  - _Character:_ fixed. The creature's baseline and its expressiveness, which scales every impulse. It never changes at run time.

  The frame's affect is the baseline plus an offset from the mood and the impulses, per dimension. When they share a sign, the offset is whichever is further from 0, so a lasting cause never shows past its own size. When their signs differ, they sum. That offset is the observed affect. What `feel` asks for adds to it, bounded as in [Intents](#intents). The frame moves toward the result at a capped rate, a guard so it never jumps. Behaviors read it. **Exists.** The engine reads what the feel added, to size a clip it plays. **Exists.**

- **Lived time. Exists.** The engine's time for anything that ages, in ticks. Unlike a frame's tick, it counts the ticks the runtime skipped, so a skipped gap ages every clock, hold, fact and cooldown in one step.

- **Memory. Exists.** Facts with an expiry on lived time, kept in the engine state. A fact remembers an observed event that a moment counts, a moment that fired, which means it fired recently, not that it is true now, or a moment's cooldown. A moment's fact that it fired lasts as long as an event's, whatever its cooldown, and a new firing replaces it. A fact counts until the tick before its expiry and is gone at its expiry tick. `session.start` clears them. Moments write and read facts, and so do selection, `do` and babble: a reaction selection plays is a fact, "just reacted", with the id of the event that fired the moment, a clip a `do` plays is a fact, "just did", which only a `do` reads, and a syllable babble plans is a fact, "just spoke", which only babble reads.
- **Selection. Exists.** The engine picks, and a reaction is a clip. A creature keys a pool of reactions by a moment's name. When moments fire, selection runs in the step after memory, the affect and the claims, in moment name order, and plays one reaction or none. A pool's first firing in a session plays unless the pause holds or none of its reactions is eligible. Later firings stay silent at its chance. It plays every reaction before repeating one, and a new bag never starts with the last one played. A play writes the "just reacted" fact, which pauses selection for every pool, so at most one reaction plays per tick. A reaction is eligible only if no clip plays on the next tick, when it would start, and no claim holds any channel it writes then. When no reaction it could draw is eligible, nothing plays and nothing advances. `session.start` starts every pool over. Selection draws from its own stream, seeded from the creature's seed. **Planned:** the state filters or weights a pool, habituation and cooldown jitter.
- **Attention. Exists.** Where the creature looks: at the user, at the work or away. Attention follows the turn's state, never single events, so tools never move the eyes. A turn stays open until its `turn.ended` and an approval stays pending until its `approval.resolved`, each up to the cap the affect holds that event type for. Attention runs last in the step, and the first rule that applies picks the look: a pending approval looks at the user, a declared `look` intent gives one look at its target, an open turn looks at the work, the end of the last open turn owes one look at the user, and otherwise the creature looks away. A look lasts a drawn length between `attentionDefaults.minGazeHoldMs` and `maxGazeHoldMs`. A higher rule, or the end of the look's own rule, replaces it only once it has lasted the minimum. A `look` intent replaces any look that has lasted that minimum, one from an earlier `look` too, and the newest one waiting wins. A `look` at the user or the work while the creature already looks there is dropped, and the current look runs on. A pending approval, `session.start` and a skipped gap drop a waiting one. Between two looks at the same target comes a break, a shorter look away. The user is straight ahead and the work is below and to one side, the side drawn once for the creature's life. Each look away goes to a new spot on a side drawn fairly, apart from the spot before it: a spot drawn too close to it moves along its side instead of crossing to the other. On a wake tick, events still open and close turns and approvals, but no look at the user is owed, and a look that ended inside the gap is replaced. Behaviors get the look they were handed before the gap on it, since no frame showed a look that started on the last tick before the gap. `session.start` closes every turn and approval, and the look goes on. Attention draws from its own stream, seeded from the creature's seed. Gaze, a behavior, moves `face.gazeX` and `face.gazeY` to the look's spot. The canvas renderer moves both eyes by them, and the text face moves its eyes and mouth a column by `face.gazeX` alone.
- **Behaviors. Exists.** Each reads its own state from the previous tick, the affect the previous frame showed and the previous tick's look, the same for every behavior, and writes proposals, so their order never matters. Each also reads `babble`, what babble had planned by the previous tick, frozen and the same for every behavior. `lipsync`, [the mouth of babble](#motion-layers), reads it. Today the affect reaches the screen through them: smile curves the mouth by pleasantness and breathing paces each breath by energy, so every renderer shows the same feeling. A behavior that reads the affect names its option for each dimension `<dimension>Gain`, such as `energyGain`.
- **The mixer. Exists.** A claimed channel combines its holder's proposal with every reflex's and drops the rest. Every other channel combines all its proposals. Both go by the channel's blend mode. A released channel takes no new claim until its gap, `claimDefaults.gapMs`, has passed. Claims work as in [Motion layers](#motion-layers).
- **Babble. Exists.** Babble punctuates a [text](#intents) the host shows. A creature opts in to it with `babble: true`. It runs after `do`, keeps its state in `EngineState.babble` and its values in `babbleDefaults`, all provisional.
  - _An utterance punctuates:_ each text gets one opening, and one short closing figure when it ends, with nothing between. Each is an utterance of its own. The engine paces the voice: shown characters earn voice time at a fixed rate, spent in real time, up to a cap for one text. Voice time still unspent when the text ends is dropped, and syllables already planned still play. Text shown all at once gives no burst.
  - _Silence:_ babble rolls its own chance of silence, once per text, from its own seeded stream. The chance falls linearly from the top of its bounds at the creature's baseline energy to the bottom at a span above it. The first text of a session always speaks. After an utterance's last syllable ends, babble pauses, kept as the "just spoke" fact. The pause counts only syllables that were not cancelled: a wake tick that cancels the last ones takes it back to the last syllable it left. The roll and the pause gate the opening only. A closing figure follows its opening, whatever the pause, and only [the mouth](#motion-layers) can block it. A text whose opening the pause or the mouth holds back stays silent to its end and rolls nothing. Babble never pauses selection, and selection never pauses babble.
  - _Planning:_ babble plans each syllable as an [event](#frames-and-events), a planning horizon ahead, in whole ticks.
  - _Pitch:_ babble draws each syllable's pitch step within its role's range. When the role is that of the syllable before it, babble never draws that syllable's pitch step: it draws from the steps left, in one draw, and takes the step left when there is one. The syllable before is the last one published and not cancelled, whatever utterance or session published it, and a cancel puts back the one before the cancelled ones. So two neighbouring syllables never share a role and a pitch step, under every cut the runtime makes. A published syllable is never redrawn, so a gap shorter than the planning horizon, which the runtime never skips, can cancel one syllable between two others and leave those two alike. Before this rule 427 of 3,200 neighbouring syllables did, over the replay fixtures with text at seeds 0 to 40, or 407 of 3,103 without the cancelled ones.
  - _No overlap:_ an opening starts no earlier than the end of the last syllable still sounding, and so does a closing figure with no opening. So no two uncancelled syllables overlap, across a `session.start` too, and the mouth and every sound renderer agree.

## Intents

The mind expresses itself with three verbs, written inline in its streamed text.

| Verb   | Takes                                                                               | Example                   | Status |
| ------ | ----------------------------------------------------------------------------------- | ------------------------- | ------ |
| `feel` | An emotion from a small fixed vocabulary, at a level: slightly, clearly or strongly | `<feel curious clearly/>` | Exists |
| `look` | A target the SDK places: user, work or away, never a direction or a position        | `<look user/>`            | Exists |
| `do`   | A clip the manifest declares for it                                                 | `<do brighten/>`          | Exists |

- **Emotions map onto the affect. Exists.** The SDK fixes the vocabulary and each emotion's point on pleasantness and energy, in `packages/core/src/feel.ts`. A creature declares the subset it uses. A level is relative to the creature's character: its expressiveness scales the size, never the point, so a shy creature's "strongly" is smaller than a bold one's.
- **Feel acts on the impulses only. Exists.** A `feel` has the same envelope as appraisal's impulses and lives on their clock, but apart from them: it adds to the observed affect instead of combining with them. It never moves the mood. Feels showing at once give, per dimension, the strongest pull each way, so the same emotion at the same level refreshes its hold instead of adding up. Where they pull opposite ways, the newest wins and the rate cap carries the change. Two born on the same tick sum.
- **Intents never override what happened. Exists.** On each dimension, a `feel` adds to the observed affect, but its strongest part against the feel, the mood, one live appraisal impulse or the net of them all, keeps a fixed share of its own size, `observedKeeps` in `packages/core/src/affect.ts`, and the feel never takes the result past what the observed affect shows without it. A fresh failure binds even when an earlier success's residue nets the observed affect near zero, and failures that add up keep a share of their sum. A part smaller than the creature's own "slightly", `feelLevels.slightly` times its expressiveness, doesn't bind. So a strong joy next to a failed test is still a failure, and "feel calm" can't make a working turn look idle.
- **No timing.** The mind never sets a duration or a time. An intent fires when the displayed text reaches its position. `runtime.express` queues one for the next tick, after that tick's events. A `session.start` drops the intents queued before it, and so does a skipped gap.
- **Shown text. Exists.** The host reports the text it shows, as the agent's prose, to the runtime, with `runtime.showText` and `runtime.endText`, beside `send` and `express`. It is a host input, never a lifecycle event. The host gives the UTF-16 code units of the stripped text shown since its last report, which the runtime sums between ticks, and an explicit end, which carries no reason. Both wait for the next tick, where they reach the engine as `StepInput.shown`. `session.start` drops both, as it drops intents. A skipped gap drops the code units, as it drops intents, and keeps one bare end if it dropped any end: a text that ends while the host is hidden still ends, so the next text shown is a new one. On the wake tick babble closes it with no closing figure. A **text** runs from the first show after a `session.start` or an end up to the next end. An end with no open text does nothing. Babble reads it in the engine.
- **The parser. Exists.** `createIntentParser` in the agent kit takes the text in chunks split anywhere. It holds back what could still start a tag, strips every `feel`, `look` and `do` tag, reads them, anchors each intent to its offset in UTF-16 code units of the stripped text, and returns what it dropped and why. Hosts decide whether to show the dropped list.
- **Undeclared intents are dropped. Exists.** An emotion, a look target or a clip the creature doesn't declare, an unknown level, and a malformed or unclosed tag give no intent. A `look` and a `do` take exactly one word. The engine also ignores an undeclared intent and one with a verb it doesn't know, so neither changes the timeline, even a `do` of a clip the creature has but doesn't declare for it.
- **Do plays a clip. Exists.** A `do` takes one word, a clip the creature declares for it. The engine judges a tick's `do`s after selection, and drops one when the observed affect pulls against the clip's direction by more than the creature's own "slightly", when the pause after a reaction holds, when a claim holds one of the clip's channels, or when a clip is playing or was just picked. Of one tick's `do`s, the last that passes plays. It rolls no silence chance and leaves the pools alone. A `do` that plays pauses every later `do`, whatever its clip, for as long as a reaction's pause, and never pauses selection, so the mind can't silence a reaction. The live feel sizes it as it sizes a reaction. The parser says why it dropped a tag, and the engine drops a `do` without a word. Known gap: while a `do`'s clip plays no clip is eligible, so a reaction whose moment fires then is lost.
- **Look goes through attention. Exists.** A `look` asks [attention](#the-engine-step) for one look at its target, and a pending approval beats it.

## Lifecycle port

A standard set of typed events, drawn from what agent frameworks expose: turns, model output, tool calls and their results, approvals and interrupts. A bridge translates one agent stack into these events. A plain text stream alone is enough to bring a creature to life.

- **Exists:** a provisional list of lifecycle events in core, covering sessions, turns, tools and approvals. Turn, tool and approval events carry an id and nothing else. `runtime.send` queues an event for the next tick. The final list comes in slice 8.
- **Planned:** the port in the agent kit, text-stream events and the bridges.

Success and failure come from observed events, such as exit codes and test results, never from the agent's words.

## Frames and events

- **Exists:** a **frame** holds every channel's value at one tick. The runtime gives every frame to every renderer, each frame of a catch-up included, and each renderer decides on its own clock what to draw.
- **Exists:** a frame carries its engine time in ms, on [lived time](#the-engine-step): its lived tick times 1000, then divided by the tick rate, computed for each frame and never accumulated. It may not be a whole number. Engine time and the host's clock differ by one constant for the creature's whole life, a skipped gap included, so a renderer can read its timing from the frames. The frame keeps its tick, which orders frames.
- **Exists:** renderers present on frame time, and none takes a tick rate. A renderer learns the offset between engine time and its own clock as the smallest difference it has seen between a frame's arrival, on its own clock, and that frame's time. It presents engine time T at T plus that offset plus the [presentation delay](#time), minus its own latency, and never earlier. Neither visual renderer can measure its latency yet, so both subtract none. **Exists:** the audio renderer, `createWebAudioRenderer`, schedules each syllable on the clock of an `AudioOutput`. It learns the offset the same way, then converts each syllable's time with a fresh pair of output timestamps. It uses one latency source, never two: the output timestamps, or the reported output latency when the browser gives none. It subtracts only reported latency and never starts early. A constant device latency plays late but plays. It drops a stale syllable, one too far past its time on the host's clock whatever the latency, as after a stall. A cancel stops a syllable before its start and fades it after. Only a fake output implements `AudioOutput` so far. The synthesized voice and the real AudioContext come in slice 7c.
  - _The canvas playhead. Exists._ The canvas renderer keeps the frames it receives and plays them with a **playhead** at the present minus the presentation delay. It interpolates between the two frames around that point by each channel's interpolation and holds the newest frame once it has passed it. After a stall it jumps to the present, with no faster replay, so a blink that fell inside the stall is not drawn. Across a skipped gap it holds the last frame and cuts to the wake frame at that frame's time. It finds the gap from the frames alone: their times are further apart than their ticks, at the smallest time per tick it has seen. It holds the first pair it gets, since one span can't tell a tick from a gap. The package exports the playhead on its own, and the web demo's fox draws through it.
  - _The text face. Exists._ It writes the newest frame due, when its face changed, and drops the older ones. After a stall it writes one face for the burst, the newest.
- **Exists:** a renderer may declare its **capabilities**, the channels it draws, and it ignores every other channel. A renderer that declares none says nothing about what it shows, like the recorder, which keeps every channel. Nothing reads capabilities yet.
- **Exists:** an **event** happens at a precise moment, such as a syllable or a startle. Every event has one shape, `TimedEvent` in the contract: a kind from a set the contract owns, an id, a presentation time and a payload fixed by its kind. The contract has two kinds, `syllable` and `cancel`. The presentation time is engine time in ms on the frame's timeline, derived from a lived tick by the same rule as a frame's time. A synced event's is a planning horizon after the tick that planned it. An unplanned event's, such as a startle's, is its own tick's time. The first producer is babble.
  - _Delivery. Exists._ A tick's events reach a renderer with that tick's frame, in one call, `render(frame, events)`, next to the frame and not inside it. The runtime gives every event to every attached renderer, in order, a catch-up included, so none is dropped. Presenting is the renderer's part, and it ignores a kind it doesn't present.
  - _Order. Exists._ A tick's events come out in an order that depends only on the state and the inputs, never on the order a manifest declares things in. A renderer handles events in the order it receives them, so two events with the same presentation time keep that order.
  - _Ids. Exists._ An id is unique for the creature's life and never reused. A renderer compares ids for equality only and never sorts by them. A producer's ids depend only on that producer, so another producer never changes them, and none is drawn from a random stream. An id comes from a counter per producer, kept in the engine state, and is a string with the producer's name, such as `babble:17`. `session.start` and a skipped gap never reset the counter. A synced event can be cancelled by its id until it is presented.
  - _Syllable:_ a syllable's payload describes its shape, not its sound: its length, its role, passing, emphasized or ending, and a pitch step in semitones from the voice's base. The engine draws each length, and energy shortens it, by at most a cap per role so a role's lengths keep their spread, and never below a floor. It carries no variant number: which sound plays within a role is the renderer's own choice. A renderer that picks among recordings must pick repeatably and never play the same one twice in a row.
  - _Cancel:_ a cancel is an event of its own kind, which carries the id of its target and draws its own id from its producer's counter. It comes in the tick's ordered list before its producer's new syllables. On `session.start`, every syllable timed at that tick or later is cancelled. On a wake tick, every syllable timed inside the gap is. A renderer never starts a cancelled syllable, fades one it has started over about 15 ms, and ignores an id it doesn't know.

## Time

The engine owns time. **Exists:** the host adapter provides one monotonic clock, and the runtime turns it into whole engine ticks and skips a long gap instead of simulating it. It tells the engine how many ticks it skipped, so [lived time](#the-engine-step) still counts them. **Exists:** every renderer presents engine time T one constant **presentation delay** after T, `presentationDelayMs` in the contract, so what two renderers show meets at one moment. It is provisional, held in ms and separate from the planning horizon. Its doc comment says what it covers. **Exists:** synced events are planned a constant planning horizon ahead, `planningHorizonMs`, which never depends on the attached renderers. It is provisional, held in ms and turned into whole ticks. A renderer whose latency is longer presents late by the difference. Each renderer converts presentation time to its own clock and subtracts its own latency, aiming late when unsure. Only a hard cut cancels planned events: a `session.start` or a skipped gap. The user's interrupt joins in slice 8. **Planned:** reactions such as a startle are published at once, unplanned.

Sound is not the master clock: that would let one renderer steer the engine.

## Invariants

Breaking one of these is a design change, not an implementation detail.

1. **The engine is deterministic.** Each step maps the state and inputs to a new state, a frame and events. Randomness comes from a seed kept in the state. Steps are synchronous, with no I/O and no outside references. Purity can't be proven, so the determinism tests check it.
2. **The engine owns time.** Only the runtime knows engine time. One clock per creature. A constant planning horizon.
3. **Data flows one way.** Inputs go in, frames and events come out. Nothing a renderer does changes the engine.
4. **Renderers are read-only and independent.** They never change engine state or coordinate with each other, and each handles its own latency.
5. **Agents send intents, never channel values.**
6. **Behavior order never matters.**
7. **Long gaps are not simulated.** Affect decays toward baseline, and a returning creature plays a wake-up reaction. **Exists:** the affect ages over a skipped gap in one step. **Planned:** the wake-up reaction.
8. **One writer per output medium per host,** such as a terminal's text stream.
9. **Failures stay local.** A failing renderer is detached. Everything else keeps running.

**Aliveness invariants:** breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. **Exists:** `tests/aliveness` checks breathing, blinking, and that affect never jumps across every replay fixture.

**Fixed for every part, official or not:** the contract's structure, intents instead of channel values, determinism, and the aliveness rules of included behaviors. Bounds can be tuned, not switched off.

## Dependency rules

The table lives in [scripts/layers.mjs](../scripts/layers.mjs), and `pnpm check:deps` checks every import and runtime dependency against it. Why the rules are shaped this way:

- **Renderers import only the contract.** Anyone can write one for any platform without touching the engine.
- **The contract imports nothing.** It is the one thing every part agrees on.
- **The agent kit imports only types from core.** It reads the creature's shape but can't reach into the engine.
- **Only host adapters use the platform.** Everything above them runs on any host.
- **Manifests import only core's schema.** A creature is data.

Shipped packages have zero runtime dependencies. Purity for contract, core and behaviors is in [code.md](code.md#purity).

## Glossary

| Term               | Meaning                                                                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity           | A behavior that comes and goes on its own timing, such as a sigh                                                                                          |
| Affect             | The creature's emotional state, such as pleasantness and energy, on three clocks: impulses, mood and the fixed character. A minimal part is in the frame  |
| Appraisal          | Turning a lifecycle event into an effect on the affect, as the creature maps it                                                                           |
| Attention          | Where the creature looks. Its own motion layer                                                                                                            |
| Babble             | Non-verbal speech: short sounds that punctuate a text, at its start and at its end                                                                        |
| Blend mode         | How the mixer combines proposals for one channel: add or min so far                                                                                       |
| Body profile       | A standard set of channels in the contract, such as a face, that any renderer supporting it can draw                                                      |
| Builder            | Coding agent that writes creatures and their parts                                                                                                        |
| Capability         | A channel or event a renderer declares it can show                                                                                                        |
| Channel            | One normalized output with metadata: in the shared `affect.*`, in a body profile or under a creature's `body.*`                                           |
| Character          | The creature's fixed parameters, such as its baseline and how strongly it expresses                                                                       |
| Claim              | A behavior taking over some of its channels for a while, freezing their other writers except reflexes                                                     |
| Clip               | An authored motion, data only, that a manifest declares: keys per channel and a direction on the affect. Selection or `do` plays it, one at a time        |
| Event              | Something at a precise moment, such as a syllable. Delivered in order, never dropped by the runtime, cancellable while planned                            |
| Fact               | Something the creature remembers, with an expiry, kept in the engine state                                                                                |
| Moment             | A named situation the creature recognizes from observed events, such as failing repeatedly. It fires at a threshold, then cools down                      |
| Frame              | Every channel's value at one tick, and its engine time. Each renderer decides on its own clock which frames to draw                                       |
| Gaze               | The behavior that moves the eyes to where the current look is, with small darts around it                                                                 |
| Interpolation      | How a renderer draws a channel between two consecutive frames: linear so far                                                                              |
| Intent             | What the mind wants expressed, with `feel`, `look` or `do`, such as "feel curious, clearly"                                                               |
| Lifecycle port     | The standard set of typed events through which any agent stack reports its work                                                                           |
| Lived time         | The engine's time for anything that ages. Unlike a frame's tick, it counts skipped ticks                                                                  |
| Look               | One stretch of attention on one target, for a drawn length                                                                                                |
| Mind               | Agent driving a creature at run time                                                                                                                      |
| Playhead           | The point in engine time a renderer draws, between two consecutive frames: the present less the presentation delay. After a stall it jumps to the present |
| Planning horizon   | The constant time by which synced events are planned ahead                                                                                                |
| Pool               | The clips selection may play when one moment fires, and how often it stays silent                                                                         |
| Presentation delay | The constant time after engine time at which every renderer presents it. Separate from the planning horizon                                               |
| Presentation time  | Engine time at which an event must be perceived                                                                                                           |
| Reaction           | A clip that selection plays when a moment fires                                                                                                           |
| Reflex             | Always-on motion that no claim freezes, such as breathing and blinking                                                                                    |
| Selection          | Picking one reaction from a pool, or none                                                                                                                 |
| Stability label    | Experimental, beta or stable, carried by every export                                                                                                     |
| Syllable           | One sound of babble, an event: a length, a role and a pitch step                                                                                          |
| Target             | What a look is at: the user, the work or away                                                                                                             |
| Text               | The agent's prose as the host shows it, from its first show to its end                                                                                    |
| Utterance          | One run of babble: a text's opening, or its closing figure                                                                                                |

## Not settled yet

Nobody has decided these. Don't pick one in passing. Settle it in code with a maintainer's sign-off, then delete the line.

- **Numbers.** The tick rate and the blink bounds.
- **Randomness.** The seeded generator's algorithm, and how behaviors draw from it.
- **Contract shape.** The full list of blend modes, channel metadata beyond range, interpolation and blend mode, which profiles follow the face, and how the contract version is written and compared.
- **Manifests.** The file format, the schema technology, and what customization levels 1 to 5 are. Levels 1 to 3 are data and levels 4 and 5 are code, but the levels themselves aren't defined. How far a clip may move the gaze, whether a clip may write `body.*`, and whether one clip may be reused across manifests.
- **Clips.** The named set of easings, clips with no direction, and a release for a clip cut short.
- **Intents.** How the contract prompt is phrased.
- **Lifecycle port.** The list of events and their payloads, which observed events count as success or failure, whether subagents drive the same creature, and whether turns may overlap.
- **Presence.** How the engine learns that the user is present, and from which input.
- **Events.** The order of two producers' events on one tick, and whether anyone but the SDK may add a kind.
- **Runtime.** Whether any part of the runtime needs an exception to the purity rules. Today it has none, and gets its clock and scheduler from the host adapter.
- **Testing kit.** The recorder's input log and plot formats, the report a renderer gives for fidelity, the standard scenarios, and whether conformance tests replay whole recorded sessions, and from which corpus.
- **Promotion.** Who reviews a community behavior's preview clips, what passes, and what counts as two different implementations under the lock rule.
- **Build and publish.** How packages are built for npm. They stay `private` until this is settled.
- **Coverage.** A check that every behavior and renderer has its conformance tests.
