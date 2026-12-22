/** @experimental Every lifecycle event type, with any typed outcome in the name. */
export const lifecycleEventTypes = Object.freeze([
  "session.start",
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
] as const)

/**
 * @experimental What an agent stack reports through the lifecycle port.
 * `session.start` carries nothing. Every other event carries the id that
 * matches an end to its start and, for a subagent, its agent: a missing agent
 * means the root. A subagent's run is a turn under its own agent id.
 * Outcomes are typed, never read from text. `tool.succeeded`: the tool
 * returned, and the stack's contract says a result with no error succeeded.
 * `tool.failed`: the stack typed an error, a non-zero exit included. A
 * `*.cancelled`: the user stopped it or denied an approval. `tool.ended`: the
 * tool returned, and nobody typed how it went. It is not a success and answers
 * no failure, and one `tool.failed` may still follow it. A normal turn end is
 * `turn.ended`, never a success.
 */
export type LifecycleEvent =
  | { readonly type: "session.start" }
  | {
      readonly type: Exclude<
        (typeof lifecycleEventTypes)[number],
        "session.start"
      >
      readonly id: string
      readonly agent?: string
    }
