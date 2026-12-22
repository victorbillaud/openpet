# openpet

openpet gives an AI agent a living presence: a creature with emotions, motion and a non-verbal voice. Coding agents build creatures by composing behaviors. The product's agent, the mind, then drives its creature with intents such as "feel curious, clearly". A deterministic engine decides what the creature does, and renderers show it.

## How it fits together

- **Frame contract** (`@openpet/contract`). Frames, events, channel metadata, body profiles, capabilities and the version. The SDK owns it. Renderers depend on it, optionally on the playhead, and on nothing else of openpet.
- **Core** (`@openpet/core`). The engine runs one fixed tick: lifecycle events and intents move the affect, the breath, blink and gaze keep their timing, behaviors propose channel values, the mixer decides. The runtime owns engine time and dispatches to renderers.
- **Behaviors** (`@openpet/behaviors`). Each draws one aspect of aliveness, such as a smile, a yawn or the breath the engine times.
- **Creature manifests** (`examples/`). Data: behaviors and parameters, clips, intents, body channels. A clip is an authored motion: keys on body profile channels. The engine selects reactions and plays them, and a reaction is a clip.
- **Agent kit and bridges** (`@openpet/agent-kit`, `@openpet/bridge-*`). The lifecycle port, intent parsing, the contract prompt and snapshots. A bridge turns one agent stack into lifecycle events.
- **Host adapters** (`@openpet/host-*`). A clock, a tick scheduler and inputs.
- **Playhead** (`@openpet/playhead`). A renderer's timing. It plays the channels it is given on the renderer's own clock and knows no body profile.
- **Renderers** (`@openpet/renderer-*`). One medium each, on its own clock.
- **Testing kit** (`@openpet/testing`). The recorder and the conformance tests.

## Principles

- **The SDK owns the feel, anyone composes.** The SDK owns the engine, the contract, the mixer, the official behaviors, the standard body profiles and the conformance tests. Anyone writes creature manifests, clips, renderers, hosts and bridges. Community behaviors are welcome: labeled "community", held to the same tests, and made official after a review of their preview clips on the standard scenarios.
- **Determinism first.** The same inputs and seed produce the same timeline on every host.
- **Declare once, generate everything.** Parameters, intents and channel metadata are declared once. Schemas, docs, prompts, parsers and tools are generated from them.
- **Feel lives in the engine.** Easing, overshoot and micro-motion are part of the channel values, so no renderer can smooth them away.
- **Spend effort only where people perceive it.**
- **Silence is the default.** Most moments get no reaction. Selection picks one reaction or none, and the creature spends its expression mostly while the user is present.
- **Honesty.** The creature shows the state of the work, never the model's feelings. It has no needs of its own. Renderers may read the affect to shape how the creature looks and sounds (posture, color, motion, voice), but never display it as a number, a bar, a gauge or an emotion label. A renderer may name the agent's state in words or icons, but never shows `agent.*` as a number, a bar or a gauge. The creature shows causes, not meters. Success and failure come from observed events, never from the agent's words. Being left alone is normal.
- **Lock late.** A part becomes stable only if changing it later would break someone else's part, and only after two different implementations use it. Every export carries a stability label: experimental, beta or stable.

## Read first

1. [contributing/README.md](contributing/README.md): the repo map, how we work and the checks to run.
2. [contributing/architecture.md](contributing/architecture.md): ownership, layers, the engine step, intents, invariants, dependency rules, and what is not settled yet.
3. [tests/README.md](tests/README.md): every kind of test and its command.

## Rules

- **Code is the source of truth.** The contract lives in the types of `@openpet/contract` and in the conformance tests of `@openpet/testing`. There are no decision records, ADRs or spec folders. Markdown explains how to work and never restates what code defines.
- **Don't decide what isn't decided.** A number, name, API shape or library that [architecture.md](contributing/architecture.md#not-settled-yet) lists as not settled needs a maintainer's sign-off. Settle it in code and remove it from the list in the same change.
- **Dependency rules.** `pnpm check:deps` checks every import against [scripts/layers.mjs](scripts/layers.mjs). Renderers import only `@openpet/contract` and `@openpet/playhead`, never another renderer.
- **Purity.** Contract, core and behaviors are synchronous, do no I/O, read no clock and draw randomness only from the seed in the state. See [contributing/code.md](contributing/code.md). `pnpm lint` enforces what a rule can see.
- **Intents, never channel values.** Agents say "feel joy, clearly", never "set mouth curve to 0.7".
- **Zero runtime dependencies** in shipped packages.
- **Discuss first** before changing a public API's name or shape, a dependency rule, an invariant or a principle, or adding a dependency.
- **Commits** are conventional, with a lowercase subject. Each commit is green.
- **Comments are rare.** Write one only when a reader would get the code wrong without it.
- **Finish with unslop.** Write code with [write-code](.agents/skills/write-code/SKILL.md), and run [unslop](.agents/skills/unslop/SKILL.md) on your diff before you commit.

## Skills

`.agents/skills/` holds the skills for working on openpet. They are marked `internal`, so `npx skills add` doesn't offer them. `.claude/skills` links to the same folder.

- `write-code`: write or change code anywhere in the repo.
- `write-docs`: write or review Markdown, including package READMEs and the builder skill.
- `unslop`: clean a diff before you commit.
- `expert-review`: ask the experts a change reaches to review it before merging.

`packages/core/skills/openpet` ships inside `@openpet/core` to builders: coding agents writing creatures, behaviors, renderers and bridges. `skills.sh.json` points `npx skills add` at it.

## Experts

One expert per hard area, in `.agents/experts/<name>/`: who it is in `expert.md` and what it knows in `knowledge.md`. Claude Code loads each one as a subagent from `.claude/agents/<name>-expert.md`. Ask an expert a question or for a review.

- `engine-determinism`: the fixed tick, seeded randomness, time, events and their cancellation, replay.
- `motion-and-feel`: what makes a creature read as alive, easing, blend modes, renderer fidelity.
- `agent-integration`: the lifecycle port, bridges, intents in streamed text, the contract prompt.
