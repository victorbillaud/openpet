---
"@openpet/contract": minor
"@openpet/core": minor
"@openpet/renderer-canvas": minor
"@openpet/renderer-text-face": minor
---

A body with no face can show the creature: every frame carries what the agent is doing, the breath, the blinks and the gaze, and every clip that plays gives an event.

- Breaking: a renderer states the contract version it was written against, as a literal: `contract: 1`. `createRuntime` throws when it is missing or isn't `contractVersion`. Only a breaking change of the contract bumps the version.
- Breaking: `Capabilities` requires `events`, the kinds of event a renderer presents. A renderer that presents none lists none, and `cancel` is never listed.
- Breaking: `createState` rejects a clip that lasts more than 10 s, `clipDefaults.maxLengthMs`, with keys or with a length, because no other clip plays meanwhile. The limit is provisional.
- Breaking: `EngineState` gains `agent`, `EngineState.player` gains `ids` and an open tool gains `inTurn`, so a stored state from before doesn't load.
- Breaking for code that reads events: `TimedEvent` gains the kind `clip`, a `ClipEvent`: the clip's name, its size within `clipSizeRange` and its length as authored, on the first tick the clip shows. An `else` that took every event but `cancel` for a syllable no longer type-checks.
- Breaking for code that reads clips: `Clip` is now a union, and `Clip.keys` may be missing. A clip may declare `lengthMs` instead of `keys`. It moves no channel, and a body draws it its own way from the event.
- Every frame carries eight new channels, which only the engine writes. `createState` rejects a behavior that declares one.
  - `agent.waiting`, `agent.speaking`, `agent.working` and `agent.thinking`, from 0 to 1: what the agents are doing, from the lifecycle events and the shown text. Each rises in 250 ms and falls over 1 s, both provisional. A renderer may name the state in words or icons, never show it as a number, a bar or a gauge.
  - `reflex.breath`, from −1 to 1, and `reflex.blink`, 0 open and 1 closed.
  - `attention.x` and `attention.y`, from −1 to 1.

The face and the voice are unchanged.
