# Web demo

The creature from the terminal demo on a web page: it breathes, blinks, looks around, sighs and yawns on a canvas, and can play a [replay fixture](../../tests/replay/sessions/) in real time so you can see what it reacts to. It wires the same behaviors into the runtime, the web host and the canvas renderer.

**Temporary,** like the terminal demo. Both use [`../creature.ts`](../creature.ts), so the same seed gives the same timeline in both.

```bash
pnpm demo:web                # serves the page and prints its address. Takes --port
```

Open the address. The toolbar picks the scenario, live or a fixture, and the seed, and restarts the run or copies its link. Every change starts a new run without reloading the page, and the address keeps the scenario and the seed: `?seed=7&replay=error-streak` opens that fixture at seed 7. A fixture plays at seed 7 unless `?seed` says otherwise, and live picks a random seed.

![The page halfway through error-streak: the creature, the stream and the timeline](screenshots/error-streak.png)

While a fixture plays, the page shows:

- **Stream.** The fixture's text as it streams, each event's name as it arrives, and each tag the parser dropped with its reason.
- **Timeline.** Every event, `feel` and `look` intent of the fixture, one row per type, the rows the `pnpm replay` plot uses. The playhead moves with the run, and a mark darkens once its input is sent. Hover or focus a mark to see what it is and when.

Each input lands on the first display frame after its time, not on the replay's 50 ms steps, so the page can differ from the fixture's snapshot by a tick here and there. The page ignores the fixture's hidden ranges: hide the tab yourself.

The page is React with UI SDK parts (`@ui-sdk/react`), root dev dependencies that no package ships. `serve.ts` bundles `main.tsx` with esbuild and serves it from memory. The logic the components use lives in plain modules with tests in [`tests/demo/`](../../tests/demo/).

## The fox

[`fox/`](fox/) holds a toon fox close-up, drawn on the GPU with `vgpu`. The page doesn't show it yet, and only its rest pose is drawn.

- `fox.wgsl` raymarches the fox in one fragment shader, over the garden that `garden.wgsl` draws once.
- `pose.ts` is the fox shader's `Pose` uniform as a TypeScript type, with the rest pose.
- `scene.ts` sets both shaders up and draws a pose into a vgpu target. It imports nothing from Node.
- `board.ts` renders the rest pose to a PNG in Node.

```bash
pnpm fox:board               # writes plots/fox-board.png. Takes --out and --size
```

It prints the GPU adapter and the mean time per frame. `vgpu` and `@vgpu/wgsl` are root dev dependencies that no package ships.
