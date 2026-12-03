---
"@openpet/core": minor
---

Breaking: `turn.started` and `turn.ended` now carry an id, like tool and approval events, so a turn's end can release the impulse its start held. Adds `holdCapMs` to an appraisal entry that holds, to replace the 2 min default cap. `createState` rejects a cap that is below 0, doesn't fit in a finite number of ticks, or names no event types in `holdsUntil`. A held impulse no longer moves the mood: the mood follows only impulses that aren't held, so a long turn or wait doesn't leave a mood behind.
