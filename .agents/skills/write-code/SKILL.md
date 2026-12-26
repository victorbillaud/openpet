---
name: write-code
description: Writes and changes openpet code (contract, core, behaviors, agent kit, bridges, host adapters, playhead, renderers, testing kit, examples and scripts) so it keeps the layer rules, purity and determinism, then checks it. Use whenever you write or change code in this repo, before you call the change done.
metadata:
  internal: true
---

# Write openpet code

The bar: the creature behaves the same on every host, every part stays swappable, and the next reader understands each file top to bottom without stopping.

## 1. Place the change

- Name the package and its layer. Read that layer's row in [architecture.md](../../../contributing/architecture.md#layers): what it owns and what it never does.
- If the change needs two layers, it is two changes. Do the lower layer first.
- If the change needs a number, name, API shape or library listed under [Not settled yet](../../../contributing/architecture.md#not-settled-yet), stop and ask. Don't pick one in passing.

## 2. Load what the area needs

- Read [code.md](../../../contributing/code.md), [api-guide.md](../../../contributing/api-guide.md) and [pitfalls.md](../../../contributing/pitfalls.md).
- Read the `knowledge.md` of each expert whose area you touch: `.agents/experts/engine-determinism/` for contract, core, the testing kit and host adapters; `motion-and-feel/` for behaviors, channels, the playhead, renderers and creatures; `agent-integration/` for the agent kit, bridges and the builder skill.
- Find the twin: the file in the same layer that already does the same kind of job. Match its shape.

## 3. Name the data first

Before logic, write the types: the state, the inputs, and what goes out (channels, events). In contract, core and behaviors, a step is a function from state and inputs to the next state and its output. If the types make an illegal state possible, fix the types.

## 4. Test first

Write the test that fails without the change:

- Logic in one package: a unit test in `packages/<name>/test/`.
- Anything that changes the timeline: a determinism test and its snapshot.
- A behavior: an aliveness test as well.
- A renderer: a fidelity test.

See [tests/README.md](../../../tests/README.md) for where each lives.

## 5. Write the code

- Purity in contract, core and behaviors: synchronous, no I/O, no clock, randomness only from the seed in the state, no module state.
- Agents send intents, never channel values.
- Import other packages by name. Shipped packages have zero runtime dependencies.
- Comments only for what a reader would otherwise get wrong.

## 6. Check

Run these and read each exit code:

```bash
pnpm lint && pnpm format && pnpm typecheck && pnpm test && pnpm check:deps && pnpm size && pnpm check:css && pnpm check:pack
```

Fix every failure at its cause. Never loosen a lint rule, a dependency rule or a budget to get green. That is a design change and needs a maintainer.

## 7. Finish

- Reread the whole diff as someone who has never seen it.
- Run [unslop](../unslop/SKILL.md) on it.
- Add a changeset if users of a package will notice.
- For changes in contract, core, behaviors, the agent kit, a bridge, a host adapter, the playhead or a renderer, run [expert-review](../expert-review/SKILL.md).
- Report each command you ran with its exit code, and anything you couldn't check.
