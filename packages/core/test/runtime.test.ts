import type { Frame, Renderer, TimedEvent } from "@openpet/contract"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  createRuntime,
  createState,
  nextRandom,
  step,
  type Behavior,
  type Creature,
  type Intent,
  type LifecycleEvent,
  type Runtime,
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

  test("keeps engine time one constant from the host's clock, across a skipped gap too", () => {
    const origin = 1234
    const hostStepMs = 50
    const arrivals: number[] = []
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [{ render: (frame) => arrivals.push(now - frame.timeMs) }],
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
          holdsUntil: ["approval.resolved"],
        },
      },
    }
    const energies = (send: (runtime: Runtime) => void, clock: number[]) => {
      const frames: Frame[] = []
      const runtime = createRuntime({
        creature,
        seed: 1,
        renderers: [{ render: (frame) => frames.push(frame) }],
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
        renderers: [{ render: (frame) => frames.push(frame) }],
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
          renderers: [{ render: (frame) => frames.push(frame) }],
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

    test("a renderer that reads only the frame still attaches, and the others get the step's events, none yet", () => {
      const drawn: number[] = []
      const frameOnly: Renderer = {
        render(frame: Frame) {
          drawn.push(frame.tick)
        },
      }
      const given: (readonly TimedEvent[])[] = []
      const runtime = createRuntime({
        creature: { behaviors: [noise] },
        seed: 1,
        renderers: [frameOnly, { render: (_, events) => given.push(events) }],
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
      render(frame) {
        shown.push(frame.tick)
        if (frame.tick === 3) throw new Error("no terminal")
      },
    }
    const runtime = createRuntime({
      creature: { behaviors: [noise] },
      seed: 1,
      renderers: [broken, { render: (frame) => recorded.push(frame) }],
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
          render() {
            throw new Error("no terminal")
          },
        },
        { render: (frame) => recorded.push(frame) },
      ],
    })
    expect(() => {
      for (const now of every(250, 0, 500)) runtime.advance(now)
    }).not.toThrow()
    expect(recorded).toHaveLength(31)
  })

  function throwsAtTick3(): Renderer {
    return {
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
        { render: (frame) => recorded.push(frame) },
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
      renderers: [throwsAtTick3(), { render: (frame) => recorded.push(frame) }],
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
