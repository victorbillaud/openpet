---
"@openpet/renderer-css": minor
---

New package. `createCssRenderer({ element })` writes a creature on any HTML or SVG element: each shared channel on a CSS variable such as `--openpet-reflex-breath`, the clip that shows on `--openpet-clip`, `--openpet-clip-progress` and `--openpet-clip-size`, and the agent's state on `data-openpet-agent`. Your CSS moves the art. Pass `channels` to write a creature's own channels too. `stop()` gives the element back as it was.
