# @openpet/bridge-ag-ui

## 0.1.1

### Patch Changes

- f1815f8: npm now shows the commit and the workflow that built each package.
- Updated dependencies [f1815f8]
  - @openpet/agent-kit@0.1.1

## 0.1.0

### Minor Changes

- 65513ac: The engine runs the breath, blink and gaze timing for every creature, and a bridge can say that a tool returned.

  - Breaking: `breathing()`, `blink()` and `gaze()` take no options. Tune the timing on the creature instead, with the new `breathing`, `blink` and `gaze` fields: the same names, defaults and checks, which `createState` runs. `breathingDefaults`, `blinkDefaults`, `gazeDefaults` and their option types move from `@openpet/behaviors` to `@openpet/core`. With the same options a creature moves as before.
  - A behavior's step input gains `breath`, `eyeOpenness` and `gaze`, computed on the same tick in the face channels' units. `EngineState` gains `rhythms`, so a stored state from before doesn't load.
  - `createState` now rejects a duration of the three rhythms that isn't a finite number of ticks. `gazeShiftThreshold: Infinity` stays valid and means no cue. `blink` leaves at least one open tick between two blinks, also for very short options, which can then exceed `maxIntervalMs`. Before, such options could keep the eyes from ever closing.
  - Adds the lifecycle event `tool.ended`: the tool returned, and nobody typed how it went. It closes the tool, is no success and clears no failure.
  - A hold ends when its own work closes, whichever end closed it. A `holdsUntil` that lists only `approval.granted` now also ends on a denial.
  - The AG-UI bridge sends `tool.ended` for a tool result, and for a tool message without a string error if its call is still open. One `tool.failed` may follow it for the same call.
  - Behavior change in the AG-UI bridge: it finds who called a tool by the call's id. An error on a subagent's call that names no agent, or one that never had the call, was ignored. It is now that subagent's `tool.failed`.

- f9772e7: First version on npm: ES modules with types, for Node 22 and later and for browsers.
- 43e08c1: Use `createReveal` to express intents as text appears. Connect an AG-UI thread with `createLifecyclePort` and `bridgeAgUi`, and test a bridge's transitions and transport exits with `bridgeConformance`.

### Patch Changes

- Updated dependencies [8745153]
- Updated dependencies [f9772e7]
- Updated dependencies [92b7537]
- Updated dependencies [40db5d1]
- Updated dependencies [16a36c9]
- Updated dependencies [43e08c1]
- Updated dependencies [dcf9367]
  - @openpet/agent-kit@0.1.0
