import type { Frame } from "@openpet/contract"
import { gazeDefaults } from "@openpet/behaviors"
import { attentionDefaults, msToTicks } from "@openpet/core"

/**
 * Two gazes this close look at one spot: more than two darts apart (0.06),
 * less than the nearest two distinct spots less their darts (0.14).
 */
export const sameSpotRadius = attentionDefaults.minShift / 2

export interface Stare {
  /** The tick of the stretch's first frame. */
  readonly from: number
  /** How many frames it was shown for. */
  readonly shown: number
}

/**
 * Unblinking stare, the `maxGazeHold` half: each stretch where the gaze stays
 * within `sameSpotRadius` of where it started for more than `maxGazeHoldMs`
 * and one gaze shift. It counts the frames, so a hidden range, which produces
 * none, counts for nothing.
 */
export function unblinkingStares(
  frames: readonly Frame[],
  tickHz: number
): Stare[] {
  const longest = msToTicks(
    attentionDefaults.maxGazeHoldMs + gazeDefaults.shiftMs,
    tickHz
  )
  const gaze = (frame: Frame) => ({
    x: frame.channels["face.gazeX"] ?? 0,
    y: frame.channels["face.gazeY"] ?? 0,
  })
  const stares: Stare[] = []
  let start = 0
  for (let i = 1; i <= frames.length; i++) {
    if (i < frames.length) {
      const from = gaze(frames[start]!)
      const at = gaze(frames[i]!)
      const dx = at.x - from.x
      const dy = at.y - from.y
      if (dx * dx + dy * dy <= sameSpotRadius * sameSpotRadius) continue
    }
    if (i - start > longest) {
      stares.push({ from: frames[start]!.tick, shown: i - start })
    }
    start = i
  }
  return stares
}
