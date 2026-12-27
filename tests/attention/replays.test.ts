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
  perFixture,
  replay,
  stepInputsOf,
  type Started,
} from "../replay/replay.ts"
import {
  noContactStares,
  textStates,
  unblinkingStares,
} from "./anti-patterns.ts"

const tickHz = defaultTickHz
const ticks = (ms: number) => msToTicks(ms, tickHz)

const runOf = perFixture((name) => {
  const fixture = loadFixture(name)
  return {
    looks: looksOf(creature, fixture),
    inputs: [...stepInputsOf(creature, fixture, tickHz)],
  }
})

test.each(["long-answer", "plain-text"])(
  "%s starts facing the user and spends most of the text there, with breaks",
  (name) => {
    const { looks, inputs } = runOf(name)
    const texts = textStates(inputs)
    const first = texts.findIndex((text) => text.open)
    const end = texts.findIndex((text) => text.ended)
    const speaking = looks.filter(
      (look) => look.tick >= first && look.tick < end
    )
    expect(speaking[0]!.target).toBe("user")
    expect(speaking.some((look) => look.target === "away")).toBe(true)
    let direct = 0
    for (const [i, look] of speaking.entries()) {
      expect(look.rule).toBe(6)
      if (look.target === "user")
        direct += (speaking[i + 1]?.tick ?? end) - look.tick
    }
    expect(direct).toBeGreaterThan((end - first) / 2)
  }
)

test.each([
  [1100, 5050, "away"],
  [0, 1050, "user"],
] as const)(
  "speech from %i ms with a gap at %i ms resumes the unseen %s target",
  (start, hide, target) => {
    const fixture = {
      seconds: 18,
      events: [],
      text: [[start, "x".repeat(910)]],
      hidden: [[hide, hide + 4000]],
    } as const
    const inputs = [...stepInputsOf(creature, fixture)]
    const wake = inputs.findIndex((input) => input.skippedTicks > 0)
    const looks = looksOf(creature, fixture)
    for (const tick of [wake - 1, wake]) {
      expect(looks.find((look) => look.tick === tick)).toMatchObject({
        target,
        rule: 6,
      })
    }
    expect(
      unblinkingStares(replay(creature, fixture, 7).frames, tickHz)
    ).toEqual([])
  }
)

const turnEnds = new Set(["turn.ended", "turn.failed", "turn.cancelled"])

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

const forbiddenStart = ({ target, approvals, presence }: Started) =>
  presence === "away" ? target === "user" : target === "work" && approvals > 0

test("approval-return waits for the current work look to finish its minimum hold", () => {
  const { looks, inputs } = runOf("approval-return")
  const back = inputs.findIndex((input) => input.presence === "here")
  const work = looks.filter((look) => look.tick < back).at(-1)!
  const approval = looks.find((look) => look.tick >= back)!
  expect(work).toMatchObject({ target: "work", approvals: 1, presence: "away" })
  expect(approval).toMatchObject({ target: "user", rule: 1, presence: "here" })
  expect(approval.tick).toBeGreaterThan(back)
  expect(approval.tick - work.tick).toBe(ticks(attentionDefaults.minGazeHoldMs))
  expect(forbiddenStart({ ...work, tick: back, presence: "here" })).toBe(true)
  expect(forbiddenStart({ ...approval, presence: "away" })).toBe(true)
})

const unreplayed = [
  "session-a",
  "session-b",
  "error-streak",
  "feel-delays-failure",
]

describe.each(fixtureNames().filter((name) => !unreplayed.includes(name)))(
  "replaying %s",
  (name) => {
    let looks: Started[]
    let inputs: StepInput[]
    beforeAll(() => {
      const run = runOf(name)
      looks = run.looks
      inputs = run.inputs
    })

    test("a user look has an approval, request, open text or debt from a turn or text", () => {
      const texts = textStates(inputs)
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
              input.events.some(({ type }) => turnEnds.has(type))
          )
        const speaking = texts[look.tick]!.open
        const ended =
          look.turns === 0 &&
          texts.slice(lastAtUser + 1, look.tick + 1).some((text) => text.ended)
        expect(
          look.approvals > 0 || asked || speaking || ended || owed,
          `tick ${look.tick}`
        ).toBe(true)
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

    test("no user look starts while away and no work look starts during an available approval", () => {
      expect(looks.filter(forbiddenStart)).toEqual([])
    })

    test("no gaze holds one spot too long or spends too long on the user without contact", () => {
      const { frames } = replay(creature, loadFixture(name), 7)
      expect(unblinkingStares(frames, tickHz)).toEqual([])
      expect(noContactStares(frames, inputs, tickHz)).toEqual([])
    })
  }
)

const tickOf = (inputs: readonly StepInput[], type: string, from = 0) =>
  inputs.findIndex(
    (input, tick) =>
      tick >= from && input.events.some((event) => event.type === type)
  )

describe("approval-wait", () => {
  let looks: Started[]
  let resolved: number
  let waiting: Started[]
  beforeAll(() => {
    const run = runOf("approval-wait")
    looks = run.looks
    const { inputs } = run
    const requested = tickOf(inputs, "approval.requested")
    resolved = tickOf(inputs, "approval.granted")
    waiting = looks.filter(({ tick }) => tick >= requested && tick < resolved)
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
          ? attentionDefaults.approvalLookMs
          : [attentionDefaults.minBreakMs, attentionDefaults.maxBreakMs]
      expect(lasted).toBeGreaterThanOrEqual(ticks(shortest))
      expect(lasted).toBeLessThanOrEqual(ticks(longest))
    }
  })

  test("goes back to the open turn's work only once the approval is granted, 5 min later", () => {
    expect(waiting.length).toBeGreaterThan(70)
    expect(waiting.some(({ target }) => target === "work")).toBe(false)
    const after = looks.filter(({ tick }) => tick > resolved)
    expect(after.find(({ target }) => target !== "away")?.target).toBe("work")
  })
})

test.each(["approval-wait", "approval-long"])(
  "%s looks away from the user as often as a listener does, while the approval is pending",
  (name) => {
    const { looks, inputs } = runOf(name)
    const requested = tickOf(inputs, "approval.requested")
    const resolved = tickOf(inputs, "approval.granted")
    const away = looks.filter(
      ({ tick, target }) =>
        tick >= requested && tick < resolved && target === "away"
    ).length
    const perMinute = away / ((resolved - requested) / tickHz / 60)
    // Andrist et al.: a look away every 7.21 s while listening and every
    // 4.75 s while speaking (motion-and-feel knowledge).
    expect(perMinute).toBeGreaterThanOrEqual(60 / 7.21)
    expect(perMinute).toBeLessThanOrEqual(60 / 4.75)
  }
)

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
    resolved = tickOf(inputs, "approval.granted")
  })

  test("the latest waiting look wins and a request for the speaking look drops", () => {
    expect(intents.map(({ target }) => target)).toEqual([
      "user",
      "work",
      "work",
      "work",
      "user",
      "work",
      "user",
    ])
    for (const i of [0, 4]) {
      const current = looks
        .filter((look) => look.tick < intents[i]!.tick)
        .at(-1)
      expect(current).toMatchObject({ rule: 6, target: "user" })
    }
    expect(intents[3]!.tick).toBe(intents[4]!.tick)
    expect(intents[6]!.tick - intents[5]!.tick).toBeLessThan(
      ticks(attentionDefaults.minGazeHoldMs)
    )
    const shown = [intents[2]!, intents[6]!]
    expect(asked.map(({ target }) => target)).toEqual(
      shown.map(({ target }) => target)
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
