# @openpet/renderer-web-audio

The reference openpet sound renderer, on browser audio.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

It imports `@openpet/contract` and nothing else.

## What exists

- `createWebAudioRenderer({ output, voice })` schedules each syllable event as one note on the audio clock of an `AudioOutput`, so it is heard when the canvas renderer presents its time, never earlier. It learns the offset between engine time and its clock as the canvas does. It takes the output latency from a fresh timestamp pair per syllable, or from the reported base latency plus output latency when there is no pair, never from both. A pair from before it last saw the output start running is stale and skipped, since Safari 27 returns the pair from before a suspend for its first reads after the resume. It drops a syllable too far past its time on the host clock, as after a stall, whatever the latency. It drops a syllable that arrives while the output isn't running, and when it sees the output not running, it stops every sound not yet started and forgets them all. A cancel stops a syllable before its start and fades it after, and a cancel of an id it doesn't know does nothing. An output that throws is thrown from `render`, so the runtime detaches the renderer.
- `noteOf(syllable, affect, voice)` gives a syllable's note: its length, its pitch at the start and the end, its filter's cutoff and its peak gain. The renderer fixes it when it schedules the syllable, from the affect of the frame the syllable arrived with, so it declares the two affect channels as its capabilities. Energy leads pitch, loudness and brightness. Pleasantness nudges pitch and an ending's fall, each by less than 7 semitones whatever its gain. Only an ending glides, down, and the fall never turns into a rise. The synth adds no variation of its own.
- `Voice` is plain data: base pitch, formant, glide, volume, and a gain for energy and for pleasantness. The `voice` option overrides any of `voiceDefaults`, whose values are a starting point by ear.
- `AudioOutput` is what the renderer needs from an audio output, with the names and units of an AudioContext. Its state is suspended, running or closed. `ScheduledSound` is a scheduled note it can stop or fade.
- `createAudioContextOutput(context)` is an `AudioOutput` on an AudioContext it is handed and never creates. Its state mirrors the context's, with Safari's interrupted read as suspended. It plays each note as a sawtooth through one resonant lowpass filter and a gain envelope that rises from 0 to the note's peak and falls back to 0 by its end, while the pitch glides to the note's end pitch. A fade ramps from the envelope's value at that moment to 0, so it never clicks, and never uses `cancelAndHoldAtTime`, which Firefox lacks. Its `suspend()` mutes: it stops the notes not yet started, fades the sounding ones over 15 ms, and suspends the context only once they have faded, so nothing from before plays after `resume()`.

The host clock defaults to the browser's and can be injected for tests. Everything here is experimental. See [src/](src/).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
