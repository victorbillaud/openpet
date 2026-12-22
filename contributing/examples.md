# Examples

Starter creatures live in [examples/](../examples/). Builder agents copy them, so each one must be the way we'd want a creature written. They're starting points, not a catalog.

## Rules

- **One folder per creature.** Its manifest, `creature.ts`, and its look beside it, such as a stylesheet. Builders copy the folder. No package imports it.
- **A creature is data.** A manifest lists behaviors and their parameters, clips, intents and body channels, never how the creature looks. It imports only the schema from `@openpet/core`. `pnpm check:deps` enforces this.
- **It passes the conformance tests.** Aliveness and determinism, the same as any creature a user writes. The starter's stylesheet passes `pnpm check:css`. The command reads that one only, so a new stylesheet comes with its own checks there.
- **No comments.** Names and values carry the meaning.
