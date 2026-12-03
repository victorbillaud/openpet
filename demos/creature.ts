import { blink, breathing, sigh, yawn } from "@openpet/behaviors"
import type { Creature } from "@openpet/core"

/**
 * Every value is provisional. Magnitudes start from Vector's median emotion
 * event, 0.2 on a −1 to 1 scale (game data, motion-and-feel knowledge). Tool
 * events are sized for agent-integration's real rates: about 3.8 tool calls a
 * working minute, so about 16 s apart on average. 1.6 s is the median gap
 * between any two agent events.
 */
export const creature: Creature = {
  behaviors: [breathing(), blink(), sigh(), yawn()],
  character: {
    /** Provisional: content at rest, since being left alone is normal. */
    baseline: { pleasantness: 0.1, energy: 0 },
    expressiveness: 1,
  },
  appraisal: {
    /**
     * The creature stays lively while a turn runs: the impulse holds until that
     * turn's turn.ended, then eases out like any other.
     */
    "turn.started": {
      /** Provisional: 0.15 keeps a turn's plateau under Vector's median event, measured on the three sessions. */
      energy: 0.15,
      holdsUntil: ["turn.ended"],
      /** Provisional: covers the longest measured turn, 914 s. */
      holdCapMs: 960_000,
    },
    /** Provisional: the work settles. Half of Vector's median event. */
    "turn.ended": { energy: -0.1 },
    /** Provisional: a few calls within a reaction's 15 s add up to about the median event. */
    "tool.started": {
      energy: 0.05,
      /** Provisional: Vector's unscaled 10 s repetition penalty. A recovery longer than the gap between events makes the reaction independent of the rate. */
      recoveryMs: 10_000,
    },
    /** Provisional: a weak signal, since 41% of shell calls only inspect. */
    "tool.succeeded": {
      pleasantness: 0.05,
      /** Provisional: Vector's unscaled 10 s repetition penalty. A recovery longer than the gap between events makes the reaction independent of the rate. */
      recoveryMs: 10_000,
    },
    /** Provisional: one failure reaches neutral from the baseline, and a second within the reaction crosses it. Streaks are the signal (agent-integration rates). */
    "tool.failed": { pleasantness: -0.1, energy: 0.1 },
    /** Provisional: waiting on the user is not bad news, so energy only. */
    "approval.requested": { energy: 0.3, holdsUntil: ["approval.resolved"] },
    /** Provisional: half of Vector's median event. */
    "approval.resolved": { pleasantness: 0.1 },
  },
}
