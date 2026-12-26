# @openpet/contract

The frame contract between the openpet engine and its renderers.

**Layer:** Frame contract. See [contributing/architecture.md](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md).

Defines what crosses from the engine to renderers: frames (every channel's value at one tick), events (ordered, cancellable while planned), channel metadata (range, interpolation, blend mode), capabilities and the contract version. Renderers depend on this package, optionally on [`@openpet/playhead`](https://github.com/victorbillaud/openpet/blob/main/packages/playhead/README.md), and on nothing else of openpet.

**Never:** Logic or dependencies. It holds types and data only.

## What exists

- Frames, with an integer tick, their engine time in ms on lived time and every channel's value.
- Channel metadata: a range, a blend mode and an interpolation.
- The face profile, the first standard body profile: breath, eyes that open and look around, and a mouth that opens and curves.
- The shared channels, in every frame, which only the engine writes: `affect.*`, what the agent is doing in `agent.*`, breathing and blinks in `reflex.*`, and the gaze in `attention.*`. A creature with no face has all of them. A renderer may read them to shape how the creature looks and sounds, never to display `affect.*` or `agent.*` as a meter.
- `presentationDelayMs`: every renderer presents engine time T this long after T, on its own clock, so what two renderers show meets at one moment.
- Events: syllables, cancels and clips, each with an id and a presentation time on the frame's timeline.
- The renderer interface, which receives each frame with its tick's events, and optional capabilities: the channels a renderer draws and the kinds of event it presents. A renderer that declares none says nothing about what it shows. Nothing reads capabilities yet.
- `contractVersion`, a whole number that only a breaking change bumps. A renderer states the version it was written against as a literal, `contract: 1`, never as this constant, or a mismatch could not show.

All of it is experimental. See [src/index.ts](https://github.com/victorbillaud/openpet/blob/main/packages/contract/src/index.ts) and [src/channels.ts](https://github.com/victorbillaud/openpet/blob/main/packages/contract/src/channels.ts).
