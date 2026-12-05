import { msToTicks, selectionDefaults } from "@openpet/core"
import type { Played } from "../replay/replay.ts"

/** Provisional: selection's pause, Valve's "just said" facts (motion-and-feel knowledge). */
export const minRepeatGapMs = selectionDefaults.pauseMs

/**
 * Broken record: each play of a reaction within `minRepeatGapMs` of lived
 * time after its last play, or right after itself while another reaction of
 * its pool was eligible.
 */
export function brokenRecord(log: readonly Played[], tickHz: number): Played[] {
  const gap = msToTicks(minRepeatGapMs, tickHz)
  return log.filter((play, i) => {
    const before = log.slice(0, i)
    const last = before
      .filter(({ reaction }) => reaction === play.reaction)
      .at(-1)
    const tooSoon = last !== undefined && play.lived - last.lived < gap
    const again =
      before.at(-1)?.reaction === play.reaction &&
      play.eligible.some((reaction) => reaction !== play.reaction)
    return tooSoon || again
  })
}

/** Re-reacting to one cause: each play after the first that one event triggered. */
export function reReacting(log: readonly Played[]): Played[] {
  return log.filter(
    (play, i) =>
      play.cause !== undefined &&
      log.slice(0, i).some(({ cause }) => cause === play.cause)
  )
}
