---
"@openpet/contract": minor
"@openpet/core": minor
---

Breaking: `Frame` gains `timeMs`, the frame's engine time in ms on lived time: its lived tick times 1000, then divided by the tick rate, computed for each frame and never accumulated. Engine time and the host's clock differ by one constant for the creature's whole life, a skipped gap included. A renderer can read its timing from the frames. Code that builds frames by hand must set it.
