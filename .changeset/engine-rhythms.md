---
"@openpet/core": minor
"@openpet/behaviors": minor
"@openpet/bridge-ag-ui": minor
---

The engine runs the breath, blink and gaze timing for every creature, and a bridge can say that a tool returned.

- Breaking: `breathing()`, `blink()` and `gaze()` take no options. Tune the timing on the creature instead, with the new `breathing`, `blink` and `gaze` fields: the same names, defaults and checks, which `createState` runs. `breathingDefaults`, `blinkDefaults`, `gazeDefaults` and their option types move from `@openpet/behaviors` to `@openpet/core`. With the same options a creature moves as before.
- A behavior's step input gains `breath`, `eyeOpenness` and `gaze`, computed on the same tick in the face channels' units. `EngineState` gains `rhythms`, so a stored state from before doesn't load.
- `createState` now rejects a duration of the three rhythms that isn't a finite number of ticks. `gazeShiftThreshold: Infinity` stays valid and means no cue. `blink` leaves at least one open tick between two blinks, also for very short options, which can then exceed `maxIntervalMs`. Before, such options could keep the eyes from ever closing.
- Adds the lifecycle event `tool.ended`: the tool returned, and nobody typed how it went. It closes the tool, is no success and clears no failure.
- A hold ends when its own work closes, whichever end closed it. A `holdsUntil` that lists only `approval.granted` now also ends on a denial.
- The AG-UI bridge sends `tool.ended` for a tool result, and for a tool message without a string error if its call is still open. One `tool.failed` may follow it for the same call.
- Behavior change in the AG-UI bridge: it finds who called a tool by the call's id. An error on a subagent's call that names no agent, or one that never had the call, was ignored. It is now that subagent's `tool.failed`.
