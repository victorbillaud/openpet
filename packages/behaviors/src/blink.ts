import {
  faceProfile,
  msToTicks,
  nextRandom,
  randomInt,
  type Behavior,
} from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface BlinkOptions {
  readonly minIntervalMs: number
  readonly maxIntervalMs: number
  readonly closeMs: number
  readonly openMs: number
  readonly doubleChance: number
  readonly doubleGapMinMs: number
  readonly doubleGapMaxMs: number
}

/**
 * @experimental Provisional values. The bounds are 4 s with the motion
 * knowledge's ×0.5 to ×1.5 cooldown jitter. Skewed short, intervals average
 * 3.3 s: about 19 blinks a minute with doubles, within its 15 to 20. The skew,
 * the double blink chance and the gaps are a maintainer's choice with no
 * source. The shortest gap keeps the eyes open 100 ms between the two blinks.
 */
export const blinkDefaults: BlinkOptions = {
  minIntervalMs: 2000,
  maxIntervalMs: 6000,
  closeMs: 50,
  openMs: 100,
  doubleChance: 0.1,
  doubleGapMinMs: 250,
  doubleGapMaxMs: 500,
}

interface BlinkState {
  readonly seed: number
  readonly tick: number
  readonly interval: number
  readonly second: boolean
}

/**
 * The shorter of two draws. Its spread over the whole interval range keeps
 * blinks from landing on the same point of each breath, even when energy
 * brings the breath's period close to the blink's mean.
 */
function shorterOfTwo(
  seed: number,
  min: number,
  max: number
): { value: number; seed: number } {
  const a = randomInt(seed, min, max)
  const b = randomInt(a.seed, min, max)
  return { value: Math.min(a.value, b.value), seed: b.seed }
}

/**
 * @experimental A reflex: `face.eyeOpenness` stays at 1 (open), then dips to 0
 * and back, also while another behavior holds the eyes. The interval from one
 * blink's start to the next is drawn within bounds. Sometimes a second blink
 * follows after a short gap, never a third.
 */
export function blink(
  options: Partial<BlinkOptions> = {}
): Behavior<BlinkState> {
  const {
    minIntervalMs,
    maxIntervalMs,
    closeMs,
    openMs,
    doubleChance,
    doubleGapMinMs,
    doubleGapMaxMs,
  } = { ...blinkDefaults, ...options }
  if (!(closeMs > 0 && openMs > 0)) {
    throw new RangeError("Blink needs closeMs > 0 and openMs > 0.")
  }
  if (!(minIntervalMs >= closeMs + openMs && minIntervalMs <= maxIntervalMs)) {
    throw new RangeError(
      "Blink needs closeMs + openMs <= minIntervalMs <= maxIntervalMs."
    )
  }
  if (!(doubleChance > 0 && doubleChance < 1)) {
    throw new RangeError("Blink needs 0 < doubleChance < 1.")
  }
  if (!(
    doubleGapMinMs > closeMs + openMs &&
    doubleGapMinMs <= doubleGapMaxMs &&
    doubleGapMaxMs < minIntervalMs
  )) {
    throw new RangeError(
      "Blink needs closeMs + openMs < doubleGapMinMs <= doubleGapMaxMs < minIntervalMs."
    )
  }

  function nextBlink(
    seed: number,
    tickHz: number,
    canDouble: boolean
  ): BlinkState {
    const ticks = (ms: number) => msToTicks(ms, tickHz)
    const roll = nextRandom(seed)
    const second = canDouble && roll.value < doubleChance
    const interval = second
      ? randomInt(roll.seed, ticks(doubleGapMinMs), ticks(doubleGapMaxMs))
      : shorterOfTwo(roll.seed, ticks(minIntervalMs), ticks(maxIntervalMs))
    const length = ticks(closeMs) + ticks(openMs)
    return {
      seed: interval.seed,
      tick: 0,
      interval: Math.max(interval.value, length + 1),
      second,
    }
  }

  return {
    name: "blink",
    channels: { "face.eyeOpenness": faceProfile.channels["face.eyeOpenness"] },
    base: true,
    init: (seed, tickHz) => nextBlink(seed, tickHz, false),
    step(state, { tickHz }) {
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
            : nextBlink(state.seed, tickHz, !state.second),
        values: { "face.eyeOpenness": openness },
      }
    },
  }
}
