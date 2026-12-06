---
"@openpet/renderer-text-face": minor
"@openpet/host-terminal": minor
---

`createTextFaceRenderer` writes on frame time: a frame's face at its time plus the offset it learns between engine time and its clock plus `presentationDelayMs`, never earlier. Of the frames due at once, such as after a stall, it writes only the newest, so a blink inside the stall is not written. It takes an optional `{ now, schedule }`, defaulting to `performance.now` and `setTimeout`. A `write` that throws is thrown again from the next `render`, so the runtime detaches the renderer. The terminal host's `write` does nothing after `stop`.
