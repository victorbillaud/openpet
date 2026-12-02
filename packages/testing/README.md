# @openpet/testing

The openpet recorder and conformance tests.

**Layer:** Testing kit. See [contributing/architecture.md](../../contributing/architecture.md).

The recorder attaches like a renderer and keeps the input log, replays it, and plots channels over time so a builder can judge motion it cannot see. The conformance tests (aliveness, determinism, fidelity) are the ones every part passes, official or not.

**Never:** Production paths.

Nothing is implemented yet.
