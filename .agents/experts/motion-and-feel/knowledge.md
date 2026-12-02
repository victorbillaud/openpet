# Motion and feel: knowledge

Part 1 is what holds for any character that should read as alive. Part 2 is how it applies to openpet. Part 3 is the checklist a review walks. The human figures below are reference points from the literature, not openpet's bounds. Those aren't settled.

## 1. What reads as alive

### Timing

- **Nothing is perfectly still.** A character at rest still breathes, shifts and drifts its gaze. A frame that stays identical for long reads as frozen.
- **Nothing is perfectly periodic.** A blink every exactly 3 seconds reads as mechanical. Irregular intervals read as alive. Two periodic motions with a simple ratio between their periods line up and look looped. Periods with no simple ratio, or smooth noise, avoid it.
- **People blink often and irregularly.** Resting adults are commonly cited at around 15 to 20 blinks a minute, each lasting roughly 100 to 400 ms, with rate rising under stress and falling under focus.
- **Resting breathing** is commonly cited at around 12 to 20 breaths a minute for adults, faster with arousal.

### Motion

- **Ease in and out.** Real motion accelerates and decelerates. Linear motion reads as robotic.
- **Anticipation, overshoot, follow-through.** A small move against the direction before a big one, going slightly past the target and settling back, and parts that keep moving after the main motion stops. These are what make motion feel weighty and intentional.
- **Springs.** A damped spring toward a target gives easing and overshoot from two parameters. Critically damped gives the fastest settle with no overshoot. Underdamped overshoots.
- **Smooth noise, not white noise.** Micro-motion from smooth noise (value, Perlin or simplex noise) drifts organically. White noise jitters.
- **Emotion shows in timing as much as in shape.** Higher energy reads as faster, larger and sharper motion. Lower energy reads as slower, smaller and softer motion.

### Sound and image

- **People notice sound leading the image far sooner than sound lagging it.** ITU-R BT.1359 puts the detectability thresholds at about 45 ms of audio lead and about 125 ms of audio lag. Aiming late is the safe side.
- **Output latency is large and varies.** Built-in speakers add tens of milliseconds and wireless headphones around 200 ms.
- **Prosody carries emotion without words.** Pitch height and range, tempo and rhythm convey arousal and valence: excitement tends to raise pitch and speed, sadness to lower and slow them.

### What kills feel

- Smoothing filters in the renderer. They round off overshoot and erase micro-motion.
- Instant transitions between emotional states.
- Frozen frames while waiting on something.
- Several motions synchronized to one beat.

## 2. In openpet

- **Where.** Behaviors live in `packages/behaviors`. Channel metadata lives in `packages/contract`. Reference renderers live in `packages/renderer-canvas` and `packages/renderer-web-audio`. Starter creatures live in `examples/`. What exists, all experimental: breathing and blink in `packages/behaviors`, which count whole ticks and ease with polynomials, and the text-face renderer in `packages/renderer-text-face`. With no mixer yet, each channel has exactly one writer.
- **Feel lives in the engine.** Easing, overshoot and micro-motion are part of the channel values. A renderer interpolates only between the last two frames, using the channel's interpolation, and adds nothing.
- **The mixer.** Each channel has a blend mode: additive, maximum or override by priority. Breathing sits on an additive base layer no behavior can override.
- **Affect** moves at a capped rate and decays toward the creature's baseline. Intents push it, they don't set it.
- **Aliveness invariants:** breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. Bounds can be tuned, not switched off.
- **Renderers** run on their own clock, aim at the presentation time and subtract their own latency, aiming late when unsure. Each reports what it actually displayed, for the fidelity tests.
- **V1 behaviors:** breathing, blink, gaze, startle, babble and wake-up.
- **Not settled:** the blink bounds, the affect rate cap and decay, the interpolation kinds and the full list of blend modes. See [Not settled yet](../../../contributing/architecture.md#not-settled-yet). Use part 1 to argue a value, but don't pick one in a review.

## 3. Review checklist

1. Plot every channel the change touches over a long run. Is there any stretch where nothing moves?
2. Are intervals irregular? Do any two motions line up into a loop?
3. Do transitions ease? Does affect ever jump in a single tick?
4. Can any combination of behaviors or intents override breathing or stop blinking?
5. Does a renderer filter, smooth or delay a channel beyond interpolating between the last two frames?
6. Does sound ever lead the image? Does the renderer subtract its own latency?
7. Does a renderer show only the channels it declares as capabilities, and ignore the rest without failing?
8. After a long gap, does the creature play its wake-up reaction?
