import { faceProfile, msToTicks, randomInt, type Behavior } from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface YawnOptions {
  readonly minIntervalMs: number
  readonly maxIntervalMs: number
  readonly fadeInMs: number
  readonly holdMs: number
  readonly fadeOutMs: number
  readonly eyeOpenness: number
  readonly mouthOpenness: number
}

/**
 * @experimental Provisional values. The wait is a 120 s base, a maintainer's
 * choice with no source above Hades' 40 s median bark cooldown (game data),
 * with Vector's ×0.5 to ×1.5 cooldown jitter (game data). The 1 s fades are
 * Live2D's default fade-in and fade-out (verified). The hold, the eyes and
 * the mouth have no source. The mouth keeps widening to fully open through
 * the hold, Lasseter's moving hold (verified).
 */
export const yawnDefaults: YawnOptions = {
  minIntervalMs: 60_000,
  maxIntervalMs: 180_000,
  fadeInMs: 1000,
  holdMs: 2000,
  fadeOutMs: 1000,
  eyeOpenness: 0.1,
  mouthOpenness: 0.85,
}

type YawnState =
  | {
      readonly phase: "waiting"
      readonly seed: number
      readonly countdown: number
    }
  | { readonly phase: "asking"; readonly seed: number }
  | { readonly phase: "yawning"; readonly seed: number; readonly tick: number }

const face = (eyes: number, mouth: number) => ({
  "face.eyeOpenness": eyes,
  "face.mouthOpenness": mouth,
})

/**
 * @experimental Now and then, the eyes nearly close and the mouth opens wide,
 * then both return to rest. It claims both channels for the whole yawn, so
 * other behaviors that write them wait. Blink is a reflex, so it goes on
 * blinking.
 */
export function yawn(options: Partial<YawnOptions> = {}): Behavior<YawnState> {
  const {
    minIntervalMs,
    maxIntervalMs,
    fadeInMs,
    holdMs,
    fadeOutMs,
    eyeOpenness,
    mouthOpenness,
  } = { ...yawnDefaults, ...options }
  if (!(fadeInMs > 0 && holdMs > 0 && fadeOutMs > 0)) {
    throw new RangeError("Yawn needs fadeInMs, holdMs and fadeOutMs > 0.")
  }
  if (!(minIntervalMs > 0 && minIntervalMs <= maxIntervalMs)) {
    throw new RangeError("Yawn needs 0 < minIntervalMs <= maxIntervalMs.")
  }
  if (!(eyeOpenness >= 0 && eyeOpenness < 1)) {
    throw new RangeError("Yawn needs 0 <= eyeOpenness < 1.")
  }
  if (!(mouthOpenness > 0 && mouthOpenness < 1)) {
    throw new RangeError("Yawn needs 0 < mouthOpenness < 1.")
  }

  function wait(seed: number, tickHz: number): YawnState {
    const countdown = randomInt(
      seed,
      msToTicks(minIntervalMs, tickHz),
      msToTicks(maxIntervalMs, tickHz)
    )
    return {
      phase: "waiting",
      seed: countdown.seed,
      countdown: countdown.value,
    }
  }

  return {
    name: "yawn",
    channels: {
      "face.eyeOpenness": faceProfile.channels["face.eyeOpenness"],
      "face.mouthOpenness": faceProfile.channels["face.mouthOpenness"],
    },
    claims: ["face.eyeOpenness", "face.mouthOpenness"],
    init: wait,
    step(state, { tickHz, holding }) {
      if (state.phase === "waiting") {
        return {
          state:
            state.countdown > 1
              ? { ...state, countdown: state.countdown - 1 }
              : { phase: "asking", seed: state.seed },
          values: face(1, 0),
        }
      }
      const fadeIn = msToTicks(fadeInMs, tickHz)
      const hold = msToTicks(holdMs, tickHz)
      const fadeOut = msToTicks(fadeOutMs, tickHz)
      const length = fadeIn + hold + fadeOut
      if (!holding) return { state, values: face(1, 0), claim: length }

      const tick = state.phase === "yawning" ? state.tick : 0
      const shut = (amount: number) => 1 - (1 - eyeOpenness) * amount
      let values
      if (tick < fadeIn) {
        const amount = smoothstep((tick + 1) / fadeIn)
        values = face(shut(amount), mouthOpenness * amount)
      } else if (tick < fadeIn + hold) {
        const widening = smoothstep((tick - fadeIn + 1) / hold)
        values = face(eyeOpenness, 1 - (1 - mouthOpenness) * (1 - widening))
      } else {
        const amount = 1 - smoothstep((tick - fadeIn - hold + 1) / fadeOut)
        values = face(shut(amount), amount)
      }
      return {
        state:
          tick + 1 < length
            ? { phase: "yawning", seed: state.seed, tick: tick + 1 }
            : wait(state.seed, tickHz),
        values,
      }
    },
  }
}
