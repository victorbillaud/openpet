# Code

How code is written in openpet. `pnpm lint`, `pnpm typecheck` and `pnpm check:deps` check what they can. Review covers the rest.

## Purity

Contract, core and behaviors run the same on every host and every thread. Same seed and inputs give the same timeline. Five rules make that possible. Each one names what enforces it.

| Rule                       | What it means                                                                                                                                          | Enforced by                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| **Synchronous**            | No `async`, `await`, `Promise` or dynamic `import()`. A step returns its result.                                                                       | ESLint `no-restricted-syntax`, `no-restricted-globals`                                                        |
| **No I/O**                 | No network, files, console, DOM or Node built-ins.                                                                                                     | ESLint `no-restricted-globals`, `no-restricted-imports`. The packages' tsconfigs leave out DOM and Node types |
| **No clock**               | No `Date`, `performance`, timers or animation frames. Engine time arrives as an argument from the runtime, which gets the clock from the host adapter. | ESLint `no-restricted-globals`, tsconfig                                                                      |
| **Seeded randomness only** | No `Math.random`. The seed lives in the state, and a step returns the advanced seed with the new state.                                                | ESLint `no-restricted-properties` bans `Math.random`. The determinism tests check the seed is used            |
| **Exactly rounded math**   | `+ - * /` and `Math.sqrt` only. Engines may round `Math.exp`, `Math.sin`, `**` and the like differently. Use polynomials for easing.                   | ESLint `no-restricted-properties`, `no-restricted-syntax`                                                     |

**No outside references.** A step reads only its arguments. ESLint bans module-level `let` and `var`. A shared object mutated across steps can't be caught by lint, so the determinism tests catch it.

**Behavior order never matters.** A behavior reads its state from the previous tick and writes proposals. It never reads another behavior's proposal from the same tick.

The rules live in [eslint.config.mjs](../eslint.config.mjs), with tests in [scripts/test/purity.test.ts](../scripts/test/purity.test.ts). A file that needs an exception gets an override in the config with the reason, after a maintainer agrees.

## TypeScript

- Named exports only.
- `import type` for anything used only as a type.
- Import another package by its name (`@openpet/contract`), never by a relative path into it.
- Validate at boundaries (a manifest from disk, a tag in the agent's text, an event from a bridge) and trust the types inside.
- Prefer data over branches: a table of blend modes over a chain of `if`s.

## Prompts and text templates

Write prompts and text templates in Nunjucks `.njk` files. Keep the wording and examples together. Pass values to the template as data.

After editing the [contract prompt](../packages/agent-kit/templates/contract.njk), run `pnpm generate:prompt` and commit the generated TypeScript with the template. This keeps Nunjucks out of the shipped agent kit. The kit's [Unicode data](../scripts/generate-unicode.mjs) is generated too, with `pnpm generate:unicode`, from the files of one pinned version. Tests can render templates directly, as the [mind report](../tests/mind/report.njk) does.

## Comments

Write a comment only when a reader would get the code wrong without it: a perception threshold, a platform quirk, a trade-off. Never say what the code does. Two or three lines at most.

## Tests

A change ships with the test that proves it, and a fix with the test that fails without it. Test what a renderer or a person would notice, such as the timeline, the frame or the event, not how the code gets there. See [tests/README.md](../tests/README.md).
