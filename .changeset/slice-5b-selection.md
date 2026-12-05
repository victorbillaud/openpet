---
"@openpet/core": minor
"@openpet/behaviors": minor
---

Selection. A creature may declare `pools`, keyed by moment name, each listing reactions by behavior name and an optional `silence`. When a moment fires, the engine plays one reaction or none: the first firing in a session plays unless the pause holds or none of its reactions is eligible, later ones stay silent at the pool's chance, a shuffle bag plays every reaction before repeating one, and a 20 s pause after any play holds every pool. A behavior that declares `reaction: { toward }` gets `cue: { size }` in its step input on the tick after it is picked, unless that tick ends a skipped gap, sized from 0.5 to 1.5 by the live feel along `toward`. Adds the `wince`, `relief` and `brighten` reactions. Experimental API changes: `EngineState` gains `selection`, a fact key may be a `cooldown` or a `reaction`, a moment's fact that it fired now lasts as long as an event's whatever its cooldown, and events on the tick after a skipped gap fire no moment. Core exports `selectionDefaults` and the `Pool`, `Pools` and `SelectionState` types.
