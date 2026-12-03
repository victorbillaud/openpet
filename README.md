# openpet

openpet gives an AI agent a living presence: a small creature with emotions, motion and a non-verbal voice.

A creature feels alive through small details. It blinks at irregular times, its emotions rise and fade, it keeps breathing, and it never freezes while the agent thinks. These details are easy to get subtly wrong, and every new app or device means starting again. openpet gets them right once, so you and your coding agent don't have to.

## How it works

- **You build a creature from behaviors.** A behavior owns one aspect of being alive: blinking, breathing, gaze, startle, babble. A creature is a manifest: data that lists its behaviors and their parameters, the intents it accepts and the body channels it drives. Your coding agent can write one for you.
- **Your agent drives it with intents.** The agent in your product writes intents into its answer, such as "feel curious, clearly", and the creature acts on each one when the displayed text reaches it. In between, the behaviors keep the creature moving on their own. The creature also reacts to what the agent is doing, such as thinking, writing or calling a tool, with no prompt and no tokens.
- **It runs anywhere.** A deterministic engine decides what the creature does. Renderers show it as pixels, sound or vibration. A versioned frame contract sits between them, so one creature runs on the web, in a terminal or on a phone, and the same inputs and seed always give the same result.

openpet is not speech synthesis: its voice is non-verbal sound. It is not a game engine, not an agent framework (it never calls a model) and not a catalog of finished creatures.

## Status

A first experimental slice runs in a terminal and on a web page: a creature that breathes, blinks, sighs and yawns, the same way from the same seed every time. Try it with `pnpm demo` or `pnpm demo:web`. The first version builds one thin slice through every layer: a web host, a reference visual renderer and sound renderer, one agent bridge (AG-UI) and one creature.

## Packages

| Package                       | What it is                                                    |
| ----------------------------- | ------------------------------------------------------------- |
| `@openpet/contract`           | The frame contract between the engine and renderers           |
| `@openpet/core`               | The engine, affect, mixer and runtime, and the builder skill  |
| `@openpet/behaviors`          | Official behaviors                                            |
| `@openpet/agent-kit`          | Connects an agent: lifecycle port, intents, prompt, snapshots |
| `@openpet/bridge-ag-ui`       | Turns an AG-UI event stream into lifecycle events             |
| `@openpet/host-web`           | Clock, tick scheduler and inputs for web apps                 |
| `@openpet/host-terminal`      | Clock, tick scheduler and output for terminal apps            |
| `@openpet/renderer-canvas`    | Reference visual renderer: draws a creature on a canvas       |
| `@openpet/renderer-web-audio` | Reference sound renderer                                      |
| `@openpet/renderer-text-face` | Draws a creature as a text face in a terminal (unpublished)   |
| `@openpet/testing`            | The recorder and the conformance tests every part has to pass |

## Contributing

Anyone, human or agent, can write a behavior, renderer, bridge or creature. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE)
