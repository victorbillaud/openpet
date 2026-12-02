# @openpet/renderer-text-face

An openpet renderer that draws a creature as a text face in a terminal, such as `(◕‿◕)` or `(-‿-)`.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

Unpublished. It proves the frame contract is enough: it imports `@openpet/contract` and nothing else.

## What exists

- `textFace(frame)` turns a frame into a 9-column face. `body.eyeOpenness` picks the eyes (`◕`, `•`, `-`) and `body.breath` swells the face by up to two spaces. A missing channel reads as open eyes at rest.
- `createTextFaceRenderer(write)` calls `write` whenever the face changes. The host owns the terminal.

Everything here is experimental: the channel names, glyphs and thresholds are provisional.

**Never:** Writing engine state, talking to other renderers or smoothing away feel.
