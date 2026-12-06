# @openpet/renderer-canvas

The reference openpet visual renderer. It draws on a canvas.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

It imports `@openpet/contract` and nothing else.

## What exists

- `createCanvasRenderer({ context })` draws the face profile on a 2D canvas context with `createPlayhead`, and declares the face channels it draws as its capabilities. It ignores every other channel.
- `createPlayhead({ draw })` is a renderer that plays the face profile on frame time and hands `draw` the values at the playhead, for another medium to draw them. The playhead presents each frame's time at that time plus the presentation delay plus the offset it learns between engine time and its clock, never earlier. It interpolates between the two frames around it by each channel's interpolation and never draws past the newest. After a stall it jumps to the present, so a blink inside the stall is not drawn. Across a skipped gap it holds the last frame, then cuts to the wake frame at that frame's time. A draw that throws is thrown again from the next `render`, so the runtime detaches the renderer. `stop()` ends its drawing.
- `drawFace(context, values)` draws one face: breath makes the head taller, eye openness sets the eyes' height, mouth curve lifts or lowers the mouth's corners, mouth openness deepens the mouth and gaze moves both eyes together, to the viewer's right for a positive `face.gazeX` and up for a positive `face.gazeY`.
- `interpolate(kind, from, to, t)` gives a channel's value between two frames.

The clock and the frame callback default to the browser's and can be injected for tests. Everything here is experimental. See [src/](src/).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
