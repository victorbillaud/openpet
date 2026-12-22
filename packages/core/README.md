# @openpet/core

The openpet engine, affect, mixer and runtime.

**Layer:** Core (engine, affect, mixer, runtime). See [contributing/architecture.md](../../contributing/architecture.md).

The engine advances one fixed tick at a time: lifecycle events move the affect, the rhythms advance, behaviors and the playing clip propose channel values and the mixer combines them into a frame. The runtime owns engine time and the tick loop, dispatches each frame to attached renderers, and detaches a renderer that fails. The engine also publishes timed events beside each frame. Core ships the builder skill in `skills/openpet`. Planned: core holds the creature manifest schema.

**Never:** I/O, reading a clock or knowing renderers. The runtime never changes what the creature does.

## What exists

- **The engine step.** Pure and synchronous: one tick from the state and its inputs, the lifecycle events, the intents, the text shown and the ticks skipped before it, to the next state, a frame and the tick's events. Each behavior reads the affect the previous frame showed, the previous tick's look, what babble had planned by it and this tick's rhythms, and draws from its own seeded stream. The step reports the work it did, for the tick budget.
- **Rhythms.** The engine runs the timing of the breath, the blink and the gaze for every creature, even one with no behaviors. A creature tunes them with `breathing`, `blink` and `gaze`, each a partial set of the defaults core exports, checked by `createState`, and can't turn them off. Behaviors read them as `breath`, `eyeOpenness` and `gaze`, in the face channels' units.
- **The mixer.** Blends each channel's proposals by its blend mode, add or min so far, and clamps to its range. A behavior can claim some of its channels for a takeover: their other writers are frozen until the claim ends, except reflexes, whose proposals combine with the holder's. After a claim ends, its channels take no new claim for a gap.
- **Channels.** A body profile's channel must carry the profile's metadata. Every other channel a behavior writes sits under `body.*`. Only the engine writes the shared `affect.*` channels. Core re-exports the face profile, since behaviors import only core.
- **Affect and appraisal.** The creature's character and appraisal turn lifecycle events into impulses and a mood. Every frame carries the result, moved at a capped rate. A skipped gap ages it in one step.
- **Memory and moments.** Facts with an expiry on lived time. A creature's moments count remembered events, fire at a threshold, then cool down. A moment may release the affect of the events it counted.
- **Clips.** Authored motions, data only, that a creature declares in `clips`: keys per body profile channel, as offsets from rest, eased with `smoothstep`, and a direction on the affect. `createState` rejects a clip that can't play. The engine plays one clip at a time, under the clip's name, through the same mixer and claims as a behavior, sized by the live feel and a factor drawn once per play, so no two plays look the same, and never below `clipDefaults.eyeFloor` on the eyes.
- **Selection.** A creature keys pools of clips by moment. When a moment fires, selection plays one reaction or none: while the user is available the first firing in a session plays unless the pause holds or none of its reactions is eligible, then silence is likely, a shuffle bag keeps repeats apart, and a pause after any play holds every pool. No reaction is eligible while a clip plays. The clip it picks starts on the next tick, unless that tick ends a skipped gap.
- **Presence.** Hosts report availability with `runtime.presence`. While the user is away, selection and babble use the highest chances of silence. The creature saves any look it owes for their return.
- **Attention.** The creature looks at the user, the work or away. A pending approval takes priority over a declared `look`, then an open text, an open turn and a look owed at the end of a turn or text. A request to look at the user needs engagement. Each look lasts a drawn length within bounds, with breaks between two looks at the same target. The gaze rhythm follows each look, the gaze behavior in `@openpet/behaviors` draws it, and both renderers show it.
- **Feel intents.** The SDK's `feel` vocabulary and levels. A declared feel acts on the impulses, bounded by the observed affect, never on the mood.
- **Do intents.** A creature declares in `intents.do` the clips the mind may do. A declared `do` plays its clip unless a clip plays, a reaction's or a `do`'s pause holds, a claim holds one of its channels, or the observed affect pulls against the clip. A `do` that plays pauses later `do`s, never selection, and draws its factor from its own stream.
- **Babble.** A creature with `babble: true` punctuates each text the host shows with an opening and a closing figure of syllables, published as events a planning horizon ahead and cancelled on a hard cut. Shown characters pace its voice time, up to a cap, and once a session has spoken, a roll by the energy keeps most texts silent. A pause follows each utterance, and a claim or a clip on the mouth blocks one. Behaviors read what it planned.
- **Lifecycle events.** A provisional list. The final one comes in slice 8. `tool.ended` says a tool returned and nobody typed how it went. A held impulse ends when its own work closes, whichever end closed it.
- **The runtime.** Turns readings of the host's clock into whole ticks, queues sent events, expressed intents and the text shown with `showText` and `endText` for the next tick, skips a long gap instead of simulating it, and gives every frame, with its tick's events, to every renderer.

All of it is experimental. The manifest schema comes later. See [src/](src/).
