# @openpet/renderer-text-face

An openpet renderer that draws a creature as a text face in a terminal, such as `( ◕‿◕ )`, `(◕_◕  )` or `( -⁀- )`.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

Unpublished. It proves the frame contract is enough: it imports `@openpet/contract` and nothing else.

## What exists

- `textFace(frame)` turns a frame's face profile channels into a face of constant width. Eye openness picks the eyes, mouth openness picks the mouth, mouth curve picks a closed mouth's smile, neutral line or frown, breath swells the face, and `face.gazeX` moves the eyes and mouth one column to the viewer's left or right once it passes a threshold either way. A missing channel reads as open eyes, a closed, neutral mouth at rest and a gaze straight ahead.
- `createTextFaceRenderer(write)` calls `write` whenever the face changes, and declares the face channels it draws as its capabilities: every face channel except `face.gazeY`. The host owns the terminal.

Everything here is experimental. See [src/index.ts](src/index.ts).

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
