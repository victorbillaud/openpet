import { describe, expect, test } from "vitest"
import { cancelsThatReact } from "./checks.ts"
import { sent, ticksOf } from "./observed.ts"

describe("the cancel check, which counts reactions selection plays, not a do's clip", () => {
  test.each([
    [
      "a pleasant impulse from a cancel",
      { born: [{ type: "tool.cancelled", pleasantness: 0.1 }] },
    ],
    [
      "an unpleasant impulse from a denial",
      { born: [{ type: "approval.denied", pleasantness: -0.1 }] },
    ],
    ["a moment fired by a cancel", { fired: ["turn.cancelled"] }],
    [
      "a reaction to a cancel alone",
      { picked: { clip: "flinch", pleasant: -0.5, reaction: true } },
    ],
  ])("catches %s", (_, broken) => {
    const ticks = ticksOf(3, {
      1: { ...sent({ type: "tool.cancelled", id: "t1" }), ...broken },
    })
    expect(cancelsThatReact(ticks).map(({ now }) => now)).toEqual([1])
  })

  test("leaves a do's clip on a tick of cancels alone", () => {
    const ticks = ticksOf(3, {
      1: {
        ...sent({ type: "tool.cancelled", id: "t1" }),
        picked: { clip: "brighten", pleasant: 0.5, reaction: false },
      },
    })
    expect(cancelsThatReact(ticks)).toEqual([])
  })

  test("leaves an energy-only impulse, and a reaction to a failure beside a cancel, alone", () => {
    const ticks = ticksOf(3, {
      1: {
        ...sent(
          { type: "tool.cancelled", id: "t1" },
          { type: "tool.failed", id: "t2" }
        ),
        born: [{ type: "tool.cancelled", pleasantness: 0 }],
        picked: { clip: "flinch", pleasant: -0.5, reaction: true },
      },
    })
    expect(cancelsThatReact(ticks)).toEqual([])
  })
})
