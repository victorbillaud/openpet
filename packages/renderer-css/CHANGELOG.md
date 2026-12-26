# @openpet/renderer-css

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.
- Updated dependencies [f1815f8]
  - @openpet/contract@0.1.1
  - @openpet/playhead@0.1.1

## 0.1.0

### Minor Changes

- 5c7ff6b: New package. `createCssRenderer({ element })` writes a creature on any HTML or SVG element: each shared channel on a CSS variable such as `--openpet-reflex-breath`, the clip that shows on `--openpet-clip`, `--openpet-clip-progress` and `--openpet-clip-size`, and the agent's state on `data-openpet-agent`. Your CSS moves the art. Pass `channels` to write a creature's own channels too. Each draw writes back what the page erased, and `stop()` takes the renderer's names off the element and leaves the rest of its style alone.

  The builder skill shows how to use it: move a part of a drawing with a line, draw a reaction and test it, and let the user pause the creature.

- f9772e7: First version on npm: ES modules with types, for Node 22 and later and for browsers.

### Patch Changes

- Updated dependencies [07a6d62]
- Updated dependencies [07a6d62]
- Updated dependencies [f9772e7]
- Updated dependencies [5c7ff6b]
- Updated dependencies [6501661]
- Updated dependencies [a324598]
- Updated dependencies [83492d8]
- Updated dependencies [7ec27ad]
- Updated dependencies [311d106]
- Updated dependencies [40db5d1]
- Updated dependencies [b142bec]
- Updated dependencies [41f9b54]
  - @openpet/contract@0.1.0
  - @openpet/playhead@0.1.0
