---
name: openpet
description: Builds openpet creatures and their parts (behaviors, renderers and agent bridges) following the rules every part must keep, such as intents instead of channel values, determinism, aliveness, and renderers that depend only on the frame contract. Use whenever a project has an @openpet/* package installed, or the user wants a living creature for their AI agent.
---

# Build with openpet

openpet gives an AI agent a living presence: a creature with emotions, motion and a non-verbal voice. You build creatures by composing behaviors, not by writing animation timing. The product's agent, the mind, then drives the creature with intents such as "feel curious, clearly". A deterministic engine decides what the creature does, and renderers show it.

## Before you start

openpet has no released API yet. The exported types of the installed `@openpet/*` packages are the API. Read them, never compiled JavaScript. If a package you need exports nothing yet, say so and stop. Don't invent an API.

## Pick your path

1. **A creature.** Most tasks. Compose existing behaviors and tune their parameters. Today a creature is the `Creature` type from `@openpet/core`: the behaviors you hand to the runtime, and optionally its character, its appraisal of lifecycle events, its moments, named situations such as failing repeatedly that it recognizes from those events, its clips, its pools, the emotions it declares for `feel` from the SDK's vocabulary, `emotions` in `@openpet/core`, and the targets it declares for `look` from `lookTargets` in `@openpet/core`: `user`, `work` or `away`. The engine times the breath, the blink and the gaze of every creature. Tune them with the `breathing`, `blink` and `gaze` fields, each a partial set of `breathingDefaults`, `blinkDefaults` or `gazeDefaults` from `@openpet/core`. You can't turn them off, and `createState` throws on bad tuning. The behaviors `breathing()`, `blink()` and `gaze()` draw them and take no options, so a `look` shows on the eyes only if the creature has the `gaze` behavior or your own in its place. A manifest, data you write with no code, comes later. To make the creature react when a moment fires, declare a clip for each reaction in `clips`, then key a pool by the moment's name and list the clips in it: `pools: { recovered: { reactions: ["relief", "brighten"] } }`. A clip is data, a `Clip` from `@openpet/core`: `toward`, the direction on the affect it expresses, and `keys`, by the id of a body profile channel, each key `[atMs, offset]`, its time from the cue and its offset from the channel's rest at size 1. Every channel starts at rest, eases to each key with smoothstep, and must end on an offset of 0. A clip can't write `body.*` or the gaze channels, and `createState` rejects one that breaks a rule. The engine plays one clip at a time from the tick after the pick, sized by how far the live feel pulls along its direction and by a small random factor per play, never in its timing, and never closes the eyes far enough to read as a blink. Author each key for an average play: the factor, within `clipDefaults.factorBounds`, makes some plays a little larger and some a little smaller. Leave `face.breath` alone, since breathing and a full sigh can already fill it. Selection plays one reaction or none. A pool's first firing in a session plays unless the pause holds or none of its reactions is eligible, and later firings are usually silent, so don't add a pool to make every moment show. A reaction is skipped while a clip plays or a claim holds any channel it writes, so if a reaction must play, don't make it write a channel a takeover claims. A pool may set its own `silence`, within the bounds `createState` checks. To let the mind play a clip itself with `<do brighten/>`, list the clip in `intents.do`. A `do` is often dropped: while a clip plays, for `selectionDefaults.pauseMs` after a reaction or another `do` plays, while a claim holds one of the clip's channels, or when what happened pulls against the clip's direction by more than the creature's own "slightly". So never make a `do` the only way the creature shows something the user must see. To give the creature a voice, set `babble: true`: it babbles at the start and the end of each text the host reports with `runtime.showText` and `runtime.endText`, silent most of the time once it has spoken in a session. Add the `lipsync` behavior from `@openpet/behaviors` so its mouth moves with each syllable. Without it, nothing on the face shows the voice.
2. **A behavior.** One aspect of being alive, such as a blink or a breath. It reads its state from the previous tick, the affect the previous frame showed, `attention`, where the creature looked on the previous tick, `babble`, what babble had planned by then, and this tick's rhythms, `breath`, `eyeOpenness` and `gaze`, in the face channels' units, and writes proposals for the mixer. A behavior that reads the affect shows it through motion, never as a number, and names its option for each dimension `<dimension>Gain`, such as `energyGain`. It writes a body profile's channels, such as the face's, with the profile's metadata, or the creature's own channels under `body.*`. Write one when no existing behavior covers the aspect, or to replace one: give yours the same name. A replacement for `breathing`, `blink` or `gaze` may draw the engine's rhythm its own way or keep its own clock, but it must keep the creature breathing and blinking: mark one for `breathing` or `blink` with `base: true`, a reflex, so no claim freezes it. Without it, the creature stops blinking during a yawn. A motion that plays once when a moment fires is a clip, not a behavior.
3. **A renderer.** One medium, such as a canvas, a terminal or a speaker. Its `render` gets each frame and, beside it, its tick's events, in order, and shows them. Today the engine publishes babble's syllables and the cancels of syllables a hard cut dropped. It shows the channels it supports, declares them as its capabilities, ignores the rest, and imports `@openpet/contract` and nothing else.
4. **An agent bridge.** Pass the loaded creature's `intents` to `contractPrompt` from `@openpet/agent-kit`. Use the prompt as system instructions if it has text. It shows the mind how to match the tone of the reply to the work and when to leave tags out. For `do`, choose clip names that pass the name check in `createState`. Give the same declarations to the reveal, port or parser. Keep parser drops local. The engine drops a `do` silently. Never feed either drop back to the mind.

   For plain text, use `createReveal` from `@openpet/agent-kit` with the runtime and the creature's declared intents. Push chunks as they arrive. Display the stripped text from each call and the last part from `end()`. If the display lags the stream, choose manual mode. Call `showTo` at zero and as the displayed length grows, in UTF-16 code units. Draw through `shown`. Keep reporting while hidden if the display advances. The reveal reports shown text, expresses intents at their offsets and ends the text. On a user Stop, call `cut()` to interrupt the runtime and drop unreached intents.

   If you use `createIntentParser` directly, call `end()` however the stream stops. Later chunks release nothing.

   For AG-UI, pass a port from `createLifecyclePort` and one thread's ordered, expanded events to `bridgeAgUi` from `@openpet/bridge-ag-ui`. Keep the stream open between an interrupt and the next run. Supply the actual run input for resumes. Set `isDenied` if the producer uses its own denial convention. Use fresh tool call ids when a suspended child continues.

   For another stack, send observed `LifecycleEvent`s through the port. Match ids and include the agent for a subagent. Only a typed outcome can report success or failure. Send `tool.succeeded` when the stack's contract says an unmarked result succeeded. When the contract doesn't say, or you are unsure, send `tool.ended`: the tool returned, and nobody typed how it went. A normal turn end reports neither. Route only the root assistant's text by message id. Starting another message ends the previous one. Close the port in `finally` on every exit. Errors fail open turns. Aborts and disconnects cancel them. A user Stop also cuts the voice. Keep creature logic out of the bridge.

## Let the mind feel with emoji

Set `intents.emoji` when the mind already writes emoji, so they move the creature beside the tags.

- `emoji: "default"` turns on the SDK's map. It is small and leaves out several emotions and most common emoji. Your own map replaces it whole: `emoji: { "🙂": { emotion: "pleased", level: "slightly" } }`.
- Each key is exactly one emoji, as the mind writes it: 👍🏽 is not 👍, and ❤️ is not ❤. A malformed map throws `RangeError` where you set up the parser, reveal, port or prompt.
- Only emotions the creature declares in `feel` are active. An emoji for another one stays plain text. Read what `contractPrompt` returns to see the active ones.
- A run such as 🙂🙂🙂 is one `feel`, but copies set apart are one each. Don't map an emoji the mind uses as a list or status mark, such as ✅.
- An emoji in code is text. One the mind quotes from someone else still counts.
- The emoji stay in the text the user reads. Pass `emojiDisplay: "strip"` to `createReveal`, `createLifecyclePort` or `createIntentParser` to remove the active ones.
- Don't ask for more emoji in your own prompt: the creature follows how the mind writes, not the reverse.

## Rules for every path

These hold for every part, official or not. Use `bridgeConformance` from `@openpet/testing` to check a bridge. The other conformance tests are planned.

- **Intents, never channel values.** An agent writes `<feel curious clearly/>`, never "set mouth curve to 0.7". Nothing an agent or bridge sends writes a channel.
- **Determinism.** Behaviors and the engine read no clock, do no I/O, are synchronous and draw randomness only from the seed in the state. The same seed and inputs give the same timeline on every host.
- **Behavior order never matters.** A behavior never reads another behavior's proposal from the same tick.
- **Aliveness.** Breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. Tune the bounds; never switch them off.
- **Feel lives in the engine.** A renderer interpolates between two consecutive frames, by each channel's interpolation, and adds nothing: no smoothing, no extra easing. Easing and overshoot belong in the channel values.
- **Renderers are read-only and independent.** A renderer never changes engine state and never talks to another renderer. It handles its own latency and, when unsure, aims late: sound may lag the image, never lead it.
- **The runtime never drops an event.** A renderer may skip presenting one that was cancelled or arrives too late. It presents the others in order, and may skip frames.
- **Use openpet's words.** Affect, intent, channel, frame, event, presentation time, planning horizon, lifecycle port, capability, babble. Don't invent synonyms.

## You can't see the creature

Record your creature with `record` from `@openpet/testing`. It runs headless on virtual time and returns every frame. Read each channel's values over time. A run shows what a still frame hides: a flat line where breathing stopped, blinks that bunch up. Judge motion from a run, never from one frame.

## When you're done

1. **Test your part on a recorded run.** For a creature or a behavior: breathing never holds still, blinking stays within bounds, and the same seed gives the same timeline. For a renderer: it draws every frame it gets without failing. Tests decide when the work is done, not your reading of the code. For a bridge, check every state and event pair and cut the transport after each event on every exit path. No turn may stay open.
2. **Typecheck** the project.
3. **Report** each command you ran with its exit code, anything you couldn't check, and anything the types left unclear.
