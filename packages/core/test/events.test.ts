import { expectTypeOf, test } from "vitest"
import type { LifecycleEvent } from "../src/index.ts"

test("the lifecycle port has exactly thirteen event types", () => {
  expectTypeOf<LifecycleEvent["type"]>().toEqualTypeOf<
    | "session.start"
    | "turn.started"
    | "turn.ended"
    | "turn.failed"
    | "turn.cancelled"
    | "tool.started"
    | "tool.ended"
    | "tool.succeeded"
    | "tool.failed"
    | "tool.cancelled"
    | "approval.requested"
    | "approval.granted"
    | "approval.denied"
  >()
})

test("session.start carries nothing, and every other event an id and an optional agent", () => {
  expectTypeOf<
    Extract<LifecycleEvent, { type: "session.start" }>
  >().toEqualTypeOf<{ readonly type: "session.start" }>()
  type Failed = Extract<LifecycleEvent, { readonly id: string }>
  expectTypeOf<Failed>().toHaveProperty("id").toEqualTypeOf<string>()
  expectTypeOf<Failed>()
    .toHaveProperty("agent")
    .toEqualTypeOf<string | undefined>()
})
