---
"@openpet/core": minor
"@openpet/behaviors": minor
"@openpet/agent-kit": minor
---

Breaking: reactions are clips. `Behavior` loses `reaction` and the step input's `cue`, `SelectionState` loses `cue`, and `@openpet/behaviors` no longer exports `wince`, `relief` or `brighten`. A pool now lists clips by name, and `createState` rejects one that names anything else. Adds `Creature.clips`, the `Clip`, `ClipKey` and `Clips` types, `clipDefaults` and `smoothstep`. A clip is data: keys per body profile channel, offsets from rest eased with smoothstep, and the direction on the affect it expresses. The engine plays one clip at a time, in `EngineState.player`, under the clip's name and in name order with the behaviors, sized by the live feel and never closing the eyes below `clipDefaults.eyeFloor`. No clip is eligible while one plays. `createState` rejects a clip that can't play, that moves the gaze, or that shares its name with a behavior, `selection` or `attention`.

Each play draws one factor on its size from the player's own random stream, `EngineState.player.seed`, within `clipDefaults.factorBounds`, so no two plays of a clip look the same. The factor never changes a play's timing, and the eye floor holds at the size times the factor. `createState` rejects a behavior or a clip named `player`.

The mind's third verb, `do`, plays a clip the creature declares in `intents.do`. Adds the `DoIntent` type to `Intent` and the `do` fact kind to `FactKey`. `EngineState.player` gains `doSeed`, the stream a `do`'s factor draws from, keyed `do`, so a `do` never shifts a reaction's factor. The engine drops a `do` while a clip plays, while the pause after a reaction or a `do` holds, while a claim holds one of the clip's channels, or when the observed affect pulls against the clip by more than the creature's "slightly". A `do` that plays pauses later `do`s, never selection. `createState` rejects a behavior or a clip named `do` and a `do` of something that isn't a clip. `createIntentParser` reads `<do clip/>`: a clip the creature doesn't declare is undeclared, and `<do/>`, two words, an attribute or `</do>` are malformed.
