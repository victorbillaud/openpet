# @openpet/renderer-text-face

An openpet renderer that draws a creature as a text face in a terminal, such as `( ◕‿◕ )`, `(◕_◕  )` or `( -⁀- )`.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

Unpublished. It proves the frame contract is enough: it imports `@openpet/contract` and nothing else.

## What exists

- `textFace(frame)` turns a frame's face profile channels into a face of constant width. Eye openness picks the eyes, mouth openness picks the mouth, mouth curve picks a closed mouth's smile, neutral line or frown, breath swells the face, and `face.gazeX` moves the eyes and mouth one column to the viewer's left or right once it passes a threshold either way. A missing channel reads as open eyes, a closed, neutral mouth at rest and a gaze straight ahead.
- `createTextFaceRenderer(write, { now, schedule })` calls `write` whenever the face changes, on frame time: it writes a frame's face at its time plus the presentation delay plus the offset it learns between engine time and its clock, never earlier. Of the frames due at once, such as after a stall, it writes only the newest. It declares the face channels it draws as its capabilities: every face channel except `face.gazeY`. A `write` that throws is thrown again from the next `render`, so the runtime detaches the renderer. The host owns the terminal.

The clock and the timer default to `performance.now` and `setTimeout`, and can be injected for tests.

Everything here is experimental. See [src/index.ts](src/index.ts).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
