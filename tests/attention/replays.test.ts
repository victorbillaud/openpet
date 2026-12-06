import {
  attentionDefaults,
  defaultTickHz,
  msToTicks,
  type StepInput,
} from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  looksOf,
  replay,
  stepInputsOf,
  type Started,
} from "../replay/replay.ts"
import { unblinkingStares } from "./anti-patterns.ts"

const tickHz = defaultTickHz
const ticks = (ms: number) => msToTicks(ms, tickHz)

interface Run {
  readonly looks: Started[]
  readonly inputs: StepInput[]
}

const runs = new Map<string, Run>()

/** A fixture's looks and step inputs, replayed on first use. */
const runOf = (name: string): Run => {
  const known = runs.get(name)
  if (known) return known
  const fixture = loadFixture(name)
  const run = {
    looks: looksOf(creature, fixture),
    inputs: [...stepInputsOf(creature, fixture, tickHz)],
  }
  runs.set(name, run)
  return run
}

const looksAt = (input: StepInput, target: string) =>
  input.intents.some(
    (intent) => intent.verb === "look" && intent.target === target
  )

/** Whether an input on a tick after `after`, up to `upTo`, passes `test`. */
const arrived = (
  inputs: readonly StepInput[],
  after: number,
  upTo: number,
  test: (input: StepInput) => boolean
) => inputs.slice(after + 1, upTo + 1).some(test)

describe.each(fixtureNames())("replaying %s", (name) => {
  let looks: Started[]
  let inputs: StepInput[]
  beforeAll(() => {
    const run = runOf(name)
    looks = run.looks
    inputs = run.inputs
  })

  test("a look at the user starts only under an approval, a look intent at the user, or the end of the last open turn", () => {
    let lastAtUser = -1
    for (const [i, look] of looks.entries()) {
      if (look.target !== "user") continue
      const before = looks[i - 1]?.tick ?? -1
      const asked = arrived(inputs, before, look.tick, (input) =>
        looksAt(input, "user")
      )
      const owed =
        look.turns === 0 &&
        arrived(
          inputs,
          lastAtUser,
          look.tick,
          (input) =>
            input.skippedTicks === 0 &&
            input.events.some(({ type }) => type === "turn.ended")
        )
      expect(look.approvals > 0 || asked || owed, `tick ${look.tick}`).toBe(
        true
      )
      lastAtUser = look.tick
    }
  })

  test("a look at the work starts only while a turn is open or a look intent asked for it", () => {
    for (const [i, look] of looks.entries()) {
      if (look.target !== "work") continue
      const before = looks[i - 1]?.tick ?? -1
      const asked = arrived(inputs, before, look.tick, (input) =>
        looksAt(input, "work")
      )
      expect(look.turns > 0 || asked, `tick ${look.tick}`).toBe(true)
    }
  })

  test("no look at the work starts while an approval is pending", () => {
    const atWork = looks.filter(
      ({ target, approvals }) => target === "work" && approvals > 0
    )
    expect(atWork).toEqual([])
  })

  test("no gaze stares: none holds one spot longer than the longest look and a shift", () => {
    const { frames } = replay(creature, loadFixture(name), 7)
    expect(unblinkingStares(frames, tickHz)).toEqual([])
  })
})

const tickOf = (inputs: readonly StepInput[], type: string, from = 0) =>
  inputs.findIndex(
    (input, tick) =>
      tick >= from && input.events.some((event) => event.type === type)
  )

describe("approval-wait", () => {
  let looks: Started[]
  let resolved: number
  let capped: number
  let waiting: Started[]
  beforeAll(() => {
    const run = runOf("approval-wait")
    looks = run.looks
    const { inputs } = run
    const requested = tickOf(inputs, "approval.requested")
    resolved = tickOf(inputs, "approval.resolved")
    // The demo creature leaves approval.requested at the default cap of
    // 2 min, so attention counts the approval pending for only that long.
    capped = requested + ticks(120_000)
    waiting = looks.filter(({ tick }) => tick >= requested && tick < capped)
  })

  test("alternates looks at the user with breaks away while the approval is pending", () => {
    expect(waiting.length).toBeGreaterThan(20)
    for (const [i, look] of waiting.entries()) {
      expect(look.target).toBe(i % 2 === 0 ? "user" : "away")
      expect(look.approvals).toBe(1)
    }
    for (const [i, look] of waiting.slice(0, -1).entries()) {
      const lasted = waiting[i + 1]!.lived - look.lived
      const [shortest, longest] =
        look.target === "user"
          ? [attentionDefaults.minGazeHoldMs, attentionDefaults.maxGazeHoldMs]
          : [attentionDefaults.minBreakMs, attentionDefaults.maxBreakMs]
      expect(lasted).toBeGreaterThanOrEqual(ticks(shortest))
      expect(lasted).toBeLessThanOrEqual(ticks(longest))
    }
  })

  test("goes back to the open turn's work once the approval's cap ends it, before it resolves", () => {
    const after = looks.filter(({ tick }) => tick > capped && tick < resolved)
    expect(after.some(({ target }) => target === "work")).toBe(true)
    expect(after.every(({ approvals }) => approvals === 0)).toBe(true)
  })
})

describe("look-tags", () => {
  let looks: Started[]
  let asked: Started[]
  let intents: { tick: number; target: string }[]
  let requested: number
  let resolved: number
  beforeAll(() => {
    const run = runOf("look-tags")
    looks = run.looks
    const { inputs } = run
    asked = looks.filter(({ rule }) => rule === 2)
    intents = inputs.flatMap((input, tick) =>
      input.intents.flatMap((intent) =>
        intent.verb === "look" ? [{ tick, target: intent.target }] : []
      )
    )
    requested = tickOf(inputs, "approval.requested")
    resolved = tickOf(inputs, "approval.resolved")
  })

  test("each declared look shows as exactly one look at its target, the newest of one tick's", () => {
    expect(asked.map(({ target }) => target)).toEqual([
      "user",
      "work",
      "user",
      "work",
      "user",
    ])
    const shown = intents.filter(
      ({ tick }, i) =>
        (tick < requested || tick >= resolved) && intents[i + 1]?.tick !== tick
    )
    expect(shown.map(({ target }) => target)).toEqual(
      asked.map(({ target }) => target)
    )
    for (const [i, look] of asked.entries()) {
      expect(look.tick).toBeGreaterThanOrEqual(shown[i]!.tick)
      expect(look.tick).toBeLessThanOrEqual(
        shown[i]!.tick + ticks(attentionDefaults.minGazeHoldMs)
      )
    }
  })

  test("the look during the approval shows as none", () => {
    const during = intents.filter(
      ({ tick }) => tick >= requested && tick < resolved
    )
    expect(during).toHaveLength(1)
    const atWork = looks.filter(
      ({ tick, target }) =>
        tick >= requested && tick < resolved && target === "work"
    )
    expect(atWork).toEqual([])
  })

  test("the undeclared look and the do tag never reach the engine, each dropped as undeclared", () => {
    const { dropped } = replay(creature, loadFixture("look-tags"), 7)
    expect(dropped.map(({ tag, reason }) => [tag, reason])).toEqual([
      ["<look away/>", "undeclared"],
      ["<do wave/>", "undeclared"],
    ])
    expect(intents.some(({ target }) => target === "away")).toBe(false)
  })
})

describe("hidden-tab", () => {
  const noLookAtUserAfterWaking = (
    looks: readonly Started[],
    inputs: readonly StepInput[]
  ) => {
    const woke = inputs.findIndex(({ skippedTicks }) => skippedTicks > 0)
    expect(inputs[woke]!.events.some(({ type }) => type === "turn.ended")).toBe(
      true
    )
    const ended = tickOf(inputs, "turn.ended", woke + 1)
    return looks.filter(
      ({ tick, target }) =>
        tick >= woke && (ended === -1 || tick < ended) && target === "user"
    )
  }

  test("the tick after the hidden range starts no look at the user owed from before it", () => {
    const { looks, inputs } = runOf("hidden-tab")
    expect(noLookAtUserAfterWaking(looks, inputs)).toEqual([])
  })

  // In hidden-tab the next turn also starts inside the gap, which cancels
  // anything owed. Without it, only the end of the last turn lands there.
  test("nor does it when the last turn's end is all the gap holds", () => {
    const fixture = loadFixture("hidden-tab")
    const alone = {
      ...fixture,
      events: fixture.events.filter(([atMs]) => atMs < 571_200),
    }
    const inputs = [...stepInputsOf(creature, alone, tickHz)]
    expect(noLookAtUserAfterWaking(looksOf(creature, alone), inputs)).toEqual(
      []
    )
  })
})

test("session-c: no look is replaced before it has lasted the minimum hold", () => {
  const { looks } = runOf("session-c")
  // Each look is measured up to the next one's start, so the last, which the
  // fixture's end cuts, is left out.
  const replaced: Started[] = looks
    .slice(0, -1)
    .filter(
      (look, i) =>
        looks[i + 1]!.lived - look.lived <
        ticks(attentionDefaults.minGazeHoldMs)
    )
  expect(looks.length).toBeGreaterThan(100)
  expect(replaced).toEqual([])
})
