# Web demo

The creature from the terminal demo on a web page: it breathes, blinks, looks around, sighs and yawns as a toon fox or as the canvas renderer's face, and can play a [replay fixture](../../tests/replay/sessions/) in real time so you can see what it reacts to. It wires the same behaviors into the runtime, the web host and the canvas renderer's playhead, one per view.

**Temporary,** like the terminal demo. Both use [`../creature.ts`](../creature.ts), so the same seed gives the same timeline in both.

```bash
pnpm demo:web                # serves the pages and prints the address. Takes --port
```

Open `/` for the creature, `/listen.html` for the [reference voice](#the-listening-page), `/voices.html` for the [voice sketchbook](#the-voice-sketchbook), or `/sync.html` for the [sync page](#the-sync-page).

Open the address. The toolbar picks the scenario, live or a fixture, and the seed, restarts the run, stops the agent or copies the run's link. **Stop** is the user's interrupt, `runtime.interrupt()`: the open text stops showing and the creature's voice stops with it. Every change starts a new run without reloading the page, and the address keeps the scenario and the seed: `?seed=7&replay=error-streak` opens that fixture at seed 7. A fixture plays at seed 7 unless `?seed` says otherwise, and live picks a random seed.

![The page halfway through error-streak: the creature, the stream and the timeline](screenshots/error-streak.png)

While a fixture plays, the page shows:

- **Stream.** The fixture's text as it streams, each event's name as it arrives, and each tag the parser dropped with its reason.
- **Timeline.** Every event, `feel` and `look` intent of the fixture, one row per type, the rows the `pnpm replay` plot uses. The playhead moves with the run, and a mark darkens once its input is sent. Hover or focus a mark to see what it is and when.

One reveal per text owns how many code units show ([`play.ts`](play.ts)). The stream's text and the `showText`, `express` and `endText` calls all read that count, so the engine is told what the page shows. Each input lands on the first display frame after its time, not on the replay's 50 ms steps, so the page can differ from the fixture's snapshot by a tick here and there. The page ignores the fixture's hidden ranges: hide the tab yourself. A fixture's interrupts play as Stop does, and the `interrupt` fixture has one.

The page is React with UI SDK parts (`@ui-sdk/react`), root dev dependencies that no package ships. `serve.ts` bundles `main.tsx` with esbuild and serves it from memory. The logic the components use lives in plain modules with tests in [`tests/demo/`](../../tests/demo/).

## Sound

The creature babbles while a fixture's text streams, and the audio renderer plays each syllable next to the views. Sound is off on every page load. The **Sound** toggle in the header turns it on and off, and the page never remembers it. The first click that turns it on creates the AudioContext, so no browser plays sound before you ask for it. Turning it off fades what sounds, then suspends the context. A restart keeps sound as it is, since the toggle belongs to the page, not to the run ([`sound.ts`](sound.ts)). If the audio renderer fails, the runtime detaches it and the footer says why.

## The listening page

`/listen.html` is for tuning the voice by ear. It plays one of four scenarios on a loop at seed 7 on the canvas face: calm, working, a failure streak and a recovery. They live in [`listen/scenarios.ts`](listen/scenarios.ts), are demo-only, and are not the standard scenarios. Each has text, so the creature babbles. The Sound toggle works as on the main page.

- **Voice.** A slider for each option of the audio renderer's voice, each starting at its default. A change makes a new audio renderer in that voice on the same output, from the next syllable on ([`listen/tuning.ts`](listen/tuning.ts)).
- **Affect, for the sound alone.** Moving the pleasantness or the energy slider pins that channel in the frames the audio renderer gets. The canvas keeps drawing the creature's own affect. **Follow the creature** unpins both.

The slider ranges are a starting point by ear.

## The voice sketchbook

Open `/voices.html`, pick a scenario and press **Play loop**. Pick a voice to hear the opening again. The sketches live only in [this demo](voices/synth.ts).

Tune each voice separately. The feeling sliders override the sound across voices. **Follow creature** clears both overrides. Use **Copy settings** to share a voice and the scenario you heard it in.

## The sync page

`/sync.html` is for filming. Once a second its canvas flashes white and the speaker clicks, at the same presentation time. It runs no runtime and no creature: it makes each tick's frame and click itself on the host clock and hands them to a real canvas playhead and a real audio renderer, so both go through the real presentation logic ([`sync/beat.ts`](sync/beat.ts)). After you turn sound on, it shows the output's reported latencies and whether it gives timestamp pairs, and says how to film it. The filmed offset becomes the canvas renderer's latency.

**Measure** suspends a quiet tone for 1 s and resumes it, 5 times, and reports how many timestamp pairs after each resume still carry the time from before the suspend ([`sync/stale-pairs.ts`](sync/stale-pairs.ts)).

## The two views

The switch in the header picks how the page shows the creature: **Fox**, a toon fox close-up drawn on the GPU with `vgpu`, or **Canvas**, the canvas renderer's face. Both views play the same frames for the whole run and only the shown one draws ([`views.ts`](views.ts)). So switching restarts nothing, and the view you switch to is where the run is, with nothing to catch up.

The page opens on the fox when the browser has WebGPU. Without it, or when the fox fails to start or to draw, the page shows the canvas, disables the switch and says why in one line.

The fox adds no motion of its own. It draws each channel's value at the playhead as it is, the set is still, and its brows never move.

## The fox

[`fox/`](fox/) holds the fox:

- `fox.wgsl` raymarches the fox in one fragment shader, over the garden that `garden.wgsl` draws once per size.
- `pose.ts` is the fox shader's `Pose` uniform as a TypeScript type, the rest pose, and `foxPose`, which maps face channel values to a pose.
- `scene.ts` sets both shaders up and draws a pose into a vgpu target. It imports nothing from Node.
- `start.ts` starts the fox on a canvas of the page, or says why it can't.
- `board.ts` renders the pose board to a PNG in Node: six expressions in two rows of three, then a row of four gazes, each from channel values through `foxPose`.

Every number in the shaders and in `pose.ts` is provisional, and a comment beside it says where it came from.

```bash
pnpm fox:board               # writes plots/fox-board.png. Takes --out and --size, one expression's size
pnpm fox:board --check       # fails unless the board renders the same twice, the brows never move and the lids close evenly
pnpm exec vgpu check demos/web/fox/fox.wgsl --require-validation   # validates a shader
```

`pnpm fox:board` prints the GPU adapter and the mean time per frame at 512x512. `vgpu` and `@vgpu/wgsl` are root dev dependencies that no package ships.
