# @openpet/contract

The frame contract between the openpet engine and its renderers.

**Layer:** Frame contract. See [contributing/architecture.md](../../contributing/architecture.md).

Defines what crosses from the engine to renderers: frames (every channel's value at one tick), events (ordered, cancellable while planned), channel metadata (range, interpolation, blend mode), capabilities and the contract version. Renderers depend on this package and nothing else.

**Never:** Logic or dependencies. It holds types and data only.

Nothing is implemented yet.
