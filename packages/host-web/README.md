# @openpet/host-web

The openpet host adapter for web apps.

**Layer:** Host adapters. See [contributing/architecture.md](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md).

On the web the engine runs on the main thread, from the display frame callback. The hard part, still ahead, is keeping per-tick updates out of the app's UI framework.

## What exists

`createWebHost()` returns a host whose `run(runtime)` ticks the runtime at once, then on every display frame, on the browser's monotonic clock. It stops when you call the `stop` it returns. A hidden tab gets no display frames, so the runtime skips that gap instead of simulating it. The clock and the frame callback can be injected for tests.

It reads no inputs yet. Everything here is experimental.

**Never:** Creature state or logic.
