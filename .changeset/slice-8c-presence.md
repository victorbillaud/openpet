---
"@openpet/core": minor
---

Hosts can report availability with `runtime.presence`. Only the last change reaches the tick in `StepInput.presence`. While the user is away, reactions and babble use their highest chances of silence, even on the first play. Existing utterances finish.

Implementations of `Runtime` now need the method. `EngineState` keeps the current `Presence` across sessions and gaps.
