import type { Frame } from "@openpet/contract"
import { gazeDefaults } from "@openpet/behaviors"
import {
  attentionDefaults,
  msToTicks,
  type StepInput,
  type Presence,
} from "@openpet/core"
import { workDefaults } from "../../packages/core/src/work.ts"

/**
 * Two gazes this close look at one spot: more than two darts apart (0.09),
 * less than the nearest two distinct spots less their darts (0.11).
 */
export const sameSpotRadius = attentionDefaults.minShift / 2

const shiftMsOver = (distance: number) =>
  gazeDefaults.shiftMs + gazeDefaults.shiftPerUnitMs * distance
const { away } = attentionDefaults

/**
 * The longest gaze shift: between the farthest spots away on either side,
 * each off by a dart.
 */
export const longestShiftMs = shiftMsOver(
  Math.hypot(2 * away.x[1], away.y[1] - away.y[0]) + 2 * gazeDefaults.dartRadius
)

/**
 * The most of the shifts into and out of a look that stays within
 * `sameSpotRadius` of it: a shift between the nearest two spots. A longer
 * shift spends less time near either end.
 */
export const stareShiftMs = shiftMsOver(attentionDefaults.minShift)

/**
 * The longest gaze shift onto the user: from the farthest spot away, off by a
 * dart.
 */
export const longestShiftToUserMs = shiftMsOver(
  Math.hypot(away.x[1], Math.max(-away.y[0], away.y[1])) +
    gazeDefaults.dartRadius
)

export interface Stare {
  /** The tick of the stretch's first frame. */
  readonly from: number
  /** How many frames it was shown for. */
  readonly shown: number
}

/**
 * Unblinking stare, the `maxGazeHold` half: each stretch where the gaze stays
 * within `sameSpotRadius` of where it started for more than `maxGazeHoldMs`
 * and `stareShiftMs`. It counts the frames, so a hidden range, which
 * produces none, counts for nothing.
 */
export function unblinkingStares(
  frames: readonly Frame[],
  tickHz: number
): Stare[] {
  const longest = msToTicks(
    attentionDefaults.maxGazeHoldMs + stareShiftMs,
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

export function textStates(inputs: readonly StepInput[]) {
  let open = false
  return inputs.map((input) => {
    if (
      input.interrupted ||
      input.events.some((e) => e.type === "session.start")
    )
      open = false
    let ended = false
    for (const segment of input.shown) {
      open ||= segment.units > 0
      if (segment.ended && open) {
        open = false
        ended = input.skippedTicks === 0
      }
    }
    return { open, ended }
  })
}

/** First excess frame after each connection, from the input log and gaze alone. */
export function noContactStares(
  frames: readonly Frame[],
  inputs: readonly StepInput[],
  tickHz: number
): number[] {
  const ticks = (ms: number) => msToTicks(ms, tickHz)
  const shift = ticks(longestShiftMs)
  const landing = ticks(longestShiftToUserMs)
  const limit =
    ticks(attentionDefaults.noContactTimeoutMs) +
    ticks(attentionDefaults.minGazeHoldMs) +
    landing
  const longest = ticks(attentionDefaults.maxGazeHoldMs) + landing
  const texts = textStates(inputs)
  const turns = new Map<string, string>()
  const approvals = new Map<string, string>()
  const closeTurn = (agent: string) => {
    turns.delete(agent)
    for (const [key, owner] of approvals) {
      if (agent === owner) approvals.delete(key)
    }
  }
  const stares: number[] = []
  let presence: Presence = "unsure"
  let owed = false
  let exempt = 0
  let spent = 0

  const facing = frames.map(({ channels }) => {
    const dx = channels["face.gazeX"]! - attentionDefaults.user.x
    const dy = channels["face.gazeY"]! - attentionDefaults.user.y
    return dx * dx + dy * dy <= sameSpotRadius * sameSpotRadius
  })
  // A shift between two spots away can cross the user without landing there.
  let through = 0
  let crossing = false
  for (const [i, input] of inputs.entries()) {
    const wake = input.skippedTicks > 0
    if (wake && presence !== "away") owed = false
    if (input.interrupted || (input.presence === "here" && presence !== "here"))
      spent = 0
    presence = input.presence ?? presence
    for (const event of input.events) {
      if (event.type === "session.start") {
        turns.clear()
        approvals.clear()
        owed = false
        continue
      }
      const agent = event.agent ?? ""
      switch (event.type) {
        case "turn.started":
          if (turns.get(agent) === event.id) break
          if (!agent) spent = 0
          if (turns.has(agent)) closeTurn(agent)
          turns.set(agent, event.id)
          if (turns.size > workDefaults.maxOpen)
            closeTurn(turns.keys().next().value!)
          break
        case "turn.ended":
        case "turn.failed":
        case "turn.cancelled":
          if (turns.get(agent) !== event.id) break
          closeTurn(agent)
          if (!turns.size && !wake) owed = true
          break
        case "approval.requested":
          approvals.set(JSON.stringify([agent, event.id]), agent)
          if (approvals.size > workDefaults.maxOpen)
            approvals.delete(approvals.keys().next().value!)
          break
        case "approval.granted":
        case "approval.denied":
          approvals.delete(JSON.stringify([agent, event.id]))
          break
      }
    }
    const text = texts[i]!
    owed ||= text.ended
    if (!facing[i]) continue
    if (i >= through) {
      through = i + 1
      while (facing[through]) through++
      crossing = through - i < shift
    }
    if (crossing) continue
    if (presence !== "away") {
      if (approvals.size || text.open) continue
      if (owed && !turns.size && through - i >= shift) {
        owed = false
        exempt = Math.min(through, i + longest)
      }
    } else exempt = 0
    if (i < exempt) continue
    if (++spent === limit + 1) stares.push(frames[i]!.tick)
  }
  return stares
}
