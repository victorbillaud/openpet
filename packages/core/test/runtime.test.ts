import type { Frame } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { createRuntime, nextRandom, type Behavior } from "../src/index.ts"

const noise: Behavior<{ seed: number }> = {
  name: "noise",
  channels: { "body.noise": { range: [0, 1] } },
  init: (seed) => ({ seed }),
  step: (state) => {
    const { value, seed } = nextRandom(state.seed)
    return { state: { seed }, values: { "body.noise": value } }
  },
}

function every(stepMs: number, from: number, to: number) {
  return Array.from(
    { length: (to - from) / stepMs + 1 },
    (_, i) => from + i * stepMs
  )
}

function runOn(clock: number[]) {
  const frames: Frame[] = []
  const runtime = createRuntime({
    creature: { behaviors: [noise] },
    seed: 1,
    renderers: [{ render: (frame) => frames.push(frame) }],
  })
  for (const now of clock) runtime.advance(now)
  return frames
}

describe("the runtime", () => {
  test("draws tick zero as soon as it starts", () => {
    expect(runOn([1234]).map((f) => f.tick)).toEqual([0])
  })

  test("runs one tick per tick duration of host time", () => {
    expect(runOn(every(200, 0, 1000))).toHaveLength(61)
  })

  test("gives the same frames however the host jitters below the long gap", () => {
    const steady = every(10, 0, 3000)
    let seed = 99
    const jittered = [0]
    while (jittered.at(-1)! < 3000) {
      const next = nextRandom(seed)
      seed = next.seed
      jittered.push(Math.min(3000, jittered.at(-1)! + next.value * 40))
    }
    expect(runOn(jittered)).toEqual(runOn(steady))
  })

  test("never runs backwards when the host clock repeats", () => {
    expect(runOn([0, 250, 500, 500, 400]).map((f) => f.tick)).toEqual(
      Array.from({ length: 31 }, (_, i) => i)
    )
  })

  test("catches up fully on a host throttled to once a second", () => {
    expect(runOn(every(1000, 0, 10_000))).toHaveLength(601)
  })

  test("ignores a clock reading that isn't a finite number", () => {
    expect(runOn([0, 250, NaN, 500, Infinity, 750, 1000])).toHaveLength(61)
  })

  test("skips a long gap instead of simulating it", () => {
    const frames = runOn([
      ...every(200, 0, 1000),
      ...every(200, 3_601_000, 3_602_000),
    ])
    expect(frames.map((f) => f.tick)).toEqual(
      Array.from({ length: frames.length }, (_, i) => i)
    )
    expect(frames).toHaveLength(61 + 1 + 60)
  })

  test("every renderer gets every frame", () => {
    const a: Frame[] = []
    const b: Frame[] = []
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [
        { render: (frame) => a.push(frame) },
        { render: (frame) => b.push(frame) },
      ],
    })
    for (const now of every(250, 0, 500)) runtime.advance(now)
    expect(a).toHaveLength(31)
    expect(b).toEqual(a)
  })
})
