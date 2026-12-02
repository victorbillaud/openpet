# Examples

Starter creatures live in [examples/](../examples/). Builder agents copy them, so each one must be the way we'd want a creature written. They're starting points, not a catalog.

## Rules

- **One folder per creature.** Its manifest, and its assets once body and voice exist.
- **Data only.** A manifest lists behaviors and their parameters, intents and body channels. It imports only the schema from `@openpet/core`. `pnpm check:deps` enforces this.
- **It passes the conformance tests.** Aliveness and determinism, the same as any creature a user writes.
- **No comments.** Names and values carry the meaning.
