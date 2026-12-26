# @openpet/host-terminal

## 0.1.1

### Patch Changes

- Updated dependencies [f1815f8]
  - @openpet/core@0.1.1

## 0.1.0

### Minor Changes

- 07a6d62: `createTextFaceRenderer` writes on frame time: a frame's face at its time plus the offset it learns between engine time and its clock plus `presentationDelayMs`, never earlier. Of the frames due at once, such as after a stall, it writes only the newest, so a blink inside the stall is not written. It takes an optional `{ now, schedule }`, defaulting to `performance.now` and `setTimeout`. A `write` that throws is thrown again from the next `render`, so the runtime detaches the renderer. The terminal host's `write` does nothing after `stop`.

### Patch Changes

- Updated dependencies [5c7ff6b]
- Updated dependencies [5c7ff6b]
- Updated dependencies [8745153]
- Updated dependencies [65513ac]
- Updated dependencies [4d8784a]
- Updated dependencies [23af067]
- Updated dependencies [07a6d62]
- Updated dependencies [f9772e7]
- Updated dependencies [6501661]
- Updated dependencies [a324598]
- Updated dependencies [83492d8]
- Updated dependencies [7ec27ad]
- Updated dependencies [92b7537]
- Updated dependencies [311d106]
- Updated dependencies [72be0d6]
- Updated dependencies [ca2ffb2]
- Updated dependencies [40db5d1]
- Updated dependencies [16a36c9]
- Updated dependencies [b142bec]
- Updated dependencies [41f9b54]
- Updated dependencies [031f6a6]
- Updated dependencies [c671459]
- Updated dependencies [212cc65]
  - @openpet/core@0.1.0
