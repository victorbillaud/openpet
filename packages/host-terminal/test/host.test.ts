import type { Frame } from "@openpet/contract"
import { createRuntime, type Behavior } from "@openpet/core"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { createTerminalHost } from "../src/index.ts"

const still: Behavior<null> = {
  name: "still",
  channels: {
    "body.still": { range: [0, 1], blend: "add", interpolation: "linear" },
  },
  init: () => null,
  step: (state) => ({ state, values: { "body.still": 0 } }),
}

function setup() {
  const written: string[] = []
  const frames: Frame[] = []
  const host = createTerminalHost({ write: (text) => written.push(text) })
  const runtime = createRuntime({
    creature: { behaviors: [still] },
    seed: 1,
    renderers: [{ contract: 1, render: (frame) => frames.push(frame) }],
  })
  return { host, runtime, written, frames }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("the terminal host", () => {
  test("ticks the runtime on its clock until stopped", () => {
    const { host, runtime, frames } = setup()
    const { stop } = host.run(runtime)
    vi.advanceTimersByTime(1000)
    expect(frames.length).toBeGreaterThanOrEqual(60)
    expect(frames.length).toBeLessThanOrEqual(62)
    stop()
    const count = frames.length
    vi.advanceTimersByTime(1000)
    expect(frames).toHaveLength(count)
  })

  test("redraws one line in place", () => {
    const { host, written } = setup()
    host.write("(◕‿◕)")
    expect(written).toEqual(["\r(◕‿◕)\x1b[K"])
  })

  test("writes nothing after stop, so a late face never lands on the shell's line", () => {
    const { host, runtime, written } = setup()
    const { stop } = host.run(runtime)
    stop()
    const count = written.length
    host.write("(◕‿◕)")
    expect(written).toHaveLength(count)
  })

  test("keeps writing when an earlier run's stop is called during a later run", () => {
    const { host, runtime, written } = setup()
    const first = host.run(runtime)
    first.stop()
    const second = host.run(runtime)
    first.stop()
    host.write("(◕‿◕)")
    expect(written.at(-1)).toBe("\r(◕‿◕)\x1b[K")
    second.stop()
  })

  test("writes again once it runs again", () => {
    const { host, runtime, written } = setup()
    host.run(runtime).stop()
    const again = host.run(runtime)
    host.write("(◕‿◕)")
    expect(written.at(-1)).toBe("\r(◕‿◕)\x1b[K")
    again.stop()
  })

  test("hides the cursor while running and gives it back on stop", () => {
    const { host, runtime, written } = setup()
    const { stop } = host.run(runtime)
    expect(written[0]).toBe("\x1b[?25l")
    stop()
    expect(written.at(-1)).toBe("\x1b[?25h\n")
  })
})
