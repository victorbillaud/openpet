import type { Frame, Renderer } from "@openpet/contract"
import { createRuntime, type Behavior } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { createWebHost } from "../src/index.ts"

const still: Behavior<null> = {
  name: "still",
  channels: {
    "body.still": { range: [0, 1], blend: "add", interpolation: "linear" },
  },
  init: () => null,
  step: (state) => ({ state, values: { "body.still": 0 } }),
}

/** A callback requested during `frame` runs at the next `frame`, as in a browser. */
function fakeDisplay() {
  let clock = 0
  let nextId = 1
  let queue = new Map<number, () => void>()
  const cancelled: number[] = []
  return {
    now: () => clock,
    requestFrame(callback: () => void) {
      queue.set(nextId, callback)
      return nextId++
    },
    cancelFrame(id: number) {
      cancelled.push(id)
      queue.delete(id)
    },
    cancelled,
    pending: () => [...queue.keys()],
    frame(at: number) {
      clock = at
      const due = queue
      queue = new Map()
      for (const callback of due.values()) callback()
    },
  }
}

function setup(display = fakeDisplay(), renderers: Renderer[] = []) {
  const frames: Frame[] = []
  const host = createWebHost(display)
  const runtime = createRuntime({
    creature: { behaviors: [still] },
    seed: 1,
    renderers: [
      { contract: 1, render: (frame) => frames.push(frame) },
      ...renderers,
    ],
  })
  return { display, host, runtime, frames }
}

describe("the web host", () => {
  test("draws tick zero as soon as it runs, before any display frame", () => {
    const { host, runtime, frames } = setup()
    host.run(runtime)
    expect(frames.map((frame) => frame.tick)).toEqual([0])
  })

  test("advances the runtime on every display frame, on its clock", () => {
    const { display, host, runtime, frames } = setup()
    host.run(runtime)
    for (let i = 1; i <= 60; i++) display.frame((i * 1000) / 60)
    expect(frames).toHaveLength(61)
    for (let i = 0; i < 10; i++) display.frame(1000)
    expect(frames, "no time passed, so no tick").toHaveLength(61)
  })

  test("stop cancels the pending frame", () => {
    const { display, host, runtime, frames } = setup()
    const { stop } = host.run(runtime)
    display.frame(1000 / 60)
    const pending = display.pending()
    stop()
    expect(display.cancelled).toEqual(pending)
    const count = frames.length
    for (let i = 2; i <= 60; i++) display.frame((i * 1000) / 60)
    expect(frames).toHaveLength(count)
  })

  test("a renderer with its own frame loop draws the frames of the same display frame", () => {
    const display = fakeDisplay()
    const drawn: number[] = []
    let latest = -1
    let looping = false
    function draw() {
      drawn.push(latest)
      display.requestFrame(draw)
    }
    const { host, runtime, frames } = setup(display, [
      {
        contract: 1,
        render(frame) {
          latest = frame.tick
          if (looping) return
          looping = true
          display.requestFrame(draw)
        },
      },
    ])
    host.run(runtime)
    for (let i = 1; i <= 10; i++) {
      display.frame((i * 1000) / 60)
      expect(drawn.at(-1)).toBe(frames.at(-1)!.tick)
    }
  })

  test("stops ticking when the runtime throws, so no display frame throws again", () => {
    const display = fakeDisplay()
    let advances = 0
    const failing = {
      tickHz: 60,
      advance() {
        advances++
        throw new Error("a behavior wrote NaN")
      },
      send() {},
      express() {},
      showText() {},
      endText() {},
      presence() {},
      interrupt() {},
    }
    expect(() => createWebHost(display).run(failing)).toThrow(/NaN/)
    expect(display.pending()).toEqual([])
    for (let i = 1; i <= 5; i++) display.frame((i * 1000) / 60)
    expect(advances).toBe(1)
  })
})
