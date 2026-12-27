import { agentChannels, type Frame } from "@openpet/contract"
import { createState, msToTicks, step } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { agentDefaults } from "../../packages/core/src/agent.ts"
import { loadFixture, perFixture, stepInputsOf } from "../replay/replay.ts"

const tickHz = 60
const steepestSmoothstep = 1.5
const upPerTick = steepestSmoothstep / msToTicks(agentDefaults.riseMs, tickHz)
const downPerTick = steepestSmoothstep / msToTicks(agentDefaults.fallMs, tickHz)

const framesOf = perFixture((name) => {
  const creature = { behaviors: [] }
  let state = createState(creature, { seed: 7, tickHz })
  const frames: Frame[] = []
  for (const input of stepInputsOf(creature, loadFixture(name), tickHz)) {
    const next = step(creature, state, input)
    state = next.state
    frames.push(next.frame)
  }
  return frames
})

const lines = Object.keys(agentChannels)

const fixtures = [
  "approval-wait",
  "hidden-tab",
  "interrupt",
  "unclosed-tool",
  "real-recording",
  "text-across-hidden-tab",
]

describe.each(fixtures)("the agent's state over %s", (name) => {
  test("never jumps on any channel, and stays within its range", () => {
    const wrong: string[] = []
    let before: Frame | undefined
    for (const frame of framesOf(name)) {
      const lived = before
        ? ((frame.timeMs - before.timeMs) * tickHz) / 1000
        : 1
      for (const line of lines) {
        const value = frame.channels[line]!
        const moved = value - (before?.channels[line] ?? 0)
        const jumps =
          moved > upPerTick * lived + 1e-12 ||
          moved < -downPerTick * lived - 1e-12
        if (jumps || !(value >= 0 && value <= 1)) {
          wrong.push(`${line} moves by ${moved} to ${value} on ${frame.tick}`)
        }
      }
      before = frame
    }
    expect(framesOf(name).length).toBeGreaterThan(0)
    expect(wrong).toEqual([])
  })
})

test("the fixtures bring every channel of the agent's state to 1 and back to 0", () => {
  for (const line of lines) {
    const full = fixtures.filter((name) => {
      const values = framesOf(name).map(({ channels }) => channels[line]!)
      return values.includes(1) && values.lastIndexOf(0) > values.indexOf(1)
    })
    expect(full.length, line).toBeGreaterThan(0)
  }
})
