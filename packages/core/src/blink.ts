import type { Attention } from "./attention.ts"
import { smoothstep } from "./ease.ts"
import { nextRandom, randomInt } from "./random.ts"
import { checkFinite, msToTicks } from "./time.ts"

/** @experimental */
export interface BlinkOptions {
  readonly minIntervalMs: number
  /**
   * The longest interval, unless one whole blink and an open tick take longer.
   * They can when the options are very short, since `closeMs` and `openMs`
   * each round to whole ticks.
   */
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
export const blinkDefaults: BlinkOptions = Object.freeze({
  minIntervalMs: 2000,
  maxIntervalMs: 6000,
  closeMs: 50,
  openMs: 100,
  doubleChance: 0.1,
  doubleGapMinMs: 250,
  doubleGapMaxMs: 500,
  /**
   * How far attention's spot must jump, in straight-line distance, to bring
   * the pending blink forward. The cue is off by default, so a creature
   * without gaze blinks at its own rhythm.
   */
  gazeShiftThreshold: Infinity,
})

export interface BlinkState {
  readonly seed: number
  readonly tick: number
  readonly interval: number
  readonly second: boolean
  /**
   * How many ticks early the cued blinks came. The next interval that isn't
   * a double's gap grows by it, so the blinks after a cued one keep their time.
   */
  readonly debt?: number
  /** Where attention looked on the last step. */
  readonly spot?: { readonly x: number; readonly y: number }
}

/**
 * The shorter of two draws, or the longer under focus, where blinking falls
 * (motion knowledge). Its spread over the whole interval range keeps blinks
 * from landing on the same point of each breath, even when energy brings the
 * breath's period close to the blink's mean.
 */
function oneOfTwo(
  seed: number,
  min: number,
  max: number,
  focused: boolean
): { value: number; seed: number } {
  const a = randomInt(seed, min, max)
  const b = randomInt(a.seed, min, max)
  return {
    value: focused ? Math.max(a.value, b.value) : Math.min(a.value, b.value),
    seed: b.seed,
  }
}

export function checkBlink(
  {
    minIntervalMs,
    maxIntervalMs,
    closeMs,
    openMs,
    doubleChance,
    doubleGapMinMs,
    doubleGapMaxMs,
    gazeShiftThreshold,
  }: BlinkOptions,
  tickHz: number
): void {
  checkFinite(
    "Blink",
    {
      minIntervalMs,
      maxIntervalMs,
      closeMs,
      openMs,
      doubleGapMinMs,
      doubleGapMaxMs,
    },
    tickHz
  )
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
}

function nextBlink(
  seed: number,
  {
    minIntervalMs,
    maxIntervalMs,
    closeMs,
    openMs,
    doubleChance,
    doubleGapMinMs,
    doubleGapMaxMs,
  }: BlinkOptions,
  tickHz: number,
  canDouble: boolean,
  debt = 0,
  focused = false
): BlinkState {
  const ticks = (ms: number) => msToTicks(ms, tickHz)
  const roll = nextRandom(seed)
  const second = canDouble && roll.value < doubleChance
  const interval = second
    ? randomInt(roll.seed, ticks(doubleGapMinMs), ticks(doubleGapMaxMs))
    : oneOfTwo(roll.seed, ticks(minIntervalMs), ticks(maxIntervalMs), focused)
  const shortest = ticks(closeMs) + ticks(openMs) + 1
  const drawn = Math.max(interval.value, shortest)
  return {
    seed: interval.seed,
    tick: 0,
    interval: second
      ? drawn
      : Math.max(shortest, Math.min(drawn + debt, ticks(maxIntervalMs))),
    second,
    ...(second && debt > 0 ? { debt } : {}),
  }
}

export const initialBlink = (
  seed: number,
  options: BlinkOptions,
  tickHz: number
): BlinkState => nextBlink(seed, options, tickHz, false)

/**
 * The eyes' openness stays at 1 (open), then dips to 0 and back. The interval
 * from one blink's start to the next is drawn within bounds. Sometimes a second
 * blink follows after a short gap, never a third. While attention is on the
 * work, the creature is focused and blinks less: the interval is the longer of
 * two draws instead of the shorter. A large jump of attention's spot brings the
 * pending blink forward to that tick, if the eyes are open and have rested
 * since the last blink, for the shortest interval under focus; otherwise the
 * jump is ignored. The cued blink replaces the pending one: the next blink
 * comes a drawn interval after the pending one was due, and never more than
 * the longest interval after the cued one.
 */
export function stepBlink(
  previous: BlinkState,
  options: BlinkOptions,
  attention: Attention,
  tickHz: number
): { state: BlinkState; eyeOpenness: number } {
  const { minIntervalMs, closeMs, openMs, doubleGapMinMs, gazeShiftThreshold } =
    options
  const close = msToTicks(closeMs, tickHz)
  const open = msToTicks(openMs, tickHz)
  const start = previous.interval - close - open
  const spot = { x: attention.x, y: attention.y }
  const focused = attention.target === "work"
  const dx = spot.x - (previous.spot?.x ?? spot.x)
  const dy = spot.y - (previous.spot?.y ?? spot.y)
  const cued =
    dx * dx + dy * dy > gazeShiftThreshold * gazeShiftThreshold &&
    previous.tick < start &&
    // Rested: the shortest time a double keeps the eyes open, or under
    // focus the shortest interval, each reused with no source of its own.
    previous.tick >=
      msToTicks(
        (focused ? minIntervalMs : doubleGapMinMs) - closeMs - openMs,
        tickHz
      )
  const state = cued
    ? {
        ...previous,
        tick: start,
        debt: (previous.debt ?? 0) + start - previous.tick,
      }
    : previous
  const inBlink = state.tick - start
  const eyeOpenness =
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
            ...nextBlink(
              state.seed,
              options,
              tickHz,
              !state.second,
              state.debt,
              focused
            ),
            spot,
          },
    eyeOpenness,
  }
}
