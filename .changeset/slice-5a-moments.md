---
"@openpet/core": minor
---

Memory and moments. A creature may declare `moments`: each fires when an event of type `on` arrives and the remembered events of type `counts`, that one included, reach `atLeast`, then cools down for `cooldownMs` of lived time. A moment with `releases` ends the affect of the events it counted, which falls to zero over 1 s, and forgets them. Experimental API changes: `EngineState` gains `lived`, moved from `AffectState`, and `memory`, a list of `Fact`. Core exports the `Fact`, `FactKey`, `Moment` and `Moments` types.
