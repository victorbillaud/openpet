# @openpet/renderer-canvas

The reference openpet visual renderer. It draws on a canvas.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

It imports `@openpet/contract` and nothing else.

## What exists

- `createCanvasRenderer({ context, tickHz })` draws the face profile on a 2D canvas context with `createPlayhead`, and declares the face channels it draws as its capabilities. It ignores every other channel.
- `createPlayhead({ tickHz, draw })` is a renderer that plays the face profile on its own clock and hands `draw` the values at the playhead, for another medium to draw them. It keeps the frames it receives, interpolating between two consecutive frames by each channel's interpolation. After a stall it plays the backlog faster than real time until it catches up, so a blink inside the stall is still drawn. A draw that throws is thrown again from the next `render`, so the runtime detaches the renderer. `stop()` ends its drawing.
- `drawFace(context, values)` draws one face: breath makes the head taller, eye openness sets the eyes' height, mouth curve lifts or lowers the mouth's corners, mouth openness deepens the mouth and gaze moves both eyes together, to the viewer's right for a positive `face.gazeX` and up for a positive `face.gazeY`.
- `interpolate(kind, from, to, t)` gives a channel's value between two frames.

The clock and the frame callback default to the browser's and can be injected for tests. Everything here is experimental. See [src/](src/).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
