/**
 * @experimental What an agent stack reports through the lifecycle port. Turn,
 * tool and approval events carry an id, so an end can be matched to its start.
 * Provisional: the final list comes in slice 8.
 */
export type LifecycleEvent =
  | { readonly type: "session.start" }
  | { readonly type: "turn.started"; readonly id: string }
  | { readonly type: "turn.ended"; readonly id: string }
  | { readonly type: "tool.started"; readonly id: string }
  | { readonly type: "tool.succeeded"; readonly id: string }
  | { readonly type: "tool.failed"; readonly id: string }
  | { readonly type: "approval.requested"; readonly id: string }
  | { readonly type: "approval.resolved"; readonly id: string }
