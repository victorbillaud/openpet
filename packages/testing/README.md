# @openpet/testing

The openpet recorder and conformance tests.

**Layer:** Testing kit. See [contributing/architecture.md](../../contributing/architecture.md).

The recorder attaches like a renderer and keeps the timeline, so a builder can judge motion it cannot see. Planned: the input log and its replay, channel plots, the conformance tests (aliveness, determinism, fidelity) that every part passes, official or not, and the standard scenarios, shared input logs on which a community behavior records the preview clips reviewed before it becomes official.

**Never:** Production paths.

## What exists

The recorder. It runs a creature headless on virtual time, keeps every frame and every event with the tick it arrived beside, and writes the frames and the events as JSON Lines, apart. It is experimental. See [src/index.ts](src/index.ts).

[Bridge conformance](src/bridge.ts) checks a bridge's table and cuts its transport at every boundary. Give it a fresh bridge for each run and check each transition against the behavior you expect.

The other conformance tests come later. Until then, [tests/aliveness](../../tests/aliveness), [tests/determinism](../../tests/determinism) and [tests/fidelity](../../tests/fidelity) hold the first checks.
