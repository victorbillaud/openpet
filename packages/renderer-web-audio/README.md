# @openpet/renderer-web-audio

The reference openpet sound renderer, on browser audio.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

Plays the creature's non-verbal voice from events. It converts each event's presentation time to the audio clock and subtracts its own output latency. When unsure, it aims late.

**Never:** Writing engine state, talking to other renderers or smoothing away feel.

Nothing is implemented yet.
