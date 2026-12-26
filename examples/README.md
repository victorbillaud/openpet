# Examples

Starter creatures live here, one folder per creature. Each holds a creature manifest: data that lists its behaviors and their parameters, its clips, the intents it accepts and the body channels it drives. Its look sits beside it. They are examples to copy, not a catalog.

**Layer:** Creature manifests. A manifest imports only the schema from `@openpet/core`. See [contributing/examples.md](../contributing/examples.md).

- [starter/](starter/): a creature for any art. `creature.ts` reacts to the agent's work with three clips, and has no behaviors, since the engine's own breath, blink and gaze keep it alive. `starter.css` draws it on one element of a page, through [`@openpet/renderer-css`](../packages/renderer-css/README.md).
