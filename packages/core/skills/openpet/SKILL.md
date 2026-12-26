---
name: openpet
description: Builds openpet creatures and their parts (behaviors, renderers and agent bridges) following the rules every part must keep, such as intents instead of channel values, determinism, aliveness, and renderers that depend only on the frame contract and the playhead. Use whenever a project has an @openpet/* package installed, or the user wants a living creature for their AI agent.
---

# Build with openpet

openpet gives an AI agent a living presence: a creature with emotions, motion and a non-verbal voice. You build creatures by composing behaviors, not by writing animation timing. The product's agent, the mind, then drives the creature with intents such as "feel curious, clearly". A deterministic engine decides what the creature does, and renderers show it.

## Before you start

What an installed `@openpet/*` package exports from `dist/index.d.ts` is its API. Follow each export to its types in the file beside it: `./parser.ts` there means `parser.d.ts`. Never read the JavaScript. If the types have nothing for what you need, say so and stop. Don't invent an API.

At 0.x, a minor version may break and a patch never does.

## Pick your path

1. **A creature.** Most tasks. Compose existing behaviors and tune their parameters. Today a creature is the `Creature` type from `@openpet/core`: the behaviors you hand to the runtime, and optionally its character, its appraisal of lifecycle events, its moments, named situations such as failing repeatedly that it recognizes from those events, its clips, its pools, the emotions it declares for `feel` from the SDK's vocabulary, `emotions` in `@openpet/core`, and the targets it declares for `look` from `lookTargets` in `@openpet/core`: `user`, `work` or `away`. The engine times the breath, the blink and the gaze of every creature. Tune them with the `breathing`, `blink` and `gaze` fields, each a partial set of `breathingDefaults`, `blinkDefaults` or `gazeDefaults` from `@openpet/core`. You can't turn them off, and `createState` throws on bad tuning. The behaviors `breathing()`, `blink()` and `gaze()` draw them and take no options, so a `look` shows on the eyes only if the creature has the `gaze` behavior or your own in its place. A manifest, data you write with no code, comes later. To make the creature react when a moment fires, declare a clip for each reaction in `clips`, then key a pool by the moment's name and list the clips in it: `pools: { recovered: { reactions: ["relief", "brighten"] } }`. A clip is data, a `Clip` from `@openpet/core`: `toward`, the direction on the affect it expresses, and `keys`, by the id of a body profile channel, each key `[atMs, offset]`, its time from the cue and its offset from the channel's rest at size 1. Every channel starts at rest, eases to each key with smoothstep, and must end on an offset of 0. For a body that isn't a face, give the clip a `lengthMs` instead of `keys`: it moves no channel, and your renderer draws the moment from the clip's event, or your CSS draws it with one `@keyframes`: see [Show the creature with CSS](#show-the-creature-with-css). A clip has one or the other, never both, and lasts at most `clipDefaults.maxLengthMs`. Its name is lowercase letters, digits and hyphens, starting with a letter. A clip can't write `body.*` or the gaze channels, and `createState` rejects one that breaks a rule. The engine plays one clip at a time from the tick after the pick, sized by how far the live feel pulls along its direction and by a small random factor per play, never in its timing, and never closes the eyes far enough to read as a blink. Author each key for an average play: the factor, within `clipDefaults.factorBounds`, makes some plays a little larger and some a little smaller. Leave `face.breath` alone, since breathing and a full sigh can already fill it. Selection plays one reaction or none. A pool's first firing in a session plays unless the pause holds or none of its reactions is eligible, and later firings are usually silent, so don't add a pool to make every moment show. A reaction is skipped while a clip plays or a claim holds any channel it writes, so if a reaction must play, don't make it write a channel a takeover claims. A pool may set its own `silence`, within the bounds `createState` checks. To let the mind play a clip itself with `<do brighten/>`, list the clip in `intents.do`. A `do` is often dropped: while a clip plays, for `selectionDefaults.pauseMs` after a reaction or another `do` plays, while a claim holds one of the clip's channels, or when what happened pulls against the clip's direction by more than the creature's own "slightly". So never make a `do` the only way the creature shows something the user must see. To give the creature a voice, set `babble: true`: it babbles at the start and the end of each text the host reports with `runtime.showText` and `runtime.endText`, silent most of the time once it has spoken in a session. Add the `lipsync` behavior from `@openpet/behaviors` so its mouth moves with each syllable. Without it, nothing on the face shows the voice.
2. **A behavior.** One aspect of being alive, such as a blink or a breath. It reads its state from the previous tick, the affect the previous frame showed, `attention`, where the creature looked on the previous tick, `babble`, what babble had planned by then, and this tick's rhythms, `breath`, `eyeOpenness` and `gaze`, in the face channels' units, and writes proposals for the mixer. A behavior that reads the affect shows it through motion, never as a number, and names its option for each dimension `<dimension>Gain`, such as `energyGain`. It writes a body profile's channels, such as the face's, with the profile's metadata, or the creature's own channels under `body.*`. Write one when no existing behavior covers the aspect, or to replace one: give yours the same name. A replacement for `breathing`, `blink` or `gaze` may draw the engine's rhythm its own way or keep its own clock, but it must keep the creature breathing and blinking: mark one for `breathing` or `blink` with `base: true`, a reflex, so no claim freezes it. Without it, the creature stops blinking during a yawn. A motion that plays once when a moment fires is a clip, not a behavior.
3. **A renderer.** One medium, such as a canvas, a terminal or a speaker. For an element of a web page, you need none of your own: see [Show the creature with CSS](#show-the-creature-with-css). A renderer's `render` gets each frame and, beside it, its tick's events, in order, and shows them. Today the engine publishes babble's syllables, the cancels of syllables a hard cut dropped, and a `clip` event for each clip that plays, with its name, its size and its length. It shows the channels and the kinds of event it supports, declares both as its capabilities, `{ channels, events }`, and ignores the rest. It may import `@openpet/contract` and `@openpet/playhead`, which does the timing and hands `draw` each channel's value and the clip that shows, and nothing else of openpet. It states the contract version it was written against as a literal, `contract: 1`, and `createRuntime` throws when that isn't the version the engine gives. Never write `contract: contractVersion`: a mismatch could not show.

   A body with no face still has lines to draw. Every frame carries `reflex.breath`, `reflex.blink`, `attention.x` and `attention.y`, the breath, the blinks and the gaze the engine times, and `agent.waiting`, `agent.speaking`, `agent.working` and `agent.thinking`, what the agent is doing. The engine has already eased them, so draw them as they are. You may name the agent's state in words or icons: for one word, show the first of those four above 0.5, in that order. Never show `agent.*` or `affect.*` as a number, a bar or a gauge, and never name an emotion from `affect.*`. Every clip gives its event, one with `keys` too, so ignore a clip name your body doesn't draw.

4. **An agent bridge.** Pass the loaded creature's `intents` to `contractPrompt` from `@openpet/agent-kit`. Use the prompt as system instructions if it has text. It shows the mind how to match the tone of the reply to the work and when to leave tags out. Give the same declarations to the reveal, port or parser. Keep parser drops local. The engine drops a `do` silently. Never feed either drop back to the mind.

   For plain text, use `createReveal` from `@openpet/agent-kit` with the runtime and the creature's declared intents. Push chunks as they arrive. Display the stripped text from each call and the last part from `end()`. If the display lags the stream, choose manual mode. Call `showTo` at zero and as the displayed length grows, in UTF-16 code units. Draw through `shown`. Keep reporting while hidden if the display advances. The reveal reports shown text, expresses intents at their offsets and ends the text. On a user Stop, call `cut()` to interrupt the runtime and drop unreached intents.

   If you use `createIntentParser` directly, call `end()` however the stream stops. Later chunks release nothing.

   For AG-UI, pass a port from `createLifecyclePort` and one thread's ordered, expanded events to `bridgeAgUi` from `@openpet/bridge-ag-ui`. Keep the stream open between an interrupt and the next run. Supply the actual run input for resumes. Set `isDenied` if the producer uses its own denial convention. Use fresh tool call ids when a suspended child continues.

   For another stack, send observed `LifecycleEvent`s through the port. Match ids and include the agent for a subagent. Open a turn around the work: a tool with no open turn, of any agent, never shows as working. Answer every `approval.requested` with `approval.granted` or `approval.denied`: until then the creature shows that the agent waits, whatever else it does. Only a typed outcome can report success or failure. Send `tool.succeeded` when the stack's contract says an unmarked result succeeded. When the contract doesn't say, or you are unsure, send `tool.ended`: the tool returned, and nobody typed how it went. A normal turn end reports neither. Route only the root assistant's text by message id. Starting another message ends the previous one. Close the port in `finally` on every exit. Errors fail open turns. Aborts and disconnects cancel them. A user Stop also cuts the voice. Keep creature logic out of the bridge.

## Let the mind feel with emoji

Set `intents.emoji` when the mind already writes emoji, so they move the creature beside the tags.

- `emoji: "default"` turns on the SDK's map. It is small and leaves out several emotions and most common emoji. Your own map replaces it whole: `emoji: { "🙂": { emotion: "pleased", level: "slightly" } }`.
- Each key is exactly one emoji, as the mind writes it: 👍🏽 is not 👍, and ❤️ is not ❤. A malformed map throws `RangeError` where you set up the parser, reveal, port or prompt.
- Only emotions the creature declares in `feel` are active. An emoji for another one stays plain text. Read what `contractPrompt` returns to see the active ones.
- A run such as 🙂🙂🙂 is one `feel`, but copies set apart are one each. Don't map an emoji the mind uses as a list or status mark, such as ✅.
- An emoji in code is text. One the mind quotes from someone else still counts.
- The emoji stay in the text the user reads. Pass `emojiDisplay: "strip"` to `createReveal`, `createLifecyclePort` or `createIntentParser` to remove the active ones.
- Don't ask for more emoji in your own prompt: the creature follows how the mind writes, not the reverse.

## Show the creature with CSS

`createCssRenderer({ element })` from `@openpet/renderer-css` puts the creature on any HTML or SVG element: a logo, a drawing with parts, an orb, a button. It writes variables such as `--openpet-reflex-breath`, the clip that shows, and one attribute, `data-openpet-agent`, for the agent's state. The package's README lists them, and the elements that need care. An inline element such as `<span>` or `<a>` ignores transforms: give it `display: inline-block`. The renderer moves nothing itself: your CSS does.

Copy [examples/starter/](https://github.com/victorbillaud/openpet/tree/main/examples/starter) from the openpet repository: `creature.ts` and `starter.css`. Load `starter.css` before every other stylesheet, Tailwind included, so any rule you write wins over it, in a cascade layer or not. The one exception is a reaction, which adds to your own `transform`: `transform: none` doesn't stop it, `animation: none` does. Put layout such as `translate` on a wrapper, or you replace the raised waiting pose. Don't put `transition: all` on the element, since it damps the breath. Put your own `animation` on a wrapper or on a part: on the element itself, it stops the sway and the reactions.

**Run it.** The host ticks the runtime on every display frame, and your app passes the agent's events and text to `port`, as path 4 says. Show only the text the port hands back, since the raw stream holds the tags. It comes with the id of its message: give each message an element of its own, since a turn often has one before a tool and one after. When you remove the element, call `run.stop()` and `renderer.stop()`.

```ts
import { createLifecyclePort } from "@openpet/agent-kit"
import { createRuntime } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { createCssRenderer } from "@openpet/renderer-css"
import { creature } from "./creature.ts"

const element = document.getElementById("logo")!
const renderer = createCssRenderer({ element })
const runtime = createRuntime({ creature, seed: 1, renderers: [renderer] })
const messages = new Map<string, HTMLElement>()
const port = createLifecyclePort(runtime, creature.intents, (id, { text }) => {
  let message = messages.get(id)
  if (!message) {
    // A message can be a tag and a line break, with nothing to show.
    if (!text.trim()) return
    message = document.createElement("p")
    messages.set(id, message)
    document.getElementById("reply")!.append(message)
  }
  message.append(text)
})
const run = createWebHost().run(runtime)
```

**Never show a line as a meter.** `--openpet-agent-*` and `--openpet-affect-*` may shape the pose, the color and the motion. Never print or draw them as a number, a bar or a gauge, and never name an emotion from `--openpet-affect-*`.

**Move a part of your drawing with a line.** Write two poses as paused `@keyframes` and let the line pick the point between them through a negative `animation-delay`. The lines inherit, so any part inside the element reads them. This one leans with the breath, from -1 to 1. For a line from 0 to 1, the delay is the line times `-1s`. Without `transform-box`, an SVG part turns around a point of the whole drawing. The media query keeps the part still for a person who asks for reduced motion, as the starter does.

```css
@keyframes lean {
  from {
    rotate: -10deg;
  }
  to {
    rotate: 10deg;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .leaf {
    transform-box: border-box;
    transform-origin: 50% 100%;
    animation: 1s linear paused both lean;
    animation-delay: calc((1 + var(--openpet-reflex-breath, 0)) * -0.5s);
  }
}
```

**A fast rhythm is a CSS loop whose size follows a line.** No line carries a fast beat, only how strong it is.

```css
@keyframes flutter {
  from {
    rotate: calc(var(--openpet-agent-working, 0) * -6deg);
  }
  to {
    rotate: calc(var(--openpet-agent-working, 0) * 6deg);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .petal {
    transform-box: border-box;
    transform-origin: 50% 100%;
    animation: 120ms ease-in-out infinite alternate flutter;
  }
}
```

**Draw a reaction** with one `@keyframes` named `openpet-` plus the clip's name. The starter creature already plays `wince`, `relief` and `brighten`: write your own version of each for your art. Only a new reaction needs its own moment, clip and pool. Name a clip for what it means, never for how it moves. A reaction is never the only sign of something the user must see.

The starter adds a reaction to what the element already has. That suits `transform`, but a fade added to a full opacity doesn't show, and a color comes out wrong. Give those a keyframe of their own that says `replace`, at another percentage: Safari merges two that share one. To test a reaction, loop it on a test page, with no creature. `.try` turns and adds as the starter does:

```css
@keyframes openpet-wince {
  38% {
    transform: rotate(calc(var(--openpet-clip-size, 1) * -12deg));
  }
  50% {
    opacity: calc(1 - var(--openpet-clip-size, 1) * 0.4);
    animation-composition: replace;
  }
}

.try {
  transform-box: border-box;
  transform-origin: 50% 100%;
  animation: 800ms ease-in-out infinite openpet-wince;
  animation-composition: add;
}
```

Then run the creature and send the events that trigger the reaction. Before each try, let the last reaction end and send `session.start`, or a later firing is usually silent. The starter creature winces at the third failure, if each has its own `id`:

```ts
port.send({ type: "session.start" })
for (const id of ["a", "b", "c"]) port.send({ type: "tool.failed", id })
```

It plays `relief` or `brighten` when a tool that started after a failure succeeds:

```ts
port.send({ type: "session.start" })
port.send({ type: "tool.failed", id: "a" })
port.send({ type: "tool.started", id: "b" })
port.send({ type: "tool.succeeded", id: "b" })
```

If nothing moves, read `--openpet-clip` on the element while the reaction should play, since it goes back to `none` at its end:

- **Empty:** the renderer never drew. No host runs the runtime, the renderer isn't in its `renderers`, or it threw: the runtime drops it in silence, and only `onRendererError` tells you.
- **`none` all along:** the engine stayed silent.
- **A name:** the page stops it. There are no `@keyframes` of that name, its fade or color doesn't say `replace`, the element is inline or has your own `animation`, or the system asks for reduced motion.

**Say it in words too.** While the agent waits for the user, show the word "waiting" and announce it, for example in an element with `role="status"`. Keep the word while any approval is open. An answer closes one, and so does the end of its turn, a new turn of the same agent or `session.start`, with no answer. `port.close` ends every open turn too, and sends your page no event. Your app's logic listens to the agent's events, never to `data-openpet-agent`, which only follows what the creature shows.

**Let the user pause or hide the creature.** Hide it with `display: none`, or hold it still with a class on the element the renderer writes on. As under reduced motion, only the raised waiting pose stays, so the user still sees that the agent waits. The `!important` stops the animations of the parts too, however your own rules select them:

```css
.paused {
  scale: none;
  translate: none;
}

.paused[data-openpet-agent="waiting"] {
  translate: 0 -14%;
}

.paused,
.paused *,
.paused::before,
.paused::after,
.paused *::before,
.paused *::after {
  animation: none !important;
}
```

Pause the rest yourself: an animation on a wrapper, and a part that follows a line with `calc()`.

## Rules for every path

These hold for every part, official or not. openpet's conformance tests aren't on npm yet, so test your part as [When you're done](#when-youre-done) says.

- **Intents, never channel values.** An agent writes `<feel curious clearly/>`, never "set mouth curve to 0.7". Nothing an agent or bridge sends writes a channel.
- **Determinism.** Behaviors and the engine read no clock, do no I/O, are synchronous and draw randomness only from the seed in the state. The same seed and inputs give the same timeline on every host.
- **Behavior order never matters.** A behavior never reads another behavior's proposal from the same tick.
- **Aliveness.** Breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. Tune the bounds; never switch them off.
- **Feel lives in the engine.** A renderer interpolates between two consecutive frames, by each channel's interpolation, and adds nothing: no smoothing, no extra easing. Easing and overshoot belong in the channel values.
- **Renderers are read-only and independent.** A renderer never changes engine state and never talks to another renderer. It handles its own latency and, when unsure, aims late: sound may lag the image, never lead it.
- **The runtime never drops an event.** A renderer may skip presenting one that was cancelled or arrives too late. It presents the others in order, and may skip frames.
- **Use openpet's words.** Affect, intent, channel, frame, event, presentation time, planning horizon, lifecycle port, capability, babble. Don't invent synonyms.

## You can't see the creature

Record it. Save this as `record.ts` beside `creature.ts`, and run `node record.ts > frames.jsonl` with Node 22.18 or later. It runs your creature with no display, on a clock of its own, and writes each frame and its events as one line of JSON:

```js
import { createRuntime } from "@openpet/core"
import { creature } from "./creature.ts"

const runtime = createRuntime({
  creature,
  seed: 1,
  renderers: [
    {
      contract: 1,
      render: ({ tick, channels }, events) =>
        console.log(JSON.stringify({ tick, channels, events })),
    },
  ],
})
for (let now = 0; now <= 10_000; now += 50) runtime.advance(now)
```

To typecheck it, turn on `allowImportingTsExtensions`. To record a reaction, call `runtime.send` with its lifecycle events between two calls of `advance`. Read one channel's values over time. A run shows what a still frame hides: a flat line where breathing stopped, blinks that bunch up. Judge motion from a run, never from one frame.

## When you're done

1. **Test your part on a recorded run.** For a creature or a behavior: breathing never holds still, blinking stays within bounds, and the same seed gives the same timeline. For a renderer: it draws every frame it gets without failing. Tests decide when the work is done, not your reading of the code. For a bridge, give `createLifecyclePort` a stand-in runtime whose `send` keeps each event and whose other methods do nothing, and check what every event sends in every state. Then cut the stream after each event, in three ways: it ends, throws an `AbortError` or throws another error. After the cut, the bridge sends one `turn.failed` for each open turn on that other error, or one `turn.cancelled` on the two others, and nothing else. It throws the stream's error again.
2. **Typecheck** the project.
3. **Report** each command you ran with its exit code, anything you couldn't check, and anything the types left unclear.
