# Pitfalls

Mistakes that make a creature look dead, break determinism or desync sound and image. Nothing has cost real debugging time yet. These are the traps the design already names. Add an entry when one costs you an afternoon, with the symptom first.

## Determinism

- **A behavior reads the time.** The creature looks fine but replays differently. Take engine time from the step's arguments.
- **The planning horizon depends on what's attached.** Muting the sound or adding the recorder changes the timeline. The horizon is a constant.
- **A behavior reads another behavior's proposal from this tick.** Reordering behaviors changes the result. Read the previous tick's state.
- **A long gap gets simulated.** A tab wakes after an hour and freezes while it catches up, or replays an hour of blinks. Let affect decay toward baseline and play the wake-up reaction.

## Feel

- **The renderer smooths.** Easing, overshoot and micro-motion disappear, and the creature looks floaty. Feel lives in the channel values. A renderer interpolates only between the last two frames, using the channel's interpolation.
- **Affect jumps.** An intent snaps the face from calm to joy. Affect moves at a capped rate.
- **The creature waits for the agent.** It freezes while the answer is generated. Behaviors run every tick without the agent, and the lifecycle port already says "thinking".

## Frames and events

- **An event is treated like a frame.** A syllable or a blink gets coalesced or skipped when a renderer falls behind. A dropped frame is invisible. An event the runtime drops is a bug. A renderer may skip presenting one only when it was cancelled or arrives too late.
- **Sound plays early.** The mouth opens after the sound, which people notice at once. When unsure of its latency, a renderer aims late.
- **Renderers coordinate.** Two renderers agree on timing by talking to each other. If they must agree, it belongs in the engine.
- **Planned events outlive a hard cut.** A new session starts, or the tab wakes after a long gap, and the creature finishes a syllable planned before it. Cancel planned events on a hard cut. When an answer stops on its own, the syllables already planned still play.

## Agents

- **An intent lands when its token arrives.** The creature looks proud before the babble reaches "done!". Anchor each intent to its place in the text.
- **An intent tag leaks into the displayed text.** The kit strips every tag it parses.
- **An agent sets a channel.** Agents send intents, never channel values.

## Hosts

- **Two writers share one output.** The creature and the agent both write to the terminal and corrupt each other. One writer per output medium per host.
