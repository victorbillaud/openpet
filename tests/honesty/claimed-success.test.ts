import { describe, expect, test } from "vitest"
import { claimedSuccesses } from "./checks.ts"
import { sent, ticksOf } from "./observed.ts"

describe("the claimed-success check", () => {
  const relief = { clip: "relief", pleasant: 0.5, reaction: true }

  test("catches a relief after a failure with no success since", () => {
    const ticks = ticksOf(10, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.failed", id: "t1" }),
      5: { picked: relief },
    })
    expect(claimedSuccesses(ticks).map(({ now }) => now)).toEqual([5])
  })

  test("catches it when another agent's failure is unanswered", () => {
    const ticks = ticksOf(10, {
      0: sent(
        { type: "turn.started", id: "turn1" },
        { type: "turn.started", id: "turn1", agent: "a1" }
      ),
      1: sent({ type: "tool.started", id: "t1", agent: "a1" }),
      2: sent({ type: "tool.failed", id: "t1", agent: "a1" }),
      3: sent({ type: "tool.started", id: "t2" }),
      4: { ...sent({ type: "tool.succeeded", id: "t2" }), picked: relief },
    })
    expect(claimedSuccesses(ticks).map(({ now }) => now)).toEqual([4])
  })

  test("lets a relief through once a tool that started after the failure succeeds, or the turn closes", () => {
    const ticks = ticksOf(12, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.failed", id: "t1" }),
      3: sent({ type: "tool.started", id: "t2" }),
      4: { ...sent({ type: "tool.succeeded", id: "t2" }), picked: relief },
      5: sent({ type: "tool.started", id: "t3" }),
      6: sent({ type: "tool.failed", id: "t3" }),
      7: sent({ type: "turn.ended", id: "turn1" }),
      8: { picked: relief },
    })
    expect(claimedSuccesses(ticks)).toEqual([])
  })

  test("catches it after a success of a tool that started before the failure", () => {
    const ticks = ticksOf(8, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.started", id: "t2" }),
      3: sent({ type: "tool.failed", id: "t2" }),
      4: { ...sent({ type: "tool.succeeded", id: "t1" }), picked: relief },
    })
    expect(claimedSuccesses(ticks).map(({ now }) => now)).toEqual([4])
  })

  test("catches it after a tool that started later only returned", () => {
    const ticks = ticksOf(8, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.failed", id: "t1" }),
      3: sent({ type: "tool.started", id: "t2" }),
      4: { ...sent({ type: "tool.ended", id: "t2" }), picked: relief },
    })
    expect(claimedSuccesses(ticks).map(({ now }) => now)).toEqual([4])
  })

  test("counts a tool id reused after it returned from its new start", () => {
    const ticks = ticksOf(8, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.ended", id: "t1" }),
      3: sent({ type: "tool.failed", id: "t2" }),
      4: sent({ type: "tool.started", id: "t1" }),
      5: { ...sent({ type: "tool.succeeded", id: "t1" }), picked: relief },
    })
    expect(claimedSuccesses(ticks)).toEqual([])
  })

  test("catches it after a duplicate turn start and an end of a turn never started", () => {
    const ticks = ticksOf(8, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.failed", id: "t1" }),
      3: sent({ type: "turn.started", id: "turn1" }),
      4: sent({ type: "turn.ended", id: "turn9" }),
      5: { picked: relief },
    })
    expect(claimedSuccesses(ticks).map(({ now }) => now)).toEqual([5])
  })

  test("lets a relief through once the agent's next turn closes the one that failed", () => {
    const ticks = ticksOf(8, {
      0: sent({ type: "turn.started", id: "turn1" }),
      1: sent({ type: "tool.started", id: "t1" }),
      2: sent({ type: "tool.failed", id: "t1" }),
      3: sent({ type: "turn.started", id: "turn2" }),
      5: { picked: relief },
    })
    expect(claimedSuccesses(ticks)).toEqual([])
  })

  test("leaves a failure outside an open turn, and an unpleasant clip, alone", () => {
    const ticks = ticksOf(6, {
      1: sent({ type: "tool.failed", id: "t1" }),
      2: { picked: relief },
      3: sent({ type: "turn.started", id: "turn1" }),
      4: sent({ type: "tool.failed", id: "t2" }),
      5: { picked: { clip: "wince", pleasant: -0.5, reaction: true } },
    })
    expect(claimedSuccesses(ticks)).toEqual([])
  })
})
