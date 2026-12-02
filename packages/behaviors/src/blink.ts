import { msToTicks, randomInt, type Behavior } from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface BlinkOptions {
  readonly minIntervalMs: number
  readonly maxIntervalMs: number
  readonly closeMs: number
  readonly openMs: number
}

/**
 * @experimental Provisional values: 15 blinks a minute on average, each
 * closing faster than it opens.
 */
export const blinkDefaults: BlinkOptions = {
  minIntervalMs: 2000,
  maxIntervalMs: 6000,
  closeMs: 50,
  openMs: 100,
}

interface BlinkState {
  readonly seed: number
  readonly tick: number
  readonly interval: number
}

/**
 * @experimental `body.eyeOpenness` stays at 1 (open), then dips to 0 and back.
 * The interval from one blink's start to the next is drawn within bounds.
 */
export function blink(
  options: Partial<BlinkOptions> = {}
): Behavior<BlinkState> {
  const { minIntervalMs, maxIntervalMs, closeMs, openMs } = {
    ...blinkDefaults,
    ...options,
  }
  if (!(closeMs > 0 && openMs > 0)) {
    throw new RangeError("Blink needs closeMs > 0 and openMs > 0.")
  }
  if (!(minIntervalMs >= closeMs + openMs && minIntervalMs <= maxIntervalMs)) {
    throw new RangeError(
      "Blink needs closeMs + openMs <= minIntervalMs <= maxIntervalMs."
    )
  }

  function nextInterval(seed: number, tickHz: number): BlinkState {
    const interval = randomInt(
      seed,
      msToTicks(minIntervalMs, tickHz),
      msToTicks(maxIntervalMs, tickHz)
    )
    const length = msToTicks(closeMs, tickHz) + msToTicks(openMs, tickHz)
    return {
      seed: interval.seed,
      tick: 0,
      interval: Math.max(interval.value, length),
    }
  }

  return {
    name: "blink",
    channels: { "body.eyeOpenness": { range: [0, 1] } },
    init: nextInterval,
    step(state, tickHz) {
      const close = msToTicks(closeMs, tickHz)
      const open = msToTicks(openMs, tickHz)
      const inBlink = state.tick - (state.interval - close - open)
      const openness =
        inBlink < 0
          ? 1
          : inBlink < close
            ? 1 - smoothstep((inBlink + 1) / close)
            : smoothstep((inBlink - close + 1) / open)
      return {
        state:
          state.tick + 1 < state.interval
            ? { ...state, tick: state.tick + 1 }
            : nextInterval(state.seed, tickHz),
        values: { "body.eyeOpenness": openness },
      }
    },
  }
}
