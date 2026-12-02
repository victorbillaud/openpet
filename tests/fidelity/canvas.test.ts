import type { Frame } from "@openpet/contract"
import { blink, breathing, sigh, yawn } from "@openpet/behaviors"
import { createRuntime } from "@openpet/core"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import {
  drawings,
  fakeContext,
  valuesOf,
} from "../../packages/renderer-canvas/test/fake-context.ts"

const tickHz = 60
const tickMs = 1000 / tickHz
const creature = { behaviors: [breathing(), blink(), sigh(), yawn()] }

/**
 * Runs the creature on a display that refreshes at the tick rate: each
 * refresh advances the runtime, then draws. No refresh happens during a stall.
 * Gives each drawn face with the time it was drawn.
 */
function show(
  seed: number,
  seconds: number,
  stall?: { readonly from: number; readonly ms: number }
) {
  let time = 0
  let pending: (() => void)[] = []
  const { context, calls } = fakeContext()
  const renderer = createCanvasRenderer({
    context,
    tickHz,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  const runtime = createRuntime({ creature, seed, renderers: [renderer] })
  const times: number[] = []
  for (let refresh = 0; refresh * tickMs <= seconds * 1000; refresh++) {
    time = refresh * tickMs
    if (stall && time > stall.from && time < stall.from + stall.ms) continue
    runtime.advance(time)
    const due = pending
    pending = []
    for (const draw of due) {
      draw()
      times.push(time)
    }
  }
  return drawings(calls).map((face, i) => ({
    time: times[i]!,
    ...valuesOf(face),
  }))
}

function runsWhere<T>(items: readonly T[], hit: (item: T) => boolean) {
  const runs: number[][] = []
  items.forEach((item, i) => {
    if (!hit(item)) return
    if (i > 0 && hit(items[i - 1]!)) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  return runs
}

const eyesOf = (frame: Frame) => frame.channels["face.eyeOpenness"]!

describe.each([1, 2, 3])(
  "the canvas face over ten minutes, seed %i",
  (seed) => {
    const { frames } = record(creature, { seed, seconds: 600, tickHz })
    const shown = show(seed, 600).slice(0, frames.length)
    const shut = (eyes: number) => eyes < 0.3

    test("draws every time the eyes shut, and nothing more", () => {
      const sent = runsWhere(frames.map(eyesOf), shut)
      const drawn = runsWhere(
        shown.map((values) => values["face.eyeOpenness"]),
        shut
      )
      expect(sent.length).toBeGreaterThan(100)
      expect(drawn).toHaveLength(sent.length)
    })

    test("draws every blink fully closed", () => {
      const closed = frames.flatMap((frame, tick) =>
        eyesOf(frame) === 0 ? [tick] : []
      )
      const eyes = shown.map((values) => values["face.eyeOpenness"])
      for (const tick of closed) {
        expect(Math.min(...eyes.slice(tick - 1, tick + 2))).toBeCloseTo(0, 9)
      }
    })

    test("draws every yawn with the mouth wide", () => {
      const yawns = runsWhere(
        frames,
        (frame) => frame.channels["face.mouthOpenness"]! > 0
      )
      expect(yawns.length).toBeGreaterThan(0)
      for (const run of yawns) {
        const widest = Math.max(
          ...run.map((tick) => shown[tick]?.["face.mouthOpenness"] ?? 0)
        )
        expect(widest).toBeGreaterThan(0.99)
      }
    })
  }
)

describe.each([1, 2, 3])("a stall over a whole blink, seed %i", (seed) => {
  const { frames } = record(creature, { seed, seconds: 30, tickHz })
  const closedTicks = frames.flatMap((frame, tick) =>
    eyesOf(frame) === 0 ? [tick] : []
  )
  // A blink with no other blink for a second after it.
  const closed = closedTicks.find(
    (tick, i) => (closedTicks[i + 1] ?? Infinity) - tick > tickHz
  )!
  const start = closed - 12
  const stall = { from: start * tickMs, ms: 400 }
  const shown = show(seed, 30, stall)

  test("the stall spans the whole blink", () => {
    const blink = runsWhere(frames.map(eyesOf), (eyes) => eyes < 1).find(
      (run) => run.includes(closed)
    )!
    expect(blink[0]! * tickMs).toBeGreaterThan(stall.from)
    expect((blink.at(-1)! + 1) * tickMs).toBeLessThan(stall.from + stall.ms)
  })

  test("still draws the eyes within a tick of closed", () => {
    const nearest = Math.max(
      eyesOf(frames[closed - 1]!),
      eyesOf(frames[closed + 1]!)
    )
    const end = stall.from + stall.ms
    const after = shown.filter(({ time }) => time >= end && time < end + 300)
    expect(after.length).toBeGreaterThan(0)
    const eyes = after.map((values) => values["face.eyeOpenness"])
    expect(Math.min(...eyes)).toBeLessThanOrEqual(nearest)
  })

  test("catches up with the engine within the stall's length", () => {
    const caughtUp = shown.filter(
      ({ time }) => time >= stall.from + 2 * stall.ms + 100
    )
    expect(caughtUp.length).toBeGreaterThan(0)
    for (const drawn of caughtUp) {
      const sent = frames[Math.round(drawn.time / tickMs)]!.channels
      for (const channel of Object.keys(sent)) {
        expect(drawn[channel as keyof typeof drawn]).toBeCloseTo(
          sent[channel]!,
          6
        )
      }
    }
  })
})

test("a failing canvas renderer is detached and everything else keeps running", () => {
  let pending: (() => void)[] = []
  const { context } = fakeContext()
  const renderer = createCanvasRenderer({
    context,
    tickHz,
    now: () => 0,
    requestFrame: (draw) => pending.push(draw),
  })
  const recorded: Frame[] = []
  const errors: unknown[] = []
  const runtime = createRuntime({
    creature,
    seed: 1,
    renderers: [renderer, { render: (frame) => recorded.push(frame) }],
    onRendererError: (error) => errors.push(error),
  })
  const broken = new Error("lost context")
  context.clearRect = () => {
    throw broken
  }
  for (let refresh = 0; refresh < 60; refresh++) {
    runtime.advance(refresh * tickMs)
    const due = pending
    pending = []
    for (const draw of due) draw()
  }
  expect(errors).toEqual([broken])
  expect(recorded).toEqual(
    record(creature, { seed: 1, seconds: 1, tickHz }).frames
  )
})
