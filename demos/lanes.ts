import type { Intent } from "@openpet/core"

/** The input types a replay draws, one row each. */
export const lanes: readonly string[] = [
  "session.start",
  "turn.started",
  "turn.ended",
  "tool.started",
  "tool.succeeded",
  "tool.failed",
  "approval.requested",
  "approval.resolved",
  "feel",
  "look",
  "do",
]

export function labelOf(intent: Intent): string {
  switch (intent.verb) {
    case "feel":
      return `feel ${intent.emotion} ${intent.level}`
    case "look":
      return `look ${intent.target}`
    case "do":
      return `do ${intent.clip}`
  }
}
