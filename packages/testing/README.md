# @openpet/testing

The openpet recorder and conformance tests.

**Layer:** Testing kit. See [contributing/architecture.md](../../contributing/architecture.md).

The recorder attaches like a renderer and keeps the input log, replays it, and plots channels over time so a builder can judge motion it cannot see. The conformance tests (aliveness, determinism, fidelity) are the ones every part passes, official or not. Planned: the standard scenarios, shared input logs on which a community behavior records the preview clips reviewed before it becomes official.

**Never:** Production paths.

## What exists

The recorder. It runs a creature headless on virtual time, keeps every frame, and writes the timeline as JSON Lines. It is experimental. See [src/index.ts](src/index.ts). The conformance tests come later. Until then, [tests/aliveness](../../tests/aliveness) and [tests/determinism](../../tests/determinism) hold the first checks.
