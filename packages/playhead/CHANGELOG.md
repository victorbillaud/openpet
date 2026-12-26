# @openpet/playhead

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.
- Updated dependencies [f1815f8]
  - @openpet/contract@0.1.1

## 0.1.0

### Minor Changes

- f9772e7: First version on npm: ES modules with types, for Node 22 and later and for browsers.
- 5c7ff6b: `createPlayhead` gives `draw` a second argument: the clip that shows at the playhead, with its name, its size and its progress from 0 to 1, or `undefined` when none shows. Once stopped, `render` does nothing.
- a324598: Breaking: `createPlayhead` and `interpolate` move from `@openpet/renderer-canvas` to a new package, `@openpet/playhead`, which any renderer may import. `createPlayhead` now takes `channels`, a record from channel id to its metadata, and plays those channels instead of the face profile's. Pass `faceProfile.channels` to play the face as before. A channel the frame lacks starts from its rest: the value of its range closest to 0 when its blend mode is `add`, the top of its range when it is `min`. The timing is unchanged, and so is what the canvas renderer draws.

  The builder skill says that a renderer may import the contract and the playhead, and nothing else of openpet.

### Patch Changes

- Updated dependencies [07a6d62]
- Updated dependencies [07a6d62]
- Updated dependencies [f9772e7]
- Updated dependencies [6501661]
- Updated dependencies [83492d8]
- Updated dependencies [7ec27ad]
- Updated dependencies [311d106]
- Updated dependencies [40db5d1]
- Updated dependencies [b142bec]
- Updated dependencies [41f9b54]
  - @openpet/contract@0.1.0
