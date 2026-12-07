---
"@openpet/core": minor
"@openpet/contract": patch
---

Babble never repeats a syllable and never overlaps itself. A syllable no longer has the role and the pitch step of the syllable before it, the last one published and not cancelled, whatever utterance or session published it: when the role matches, babble draws the pitch step from the steps left, in one draw. `BabbleState` gains `last`, that syllable's role and pitch step, which a `session.start` keeps and a cancel takes back to the one before. An utterance starts no earlier than the end of the last syllable still sounding, so the opening after a `session.start` no longer overlaps a syllable that had started. The same seed and inputs give other pitch steps than before, and the same roles and lengths.

The `Syllable` doc comment in the contract now says the payload has no variant number: which sound plays within a role is the renderer's choice, and a renderer that picks among recordings must pick repeatably and never play the same one twice in a row.
