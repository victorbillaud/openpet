import type { Behavior } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { brighten, relief, wince } from "../src/index.ts"

const tickHz = 60
const neutral = { pleasantness: 0, energy: 0 }
const rest = (channel: string) => (channel === "face.eyeOpenness" ? 1 : 0)

/** Every tick's values, with a cue of `size` on each tick in `cues`. */
function play(
  behavior: Behavior,
  ticks: number,
  cues: Readonly<Record<number, number>>
) {
  let state = behavior.init(1, tickHz)
  return Array.from({ length: ticks }, (_, tick) => {
    const next = behavior.step(state, {
      tickHz,
      holding: false,
      attention: { target: "user", x: 0, y: 0 },
      affect: neutral,
      ...(tick in cues ? { cue: { size: cues[tick]! } } : {}),
    })
    state = next.state
    return next.values
  })
}

const atRest = (values: Readonly<Record<string, number>>) =>
  Object.entries(values).every(([channel, value]) => value === rest(channel))

/** The ticks on which it is away from rest. */
const moving = (frames: readonly Readonly<Record<string, number>>[]) =>
  frames.flatMap((values, tick) => (atRest(values) ? [] : [tick]))

describe.each([wince(), relief(), brighten()])("$name", (behavior) => {
  test("rests until cued", () => {
    expect(moving(play(behavior, 600, {}))).toEqual([])
  })

  test("moves on the cue tick, plays once and stays at rest after", () => {
    const ticks = moving(play(behavior, 600, { 10: 1 }))
    expect(ticks[0]).toBe(10)
    expect(ticks.at(-1)! - ticks[0]!).toBeLessThan(tickHz * 2)
    expect(ticks.length).toBe(ticks.at(-1)! - ticks[0]! + 1)
  })

  test("scales its size, never its timing", () => {
    const small = play(behavior, 200, { 0: 0.5 })
    const large = play(behavior, 200, { 0: 1.5 })
    expect(moving(small)).toEqual(moving(large))
    const grows = small.some((values, tick) =>
      Object.entries(values).some(
        ([channel, value]) =>
          Math.abs(large[tick]![channel]! - rest(channel)) >
          Math.abs(value - rest(channel))
      )
    )
    expect(grows).toBe(true)
  })

  test("never takes the eyes below 0.25, at any size", () => {
    for (const size of [0.5, 1, 1.5]) {
      for (const values of play(behavior, 200, { 0: size })) {
        expect(values["face.eyeOpenness"] ?? 1).toBeGreaterThanOrEqual(0.25)
      }
    }
  })

  test.runIf("face.eyeOpenness" in behavior.channels)(
    "keeps its eyes moving until they are back open, at any size",
    () => {
      for (const size of [0.5, 1, 1.5]) {
        const eyes = play(behavior, 200, { 0: size }).map(
          (values) => values["face.eyeOpenness"]!
        )
        const back = eyes.indexOf(1)
        expect(back).toBeGreaterThan(0)
        for (let tick = 1; tick <= back; tick++) {
          expect(eyes[tick]).not.toBe(eyes[tick - 1])
        }
      }
    }
  )

  test("ignores a cue that arrives while it plays", () => {
    expect(play(behavior, 200, { 0: 1, 20: 1.5 })).toEqual(
      play(behavior, 200, { 0: 1 })
    )
  })
})

test.each([wince(), relief(), brighten()])(
  "$name leaves the breath alone, which breathing and a sigh can fill",
  (behavior) => {
    expect(behavior.channels).not.toHaveProperty("face.breath")
  }
)

test("brighten leaves the eyes alone", () => {
  expect(brighten().channels).not.toHaveProperty("face.eyeOpenness")
})

test("each reaction expresses its direction", () => {
  expect(wince().reaction!.toward.pleasantness).toBeLessThan(0)
  expect(relief().reaction!.toward.pleasantness).toBeGreaterThan(0)
  expect(brighten().reaction!.toward.pleasantness).toBeGreaterThan(0)
})
