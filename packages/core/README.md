# @openpet/core

The openpet engine, affect, mixer and runtime.

**Layer:** Core (engine, affect, mixer, runtime). See [contributing/architecture.md](../../contributing/architecture.md).

The engine advances one fixed tick at a time: intents move the affect, behaviors propose channel values, and the mixer combines them into a frame and events. The runtime owns engine time and the tick loop, dispatches frames and events to attached renderers, and detaches a renderer that fails. Core also holds the creature manifest schema, and ships the builder skill in `skills/openpet`.

**Never:** I/O, reading a clock or knowing renderers. The runtime never changes what the creature does.

Nothing is implemented yet.
