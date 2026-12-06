---
"@openpet/contract": minor
"@openpet/renderer-canvas": minor
---

Breaking: `createCanvasRenderer` and `createPlayhead` no longer take `tickHz`. The playhead presents on frame time: engine time T at T plus the offset it learns between engine time and its clock plus `presentationDelayMs`, never earlier. After a stall it jumps to the present instead of replaying the backlog faster, so a blink inside the stall is not drawn. Across a skipped gap it holds the last frame, then cuts to the wake frame at that frame's time. Adds `presentationDelayMs` to the contract, provisional.
