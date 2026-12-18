import type { Frame } from "@openpet/contract"
import { gazeDefaults } from "@openpet/behaviors"
import {
  attentionDefaults,
  createState,
  step,
  defaultTickHz,
  msToTicks,
  type StepInput,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { workDefaults } from "../../packages/core/src/work.ts"
import {
  longestShiftMs,
  longestShiftToUserMs,
  noContactStares,
  sameSpotRadius,
  stareShiftMs,
  unblinkingStares,
} from "./anti-patterns.ts"

const tickHz = defaultTickHz
const longest = msToTicks(
  attentionDefaults.maxGazeHoldMs + stareShiftMs,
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

describe("the no-contact half", () => {
  const limit = msToTicks(
    15_000 + attentionDefaults.minGazeHoldMs + longestShiftToUserMs,
    tickHz
  )
  const owedLook = msToTicks(
    attentionDefaults.maxGazeHoldMs + longestShiftToUserMs,
    tickHz
  )
  const check = (
    frames: Frame[],
    log: Record<number, Partial<StepInput>> = {}
  ) =>
    noContactStares(
      frames,
      frames.map((_, tick) => ({
        shown: [],
        events: [],
        intents: [],
        skippedTicks: 0,
        ...log[tick],
      })),
      tickHz
    )

  test("allows the minimum hold and one shift to leave, then flags the next frame", () => {
    expect(check(holding(0, limit, 0))).toEqual([])
    expect(check(holding(0, limit + 1, 0))).toEqual([limit])
  })

  const repeatedLooks = () =>
    Array.from({ length: 6 }, (_, i) => [
      ...holding(240 * i, 180, 0),
      ...holding(240 * i + 180, 60, 0.6),
    ]).flat()

  test("catches repeated looks across breaks even though each hold passes", () => {
    const frames = repeatedLooks()
    expect(unblinkingStares(frames, tickHz)).toEqual([])
    expect(check(frames)).toEqual([limit + 300])
    expect(
      check(frames, {
        0: { presence: "here" },
        500: { presence: "here" },
        600: { skippedTicks: 6000 },
      })
    ).toEqual([limit + 300])
    for (const input of [
      { presence: "here" } as const,
      { interrupted: true } as const,
      { events: [{ type: "turn.started", id: "a" } as const] },
    ]) {
      expect(check(frames, { 600: input })).toEqual([])
    }
  })

  test("an unavailable user cannot excuse a stare, even during speech", () => {
    expect(
      check(holding(0, limit + 1, 0), {
        0: { presence: "away", shown: [{ units: 5, ended: false }] },
      })
    ).toEqual([limit])
  })

  test("counts the whole look at exactly one shift and ignores a crossing one tick shorter", () => {
    const shift = msToTicks(longestShiftMs, tickHz)
    const start = limit + tickHz
    const crossing = (length: number) => [
      ...holding(0, limit, 0),
      ...holding(limit, tickHz, 0.6),
      ...holding(start, length, 0),
      ...holding(start + length, tickHz, -0.6),
    ]
    expect(check(crossing(shift - 1))).toEqual([])
    expect(check(crossing(shift))).toEqual([start])
  })

  test("exempts an owed look through the maximum hold and the longest shift onto the user, then counts the next tick", () => {
    const start = limit + tickHz
    const log = { [start]: { shown: [{ units: 1, ended: true }] } }
    const frames = [
      ...holding(0, limit, 0),
      ...holding(limit, tickHz, 0.6),
      ...holding(start, owedLook + 1, 0),
    ]
    expect(check(frames.slice(0, -1), log)).toEqual([])
    expect(check(frames, log)).toEqual([start + owedLook])
  })

  test("leaving ends the exemption on that tick, even within a hold", () => {
    const frames = repeatedLooks()
    const end = { shown: [{ units: 1, ended: true }] }
    expect(check(frames, { 65: { ...end, presence: "away" } })).toEqual([
      limit + 300,
    ])
    expect(check(frames, { 65: end, 66: { presence: "away" } })).toEqual([
      limit + 301,
    ])
  })

  test("a departing gaze pays the debt only with at least one shift left facing the user", () => {
    const shift = msToTicks(longestShiftMs, tickHz)
    const second = limit + tickHz
    const third = second + 2 * tickHz
    const frames = [
      ...holding(0, limit, 0),
      ...holding(limit, tickHz, 0.6),
      ...holding(second, tickHz, 0),
      ...holding(second + tickHz, tickHz, 0.6),
      ...holding(third, tickHz, 0),
    ]
    const end = { shown: [{ units: 1, ended: true }] }
    expect(check(frames, { [limit - shift + 1]: end })).toEqual([third])
    expect(check(frames, { [limit - shift]: end })).toEqual([second + shift])
  })

  test("a shift toward requested work leaves the next genuine look for each text end", () => {
    let state = createState(creature, { seed: 7, tickHz })
    const frames: Frame[] = []
    const inputs: StepInput[] = []
    let paid = 0
    for (let tick = 0; tick < 3360; tick++) {
      const offset = tick % 480
      const input: StepInput = {
        events: [],
        skippedTicks: 0,
        intents: offset === 120 ? [{ verb: "look", target: "work" }] : [],
        shown:
          offset === 1
            ? [{ units: 1, ended: false }]
            : offset === 121
              ? [{ units: 0, ended: true }]
              : [],
      }
      const next = step(creature, state, input)
      const { look } = next.state.attention
      if (look.rule === 4 && look.since === tick) paid++
      state = next.state
      frames.push(next.frame)
      inputs.push(input)
    }
    expect(paid).toBe(7)
    expect(unblinkingStares(frames, tickHz)).toEqual([])
    expect(noContactStares(frames, inputs, tickHz)).toEqual([])
  })

  test("an evicted approval cannot excuse a stare after all others close", () => {
    const ids = Array.from({ length: workDefaults.maxOpen + 1 }, (_, i) =>
      String(i)
    )
    const events = [
      ...ids.map((id) => ({ type: "approval.requested" as const, id })),
      ...ids.slice(1).map((id) => ({ type: "approval.granted" as const, id })),
    ]
    expect(check(holding(0, limit + 1, 0), { 0: { events } })).toEqual([limit])
  })

  test("turn eviction silently drops the oldest turn's approvals too", () => {
    const events = [
      { type: "turn.started", id: "first" } as const,
      { type: "approval.requested", id: "a" } as const,
      ...Array.from({ length: workDefaults.maxOpen }, (_, i) => ({
        type: "turn.started" as const,
        id: "t",
        agent: String(i),
      })),
    ]
    expect(check(holding(0, limit + 1, 0), { 0: { events } })).toEqual([limit])
  })

  test("only a real turn start renews contact", () => {
    const start = { type: "turn.started", id: "a" } as const
    expect(
      check(holding(0, limit + 1, 0), {
        0: { events: [start] },
        500: { events: [start, { ...start, agent: "child" }] },
      })
    ).toEqual([limit])
  })

  test("speech and pending approvals suspend counting without renewing it", () => {
    const frames = holding(0, limit + 1 + 2000 + owedLook, 0)
    const log = {
      500: { shown: [{ units: 5, ended: false }] },
      1500: {
        shown: [{ units: 0, ended: true }],
        events: [{ type: "approval.requested", id: "a" } as const],
      },
      2500: { events: [{ type: "approval.granted", id: "a" } as const] },
    }
    expect(check(frames.slice(0, 2500), log)).toEqual([])
    expect(check(frames, log)).toHaveLength(1)
  })

  test("one genuine owed look is exempt, repeated ones and unmatched ends are not", () => {
    const frames = [
      ...holding(0, 180, 0),
      ...holding(180, 120, 0.6),
      ...holding(300, limit + 1, 0),
    ]
    const text = { shown: [{ units: 1, ended: true }] }
    expect(check(frames, { 0: text })).toEqual([300 + limit])
    expect(
      check(frames, {
        0: {
          events: [
            { type: "turn.started", id: "a" },
            { type: "turn.ended", id: "a" },
          ],
        },
      })
    ).toEqual([300 + limit])
    expect(
      check(frames, {
        0: {
          shown: [{ units: 0, ended: true }],
          events: [{ type: "turn.ended", id: "a" }],
        },
      })
    ).toEqual([120 + limit])
  })
})
