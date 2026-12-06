---
"@openpet/core": minor
"@openpet/behaviors": minor
---

Breaking: reactions are clips. `Behavior` loses `reaction` and the step input's `cue`, `SelectionState` loses `cue`, and `@openpet/behaviors` no longer exports `wince`, `relief` or `brighten`. A pool now lists clips by name, and `createState` rejects one that names anything else. Adds `Creature.clips`, the `Clip`, `ClipKey` and `Clips` types, `clipDefaults` and `smoothstep`. A clip is data: keys per body profile channel, offsets from rest eased with smoothstep, and the direction on the affect it expresses. The engine plays one clip at a time, in `EngineState.player`, under the clip's name and in name order with the behaviors, sized by the live feel and never closing the eyes below `clipDefaults.eyeFloor`. No clip is eligible while one plays. `createState` rejects a clip that can't play, that moves the gaze, or that shares its name with a behavior, `selection` or `attention`.

Each play draws one factor on its size from the player's own random stream, `EngineState.player.seed`, within `clipDefaults.factorBounds`, so no two plays of a clip look the same. The factor never changes a play's timing, and the eye floor holds at the size times the factor. `createState` rejects a behavior or a clip named `player`.
