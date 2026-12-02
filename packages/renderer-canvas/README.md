# @openpet/renderer-canvas

The reference openpet visual renderer: a GPU shader on a canvas.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

Draws a creature from frames on a canvas, on its own clock. It skips frames it can't draw, interpolates between the last two, shows the channels it supports and ignores the rest.

**Never:** Writing engine state, talking to other renderers or smoothing away feel.

Nothing is implemented yet.
