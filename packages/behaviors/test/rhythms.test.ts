import { createState, step, type Behavior, type Creature } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { blink, breathing, gaze, yawn } from "../src/index.ts"

const tickHz = 60

const handed: Parameters<Behavior["step"]>[1] = {
  tickHz,
  holding: false,
  babble: { speaking: false, syllables: [] },
  affect: { pleasantness: 0.1, energy: 0.2 },
  attention: { target: "work", x: 0.5, y: -0.5 },
  breath: 0.625,
  eyeOpenness: 0.375,
  gaze: { x: 0.25, y: -0.125 },
}

test.each([
  ["breathing", breathing(), { "face.breath": 0.625 }],
  ["blink", blink(), { "face.eyeOpenness": 0.375 }],
  ["gaze", gaze(), { "face.gazeX": 0.25, "face.gazeY": -0.125 }],
] as const)(
  "%s draws what it is handed and nothing else",
  (_, drawn, values) => {
    expect(Object.keys(drawn.channels).sort()).toEqual(Object.keys(values))
    expect(drawn.step(drawn.init(1, tickHz), handed)).toEqual({
      state: null,
      values,
    })
  }
)

test("a claim on the breath never stops the breathing", () => {
  const holder: Behavior<null> = {
    name: "holder",
    channels: breathing().channels,
    claims: ["face.breath"],
    init: () => null,
    step: (state, { holding }) => ({
      state,
      values: { "face.breath": 0 },
      ...(!holding && { claim: 10 * tickHz }),
    }),
  }
  const minuteOf = (creature: Creature) => {
    let state = createState(creature, { seed: 1, tickHz })
    let held = 0
    const breaths = []
    for (let tick = 0; tick < 60 * tickHz; tick++) {
      if (Object.hasOwn(state.claims, "holder")) held++
      const next = step(creature, state)
      breaths.push(next.frame.channels["face.breath"])
      state = next.state
    }
    return { held, breaths }
  }
  const claimed = minuteOf({ behaviors: [breathing(), holder] })
  expect(claimed.held).toBeGreaterThan(30 * tickHz)
  expect(claimed.breaths).toEqual(
    minuteOf({ behaviors: [breathing()] }).breaths
  )
})

// Each test steps two creatures through an hour, past the 5 s default on CI.
describe("under a yawn's claim", { timeout: 30_000 }, () => {
  const hour = (creature: Creature) => {
    let state = createState(creature, { seed: 1, tickHz })
    const ticks = []
    for (let tick = 0; tick < 3600 * tickHz; tick++) {
      const yawning = Object.hasOwn(state.claims, "yawn")
      const { frame, state: after } = step(creature, state)
      const { channels } = frame
      ticks.push({
        yawning,
        eyes: channels["face.eyeOpenness"],
        x: channels["face.gazeX"],
        y: channels["face.gazeY"],
      })
      state = after
    }
    return ticks
  }

  test("a gaze shift still cues a blink", () => {
    const behaviors = [blink(), yawn()]
    const cued = hour({ behaviors, blink: { gazeShiftThreshold: 0.73 } })
    const uncued = hour({ behaviors })
    expect(
      cued.some(
        ({ eyes, yawning }, tick) =>
          yawning && eyes === 0 && uncued[tick]!.eyes! > 0
      )
    ).toBe(true)
  })

  test("the gaze is untouched", () => {
    const gazes = (ticks: ReturnType<typeof hour>) =>
      ticks.map(({ x, y }) => ({ x, y }))
    const yawning = hour({ behaviors: [gaze(), yawn()] })
    expect(yawning.some((tick) => tick.yawning)).toBe(true)
    expect(gazes(yawning)).toEqual(gazes(hour({ behaviors: [gaze()] })))
  })
})
