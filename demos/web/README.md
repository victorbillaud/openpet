# Web demo

The creature from the terminal demo on a web page: it breathes, blinks, sighs and yawns, and can play a [replay fixture](../../tests/replay/sessions/) in real time so you can see what it reacts to. It wires the same behaviors into the runtime, the web host and two renderers.

**Temporary,** like the terminal demo. Both use [`../creature.ts`](../creature.ts), so the same seed gives the same timeline in both.

```bash
pnpm demo:web                # serves the page and prints its address. Takes --port
```

Open the address. The toolbar picks the scenario, live or a fixture, and the seed, and restarts the run or copies its link. Every change starts a new run without reloading the page, and the address keeps the scenario and the seed: `?seed=7&replay=error-streak` opens that fixture at seed 7. A fixture plays at seed 7 unless `?seed` says otherwise, and live picks a random seed.

![The page halfway through error-streak: the creature, the stream and the timeline](screenshots/error-streak.png)

While a fixture plays, the page shows:

- **Stream.** The fixture's text as it streams, each event's name as it arrives, and each tag the parser dropped with its reason.
- **Timeline.** Every event and `feel` intent of the fixture, one row per type, the rows the `pnpm replay` plot uses. The playhead moves with the run, and a mark darkens once its input is sent. Hover or focus a mark to see what it is and when.

Each input lands on the first display frame after its time, not on the replay's 50 ms steps, so the page can differ from the fixture's snapshot by a tick here and there. The page ignores the fixture's hidden ranges: hide the tab yourself.

The page is React with UI SDK parts (`@ui-sdk/react`) and vgpu (`vgpu`, `@vgpu/wgsl`), root dev dependencies that no package ships. `serve.ts` bundles `main.tsx` with esbuild and serves it from memory. The logic the components use lives in plain modules with tests in [`tests/demo/`](../../tests/demo/).

## Renderers

Both renderers follow the same run, each on its own canvas, and the page shows one of them:

- **Shader.** Mochi, drawn by a WebGPU fragment shader ([`mochi/`](mochi/)) through vgpu. It plays the frames with a copy of the canvas renderer's playhead, and the affect shapes its light and blush. Shown by default.
- **Canvas.** The reference canvas renderer, `@openpet/renderer-canvas`.

The toolbar's Renderer toggle switches between them without restarting the run. `?renderer=canvas` asks for the canvas.

The page shows the canvas instead of the shader, with one line in the footer saying why, when the page isn't on HTTPS or localhost, the browser has no WebGPU, WebGPU finds no adapter, the shader doesn't compile, or the shader renderer fails during a run. The Shader option stays disabled until the page reloads.

Browsers offer WebGPU only on HTTPS or localhost. To watch a demo served on another machine, forward its port over SSH and open it as `localhost`.

The shader renderer's logic has tests in Node on vgpu's mock gpu, so they draw no pixels. Check the shader itself in a browser with WebGPU.

## Measure frame time

The target is 60 frames a second on a 2020 laptop at a device pixel ratio of 2. Open `?seed=7&replay=error-streak` with the Shader shown and the window at the size you watch it at, then paste this in the browser's console. It times ten seconds of display frames:

```js
;(() => {
  const gaps = []
  const end = performance.now() + 10_000
  let last
  const tick = (now) => {
    if (last !== undefined) gaps.push(now - last)
    last = now
    if (now < end) return requestAnimationFrame(tick)
    gaps.sort((a, b) => a - b)
    console.log({
      frames: gaps.length,
      medianMs: gaps[gaps.length >> 1],
      p95Ms: gaps[Math.floor(gaps.length * 0.95)],
      maxMs: gaps.at(-1),
      over20Ms: gaps.filter((gap) => gap > 20).length,
      canvas: [...document.querySelectorAll("canvas")]
        .filter((canvas) => !canvas.hidden)
        .map((canvas) => `${canvas.width}x${canvas.height}`),
      devicePixelRatio,
    })
  }
  requestAnimationFrame(tick)
})()
```

Record the logged object with the machine, its GPU, and the browser and its version. On a 60 Hz display the target is met when `medianMs` is about 16.7 and `over20Ms` stays near 0. Run it once more with Canvas shown: if both runs miss, the page is the cost, not the shader.

A display caps the frame rate, so these numbers can't show how much time is left in a frame. For that, record a few seconds in the Performance panel of Chrome's DevTools and read the GPU track: each block is the GPU's work for one frame.
