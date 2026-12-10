# @openpet/renderer-web-audio

The reference openpet sound renderer, on browser audio.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

It imports `@openpet/contract` and nothing else.

## What exists

- `createWebAudioRenderer({ output })` schedules each syllable event on the audio clock of an `AudioOutput`, so it is heard when the canvas renderer presents its time, never earlier. It learns the offset between engine time and its clock as the canvas does. It takes the output latency from a fresh timestamp pair per syllable, or from the reported base latency plus output latency when there is no pair, never from both. It drops a syllable too far past its time on the host clock, as after a stall, whatever the latency. It drops a syllable that arrives while the output isn't running, and when it sees the output not running, it stops every sound not yet started and forgets them all. A cancel stops a syllable before its start and fades it after, and a cancel of an id it doesn't know does nothing. An output that throws is thrown from `render`, so the runtime detaches the renderer.
- `AudioOutput` is what the renderer needs from an audio output, with the names and units of an AudioContext. Its state is suspended, running or closed. `ScheduledSound` is a scheduled syllable it can stop or fade.

The host clock defaults to the browser's and can be injected for tests. No output plays sound yet: the synthesized voice and an output on a real AudioContext come in slice 7c. Everything here is experimental. See [src/](src/).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
