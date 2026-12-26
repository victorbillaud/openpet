# openpet

openpet gives an AI agent a living presence. A small creature looks up as the agent writes, winces when a tool keeps failing and brightens when it works again.

A creature feels alive through small details. It blinks at irregular times, its emotions rise and fade, it keeps breathing, and it never freezes while the agent thinks. These details are easy to get subtly wrong, and every new app or device means starting again. openpet gets them right once, so you and your coding agent don't have to.

## How it works

- **You build a creature from behaviors.** Each behavior controls one detail, such as blinking, breathing, gaze or mouth movement. A creature is a manifest: data that lists its behaviors and their parameters, the intents it accepts and the body channels it drives. Your coding agent can write one for you.
- **Your agent drives it with intents.** The agent in your product writes intents into its answer, such as "feel curious, clearly", and the creature acts on each one when the displayed text reaches it. In between, the behaviors keep the creature moving on their own. The creature also reacts to what the agent is doing, such as thinking, writing or calling a tool, with no prompt and no tokens.
- **It runs anywhere.** A deterministic engine decides what the creature does. Renderers draw it on a canvas, in a terminal or with CSS on any element of a page. A versioned frame contract sits between them, so the same inputs and seed always give the same result.

Your app runs the agent. openpet never calls a model.

## Status

openpet isn't on npm yet. The first version, 0.1.0, is planned. It is silent, though the creature still moves its mouth as text appears. Try `pnpm demo` in a terminal or run `pnpm demo:web` and pick the `feel-tags` replay in the [web demo](demos/web/README.md).

## Install

Once 0.1.0 is out, this will install what an agent's creature needs on a web page:

```bash
npm install @openpet/core @openpet/agent-kit @openpet/host-web @openpet/renderer-css
```

The packages are ES modules with types and no dependencies outside openpet. They run on Node 22 and later, and in browsers from Chrome 94, Firefox 93 and Safari 16.4. The starter's CSS needs [newer ones](packages/renderer-css/README.md#start-from-the-starter). At 0.x, a minor version may break. A patch never does, and it keeps the same frames and events for the same seed and inputs. A change to a creature's timeline is at least a minor.

## Packages

These will be on npm:

| Package                    | What it is                                                   |
| -------------------------- | ------------------------------------------------------------ |
| `@openpet/contract`        | The frame contract between the engine and renderers          |
| `@openpet/core`            | The engine, affect, mixer and runtime, and the builder skill |
| `@openpet/behaviors`       | Official behaviors                                           |
| `@openpet/agent-kit`       | Connects an agent: lifecycle port, intents, prompt           |
| `@openpet/bridge-ag-ui`    | Turns an AG-UI event stream into lifecycle events            |
| `@openpet/host-web`        | Clock and tick scheduler for web apps                        |
| `@openpet/playhead`        | Plays a creature's channels on a renderer's own clock        |
| `@openpet/renderer-canvas` | Reference visual renderer: draws a creature on a canvas      |
| `@openpet/renderer-css`    | Writes a creature on an HTML or SVG element, for CSS to draw |

These stay in this repo for now:

| Package                       | What it is                                                    |
| ----------------------------- | ------------------------------------------------------------- |
| `@openpet/host-terminal`      | Clock, tick scheduler and output for terminal apps            |
| `@openpet/renderer-text-face` | Draws a creature as a text face in a terminal                 |
| `@openpet/renderer-web-audio` | Voices the creature's syllables, as an experiment             |
| `@openpet/testing`            | The recorder and the conformance tests every part has to pass |

## Contributing

Anyone, human or agent, can write a behavior, renderer, bridge or creature. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE)
