import {
  faceProfile,
  msToTicks,
  nextRandom,
  randomInt,
  type Behavior,
} from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface BreathingOptions {
  readonly minPeriodMs: number
  readonly maxPeriodMs: number
  readonly inhaleShare: number
  readonly minDepth: number
}

/**
 * @experimental Provisional values: about 13 to 17 breaths a minute. The
 * minimum depth is a maintainer's choice with no source.
 */
export const breathingDefaults: BreathingOptions = {
  minPeriodMs: 3500,
  maxPeriodMs: 4500,
  inhaleShare: 0.4,
  minDepth: 0.5,
}

interface BreathState {
  readonly seed: number
  readonly tick: number
  readonly inhale: number
  readonly exhale: number
  readonly depth: number
}

/**
 * @experimental Always on, on the base layer: `face.breath` rises from 0
 * (exhaled) to its depth and back. Each breath draws its own period, and a
 * depth from `minDepth` to 1.
 */
export function breathing(
  options: Partial<BreathingOptions> = {}
): Behavior<BreathState> {
  const { minPeriodMs, maxPeriodMs, inhaleShare, minDepth } = {
    ...breathingDefaults,
    ...options,
  }
  if (!(minPeriodMs > 0 && minPeriodMs <= maxPeriodMs)) {
    throw new RangeError("Breathing needs 0 < minPeriodMs <= maxPeriodMs.")
  }
  if (!(inhaleShare > 0 && inhaleShare < 1)) {
    throw new RangeError("Breathing needs 0 < inhaleShare < 1.")
  }
  if (!(minDepth > 0 && minDepth < 1)) {
    throw new RangeError("Breathing needs 0 < minDepth < 1.")
  }

  function nextBreath(seed: number, tickHz: number): BreathState {
    const period = randomInt(
      seed,
      msToTicks(minPeriodMs, tickHz),
      msToTicks(maxPeriodMs, tickHz)
    )
    const inhale = Math.max(1, Math.round(period.value * inhaleShare))
    const exhale = Math.max(1, period.value - inhale)
    const depth = nextRandom(period.seed)
    return {
      seed: depth.seed,
      tick: 0,
      inhale,
      exhale,
      depth: minDepth + (1 - minDepth) * depth.value,
    }
  }

  return {
    name: "breathing",
    channels: { "face.breath": faceProfile.channels["face.breath"] },
    base: true,
    init: nextBreath,
    step(state, { tickHz }) {
      const { tick, inhale, exhale, depth } = state
      const breath =
        depth *
        (tick < inhale
          ? smoothstep(tick / inhale)
          : 1 - smoothstep((tick - inhale) / exhale))
      return {
        state:
          tick + 1 < inhale + exhale
            ? { ...state, tick: tick + 1 }
            : nextBreath(state.seed, tickHz),
        values: { "face.breath": breath },
      }
    },
  }
}
