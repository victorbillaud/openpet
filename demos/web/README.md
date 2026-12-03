# Web demo

The creature from the terminal demo on a web page: it breathes, blinks, sighs and yawns on a canvas. It wires the same behaviors into the runtime, the web host and the canvas renderer.

**Temporary,** like the terminal demo. Both use [`../creature.ts`](../creature.ts), so the same seed gives the same timeline in both.

```bash
pnpm demo:web                # serves the page and prints its address. Takes --port
```

Open the address. The page picks a random seed and shows it. Add `?seed=7` to the address to replay a seed. `serve.ts` bundles `main.ts` with esbuild, already a dev dependency, and serves it from memory.
