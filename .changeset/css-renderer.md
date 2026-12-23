---
"@openpet/renderer-css": minor
"@openpet/core": patch
---

New package. `createCssRenderer({ element })` writes a creature on any HTML or SVG element: each shared channel on a CSS variable such as `--openpet-reflex-breath`, the clip that shows on `--openpet-clip`, `--openpet-clip-progress` and `--openpet-clip-size`, and the agent's state on `data-openpet-agent`. Your CSS moves the art. Pass `channels` to write a creature's own channels too. Each draw writes back what the page erased, and `stop()` takes the renderer's names off the element and leaves the rest of its style alone.

The builder skill shows how to use it: move a part of a drawing with a line, draw a reaction and test it, and let the user pause the creature.
