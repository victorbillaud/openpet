# @openpet/contract

The frame contract between the openpet engine and its renderers.

**Layer:** Frame contract. See [contributing/architecture.md](../../contributing/architecture.md).

Defines what crosses from the engine to renderers: frames (every channel's value at one tick), events (ordered, cancellable while planned), channel metadata (range, interpolation, blend mode), capabilities and the contract version. Renderers depend on this package and nothing else.

**Never:** Logic or dependencies. It holds types and data only.

## What exists

Frames with an integer tick and every channel's value, channel metadata with a range and a blend mode, and the renderer interface. All of it is experimental. See [src/index.ts](src/index.ts). Events, standard body profiles, capabilities and the version come later.
