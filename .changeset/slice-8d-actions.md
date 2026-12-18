---
"@openpet/core": minor
---

Breaking change. `createState` throws `RangeError` when a name in `intents.do` is not a string matching `^[a-z][a-z0-9-]{0,31}$`. Rename affected clips and their references. Names used only for reactions are unaffected.
