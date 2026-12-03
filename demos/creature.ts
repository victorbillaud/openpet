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
    /** Provisional: the user hands over work. Vector's median event. */
    "turn.started": { energy: 0.2 },
    /** Provisional: the work settles. Half of Vector's median event. */
    "turn.ended": { energy: -0.1 },
    /** Provisional: a few calls within a reaction's 15 s add up to about the median event. */
    "tool.started": { energy: 0.05 },
    /** Provisional: a weak signal, since 41% of shell calls only inspect. */
    "tool.succeeded": { pleasantness: 0.05 },
    /** Provisional: Vector's median event. About 92% of tool errors are single. */
    "tool.failed": { pleasantness: -0.2, energy: 0.1 },
    /** Provisional: waiting on the user is not bad news, so energy only. */
    "approval.requested": { energy: 0.3, holdsUntil: ["approval.resolved"] },
    /** Provisional: half of Vector's median event. */
    "approval.resolved": { pleasantness: 0.1 },
  },
}
