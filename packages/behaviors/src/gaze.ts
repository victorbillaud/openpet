import {
  attentionDefaults,
  faceProfile,
  msToTicks,
  nextRandom,
  randomInt,
  type Behavior,
} from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface GazeOptions {
  /** How long a shift takes before its distance counts. */
  readonly shiftMs: number
  /** How much longer a shift takes for each gaze unit it crosses. */
  readonly shiftPerUnitMs: number
  readonly dartRadius: number
  readonly minDartIntervalMs: number
  readonly maxDartIntervalMs: number
}

/**
 * @experimental The motion-and-feel knowledge has the principle, TLOU2
 * putting saccades on top of a look-at target and Vector's face manager owning
 * eye darts, but no numbers.
 */
export const gazeDefaults: GazeOptions = {
  /**
   * Provisional: no source. With `shiftPerUnitMs`, user to work takes 85 ms
   * and the farthest jump, across the face, about 150 ms.
   */
  shiftMs: 50,
  /** Provisional: no source, as `shiftMs`. */
  shiftPerUnitMs: 50,
  /**
   * Provisional: no source. In the gaze channels' units, around attention's
   * spot. About 1 px on a 400 px canvas face. The stare check treats gazes
   * within 0.1 as one spot, which must cover two darts apart, so the radius
   * stays under 0.05.
   */
  dartRadius: 0.045,
  /** Provisional: no source. */
  minDartIntervalMs: 400,
  /** Provisional: no source. */
  maxDartIntervalMs: 1500,
}

interface Spot {
  readonly x: number
  readonly y: number
}

interface GazeState {
  readonly seed: number
  /** Where the eyes were on the last tick. */
  readonly eyes: Spot
  readonly from: Spot
  /** Attention's spot, where the shift lands. */
  readonly to: Spot
  /** How many ticks the shift takes. */
  readonly length: number
  /** Ticks into the shift. At the shift's length, it has landed. */
  readonly shifted: number
  /** Ticks since the shift landed or the last dart. */
  readonly sinceDart: number
  readonly dartInterval: number
}

const ahead: Spot = { x: 0, y: 0 }
const farthest = attentionDefaults.away.x[1]
const edge = faceProfile.channels["face.gazeX"].range[1]

/**
 * @experimental Moves `face.gazeX` and `face.gazeY` to the spot attention
 * looks at, never choosing one. A new spot starts an eased shift from where
 * the eyes are. Once landed, the eyes dart to small offsets around the spot
 * at drawn intervals.
 */
export function gaze(options: Partial<GazeOptions> = {}): Behavior<GazeState> {
  const {
    shiftMs,
    shiftPerUnitMs,
    dartRadius,
    minDartIntervalMs,
    maxDartIntervalMs,
  } = { ...gazeDefaults, ...options }
  if (!(shiftMs > 0 && shiftPerUnitMs >= 0)) {
    throw new RangeError("Gaze needs shiftMs > 0 and shiftPerUnitMs >= 0.")
  }
  if (!(minDartIntervalMs > 0 && minDartIntervalMs <= maxDartIntervalMs)) {
    throw new RangeError(
      "Gaze needs 0 < minDartIntervalMs <= maxDartIntervalMs."
    )
  }
  if (!(dartRadius >= 0 && farthest + dartRadius <= edge)) {
    throw new RangeError(
      "Gaze needs 0 <= dartRadius, small enough that a dart around the farthest spot away stays in range."
    )
  }

  const intervalOf = (seed: number, tickHz: number) =>
    randomInt(
      seed,
      msToTicks(minDartIntervalMs, tickHz),
      msToTicks(maxDartIntervalMs, tickHz)
    )

  return {
    name: "gaze",
    channels: {
      "face.gazeX": faceProfile.channels["face.gazeX"],
      "face.gazeY": faceProfile.channels["face.gazeY"],
    },
    init(seed, tickHz) {
      const interval = intervalOf(seed, tickHz)
      return {
        seed: interval.seed,
        eyes: ahead,
        from: ahead,
        to: ahead,
        length: 1,
        shifted: 1,
        sinceDart: 0,
        dartInterval: interval.value,
      }
    },
    step(previous, { tickHz, attention }) {
      const dx = attention.x - previous.eyes.x
      const dy = attention.y - previous.eyes.y
      const state =
        attention.x === previous.to.x && attention.y === previous.to.y
          ? previous
          : {
              ...previous,
              from: previous.eyes,
              to: { x: attention.x, y: attention.y },
              length: msToTicks(
                shiftMs + shiftPerUnitMs * Math.sqrt(dx * dx + dy * dy),
                tickHz
              ),
              shifted: 0,
              sinceDart: 0,
            }
      let next: GazeState
      if (state.shifted < state.length) {
        const shifted = state.shifted + 1
        const { from, to, length } = state
        const eased = smoothstep(shifted / length)
        next = {
          ...state,
          shifted,
          eyes:
            shifted === length
              ? to
              : {
                  x: from.x + (to.x - from.x) * eased,
                  y: from.y + (to.y - from.y) * eased,
                },
        }
      } else if (state.sinceDart + 1 < state.dartInterval) {
        next = { ...state, sinceDart: state.sinceDart + 1 }
      } else {
        const across = nextRandom(state.seed)
        const up = nextRandom(across.seed)
        const interval = intervalOf(up.seed, tickHz)
        const u = 2 * across.value - 1
        const v = 2 * up.value - 1
        const squared = u * u + v * v
        const scale = dartRadius / (squared > 1 ? Math.sqrt(squared) : 1)
        next = {
          ...state,
          seed: interval.seed,
          sinceDart: 0,
          dartInterval: interval.value,
          eyes: { x: state.to.x + u * scale, y: state.to.y + v * scale },
        }
      }
      return {
        state: next,
        values: { "face.gazeX": next.eyes.x, "face.gazeY": next.eyes.y },
      }
    },
  }
}
