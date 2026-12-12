import { describe, expect, test } from "vitest"
import { createState, defaultTickHz } from "@openpet/core"
import { creature } from "../../demos/creature.ts"
import { workAfter } from "./checks.ts"
import { observed } from "./observed.ts"

describe("what the checks read", () => {
  test("the look's rule", () => {
    const rules = new Set(observed("look-tags").map(({ rule }) => rule))
    expect([...rules].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  test("pleasantness less the baseline", () => {
    expect(observed("error-streak")[0]!.pleasantness).toBe(0)
    expect(
      Math.min(
        ...observed("error-streak").map(({ pleasantness }) => pleasantness)
      )
    ).toBeLessThan(0)
  })

  test("each clip picked, by selection or by a do, on its tick", () => {
    const picked = observed("do-tags").flatMap(({ picked }) =>
      picked ? [picked] : []
    )
    expect(picked.some(({ reaction }) => reaction)).toBe(true)
    expect(picked.some(({ reaction }) => !reaction)).toBe(true)
    expect(picked.some(({ pleasant }) => pleasant > 0)).toBe(true)
  })

  test("the impulses born and the moments fired, by event type", () => {
    const ticks = observed("error-streak")
    expect(
      ticks.some(({ born }) =>
        born.some(
          ({ type, pleasantness }) => type === "tool.failed" && pleasantness < 0
        )
      )
    ).toBe(true)
    expect(ticks.some(({ fired }) => fired.includes("tool.failed"))).toBe(true)
  })

  test("a fact is fresh by what it says, not by which object holds it", () => {
    const state = createState(creature, { seed: 7, tickHz: defaultTickHz })
    const fact = {
      key: { kind: "moment", name: "recovered" },
      until: 100,
    } as const
    const before = { ...state, memory: [fact] }
    const kept = { ...state, memory: [{ ...fact, key: { ...fact.key } }] }
    const again = { ...state, memory: [{ ...fact, until: 200 }] }
    expect(workAfter({ before, after: kept }).fired).toEqual([])
    expect(workAfter({ before, after: again }).fired).toEqual(["recovered"])
  })

  test("when a text streams and when input comes", () => {
    const ticks = observed("long-answer")
    const streaming = ticks.filter(({ streaming }) => streaming)
    expect(streaming.length).toBeGreaterThan(500)
    expect(streaming.length).toBeLessThan(ticks.length)
    expect(ticks.filter(({ input }) => input).length).toBeLessThan(
      streaming.length
    )
    expect(ticks.filter(({ input }) => !input).length).toBeGreaterThan(0)
  })
})
