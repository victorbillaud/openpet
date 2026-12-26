# @openpet/renderer-canvas

The reference openpet visual renderer. It draws on a canvas.

**Layer:** Renderers. See [contributing/architecture.md](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md).

It imports `@openpet/contract` and [`@openpet/playhead`](https://github.com/victorbillaud/openpet/blob/main/packages/playhead/README.md), and nothing else of openpet.

## What exists

- `createCanvasRenderer({ context })` draws the face profile on a 2D canvas context, with the timing of `createPlayhead`, and declares the face channels it draws as its capabilities. It ignores every other channel.
- `drawFace(context, values)` draws one face: breath makes the head taller, eye openness sets the eyes' height, mouth curve lifts or lowers the mouth's corners, mouth openness deepens the mouth and gaze moves both eyes together, to the viewer's right for a positive `face.gazeX` and up for a positive `face.gazeY`.

The clock and the frame callback default to the browser's and can be injected for tests. Everything here is experimental. See [src/](https://github.com/victorbillaud/openpet/tree/main/packages/renderer-canvas/src).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
