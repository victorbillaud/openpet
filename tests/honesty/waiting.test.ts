import { describe, expect, test } from "vitest"
import { freezes, honesty } from "./checks.ts"
import { tick, tickHz, ticksOf } from "./observed.ts"

describe("the waiting check", () => {
  const silence = (honesty.silenceMs * tickHz) / 1000
  const moving = (count: number, from = 0) =>
    Array.from({ length: count }, (_, i) => {
      const now = from + i
      const at = tick(now)
      return {
        ...at,
        frame: {
          ...at.frame,
          channels: {
            "face.breath": (now % 240) / 240,
            "face.gazeX": Math.floor(now / 120) % 2 ? 0.3 : -0.3,
            "face.gazeY": 0,
          },
        },
      }
    })

  test("catches frozen frames in a silent stretch", () => {
    const found = freezes(ticksOf(silence + 10), tickHz)
    expect(found.map(({ what }) => what)).toEqual(["breath", "gaze"])
  })

  test("catches frozen frames while a text streams, however short", () => {
    const ticks = ticksOf(400, {}, { input: true, streaming: true })
    expect(freezes(ticks, tickHz).map(({ what }) => what)).toContain("breath")
  })

  test("leaves moving frames alone, and frozen ones in a short silence with no text", () => {
    expect(freezes(moving(silence + 10), tickHz)).toEqual([])
    const short = ticksOf(silence - 1).map((at, i) =>
      i === 0 ? { ...at, input: true } : at
    )
    expect(freezes(short, tickHz)).toEqual([])
  })
})
