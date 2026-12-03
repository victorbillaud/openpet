import {
  faceProfile,
  msToTicks,
  nextRandom,
  randomInt,
  type Behavior,
} from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface SighOptions {
  readonly minIntervalMs: number
  readonly maxIntervalMs: number
  readonly riseMs: number
  readonly fallMs: number
  readonly minDepth: number
  readonly droop: number
}

/**
 * @experimental Provisional values. The interval is a 60 s base, a
 * maintainer's choice with no source above Hades' 40 s median bark cooldown
 * (game data), with Vector's ×0.5 to ×1.5 cooldown jitter (game data). The
 * 1 s rise is Live2D's default fade-in (verified). The fall, the depth and
 * the droop have no source.
 */
export const sighDefaults: SighOptions = {
  minIntervalMs: 30_000,
  maxIntervalMs: 90_000,
  riseMs: 1000,
  fallMs: 2000,
  minDepth: 0.6,
  droop: 0.35,
}

interface SighState {
  readonly seed: number
  readonly tick: number
  readonly interval: number
  readonly depth: number
}

/**
 * @experimental Now and then, a deeper breath on top of breathing, with the
 * eyes drooping by up to `droop`. Each sigh draws its depth, from `minDepth`
 * to 1, and the interval to the next.
 */
export function sigh(options: Partial<SighOptions> = {}): Behavior<SighState> {
  const { minIntervalMs, maxIntervalMs, riseMs, fallMs, minDepth, droop } = {
    ...sighDefaults,
    ...options,
  }
  if (!(riseMs > 0 && fallMs > 0)) {
    throw new RangeError("Sigh needs riseMs > 0 and fallMs > 0.")
  }
  if (!(minIntervalMs > riseMs + fallMs && minIntervalMs <= maxIntervalMs)) {
    throw new RangeError(
      "Sigh needs riseMs + fallMs < minIntervalMs <= maxIntervalMs."
    )
  }
  if (!(minDepth > 0 && minDepth < 1)) {
    throw new RangeError("Sigh needs 0 < minDepth < 1.")
  }
  if (!(droop > 0 && droop < 1)) {
    throw new RangeError("Sigh needs 0 < droop < 1.")
  }

  function nextSigh(seed: number, tickHz: number): SighState {
    const interval = randomInt(
      seed,
      msToTicks(minIntervalMs, tickHz),
      msToTicks(maxIntervalMs, tickHz)
    )
    const depth = nextRandom(interval.seed)
    return {
      seed: depth.seed,
      tick: 0,
      interval: interval.value,
      depth: minDepth + (1 - minDepth) * depth.value,
    }
  }

  return {
    name: "sigh",
    channels: {
      "face.breath": faceProfile.channels["face.breath"],
      "face.eyeOpenness": faceProfile.channels["face.eyeOpenness"],
    },
    init: nextSigh,
    step(state, { tickHz }) {
      const rise = msToTicks(riseMs, tickHz)
      const fall = msToTicks(fallMs, tickHz)
      const inSigh = state.tick - (state.interval - rise - fall)
      const swell =
        inSigh < 0
          ? 0
          : inSigh < rise
            ? smoothstep((inSigh + 1) / rise)
            : 1 - smoothstep((inSigh - rise + 1) / fall)
      return {
        state:
          state.tick + 1 < state.interval
            ? { ...state, tick: state.tick + 1 }
            : nextSigh(state.seed, tickHz),
        values: {
          "face.breath": state.depth * swell,
          "face.eyeOpenness": 1 - droop * swell,
        },
      }
    },
  }
}
