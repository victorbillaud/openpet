# Contributing

Everything you need to work on openpet, for people and agents alike. Start with the root [AGENTS.md](../AGENTS.md), then read what your task needs:

| File                                     | What's in it                                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| [architecture.md](architecture.md)       | Ownership, layers, the engine step, intents, invariants, the glossary, and what isn't settled |
| [api-guide.md](api-guide.md)             | Rules every public API follows                                                                |
| [code.md](code.md)                       | How code is written, including the purity rules for the engine and behaviors                  |
| [pitfalls.md](pitfalls.md)               | Traps that make a creature look dead or break determinism                                     |
| [docs-writing.md](docs-writing.md)       | How Markdown in this repo is written                                                          |
| [examples.md](examples.md)               | How starter creatures are written                                                             |
| [releasing.md](releasing.md)             | Changesets, versions and publishing                                                           |
| [../tests/README.md](../tests/README.md) | Every kind of test and its command                                                            |

## The repo

- `packages/contract`: the frame contract, which every renderer imports.
- `packages/core`: the engine, affect, mixer, runtime and manifest schema. `skills/openpet` is the builder skill it ships.
- `packages/behaviors`: the official behaviors.
- `packages/agent-kit` and `packages/bridge-*`: how an agent drives a creature.
- `packages/playhead`: a renderer's timing, for any channels. The only other package a renderer may import.
- `packages/host-*`: host adapters. `packages/renderer-*`: renderers.
- `packages/testing`: the recorder and the conformance tests.
- `examples`: starter creatures, each with its look beside it.
- `tests`: the conformance tests run against the reference parts, and the replay fixtures in `tests/replay`.
- `demos`: temporary scripts that run or replay the demo creature until the manifest exists.
- [`design/tuft`](../design/tuft/README.md): the character studies, artwork and animations for the landing page and docs.
- `scripts`: the build, the check of the packed packages, the dependency check, its layer table, the size check, the check of the starter's and the builder skill's CSS in Chrome, the mutation checks, the session reducer and their tests.
- `.agents`: internal skills and experts. `.claude` loads them in Claude Code.

## Where things stand

Steps 1 to 3 are under way. The contract with its version, the face profile, the shared affect and the shared lines a body with no face can draw, the engine step and its mixer, the affect and appraisal, memory and moments, selection, lifecycle events, the runtime, the `feel`, `look` and `do` intents and their inline tag parser and reveal in the agent kit, emoji as a second spelling of `feel`, the lifecycle port, the AG-UI bridge, bridge conformance, attention, clips and the player that plays them, events beside each frame, one for each clip that plays, the shown text a host reports, babble, breathing, blink, gaze, sigh, yawn, smile, lipsync, the demo creature's wince, relief and brighten clips, a starter creature with the same three and a stylesheet that draws it, the recorder, a terminal host, a text-face renderer, a web host, a playhead that plays any channels on a renderer's own clock, a canvas renderer and a CSS renderer that draw through it, the second on any HTML or SVG element, and an audio renderer that voices each syllable as one synthesized note on an AudioContext exist, all experimental. `pnpm demo` shows the creature in a terminal, `pnpm demo:web` shows it on a web page, as a toon fox or as the canvas renderer's face, and plays a replay fixture on it, with the fixture's stream and its inputs on a timeline, `pnpm record` writes its timeline, and `pnpm replay` plots its affect, its clips and the shared lines over replayed agent sessions, with `feel`, `look` and `do` tags in their text. Smile and breathing read the affect, so the face shows it, gaze follows attention, so the eyes show the state of the work, and lipsync moves the creature's mouth as the replayed text appears. The [web demo](../demos/web/README.md#audio-experiments) keeps sound experiments separate from the silent creature.

The build order, each step demoable:

1. Engine, affect, mixer, contract, three behaviors, recorder and a text-face renderer, in a terminal script.
2. Reference visual renderer and web host: alive on a page.
3. Agent kit and bridge wired to a real streaming agent.
4. Skill, docs and conformance tests. Then a coding agent tries to build creatures from them alone.
5. Public demo. Then people judge whether it looks alive, and whether the model uses intents well.

## How we work

- **Small steps, each green.** A change ships with the tests that prove it, and a fix with the test that fails without it.
- **Code is the source of truth.** Types and conformance tests define the contract. Markdown explains how to work.
- **Settle in code.** When a change settles an item under [Not settled yet](architecture.md#not-settled-yet), it removes the item in the same change. Ask a maintainer first.
- **Ask before changing what users see.** A public API's name or shape, a dependency rule, an invariant, a new dependency or a principle needs a maintainer's sign-off. Internal layout, tests and tooling don't.
- **Experts.** Before merging a change to contract, core, behaviors, the agent kit, a bridge, a host adapter, the playhead or a renderer, run the [expert-review](../.agents/skills/expert-review/SKILL.md) skill.

## Before a pull request

pnpm runs every script on the Node version pinned in `package.json` (`devEngines.runtime`) and downloads it on first install, whatever Node your system has. Run these from the root and check each exit code:

```bash
pnpm lint          # ESLint, including the purity rules
pnpm format        # Prettier check; pnpm format:write fixes it
pnpm typecheck     # Every package, scripts and tests
pnpm test          # Every Vitest project
pnpm check:deps    # The dependency rules
pnpm size          # Size budgets
pnpm check:css     # The starter's and the builder skill's CSS, in the Google Chrome you have
pnpm check:pack    # The public packages, packed and installed in an empty app
```

Add a changeset with `pnpm changeset` when the change reaches users of a package. CI runs the same commands on every pull request. `main` takes changes only through a pull request whose `CI passed` check is green.
