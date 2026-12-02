# API guide

The rules every public API in openpet follows. No API exists yet. When one does, its types are its reference, and this file keeps only the rules that shaped it.

## Agents express, the engine moves

- **Intents, never channel values.** Anything an agent calls takes intents ("feel joy at 0.7"), never channel values ("set mouth curve to 0.7"). No API lets an agent or a bridge write a channel.
- **Aliveness never waits for the agent.** No API makes the creature's motion depend on a call from the agent. Questions back to the agent go through a tool call or a snapshot, and feelings never wait for the answer.
- **Lifecycle events are the floor.** A plain text stream must be enough to bring a creature to life. Anything richer is optional.

## A creature is data

- **Manifests are data, not code.** A manifest lists behaviors and their parameters, intents and body channels. It validates against the schema in core, so end users and agents can edit, share, compare and reload it live.
- **Bounds can be tuned, not switched off.** A parameter that guards aliveness, such as how often the creature blinks, has a minimum and maximum. No value turns the rule off.

## Declare once, generate everything

- Behavior parameters declare their shape once. Schemas, docs and tuning controls are generated from that declaration.
- Intents declare once. The mind's prompt and the parser are generated from them.
- Channel metadata (range, interpolation, blend mode) declares once. Inspectors are generated from it.
- The input log gives replay and tests.

When you're about to write by hand something a declaration could generate, change the declaration instead.

## Frames and events

- **State goes in frames, moments go in events.** A value a renderer can skip or interpolate is a channel. Something that must happen once, in order, is an event.
- **Synced events carry a presentation time and an id**, so they can be cancelled until presented.
- **Renderers declare capabilities.** A renderer shows the channels it supports and ignores the rest. The engine computes every channel regardless.

## Names

- Use the [glossary](architecture.md#glossary) terms exactly: affect, intent, channel, frame, event, presentation time, planning horizon, lifecycle port, capability, babble. Don't invent synonyms like "emotion state", "command" or "tick data".
- Shared channels live under `affect.*`. A creature's own channels live under `body.*`.

## Small and dependency-free

- Every shipped package has zero runtime dependencies.
- A model should write correct code against an API in few tokens. Prefer one way to do a thing over options.
- Changing the contract's structure changes its version. Discuss it first.
