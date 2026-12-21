import { blink, breathing, gaze, lipsync, smile } from "@openpet/behaviors"
import type { Creature } from "@openpet/core"

/** @experimental */
export const creature: Creature = {
  behaviors: [breathing(), blink(), gaze(), smile(), lipsync()],
  babble: true,
  appraisal: {
    "turn.started": {
      energy: 0.15,
      holdsUntil: ["turn.ended", "turn.failed", "turn.cancelled"],
    },
    "tool.started": { energy: 0.08 },
    "tool.succeeded": { pleasantness: 0.12 },
    "tool.failed": { pleasantness: -0.15, energy: 0.12 },
    "turn.failed": { pleasantness: -0.1 },
  },
  intents: {
    feel: ["curious", "pleased", "concerned"],
    look: ["user", "work"],
    emoji: "default",
  },
}
