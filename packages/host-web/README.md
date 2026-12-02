# @openpet/host-web

The openpet host adapter for web apps.

**Layer:** Host adapters. See [contributing/architecture.md](../../contributing/architecture.md).

Provides the three things a host gives the runtime: a monotonic clock, a tick scheduler and inputs. On the web the engine runs on the main thread, from the display frame callback. The hard part is keeping per-tick updates out of the app's UI framework.

**Never:** Creature state or logic.

Nothing is implemented yet.
