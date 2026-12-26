# @openpet/playhead

Plays an openpet creature's channels on a renderer's own clock.

**Layer:** Playhead. See [contributing/architecture.md](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md).

It imports `@openpet/contract` and nothing else. Any renderer may draw through it, whatever its medium and the creature's body.

## What exists

- `createPlayhead({ channels, draw })` is a renderer that plays the channels it is given on frame time and hands `draw` their values at the playhead, by the same ids, and the clip that shows there. `channels` maps each channel's id to its metadata: `faceProfile.channels`, `reflexChannels`, or a channel under `body.*` with the metadata its creature declares. The playhead declares those channels as its capabilities, and no event. A renderer around it may declare its own.
  - **Timing.** It presents each frame's time at that time plus the presentation delay plus the offset it learns between engine time and its clock, never earlier. It interpolates between the two frames around it by each channel's interpolation and never draws past the newest. After a stall it jumps to the present, so a blink inside the stall is not drawn. Across a skipped gap it holds the last frame, then cuts to the wake frame at that frame's time.
  - **A channel the frame lacks** starts from its rest, which follows from its blend mode and its range, and moves to the next frame's value if that frame has it. When only the next frame lacks it, it holds its value until that frame's time.
  - **The clip.** `draw`'s second argument is the clip that shows at the playhead: its name, its size and its progress, linear on frame time. It is `undefined` when none shows. A clip that arrives late joins partway, one already over never shows, and the newest of two that overlap wins. Across a skipped gap a clip goes on to its end while the frame is held. A renderer that draws clips declares the `clip` event in its own capabilities.
  - **Stopping.** A draw that throws is thrown again from the next `render`, so the runtime detaches the renderer. `stop()` ends its drawing, and `render` then does nothing.
- `interpolate(kind, from, to, t)` gives a channel's value between two frames.

The clock and the frame callback default to the browser's and can be injected for tests. Everything here is experimental. See [src/](https://github.com/victorbillaud/openpet/tree/main/packages/playhead/src).

**Never:** Adding motion, smoothing, or knowing a body profile.
