# @openpet/contract

The frame contract between the openpet engine and its renderers.

**Layer:** Frame contract. See [contributing/architecture.md](../../contributing/architecture.md).

Defines what crosses from the engine to renderers: frames (every channel's value at one tick), events (ordered, cancellable while planned), channel metadata (range, interpolation, blend mode), capabilities and the contract version. Renderers depend on this package and nothing else.

**Never:** Logic or dependencies. It holds types and data only.

## What exists

- Frames, with an integer tick, their engine time in ms on lived time and every channel's value.
- Channel metadata: a range, a blend mode and an interpolation.
- The face profile, the first standard body profile: breath, eyes that open and look around, and a mouth that opens and curves.
- The shared affect channels, in every frame. Only the engine writes them. A renderer may read them to shape how the creature looks and sounds, never to display them as a meter.
- `presentationDelayMs`: every renderer presents engine time T this long after T, on its own clock, so what two renderers show meets at one moment.
- Events: syllables and cancels, each with an id and a presentation time on the frame's timeline.
- The renderer interface, which receives each frame with its tick's events, and optional capabilities: the channels a renderer draws. A renderer that declares none says nothing about what it shows. Nothing reads capabilities yet.

All of it is experimental. See [src/index.ts](src/index.ts). The version comes later.
