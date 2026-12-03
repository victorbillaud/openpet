---
"@openpet/contract": minor
"@openpet/core": minor
---

Breaking: `step` returns `{ state, frame, work }` and takes an optional input of lifecycle events and skipped ticks, `Runtime` gains `send`, and every frame carries `affect.pleasantness` and `affect.energy`, which only the engine writes. Adds the affect, a creature's character and appraisal, and a provisional list of lifecycle events. The purity lint now bans the `Math` functions engines may round differently, and `**`.
