---
"@openpet/renderer-canvas": minor
---

Adds `createPlayhead`, the canvas renderer's playhead on its own: it plays the face profile on its own clock and hands each value at the playhead to a `draw` you give it, so another medium can draw the face. The canvas renderer now draws through it and is unchanged.
