---
"@openpet/core": minor
---

Breaking: `turn.started` and `turn.ended` now carry an id, like tool and approval events, so a turn's end can release the impulse its start held. Adds `holdCapMs` to an appraisal entry that holds, to replace the 2 min default cap. `createState` rejects a cap that isn't finite or is below 0.
