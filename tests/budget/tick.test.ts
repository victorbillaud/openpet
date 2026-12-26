import { readFileSync } from "node:fs"
import type { Frame } from "@openpet/contract"
import { createState, defaultTickHz, step, type Presence } from "@openpet/core"
import type { Timeline } from "@openpet/testing"
import { afterAll, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { affectDefaults } from "../../packages/core/src/affect.ts"
import { memoryDefaults } from "../../packages/core/src/moments.ts"
import { workDefaults } from "../../packages/core/src/work.ts"
import type { Fixture } from "../replay/inputs.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  stepInputsOf,
  summarize,
} from "../replay/replay.ts"

const seed = 7
const tickHz = defaultTickHz
const budget: { maxWorkPerTick: number; maxFloodWorkPerTick: number } =
  JSON.parse(readFileSync(new URL("tick-budget.json", import.meta.url), "utf8"))

const mostPerFixture: Record<string, number> = {}
let ticks = 0
let elapsedMs = 0

afterAll(() => {
  const most = Math.max(...Object.values(mostPerFixture))
  console.log(
    `Most work in one tick: ${most}, baseline ${budget.maxWorkPerTick}. Mean ${((elapsedMs * 1000) / ticks).toFixed(2)} µs per tick, replay included.`,
    mostPerFixture
  )
})

test.each(fixtureNames())(
  "no tick of the demo creature through %s does more work than the baseline",
  (name) => {
    const start = performance.now()
    const fixture = loadFixture(name)
    let most = 0
    let state = createState(creature, { seed, tickHz })
    const frames: Frame[] = []
    const events: Timeline["events"][number][] = []
    const presence: [number, Presence][] = []
    for (const input of stepInputsOf(creature, fixture, tickHz)) {
      if (input.presence) presence.push([state.tick, input.presence])
      const stepped = step(creature, state, input)
      state = stepped.state
      frames.push(stepped.frame)
      for (const event of stepped.events) {
        events.push({ tick: stepped.frame.tick, event })
      }
      most = Math.max(most, stepped.work)
    }
    expect(
      summarize({
        seed,
        tickHz,
        frames,
        events,
        ...(fixture.presence && { presence }),
      }),
      "the step inputs match what the runtime gives the engine"
    ).toBe(summarize(replay(creature, fixture, seed, tickHz)))
    mostPerFixture[name] = most
    ticks += frames.length
    elapsedMs += performance.now() - start
    expect(
      most,
      "Raise tests/budget/tick-budget.json in the change that grows the work on purpose."
    ).toBeLessThanOrEqual(budget.maxWorkPerTick)
  }
)

const flood: Fixture = JSON.parse(
  readFileSync(new URL("flood.json", import.meta.url), "utf8")
)

const feels = ["pleased", "curious", "puzzled", "concerned", "calm"]

/**
 * A flood of `agents` agents at one rate: one starts every 50 ms with a turn,
 * a tool and an approval, and fails a second tool, then each turn ends 5 ms
 * after the last, and one text carries three feel tags for every four agents.
 * `floodOf(200)` is `flood.json`.
 */
function floodOf(agents: number): Fixture {
  const events: Fixture["events"][number][] = [[0, "session.start"]]
  for (let i = 0; i < agents; i++) {
    const at = 100 + i * 50
    events.push(
      [at, "turn.started", `turn${i}`, `a${i}`],
      [at, "tool.started", `t${i}`, `a${i}`],
      [at, "approval.requested", `p${i}`, `a${i}`],
      [at + 10, "tool.started", `f${i}`, `a${i}`],
      [at + 25, "tool.failed", `f${i}`, `a${i}`]
    )
  }
  for (let i = 0; i < agents; i++) {
    events.push([agents * 100 + i * 5, "turn.ended", `turn${i}`, `a${i}`])
  }
  events.sort((a, b) => a[0] - b[0])
  const tags = Array.from(
    { length: (agents * 3) / 4 },
    (_, i) => `a<feel ${feels[i % feels.length]} clearly/>`
  )
  return { seconds: (agents * 3) / 20, events, text: [[200, tags.join("")]] }
}

/** The longest each capped list grows, and the most work in one tick. */
function flooded(fixture: Fixture) {
  const longest = {
    turns: 0,
    tools: 0,
    approvals: 0,
    impulses: 0,
    feelings: 0,
    facts: 0,
  }
  let most = 0
  let state = createState(creature, { seed, tickHz })
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const stepped = step(creature, state, input)
    state = stepped.state
    most = Math.max(most, stepped.work)
    const lengths = {
      turns: state.work.turns.length,
      tools: state.work.tools.length,
      approvals: state.work.approvals.length,
      impulses: state.affect.impulses.length,
      feelings: state.affect.feelings.length,
      facts: state.memory.filter(({ key }) => key.kind === "event").length,
    }
    for (const list of Object.keys(longest) as (keyof typeof longest)[]) {
      longest[list] = Math.max(longest[list], lengths[list])
    }
  }
  return { longest, most }
}

const caps = {
  turns: workDefaults.maxOpen,
  tools: workDefaults.maxOpen,
  approvals: workDefaults.maxOpen,
  impulses: affectDefaults.maxImpulses,
  feelings: affectDefaults.maxFeelings,
  facts: memoryDefaults.maxFacts,
}

test("floodOf(200) is the flood fixture", () => {
  expect(floodOf(200)).toEqual(flood)
})

test.each([
  ["the flood fixture", flood],
  ["the flood twice its size, at the same rate", floodOf(400)],
])(
  "%s fills every capped list to its cap and no further, within the flood baseline",
  (name, fixture) => {
    const { longest, most } = flooded(fixture)
    console.log(
      `Most work in one tick of ${name}: ${most}, baseline ${budget.maxFloodWorkPerTick}.`
    )
    expect(longest).toEqual(caps)
    expect(
      most,
      "Raise maxFloodWorkPerTick in tests/budget/tick-budget.json in the change that grows the work on purpose."
    ).toBeLessThanOrEqual(budget.maxFloodWorkPerTick)
  },
  60_000
)
