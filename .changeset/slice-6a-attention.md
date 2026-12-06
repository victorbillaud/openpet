---
"@openpet/contract": minor
"@openpet/core": minor
"@openpet/behaviors": minor
"@openpet/agent-kit": minor
"@openpet/renderer-canvas": minor
"@openpet/renderer-text-face": minor
---

Breaking: a behavior's step input now carries `attention`, the look the previous tick picked, `Intent` is now a `feel` or a `look`, a creature may declare `intents.look`, and `createState` rejects a behavior named `attention`. The text face is two columns wider. Adds the face profile's `face.gazeX` and `face.gazeY`, attention, the layer that picks where the creature looks, the `look` intent, its targets as `lookTargets`, and its `<look target/>` tag, and the gaze behavior, which moves the eyes there. `Behavior.base` marks a reflex that no claim freezes, and blink is one: it blinks through a yawn. Its gaze cue, off by default and turned on by `gazeShiftThreshold`, brings the pending blink forward on a large gaze shift, replacing it rather than adding one. After a claim releases, no claim on its channels is granted for `claimDefaults.gapMs`. The canvas renderer moves both eyes by gaze, and the text face moves its eyes and mouth a column by `face.gazeX`.
