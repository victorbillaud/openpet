import type {
  Frame,
  Renderer,
  SyllableRole,
  TimedEvent,
} from "@openpet/contract"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  babbleDefaults,
  createRuntime,
  createState,
  nextRandom,
  step,
  type Behavior,
  type Creature,
  type Intent,
  type LifecycleEvent,
  type Runtime,
  type ShownText,
} from "../src/index.ts"

/** A probe on the step the runtime calls. It runs the real step unless a test says otherwise. */
vi.mock(import("../src/engine.ts"), async (original) => {
  const engine = await original()
  return { ...engine, step: vi.fn(engine.step) }
})
const stepped = vi.mocked(step)
const realStep = stepped.getMockImplementation()!
afterEach(() => {
  stepped.mockImplementation(realStep)
})

const noise: Behavior<{ seed: number }> = {
  name: "noise",
  channels: {
    "body.noise": { range: [0, 1], blend: "add", interpolation: "linear" },
  },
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
    renderers: [{ contract: 1, render: (frame) => frames.push(frame) }],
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

  test("keeps engine time one constant from the host's clock, across a skipped gap too", () => {
    const origin = 1234
    const hostStepMs = 50
    const arrivals: number[] = []
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [
        { contract: 1, render: (frame) => arrivals.push(now - frame.timeMs) },
      ],
    })
    let now = 0
    for (const at of [
      ...every(hostStepMs, 0, 3000),
      ...every(hostStepMs, 3_603_000, 3_606_000),
      ...every(hostStepMs, 3_609_000, 3_612_000),
    ]) {
      now = origin + at
      runtime.advance(now)
    }
    expect(arrivals.length).toBeGreaterThan(3 * 180)
    for (const offset of arrivals) {
      expect(offset).toBeGreaterThan(origin - 1e-6)
      expect(offset).toBeLessThan(origin + hostStepMs)
    }
  })

  describe("with an appraisal", () => {
    const creature: Creature = {
      behaviors: [noise],
      appraisal: {
        "turn.started": { energy: 0.5 },
        "approval.requested": {
          energy: 0.5,
          holdsUntil: ["approval.granted"],
        },
      },
    }
    const energies = (send: (runtime: Runtime) => void, clock: number[]) => {
      const frames: Frame[] = []
      const runtime = createRuntime({
        creature,
        seed: 1,
        renderers: [{ contract: 1, render: (frame) => frames.push(frame) }],
      })
      runtime.advance(clock[0]!)
      send(runtime)
      for (const now of clock.slice(1)) runtime.advance(now)
      return frames.map((frame) => frame.channels["affect.energy"]!)
    }

    test("keeps a sent event as it was when sent", () => {
      const clock = every(100, 0, 3000)
      const event = { type: "turn.started", id: "turn1" } as { type: string }
      const changed = energies((runtime) => {
        runtime.send(event as LifecycleEvent)
        event.type = "turn.ended"
      }, clock)
      const kept = energies(
        (runtime) => runtime.send({ type: "turn.started", id: "turn1" }),
        clock
      )
      expect(changed).toEqual(kept)
    })

    test("applies a sent event at the next tick, once", () => {
      const clock = every(100, 0, 3000)
      const sent = energies(
        (runtime) => runtime.send({ type: "turn.started", id: "turn1" }),
        clock
      )
      let state = createState(creature, { seed: 1, tickHz: 60 })
      const stepped = sent.map((_, tick) => {
        const next = step(creature, state, {
          events: tick === 1 ? [{ type: "turn.started", id: "turn1" }] : [],
          intents: [],
          shown: [],
          skippedTicks: 0,
        })
        state = next.state
        return next.frame.channels["affect.energy"]!
      })
      expect(sent[1]).toBe(0)
      expect(sent[2]).toBeGreaterThan(0)
      expect(sent).toEqual(stepped)
    })

    test("ages the affect over a skipped gap instead of freezing it", () => {
      const sent = energies(
        (runtime) => runtime.send({ type: "approval.requested", id: "a" }),
        [...every(200, 0, 2000), ...every(200, 3_601_000, 3_602_000)]
      )
      const lastBefore = sent[120]!
      const afterGap = sent.slice(121, 130)
      expect(lastBefore).toBeGreaterThan(0.4)
      afterGap.forEach((value, i) => {
        expect(value).toBeLessThan(i === 0 ? lastBefore : afterGap[i - 1]!)
      })
    })
  })

  describe("with intents", () => {
    const creature: Creature = {
      behaviors: [noise],
      intents: { feel: ["curious"] },
    }
    const curious: Intent = {
      verb: "feel",
      emotion: "curious",
      level: "clearly",
    }
    const energies = (express: (runtime: Runtime) => void) => {
      const frames: Frame[] = []
      const runtime = createRuntime({
        creature,
        seed: 1,
        renderers: [{ contract: 1, render: (frame) => frames.push(frame) }],
      })
      const [first, ...rest] = every(100, 0, 3000)
      runtime.advance(first!)
      express(runtime)
      for (const now of rest) runtime.advance(now)
      return frames.map((frame) => frame.channels["affect.energy"]!)
    }

    test("applies an expressed intent at the next tick, once", () => {
      const expressed = energies((runtime) => runtime.express(curious))
      let state = createState(creature, { seed: 1, tickHz: 60 })
      const stepped = expressed.map((_, tick) => {
        const next = step(creature, state, {
          events: [],
          intents: tick === 1 ? [curious] : [],
          shown: [],
          skippedTicks: 0,
        })
        state = next.state
        return next.frame.channels["affect.energy"]!
      })
      expect(expressed[1]).toBe(0)
      expect(expressed[2]).toBeGreaterThan(0)
      expect(expressed).toEqual(stepped)
    })

    test("keeps an expressed intent as it was when expressed", () => {
      const intent = { ...curious } as { level: string }
      const changed = energies((runtime) => {
        runtime.express(intent as Intent)
        intent.level = "strongly"
      })
      expect(changed).toEqual(energies((runtime) => runtime.express(curious)))
    })

    test("drops an intent queued across a skipped gap", () => {
      const across = (express: (runtime: Runtime) => void) => {
        const frames: Frame[] = []
        const runtime = createRuntime({
          creature,
          seed: 1,
          renderers: [{ contract: 1, render: (frame) => frames.push(frame) }],
        })
        runtime.advance(0)
        express(runtime)
        for (const now of every(100, 3_600_000, 3_603_000)) runtime.advance(now)
        return frames.map((frame) => frame.channels["affect.energy"]!)
      }
      expect(across((runtime) => runtime.express(curious))).toEqual(
        across(() => {})
      )
      expect(energies((runtime) => runtime.express(curious))).not.toEqual(
        energies(() => {})
      )
    })

    test("drops an intent expressed before a session.start in the same tick", () => {
      const reset = energies((runtime) =>
        runtime.send({ type: "session.start" })
      )
      expect(
        energies((runtime) => {
          runtime.express(curious)
          runtime.send({ type: "session.start" })
        })
      ).toEqual(reset)
      expect(
        energies((runtime) => {
          runtime.send({ type: "session.start" })
          runtime.express(curious)
        })
      ).not.toEqual(reset)
    })
  })

  describe("with shown text", () => {
    /** The shown text the engine gets at each tick, with `feed` run after the first. */
    const shownOf = (
      feed: (runtime: Runtime) => void,
      clock = every(100, 0, 1000)
    ) => {
      const runtime = createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers: [],
      })
      runtime.advance(clock[0]!)
      stepped.mockClear()
      feed(runtime)
      for (const now of clock.slice(1)) runtime.advance(now)
      return stepped.mock.calls.map(([, , input]) => input!.shown)
    }

    test("sums what was shown between two ticks and hands it to the next tick, once", () => {
      const shown = shownOf((runtime) => {
        runtime.showText(3)
        runtime.showText(4)
      })
      expect(shown).toHaveLength(60)
      expect(shown).toEqual(
        shown.map((_, i) => (i === 0 ? [{ units: 7, ended: false }] : []))
      )
    })

    test("an end splits what was shown before it from what comes after", () => {
      const shown = shownOf((runtime) => {
        runtime.showText(3)
        runtime.endText()
        runtime.showText(2)
        runtime.showText(1)
      })
      expect(shown[0]).toEqual([
        { units: 3, ended: true },
        { units: 3, ended: false },
      ])
    })

    test("an end with nothing shown still reaches the engine, and so does each end", () => {
      expect(shownOf((runtime) => runtime.endText())[0]).toEqual([
        { units: 0, ended: true },
      ])
      const twice = shownOf((runtime) => {
        runtime.showText(2)
        runtime.endText()
        runtime.endText()
      })
      expect(twice[0]).toEqual([
        { units: 2, ended: true },
        { units: 0, ended: true },
      ])
    })

    test("showing nothing does nothing", () => {
      expect(shownOf((runtime) => runtime.showText(0))[0]).toEqual([])
      const ended = shownOf((runtime) => {
        runtime.endText()
        runtime.showText(0)
      })
      expect(ended[0]).toEqual([{ units: 0, ended: true }])
    })

    test("a session.start drops what was shown before it and keeps what comes after", () => {
      const shown = shownOf((runtime) => {
        runtime.showText(3)
        runtime.endText()
        runtime.showText(4)
        runtime.send({ type: "session.start" })
        runtime.showText(2)
      })
      expect(shown[0]).toEqual([{ units: 2, ended: false }])
    })

    test.each<[string, (runtime: Runtime) => void, ShownText[]]>([
      [
        "an end after counts as one bare end",
        (runtime) => {
          runtime.showText(3)
          runtime.endText()
        },
        [{ units: 0, ended: true }],
      ],
      [
        "an end before counts as one bare end",
        (runtime) => {
          runtime.endText()
          runtime.showText(3)
        },
        [{ units: 0, ended: true }],
      ],
      [
        "ends between counts as one bare end",
        (runtime) => {
          runtime.showText(3)
          runtime.endText()
          runtime.showText(2)
          runtime.endText()
          runtime.showText(4)
        },
        [{ units: 0, ended: true }],
      ],
      ["counts with no end as nothing", (runtime) => runtime.showText(3), []],
      [
        "an end a session.start dropped as nothing",
        (runtime) => {
          runtime.showText(3)
          runtime.endText()
          runtime.send({ type: "session.start" })
        },
        [],
      ],
    ])("a skipped gap hands the wake tick %s", (_, feed, kept) => {
      const shown = shownOf(feed, [0, ...every(100, 3_600_000, 3_601_000)])
      expect(stepped.mock.calls[0]![2]!.skippedTicks).toBeGreaterThan(0)
      expect(shown).toEqual(shown.map((_, i) => (i === 0 ? kept : [])))
    })

    test("the agent finishes while the tab is hidden: the next message is a new text, which rolls at every seed and speaks at some", () => {
      const creature: Creature = {
        behaviors: [],
        babble: true,
        appraisal: {
          "turn.started": {
            energy: babbleDefaults.energySpan,
            recoveryMs: 0,
            holdsUntil: ["turn.ended"],
          },
        },
      }
      const hides = 1500
      const shows = 5000
      const next = 9000
      /** The roles of the syllables published before the tab hides and after the next message shows, and whether babble drew on the tick that message reached it. */
      const spokenAt = (seed: number) => {
        const before: SyllableRole[] = []
        const after: SyllableRole[] = []
        let now = 0
        stepped.mockClear()
        const runtime = createRuntime({
          creature,
          seed,
          renderers: [
            {
              contract: 1,
              render: (_, events) => {
                for (const event of events) {
                  if (event.kind !== "syllable") continue
                  if (now < hides) before.push(event.payload.role)
                  if (now >= next) after.push(event.payload.role)
                }
              },
            },
          ],
        })
        for (; now <= next + 3000; now += 50) {
          if (now === 0) runtime.send({ type: "turn.started", id: "turn" })
          if (now === 1000) runtime.showText(100)
          if (now === 2000) {
            runtime.showText(50)
            runtime.endText()
          }
          if (now === next) runtime.showText(60)
          if (now === next + 500) runtime.endText()
          if (now < hides || now >= shows) runtime.advance(now)
        }
        const reached = stepped.mock.calls.findIndex(([, , input]) =>
          input!.shown.some(({ units }) => units === 60)
        )
        const rolled =
          stepped.mock.results[reached]!.value.state.babble.seed !==
          stepped.mock.calls[reached]![1].babble.seed
        return { before, after, rolled }
      }
      const runs = Array.from({ length: 20 }, (_, seed) => spokenAt(seed))
      for (const { before, rolled } of runs) {
        expect(before.length).toBeGreaterThan(0)
        expect(rolled).toBe(true)
      }
      const spoke = runs.filter(({ after }) => after.length > 0)
      expect(spoke.length).toBeGreaterThan(0)
      for (const { after } of spoke) {
        expect(after.slice(-2)).toEqual(["passing", "ending"])
      }
    })

    test("hands the engine a frozen list of frozen segments", () => {
      const [shown] = shownOf((runtime) => {
        runtime.showText(3)
        runtime.endText()
        runtime.showText(1)
      })
      expect(Object.isFrozen(shown)).toBe(true)
      for (const segment of shown!) expect(Object.isFrozen(segment)).toBe(true)
    })

    test.each([-1, 1.5, NaN, Infinity, 2 ** 53])(
      "rejects %d code units",
      (codeUnits) => {
        const runtime = createRuntime({
          creature: { behaviors: [noise] },
          seed: 1,
          renderers: [],
        })
        expect(() => runtime.showText(codeUnits)).toThrow(RangeError)
      }
    )
  })

  test.each<[string, object]>([
    ["a version ahead", { contract: 2 }],
    ["no version", {}],
    ["the version as text", { contract: "1" }],
  ])("a renderer that states %s throws, before any frame", (_, stated) => {
    const render = vi.fn()
    const last = { ...stated, render } as unknown as Renderer
    const attach = () =>
      createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers: [{ contract: 1, render }, last],
      }).advance(0)
    expect(attach).toThrow(/contract version/)
    expect(render).not.toHaveBeenCalled()
  })

  test("every renderer gets every frame", () => {
    const a: Frame[] = []
    const b: Frame[] = []
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [
        { contract: 1, render: (frame) => a.push(frame) },
        { contract: 1, render: (frame) => b.push(frame) },
      ],
    })
    for (const now of every(250, 0, 500)) runtime.advance(now)
    expect(a).toHaveLength(31)
    expect(b).toEqual(a)
  })

  describe("with events", () => {
    const eventsOf = (tick: number): TimedEvent[] => [
      {
        kind: "cancel",
        id: `cancel ${tick}`,
        timeMs: tick,
        payload: { target: `syllable ${tick - 1}` },
      },
      {
        kind: "syllable",
        id: `syllable ${tick}`,
        timeMs: tick + 12,
        payload: { lengthMs: 150, role: "passing", pitchStep: 1 },
      },
    ]

    test("every renderer gets each tick's events beside its frame, in one call, in order, a catch-up included", () => {
      stepped.mockImplementation((creature, state, input) => {
        const next = realStep(creature, state, input)
        return { ...next, events: eventsOf(next.frame.tick) }
      })
      const calls: Parameters<Renderer["render"]>[][] = [[], []]
      const runtime = createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers: calls.map((into) => ({
          contract: 1,
          render: (...call) => into.push(call),
        })),
      })
      runtime.advance(0)
      runtime.advance(1000)
      const ticks = Array.from({ length: 61 }, (_, tick) => tick)
      for (const into of calls) {
        expect(into.map(([frame, events]) => [frame.tick, events])).toEqual(
          ticks.map((tick) => [tick, eventsOf(tick)])
        )
      }
    })

    test("every renderer gets babble's events with their tick's frame, in order, a catch-up included", () => {
      const calls: Parameters<Renderer["render"]>[][] = [[], []]
      const runtime = createRuntime({
        creature: { behaviors: [noise], babble: true },
        seed: 1,
        renderers: calls.map((into) => ({
          contract: 1,
          render: (...call) => into.push(call),
        })),
      })
      runtime.advance(0)
      stepped.mockClear()
      runtime.showText(300)
      runtime.advance(500)
      runtime.send({ type: "session.start" })
      runtime.showText(100)
      runtime.advance(1000)
      const given = stepped.mock.results.map(({ value }) => value)
      expect(given).toHaveLength(60)
      for (const into of calls) {
        expect(into.slice(1)).toEqual(
          given.map(({ frame, events }) => [frame, events])
        )
      }
      const kinds = given.map(({ events }) =>
        events.map(({ kind }: TimedEvent) => kind)
      )
      const restart = kinds.find((list) => list.includes("cancel"))!
      expect(restart.at(-1)).toBe("syllable")
      expect(restart.slice(0, -1)).toEqual(
        restart.slice(0, -1).map(() => "cancel")
      )
      expect(restart.length).toBeGreaterThan(1)
    })

    test("a renderer that reads only the frame still attaches, and the others get the step's events", () => {
      const drawn: number[] = []
      const frameOnly: Renderer = {
        contract: 1,
        render(frame: Frame) {
          drawn.push(frame.tick)
        },
      }
      const given: (readonly TimedEvent[])[] = []
      const runtime = createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers: [
          frameOnly,
          { contract: 1, render: (_, events) => given.push(events) },
        ],
      })
      for (const now of every(250, 0, 500)) runtime.advance(now)
      expect(drawn).toHaveLength(31)
      expect(given).toEqual(drawn.map(() => []))
    })
  })

  test("detaches a renderer that throws, and keeps everything else running", () => {
    const shown: number[] = []
    const recorded: Frame[] = []
    const errors: [unknown, Renderer][] = []
    const broken: Renderer = {
      contract: 1,
      render(frame) {
        shown.push(frame.tick)
        if (frame.tick === 3) throw new Error("no terminal")
      },
    }
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [
        broken,
        { contract: 1, render: (frame) => recorded.push(frame) },
      ],
      onRendererError: (error, renderer) => errors.push([error, renderer]),
    })
    for (const now of every(250, 0, 500)) runtime.advance(now)
    expect(recorded.map((f) => f.tick)).toEqual(
      Array.from({ length: 31 }, (_, i) => i)
    )
    expect(shown).toEqual([0, 1, 2, 3])
    expect(errors).toEqual([[new Error("no terminal"), broken]])
  })

  test("detaches a throwing renderer quietly when nobody listens", () => {
    const recorded: Frame[] = []
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [
        {
          contract: 1,
          render() {
            throw new Error("no terminal")
          },
        },
        { contract: 1, render: (frame) => recorded.push(frame) },
      ],
    })
    expect(() => {
      for (const now of every(250, 0, 500)) runtime.advance(now)
    }).not.toThrow()
    expect(recorded).toHaveLength(31)
  })

  function throwsAtTick3(): Renderer {
    return {
      contract: 1,
      render(frame) {
        if (frame.tick === 3) throw new Error("no terminal")
      },
    }
  }

  test.each([0, 1])(
    "a failing renderer at position %i leaves the other frames as they were",
    (position) => {
      const recorded: Frame[] = []
      const renderers: Renderer[] = [
        { contract: 1, render: (frame) => recorded.push(frame) },
      ]
      renderers.splice(position, 0, throwsAtTick3())
      const runtime = createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers,
      })
      const clock = every(250, 0, 1000)
      for (const now of clock) runtime.advance(now)
      expect(recorded).toEqual(runOn(clock))
    }
  )

  test("a report that throws costs the other renderers no frame", () => {
    const recorded: Frame[] = []
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [
        throwsAtTick3(),
        { contract: 1, render: (frame) => recorded.push(frame) },
      ],
      onRendererError: () => {
        throw new Error("no log")
      },
    })
    const clock = every(250, 0, 1000)
    for (const now of clock) {
      try {
        runtime.advance(now)
      } catch {
        continue
      }
    }
    expect(recorded).toEqual(runOn(clock))
  })

  test("a renderer attached twice is rejected", () => {
    const renderer = throwsAtTick3()
    expect(() =>
      createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers: [renderer, renderer],
      })
    ).toThrow(/twice/)
  })
})

describe("send", () => {
  const sent = (...events: LifecycleEvent[]) => {
    stepped.mockClear()
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [],
    })
    for (const event of events) runtime.send(event)
    runtime.advance(0)
    return stepped.mock.calls[0]![2]!.events
  }

  test.each([
    "turn.started",
    "turn.ended",
    "turn.failed",
    "turn.cancelled",
    "tool.started",
    "tool.ended",
    "tool.succeeded",
    "tool.failed",
    "tool.cancelled",
    "approval.requested",
    "approval.granted",
    "approval.denied",
  ] as const)("queues a %s with its id and agent", (type) => {
    expect(sent({ type, id: "x1", agent: "a1" })).toEqual([
      { type, id: "x1", agent: "a1" },
    ])
  })

  test.each<[string, unknown]>([
    ["no object", "turn.started"],
    ["null", null],
    ["an unknown type", { type: "approval.resolved", id: "a1" }],
    ["no id", { type: "tool.failed" }],
    ["an empty id", { type: "tool.failed", id: "" }],
    ["an id that isn't a string", { type: "tool.failed", id: 3 }],
    ["an empty agent", { type: "tool.failed", id: "t1", agent: "" }],
    [
      "an agent that isn't a string",
      { type: "tool.failed", id: "t1", agent: 1 },
    ],
  ])("throws a TypeError on an event with %s", (_, event) => {
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [],
    })
    expect(() => runtime.send(event as LifecycleEvent)).toThrow(TypeError)
  })

  test("copies only the known fields, frozen", () => {
    const events = sent(
      { type: "session.start", id: "s1" } as LifecycleEvent,
      {
        type: "tool.failed",
        id: "t1",
        exitCode: 1,
        text: "the tests failed",
      } as LifecycleEvent,
      { type: "tool.succeeded", id: "t2", agent: undefined }
    )
    expect(events).toStrictEqual([
      { type: "session.start" },
      { type: "tool.failed", id: "t1" },
      { type: "tool.succeeded", id: "t2" },
    ])
    expect(events.every(Object.isFrozen)).toBe(true)
  })

  test("never throws on a duplicate", () => {
    const start = { type: "turn.started", id: "turn1" } as const
    const end = { type: "turn.ended", id: "turn1" } as const
    expect(sent(start, start, end, end)).toEqual([start, start, end, end])
  })
})

describe("interrupt", () => {
  const curious: Intent = { verb: "feel", emotion: "curious", level: "clearly" }
  /** The inputs the engine gets at each tick, with `feed` run after the first. */
  const inputsOf = (feed: (runtime: Runtime) => void) => {
    const runtime = createRuntime({
      creature: { behaviors: [noise], intents: { feel: ["curious"] } },
      seed: 1,
      renderers: [],
    })
    runtime.advance(0)
    stepped.mockClear()
    feed(runtime)
    for (const now of every(100, 100, 500)) runtime.advance(now)
    return stepped.mock.calls.map(([, , input]) => input!)
  }

  test("drops the intents and shown text queued before it, ends included, and keeps what comes after", () => {
    const [first] = inputsOf((runtime) => {
      runtime.express(curious)
      runtime.showText(3)
      runtime.endText()
      runtime.interrupt()
      runtime.showText(2)
      runtime.express({ ...curious, level: "slightly" })
    })
    expect(first!.intents).toEqual([{ ...curious, level: "slightly" }])
    expect(first!.shown).toEqual([{ units: 2, ended: false }])
  })

  test("marks only the next tick, before that tick's events", () => {
    const inputs = inputsOf((runtime) => {
      runtime.interrupt()
      runtime.send({ type: "turn.cancelled", id: "turn1" })
    })
    expect(inputs.map((input) => input.interrupted)).toEqual(
      inputs.map((_, tick) => (tick === 0 ? true : undefined))
    )
    expect(inputs[0]!.events).toEqual([{ type: "turn.cancelled", id: "turn1" }])
  })

  test("twice before a tick marks it once", () => {
    const inputs = inputsOf((runtime) => {
      runtime.interrupt()
      runtime.interrupt()
    })
    expect(inputs.filter((input) => input.interrupted)).toHaveLength(1)
  })
})

describe("presence", () => {
  const make = () =>
    createRuntime({
      creature: { behaviors: [] },
      seed: 1,
      tickHz: 10,
      renderers: [],
    })

  test("queues only a change to the last level, before events, through every cut", () => {
    const runtime = make()
    stepped.mockClear()
    runtime.presence("unsure")
    runtime.advance(0)
    runtime.presence("here")
    runtime.presence("away")
    runtime.presence("away")
    runtime.interrupt()
    runtime.send({ type: "session.start" })
    runtime.advance(5000)
    runtime.presence("here")
    runtime.presence("away")
    runtime.advance(5100)
    runtime.send({ type: "session.start" })
    runtime.advance(10000)
    runtime.presence("here")
    runtime.advance(10200)
    runtime.presence("here")
    runtime.advance(10300)
    runtime.presence("unsure")
    runtime.advance(10400)
    expect(stepped.mock.calls.map(([, , input]) => input!.presence)).toEqual([
      undefined,
      "away",
      undefined,
      undefined,
      "here",
      undefined,
      undefined,
      "unsure",
    ])
    expect(stepped.mock.calls.map(([, state]) => state.presence)).toEqual([
      "unsure",
      "unsure",
      "away",
      "away",
      "away",
      "here",
      "here",
      "here",
    ])
  })

  test("rejects an unknown level", () => {
    expect(() => make().presence("idle" as never)).toThrow(TypeError)
  })
})
