---
"@openpet/core": minor
---

Hosts can report availability with `runtime.presence`. Only the last change reaches the tick in `StepInput.presence`. While the user is away, reactions and babble use their highest chances of silence, even on the first play. Existing utterances finish.

Implementations of `Runtime` now need the method. `EngineState` keeps the current `Presence` across sessions and gaps.

Attention looks at the user during an open text, with breaks, even without babble. Repeated requests leave a look and its breaks intact. User requests lapse after enough time looking at the user without contact. The creature saves an owed look while the user is away. `AttentionState` now requires `speaking` and `engagement`. Rule 6 identifies speaking.
