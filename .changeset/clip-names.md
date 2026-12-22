---
"@openpet/core": minor
---

Breaking change. `createState` throws `RangeError` when any clip's name doesn't match `^[a-z][a-z0-9-]{0,31}$`, whether or not `intents.do` declares it. Rename affected clips and their references.
