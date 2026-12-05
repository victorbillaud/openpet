# Web demo

The creature from the terminal demo on a web page: it breathes, blinks, sighs and yawns on a canvas. It wires the same behaviors into the runtime, the web host and the canvas renderer.

**Temporary,** like the terminal demo. Both use [`../creature.ts`](../creature.ts), so the same seed gives the same timeline in both.

```bash
pnpm demo:web                # serves the page and prints its address. Takes --port
```

Open the address. The page picks a random seed and shows it. Add `?seed=7` to the address to replay a seed. Add `?replay=<fixture>`, such as `?replay=error-streak`, to play a [replay fixture](../../tests/replay/sessions/) on the creature in real time, at seed 7 unless `?seed` says otherwise. The page then shows the fixture's text as it streams and each event's name as it arrives. Each input lands on the first display frame after its time, not on the replay's 50 ms steps, so the page can differ from the fixture's snapshot by a tick here and there. It ignores the fixture's hidden ranges: hide the tab yourself. `serve.ts` bundles `main.ts` with esbuild, already a dev dependency, and serves it from memory.
