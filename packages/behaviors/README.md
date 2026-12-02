# @openpet/behaviors

Reference behaviors for openpet creatures.

**Layer:** Behaviors. See [contributing/architecture.md](../../contributing/architecture.md).

Each behavior owns one aspect of being alive, with its parameters and rules. It reads the previous tick's state and the affect, and writes proposals for the mixer. V1 ships about six: breathing, blink, gaze, startle, babble and wake-up.

**Never:** Knowing renderers, hosts or wall-clock time.

Nothing is implemented yet.
