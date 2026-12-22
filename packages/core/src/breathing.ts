import { smoothstep } from "./ease.ts"
import { nextRandom, randomInt } from "./random.ts"
import { checkFinite, msToTicks } from "./time.ts"

/** @experimental */
export interface BreathingOptions {
  readonly minPeriodMs: number
  readonly maxPeriodMs: number
  readonly inhaleShare: number
  readonly minDepth: number
  readonly energyGain: number
  readonly shortestPeriodMs: number
  readonly longestPeriodMs: number
}

/**
 * @experimental Provisional values. `minPeriodMs` and `maxPeriodMs` bound the
 * period each breath draws: about 13 to 17 breaths a minute, within resting
 * breathing's 12 to 20 (motion knowledge). Energy then scales the breath's
 * rate, bounded so the scaled period stays within `shortestPeriodMs` and
 * `longestPeriodMs`: 25 to 10 breaths a minute, a maintainer's choice with
 * no source. Breathing is faster with arousal (motion knowledge), and the
 * energy gain, with no source of its own, spreads it so the bounds are
 * reached at energy 0.46 and -0.25: a working turn's 0.15 breathes about 15%
 * faster, and a pending approval's 0.45 just under the shortest period. The
 * minimum depth is a maintainer's choice with no source.
 */
export const breathingDefaults: BreathingOptions = Object.freeze({
  minPeriodMs: 3500,
  maxPeriodMs: 4500,
  inhaleShare: 0.4,
  minDepth: 0.5,
  energyGain: 1,
  shortestPeriodMs: 2400,
  longestPeriodMs: 6000,
})

interface Drawn {
  readonly seed: number
  readonly depth: number
  /** The period drawn for this breath, in ticks, before energy scales it. */
  readonly drawn: number
  readonly tick: number
}

/** A breath that has started: its pace is set for the whole breath. */
interface Paced extends Drawn {
  readonly inhale: number
  readonly exhale: number
}

export type BreathingState = Drawn | Paced

export function checkBreathing(
  {
    minPeriodMs,
    maxPeriodMs,
    inhaleShare,
    minDepth,
    energyGain,
    shortestPeriodMs,
    longestPeriodMs,
  }: BreathingOptions,
  tickHz: number
): void {
  checkFinite(
    "Breathing",
    { minPeriodMs, maxPeriodMs, shortestPeriodMs, longestPeriodMs },
    tickHz
  )
  if (!(minPeriodMs > 0 && minPeriodMs <= maxPeriodMs)) {
    throw new RangeError("Breathing needs 0 < minPeriodMs <= maxPeriodMs.")
  }
  if (!(shortestPeriodMs <= minPeriodMs && maxPeriodMs <= longestPeriodMs)) {
    throw new RangeError(
      "Breathing needs shortestPeriodMs <= minPeriodMs and maxPeriodMs <= longestPeriodMs."
    )
  }
  if (!(inhaleShare > 0 && inhaleShare < 1)) {
    throw new RangeError("Breathing needs 0 < inhaleShare < 1.")
  }
  if (!(minDepth > 0 && minDepth < 1)) {
    throw new RangeError("Breathing needs 0 < minDepth < 1.")
  }
  if (!(energyGain > 0 && Number.isFinite(energyGain))) {
    throw new RangeError("Breathing needs a finite energyGain > 0.")
  }
}

export function initialBreathing(
  seed: number,
  { minPeriodMs, maxPeriodMs, minDepth }: BreathingOptions,
  tickHz: number
): BreathingState {
  const period = randomInt(
    seed,
    msToTicks(minPeriodMs, tickHz),
    msToTicks(maxPeriodMs, tickHz)
  )
  const depth = nextRandom(period.seed)
  return {
    seed: depth.seed,
    depth: minDepth + (1 - minDepth) * depth.value,
    drawn: period.value,
    tick: 0,
  }
}

function pace(
  drawn: number,
  energy: number,
  {
    minPeriodMs,
    maxPeriodMs,
    inhaleShare,
    energyGain,
    shortestPeriodMs,
    longestPeriodMs,
  }: BreathingOptions,
  tickHz: number
) {
  // The rate is bounded, not the period, so a breath at any energy keeps
  // its drawn spread within the bounds instead of every breath landing on
  // one of them. The floor also keeps lower energy from breathing faster.
  const slowestRate =
    msToTicks(maxPeriodMs, tickHz) / msToTicks(longestPeriodMs, tickHz)
  const fastestRate =
    msToTicks(minPeriodMs, tickHz) / msToTicks(shortestPeriodMs, tickHz)
  const rate = Math.min(
    fastestRate,
    Math.max(slowestRate, 1 + energyGain * energy)
  )
  const period = Math.round(drawn / rate)
  const inhale = Math.max(1, Math.round(period * inhaleShare))
  return { inhale, exhale: Math.max(1, period - inhale) }
}

/**
 * The breath rises from 0 (exhaled) to its depth and back. Each breath draws
 * its own period, and a depth from `minDepth` to 1. When it starts, it reads
 * the shown energy once and breathes faster when it is higher, never changing
 * speed partway.
 */
export function stepBreathing(
  state: BreathingState,
  options: BreathingOptions,
  energy: number,
  tickHz: number
): { state: BreathingState; breath: number } {
  const { inhale, exhale } =
    "inhale" in state ? state : pace(state.drawn, energy, options, tickHz)
  const { tick, depth } = state
  const breath =
    depth *
    (tick < inhale
      ? smoothstep(tick / inhale)
      : 1 - smoothstep((tick - inhale) / exhale))
  return {
    state:
      tick + 1 < inhale + exhale
        ? { ...state, inhale, exhale, tick: tick + 1 }
        : initialBreathing(state.seed, options, tickHz),
    breath,
  }
}
