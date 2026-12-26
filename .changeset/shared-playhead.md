---
"@openpet/playhead": minor
"@openpet/renderer-canvas": minor
"@openpet/core": patch
---

Breaking: `createPlayhead` and `interpolate` move from `@openpet/renderer-canvas` to a new package, `@openpet/playhead`, which any renderer may import. `createPlayhead` now takes `channels`, a record from channel id to its metadata, and plays those channels instead of the face profile's. Pass `faceProfile.channels` to play the face as before. A channel the frame lacks starts from its rest: the value of its range closest to 0 when its blend mode is `add`, the top of its range when it is `min`. The timing is unchanged, and so is what the canvas renderer draws.

The builder skill says that a renderer may import the contract and the playhead, and nothing else of openpet.
