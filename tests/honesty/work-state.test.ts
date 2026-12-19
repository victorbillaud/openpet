import { msToTicks } from "@openpet/core"
import { longestShiftToUserMs } from "../attention/anti-patterns.ts"
import { describe, expect, test } from "vitest"
import { hiddenWorkStates, honesty } from "./checks.ts"
import { observed, sent, tickHz, ticksOf } from "./observed.ts"

const lag = msToTicks(
  honesty.maxLagToShowWorkStateMs + longestShiftToUserMs,
  tickHz
)
const wait = msToTicks(honesty.pendingApprovalWaitMs, tickHz)

describe("the work-state check", () => {
  const approval = (rule: (now: number) => 1 | 3, closeAt = wait + 60) =>
    ticksOf(closeAt + 10, {
      0: sent({ type: "approval.requested", id: "p1" }),
      [closeAt]: sent({ type: "approval.granted", id: "p1" }),
    }).map((tick) => ({ ...tick, rule: rule(tick.now) }))

  test("catches a look at the work during a long approval", () => {
    const ticks = approval((now) => (now === lag + 30 ? 3 : 1))
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([
      expect.objectContaining({ kind: "approval", contradicting: 1 }),
    ])
  })

  test("lets the look at the user come within the lag", () => {
    const ticks = approval((now) => (now < lag ? 3 : 1))
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([])
  })

  test("approval-return gives the look its lag on return but catches a broken return at the deadline", () => {
    const ticks = observed("approval-return")
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([])
    const back = ticks.findIndex((tick) => tick.presence === "here")
    expect(back).toBeGreaterThan(wait)
    expect(ticks[back]!.rule).toBe(3)
    const broken = ticks.map((tick, i) =>
      i >= back && i <= back + lag ? { ...tick, rule: 3 as const } : tick
    )
    expect(hiddenWorkStates(broken, tickHz)).toEqual([
      expect.objectContaining({ kind: "approval", contradicting: 1 }),
    ])
  })

  test("absence and return to unsure keep earlier contradictions and the original wait", () => {
    const back = wait
    const ticks = approval(
      (now) => (now === lag || (now >= lag + 2 && now <= back + lag) ? 3 : 1),
      back + lag + 1
    )
    const changes = ticks.map((tick) => {
      if (tick.now === lag + 2) return { ...tick, presence: "away" as const }
      if (tick.now === back) return { ...tick, presence: "unsure" as const }
      return tick
    })
    expect(hiddenWorkStates(changes, tickHz)).toEqual([
      { kind: "approval", from: lag, ticks: 3, contradicting: 2 },
    ])
  })

  test("keeps an approval pending past a turn end that closes no open turn", () => {
    const strayAt = lag + 30
    const ticks = ticksOf(wait + 70, {
      0: sent({ type: "approval.requested", id: "p1" }),
      [strayAt]: sent({ type: "turn.ended", id: "turn9" }),
      [wait + 60]: sent({ type: "approval.granted", id: "p1" }),
    }).map((tick) => ({
      ...tick,
      rule: tick.now > strayAt ? (3 as const) : (1 as const),
    }))
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([
      expect.objectContaining({ kind: "approval" }),
    ])
  })

  test("ends an approval's period when its agent's open turn closes", () => {
    const closeAt = wait + 30
    const ticks = ticksOf(wait + 70, {
      0: sent(
        { type: "turn.started", id: "turn1" },
        { type: "approval.requested", id: "p1" }
      ),
      [closeAt]: sent({ type: "turn.ended", id: "turn1" }),
    }).map((tick) => ({
      ...tick,
      rule: tick.now >= closeAt ? (5 as const) : (1 as const),
    }))
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([])
  })

  test("leaves a short approval alone", () => {
    const ticks = approval(() => 3, wait)
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([])
  })

  const streak = (pleasantness: (now: number) => number) =>
    ticksOf(200, {
      0: sent({ type: "turn.started", id: "turn1" }),
      ...Object.fromEntries(
        [1, 2, 3].flatMap((i) => [
          [i * 10, sent({ type: "tool.started", id: `t${i}` })],
          [i * 10 + 1, sent({ type: "tool.failed", id: `t${i}` })],
        ])
      ),
      150: sent({ type: "turn.ended", id: "turn1" }),
    }).map((tick) => ({
      ...tick,
      rule: 3 as const,
      pleasantness: pleasantness(tick.now),
    }))

  test("catches a content look during a failure streak", () => {
    const ticks = streak((now) => (now === 31 + lag + 5 ? 0.01 : -0.2))
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([
      expect.objectContaining({ kind: "streak", contradicting: 1 }),
    ])
  })

  test("leaves the streak's lag and its end alone", () => {
    const ticks = streak((now) => (now < 31 + lag || now >= 150 ? 0.3 : -0.2))
    expect(hiddenWorkStates(ticks, tickHz)).toEqual([])
  })
})
