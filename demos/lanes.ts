import type { Intent } from "@openpet/core"

/** The input types a replay draws, one row each. */
export const lanes: readonly string[] = [
  "session.start",
  "interrupt",
  "turn.started",
  "turn.ended",
  "turn.failed",
  "turn.cancelled",
  "tool.started",
  "tool.ended",
  "tool.succeeded",
  "tool.failed",
  "tool.cancelled",
  "approval.requested",
  "approval.granted",
  "approval.denied",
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
