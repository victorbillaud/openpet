import type { Frame } from "@openpet/contract"
import { gazeDefaults } from "@openpet/behaviors"
import { attentionDefaults, defaultTickHz, msToTicks } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { sameSpotRadius, unblinkingStares } from "./anti-patterns.ts"

const tickHz = defaultTickHz
const longest = msToTicks(
  attentionDefaults.maxGazeHoldMs + gazeDefaults.shiftMs,
  tickHz
)

/** Frames that hold the gaze at `x`, `y` for `count` ticks from `from`. */
const holding = (from: number, count: number, x: number, y = 0): Frame[] =>
  Array.from({ length: count }, (_, i) => ({
    tick: from + i,
    timeMs: ((from + i) * 1000) / tickHz,
    channels: { "face.gazeX": x, "face.gazeY": y },
  }))

describe("the unblinking stare check", () => {
  test("lies between two darts apart and the nearest two spots less their darts", () => {
    expect(sameSpotRadius).toBeGreaterThan(2 * gazeDefaults.dartRadius)
    expect(sameSpotRadius).toBeLessThan(
      attentionDefaults.minShift - 2 * gazeDefaults.dartRadius
    )
  })

  test("catches a gaze held on one spot one tick longer than the longest look and a shift", () => {
    const frames = [
      ...holding(0, longest + 1, 0.5, -0.5),
      ...holding(longest + 1, 30, 0),
    ]
    expect(unblinkingStares(frames, tickHz)).toEqual([
      { from: 0, shown: longest + 1 },
    ])
  })

  test("lets a gaze hold one spot for exactly the longest look and a shift", () => {
    const frames = [...holding(0, longest, 0.5), ...holding(longest, 30, 0)]
    expect(unblinkingStares(frames, tickHz)).toEqual([])
  })

  test("counts darts within the radius as the same spot", () => {
    const frames = holding(0, longest + 1, 0).map((frame, i) => ({
      ...frame,
      channels: { "face.gazeX": i % 2 === 0 ? 0 : sameSpotRadius * 0.99 },
    }))
    expect(unblinkingStares(frames, tickHz)).toHaveLength(1)
  })

  test("counts a move past the radius as a new spot", () => {
    const frames = holding(0, longest + 1, 0).map((frame, i) => ({
      ...frame,
      channels: { "face.gazeX": i < longest / 2 ? 0 : sameSpotRadius * 1.01 },
    }))
    expect(unblinkingStares(frames, tickHz)).toEqual([])
  })

  test("counts shown frames only: a skipped gap inside a hold adds nothing", () => {
    const frames = [
      ...holding(0, longest / 2, 0.5),
      ...holding(10_000, longest / 2, 0.5),
    ]
    expect(unblinkingStares(frames, tickHz)).toEqual([])
  })
})
