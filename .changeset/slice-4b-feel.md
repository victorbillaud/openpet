---
"@openpet/core": minor
"@openpet/agent-kit": minor
---

Breaking: `StepInput` now requires `intents`, and `Runtime` gains `express`, which queues an intent for the next tick and drops it at a `session.start` or a skipped gap. Adds the `feel` intent: the SDK's emotions and levels, a creature's declared `intents.feel`, and a feel impulse on the reaction that never moves the mood, refreshes instead of stacking and can't override the observed affect. Adds `createIntentParser` to the agent kit, which strips `feel`, `look` and `do` tags from streamed text, anchors each declared `feel` to its offset in the stripped text and reports what it dropped.
