---
"@openpet/core": minor
"@openpet/behaviors": minor
"@openpet/renderer-text-face": minor
"@openpet/renderer-web-audio": minor
---

Feel tuning. Every new value is provisional.

- `smile` eases `face.mouthCurve` into a new `limit`, 0.7 by default, instead of clamping it at ±1. The curve follows the gain up to twice the limit less 1 and reaches the limit with a flat slope where the gain alone would reach the edge. A limit at or past the edge, or under half of it, throws.
- A long approval calms down: once a pending approval passes its hold cap, its agent's turn stops holding energy up, and a grant or a denial holds the turn again with a fresh cap. Attention is unchanged.
- A remembered event holds a feel back: the fact of an event a moment counts binds a feel against its appraisal, at least by the creature's "slightly", until the fact expires or a moment releases it, not only while its impulse lives. With feels, a creature's moments now change its timeline before any of them fires.
- `attentionDefaults.approvalLookMs` is new: while an approval waits, a look at the user lasts 3 to 4 s instead of 1 to 4 s, so the creature looks away about 12 times a minute instead of 15.
- `gaze` times each shift by its distance: `shiftMs` is now 50 ms before distance counts, and the new `shiftPerUnitMs` adds 50 ms per gaze unit, so user to work takes 85 ms and the farthest jump about 150 ms instead of 100 ms for any jump. Darts reach 0.045 from the spot instead of 0.03.
- The web audio voice's loudness follows energy more: a factor of 4 per unit of energy, ±12 dB whatever the energy gain, instead of 1.5, ±3.5 dB, so a waiting approval's energy sounds about 5 dB louder than the baseline. A note's peak stops at 0.65, so the filter's resonance never takes it past full scale, at any volume.
- The text face opens the mouth from 0.15 instead of 0.3, so every syllable lipsync plays shows an open mouth at any energy. Lipsync's parted rest, 0.04, stays closed.
- `breathing`'s `energyGain` drops from 2 to 1, so a working turn and a pending approval no longer breathe at the fastest bound.
- A feel sizes a play within the new `clipDefaults.sizeBounds`, 0.75 to 1.25 instead of 0.5 to 1.5, and `clipDefaults.factorBounds` narrows from 0.85–1.15 to 0.9–1.1.
- `blink` blinks less under focus: while attention is on the work, each interval is the longer of two draws instead of the shorter, and a gaze cue needs the shortest interval of rest instead of a double's gap. The bounds don't change.
- `blink`: a gaze cue inside a double blink's gap adds to the debt the gap carries instead of replacing it, so blinks after a cued double keep their time.
