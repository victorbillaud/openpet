# Terminal demo

A creature that breathes, blinks, looks around, sighs and yawns in the terminal. It wires breathing, blink, gaze, sigh and yawn, among others, from `@openpet/behaviors` into the runtime, the terminal host and the text-face renderer.

**Temporary.** [`../creature.ts`](../creature.ts), shared with the [web demo](../web/README.md), composes behaviors in code until the creature manifest exists. Then the creature becomes a manifest in `examples/` and this folder goes away.

```bash
pnpm demo                    # live until Ctrl+C, on a random seed it prints. Takes --seed and --seconds
pnpm record --seed 7 --seconds 60 --out timeline.jsonl
```

`pnpm record` runs the creature headless on virtual time, so the same seed always writes the same bytes. The file holds a header line, then one frame per line with its tick, its engine time in ms and its channels.
