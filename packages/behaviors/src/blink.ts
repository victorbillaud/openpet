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
  readonly gazeShiftThreshold: number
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
  /**
   * Provisional: Evinger et al. (verified, motion-and-feel knowledge) found
   * lid activity with 97% of gaze shifts larger than 33°. The gaze channels
   * have no degree scale, so this is a maintainer's choice in their units,
   * the straight-line distance between the last spot and the new one, set
   * just above the user to work distance, 0.71. User to work and back never
   * blinks. Crossing from one side to the other always does, at 1.0 or more.
   * A shift between straight ahead or the work and a spot away on the same
   * side does only when the spot is far enough. Two spots away on the same
   * side are never far enough, at 0.64 at most.
   */
  gazeShiftThreshold: 0.73,
}

interface BlinkState {
  readonly seed: number
  readonly tick: number
  readonly interval: number
  readonly second: boolean
  /**
   * How many ticks early a cued blink came. The next interval that isn't a
   * double's gap grows by it, so the blinks after a cued one keep their time.
   */
  readonly debt?: number
  /** Where attention looked on the last step. */
  readonly spot?: { readonly x: number; readonly y: number }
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
 * follows after a short gap, never a third. A large jump of attention's spot
 * brings the pending blink forward to that tick, if the eyes are open and
 * have rested since the last blink; otherwise the jump is ignored. The cued
 * blink replaces the pending one: the next blink comes a drawn interval after
 * the pending one was due, and never more than `maxIntervalMs` after the cued
 * one.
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
    gazeShiftThreshold,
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
  if (!(gazeShiftThreshold > 0)) {
    throw new RangeError("Blink needs gazeShiftThreshold > 0.")
  }

  function nextBlink(
    seed: number,
    tickHz: number,
    canDouble: boolean,
    debt = 0
  ): BlinkState {
    const ticks = (ms: number) => msToTicks(ms, tickHz)
    const roll = nextRandom(seed)
    const second = canDouble && roll.value < doubleChance
    const interval = second
      ? randomInt(roll.seed, ticks(doubleGapMinMs), ticks(doubleGapMaxMs))
      : shorterOfTwo(roll.seed, ticks(minIntervalMs), ticks(maxIntervalMs))
    const length = ticks(closeMs) + ticks(openMs)
    const drawn = Math.max(interval.value, length + 1)
    return {
      seed: interval.seed,
      tick: 0,
      interval: second ? drawn : Math.min(drawn + debt, ticks(maxIntervalMs)),
      second,
      ...(second && debt > 0 ? { debt } : {}),
    }
  }

  return {
    name: "blink",
    channels: { "face.eyeOpenness": faceProfile.channels["face.eyeOpenness"] },
    base: true,
    init: (seed, tickHz) => nextBlink(seed, tickHz, false),
    step(previous, { tickHz, attention }) {
      const close = msToTicks(closeMs, tickHz)
      const open = msToTicks(openMs, tickHz)
      const start = previous.interval - close - open
      const spot = { x: attention.x, y: attention.y }
      const dx = spot.x - (previous.spot?.x ?? spot.x)
      const dy = spot.y - (previous.spot?.y ?? spot.y)
      const cued =
        dx * dx + dy * dy > gazeShiftThreshold * gazeShiftThreshold &&
        previous.tick < start &&
        previous.tick >= msToTicks(doubleGapMinMs - closeMs - openMs, tickHz)
      const state = cued
        ? { ...previous, tick: start, debt: start - previous.tick }
        : previous
      const inBlink = state.tick - start
      const openness =
        inBlink < 0
          ? 1
          : inBlink < close
            ? 1 - smoothstep((inBlink + 1) / close)
            : smoothstep((inBlink - close + 1) / open)
      return {
        state:
          state.tick + 1 < state.interval
            ? { ...state, tick: state.tick + 1, spot }
            : {
                ...nextBlink(state.seed, tickHz, !state.second, state.debt),
                spot,
              },
        values: { "face.eyeOpenness": openness },
      }
    },
  }
}
