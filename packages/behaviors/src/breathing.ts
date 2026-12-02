import { msToTicks, randomInt, type Behavior } from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface BreathingOptions {
  readonly minPeriodMs: number
  readonly maxPeriodMs: number
  readonly inhaleShare: number
}

/** @experimental Provisional values: about 13 to 17 breaths a minute. */
export const breathingDefaults: BreathingOptions = {
  minPeriodMs: 3500,
  maxPeriodMs: 4500,
  inhaleShare: 0.4,
}

interface BreathState {
  readonly seed: number
  readonly tick: number
  readonly inhale: number
  readonly exhale: number
}

/**
 * @experimental Always on: `body.breath` rises from 0 (exhaled) to 1 (inhaled)
 * and back, and each breath draws its own period.
 */
export function breathing(
  options: Partial<BreathingOptions> = {}
): Behavior<BreathState> {
  const { minPeriodMs, maxPeriodMs, inhaleShare } = {
    ...breathingDefaults,
    ...options,
  }
  if (!(minPeriodMs > 0 && minPeriodMs <= maxPeriodMs)) {
    throw new RangeError("Breathing needs 0 < minPeriodMs <= maxPeriodMs.")
  }
  if (!(inhaleShare > 0 && inhaleShare < 1)) {
    throw new RangeError("Breathing needs 0 < inhaleShare < 1.")
  }

  function nextBreath(seed: number, tickHz: number): BreathState {
    const period = randomInt(
      seed,
      msToTicks(minPeriodMs, tickHz),
      msToTicks(maxPeriodMs, tickHz)
    )
    const inhale = Math.max(1, Math.round(period.value * inhaleShare))
    const exhale = Math.max(1, period.value - inhale)
    return { seed: period.seed, tick: 0, inhale, exhale }
  }

  return {
    name: "breathing",
    channels: { "body.breath": { range: [0, 1] } },
    init: nextBreath,
    step(state, tickHz) {
      const { tick, inhale, exhale } = state
      const breath =
        tick < inhale
          ? smoothstep(tick / inhale)
          : 1 - smoothstep((tick - inhale) / exhale)
      return {
        state:
          tick + 1 < inhale + exhale
            ? { ...state, tick: tick + 1 }
            : nextBreath(state.seed, tickHz),
        values: { "body.breath": breath },
      }
    },
  }
}
