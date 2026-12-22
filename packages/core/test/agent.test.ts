import { describe, expect, test } from "vitest"
import {
  createState,
  msToTicks,
  smoothstep,
  step,
  type EngineState,
  type LifecycleEvent,
  type StepInput,
} from "../src/index.ts"
import { agentDefaults } from "../src/agent.ts"

const creature = { behaviors: [] }
const defaultHz = 60
const rise = msToTicks(agentDefaults.riseMs, defaultHz)
const fall = msToTicks(agentDefaults.fallMs, defaultHz)

type Log = Readonly<Record<number, Partial<StepInput>>>

/** Every `agent.*` value and the engine state, tick by tick. */
function run(log: Log, ticks: number, tickHz = defaultHz) {
  let state: EngineState = createState(creature, { seed: 1, tickHz })
  return Array.from({ length: ticks }, (_, tick) => {
    const next = step(creature, state, {
      events: [],
      intents: [],
      shown: [],
      skippedTicks: 0,
      ...log[tick],
    })
    state = next.state
    const { channels } = next.frame
    return {
      waiting: channels["agent.waiting"]!,
      speaking: channels["agent.speaking"]!,
      working: channels["agent.working"]!,
      thinking: channels["agent.thinking"]!,
      state,
    }
  })
}

type Line = "waiting" | "speaking" | "working" | "thinking"
const lines = ["waiting", "speaking", "working", "thinking"] as const
const lineOf = (name: Line, frames: ReturnType<typeof run>) =>
  frames.map((frame) => frame[name])
const settled = (frame: ReturnType<typeof run>[number]) =>
  lines.filter((name) => frame[name] === 1)

/** The first `ticks` values of a rise from `from`, then 1. */
const rising = (ticks: number, from = 0) =>
  Array.from({ length: ticks }, (_, i) =>
    i + 1 < rise ? from + (1 - from) * smoothstep((i + 1) / rise) : 1
  )
/** The first `ticks` values of a fall from `from`, then 0. */
const falling = (ticks: number, from = 1) =>
  Array.from({ length: ticks }, (_, i) =>
    i + 1 < fall ? from * (1 - smoothstep((i + 1) / fall)) : 0
  )
const zeros = (ticks: number) => Array.from({ length: ticks }, () => 0)

function expectLine(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length)
  actual.forEach((value, tick) =>
    expect(value, `tick ${tick}`).toBeCloseTo(expected[tick]!, 12)
  )
}

const event = (
  type: Exclude<LifecycleEvent["type"], "session.start">,
  id: string,
  agent?: string
) => ({ type, id, ...(agent && { agent }) }) as LifecycleEvent
const turn = (id = "t", agent?: string) => event("turn.started", id, agent)
const tool = (id = "x", agent?: string) => event("tool.started", id, agent)
const ask = (id = "p", agent?: string) => event("approval.requested", id, agent)
const restart: LifecycleEvent = { type: "session.start" }

const says = [{ units: 3, ended: false }]
const stopsTalking = [{ units: 0, ended: true }]
const saysAndStops = [{ units: 3, ended: true }]

describe("an agent's state", () => {
  test.each<[Line, Partial<StepInput>]>([
    ["waiting", { events: [ask()] }],
    ["speaking", { shown: says }],
    ["working", { events: [turn(), tool()] }],
    ["thinking", { events: [turn()] }],
  ])("is %s: that channel rises alone and stays at 1", (name, input) => {
    const frames = run({ 0: input }, 2 * rise)
    expectLine(lineOf(name, frames), rising(2 * rise))
    for (const other of lines.filter((line) => line !== name)) {
      expect(lineOf(other, frames)).toEqual(zeros(2 * rise))
    }
  })

  test("is one at a time, in rank order: waiting, speaking, working, thinking", () => {
    const step = rise + fall
    const frames = run(
      {
        0: { events: [turn(), tool(), ask()], shown: says },
        [step]: { events: [event("approval.granted", "p")] },
        [2 * step]: { shown: stopsTalking },
        [3 * step]: { events: [event("tool.succeeded", "x")] },
        [4 * step]: { events: [event("turn.ended", "t")] },
      },
      5 * step
    )
    expect(
      [1, 2, 3, 4, 5].map((nth) => settled(frames[nth * step - 1]!))
    ).toEqual([["waiting"], ["speaking"], ["working"], ["thinking"], []])
    expect(Math.max(...lineOf("speaking", frames).slice(0, step))).toBe(0)
  })

  test("is waiting while an approval is pending, its tool open or not", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()] },
        60: { events: [ask()] },
        200: { events: [event("approval.granted", "p")] },
      },
      300
    )
    expect(settled(frames[59]!)).toEqual(["working"])
    expect(settled(frames[199]!)).toEqual(["waiting"])
    expect(frames[199]!.working).toBe(0)
    expect(settled(frames[299]!)).toEqual(["working"])
  })

  test("is speaking only for the root, whose text is shown", () => {
    const frames = run(
      {
        0: {
          events: [turn(), tool("x", "a1"), ask("p", "a2")],
          shown: says,
        },
      },
      2 * rise
    )
    expect(settled(frames.at(-1)!)).toEqual(["waiting", "speaking", "working"])
  })

  test("is the same whoever is present", () => {
    const log = (presence: "here" | "away"): Log => ({
      0: { presence, events: [turn(), ask("p", "a1")], shown: says },
      90: { events: [event("approval.denied", "p", "a1")] },
      120: { shown: stopsTalking },
    })
    const seen = (presence: "here" | "away") =>
      run(log(presence), 250).map((frame) => lines.map((name) => frame[name]))
    expect(seen("away")).toEqual(seen("here"))
  })
})

describe("several agents", () => {
  test("in one state share its channel, which stays at 1 until the last leaves", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()] },
        5: { events: [turn("t", "a1"), tool("x", "a1")] },
        60: { events: [event("tool.succeeded", "x")] },
        120: { events: [event("tool.succeeded", "x", "a1")] },
      },
      120 + fall
    )
    expectLine(lineOf("working", frames), [...rising(120), ...falling(fall)])
  })

  test("in different states light a channel each", () => {
    const frames = run(
      {
        0: {
          events: [turn(), turn("t", "a1"), tool("x", "a1"), ask("p", "a2")],
        },
      },
      2 * rise
    )
    expect(settled(frames.at(-1)!)).toEqual(["waiting", "working", "thinking"])
  })

  test("a cancelled turn lets a channel fall only if no other agent is in that state", () => {
    const cancelled = (events: readonly LifecycleEvent[]) =>
      lineOf(
        "working",
        run(
          {
            0: { events },
            5: { events: [event("turn.cancelled", "t", "a1")] },
          },
          2 * rise
        )
      )
    const one = [turn("t", "a1"), tool("x", "a1")]
    expectLine(cancelled([turn(), tool(), ...one]), rising(2 * rise))
    const at = rising(5).at(-1)!
    expectLine(cancelled([turn(), ...one]), [
      ...rising(5),
      ...falling(2 * rise - 5, at),
    ])
  })
})

describe("a tool counts as working", () => {
  test("only if a turn was open when it started", () => {
    const frames = run(
      { 0: { events: [tool()] }, 30: { events: [turn()] } },
      90
    )
    expect(lineOf("working", frames)).toEqual(zeros(90))
    expect(settled(frames.at(-1)!)).toEqual(["thinking"])
  })

  test("during the turn of any agent, its own or not", () => {
    const frames = run({ 0: { events: [turn(), tool("x", "a1")] } }, 2 * rise)
    expect(settled(frames.at(-1)!)).toEqual(["working", "thinking"])
  })

  test("until the last turn ends, and never in a later one", () => {
    const frames = run(
      {
        0: { events: [turn(), tool("x", "a1")] },
        60: { events: [event("turn.ended", "t")] },
        200: { events: [turn("t2")] },
      },
      300
    )
    expect(frames[299]!.state.work.tools).toHaveLength(1)
    expectLine(lineOf("working", frames), [
      ...rising(60),
      ...falling(fall),
      ...zeros(240 - fall),
    ])
    expect(settled(frames.at(-1)!)).toEqual(["thinking"])
  })

  test("through the next turn if another agent's turn bridges the two", () => {
    const frames = run(
      {
        0: { events: [turn(), tool("x", "a1")] },
        60: { events: [turn("s", "a2"), event("turn.ended", "t")] },
        120: { events: [turn("t2"), event("turn.ended", "s", "a2")] },
      },
      200
    )
    expectLine(lineOf("working", frames), rising(200))
  })

  test("not once its turn is replaced with no other turn open", () => {
    const replaced = (...others: LifecycleEvent[]) =>
      run(
        {
          0: { events: [turn(), tool("x", "a1"), ...others] },
          60: { events: [turn("t2")] },
        },
        60 + fall
      ).at(-1)!.working
    expect(replaced()).toBe(0)
    expect(replaced(turn("s", "a2"))).toBe(1)
  })
})

describe("the easing", () => {
  test("rises over 250 ms and falls over 1 s, at any tick rate", () => {
    for (const tickHz of [24, 60, 144]) {
      const up = msToTicks(250, tickHz)
      const down = msToTicks(1000, tickHz)
      const line = lineOf(
        "thinking",
        run(
          {
            0: { events: [turn()] },
            [2 * up]: { events: [event("turn.ended", "t")] },
          },
          2 * up + down,
          tickHz
        )
      )
      expect(line.indexOf(1)).toBe(up - 1)
      expect(line.lastIndexOf(1)).toBe(2 * up - 1)
      expect(line.indexOf(0)).toBe(2 * up + down - 1)
      expect(line[2 * up + down / 2 - 1]).toBeCloseTo(0.5, 1)
    }
  })

  test("a tool of 50 ms still reaches 1, then falls", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()] },
        3: { events: [event("tool.succeeded", "x")] },
      },
      rise + fall
    )
    expectLine(lineOf("working", frames), [...rising(rise), ...falling(fall)])
  })

  test("a rise that starts during a fall leaves from there and takes its full time", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()] },
        30: { events: [event("tool.succeeded", "x")] },
        50: { events: [tool("y")] },
      },
      50 + 2 * rise
    )
    expectLine(lineOf("working", frames), [
      ...rising(30),
      ...falling(20),
      ...rising(2 * rise, falling(20).at(-1)),
    ])
  })

  test("a state that returns during its own rise carries the rise on", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()] },
        3: { events: [event("tool.succeeded", "x")] },
        8: { events: [tool("y")] },
      },
      4 * rise
    )
    expectLine(lineOf("working", frames), rising(4 * rise))
  })

  test.each<[string, LifecycleEvent]>([
    ["tool.cancelled", event("tool.cancelled", "x")],
    ["turn.cancelled", event("turn.cancelled", "t")],
    ["session.start", restart],
  ])("a %s turns a rise around at once", (_, end) => {
    const frames = run(
      { 0: { events: [turn(), tool()] }, 5: { events: [end] } },
      5 + fall
    )
    expectLine(lineOf("working", frames), [
      ...rising(5),
      ...falling(fall, rising(5).at(-1)),
    ])
  })

  test.each<[Line, LifecycleEvent[], LifecycleEvent]>([
    ["waiting", [turn(), ask()], event("turn.cancelled", "t")],
    ["thinking", [turn()], event("turn.cancelled", "t")],
    ["waiting", [turn(), ask()], restart],
    ["thinking", [turn()], restart],
  ])("%s turns around too", (name, events, end) => {
    const line = lineOf(name, run({ 0: { events }, 5: { events: [end] } }, 10))
    expectLine(line, [...rising(5), ...falling(5, rising(5).at(-1))])
  })

  test("session.start turns speaking around at once", () => {
    const line = lineOf(
      "speaking",
      run({ 0: { shown: says }, 5: { events: [restart] } }, 10)
    )
    expectLine(line, [...rising(5), ...falling(5, rising(5).at(-1))])
  })

  test("a session.start on the tick a turn starts leaves the state where it was", () => {
    const frames = run(
      { 0: { events: [turn()] }, 5: { events: [restart, turn("t2")] } },
      2 * rise
    )
    expectLine(lineOf("thinking", frames), rising(2 * rise))
  })

  test("a denied approval lets its rise finish", () => {
    const frames = run(
      {
        0: { events: [ask()] },
        5: { events: [event("approval.denied", "p")] },
      },
      rise + 5
    )
    expectLine(lineOf("waiting", frames), [...rising(rise), ...falling(5)])
  })
})

describe("within one tick", () => {
  const pulse = [...rising(rise), ...falling(fall)]
  const quiet = zeros(rise + fall)
  const flash = [tool("y"), event("tool.succeeded", "y")]
  /** What `name` shows from tick 60, where `input` lands after `before`. */
  const after = (
    name: Line,
    before: Partial<StepInput>,
    input: Partial<StepInput>
  ) => lineOf(name, run({ 0: before, 60: input }, 60 + rise + fall)).slice(60)

  test.each<[Line, string, Partial<StepInput>, Partial<StepInput>]>([
    ["working", "a tool", { events: [turn()] }, { events: flash }],
    ["speaking", "a text", {}, { shown: saysAndStops }],
    ["thinking", "a turn", {}, { events: [turn(), event("turn.ended", "t")] }],
  ])("%s gets one full rise from %s that opens and closes", (...given) => {
    const [name, , before, input] = given
    expectLine(after(name, before, input), pulse)
  })

  test("an approval lights nothing, and hides nothing: nobody was asked", () => {
    const settledAtOnce = [ask(), event("approval.granted", "p")]
    const before = { events: [turn()] }
    expect(after("waiting", before, { events: settledAtOnce })).toEqual(quiet)
    const [opens, closes] = settledAtOnce as [LifecycleEvent, LifecycleEvent]
    const around = { events: [opens, ...flash, closes] }
    expect(after("waiting", before, around)).toEqual(quiet)
    expectLine(after("working", before, around), pulse)
  })

  test.each<[string, Partial<StepInput>]>([
    ["its agent waits", { events: [turn(), ask()] }],
    ["its agent speaks", { events: [turn()], shown: says }],
    ["no turn is open", {}],
  ])("a tool lights nothing while %s", (_, before) => {
    expect(after("working", before, { events: flash })).toEqual(quiet)
  })

  test("a tool lights nothing if its agent waits or speaks from that tick on", () => {
    const before = { events: [turn()] }
    expect(after("working", before, { events: [...flash, ask()] })).toEqual(
      quiet
    )
    expect(
      after("working", before, { events: flash, shown: saysAndStops })
    ).toEqual(quiet)
  })

  test("a longer tool that waiting hid lights nothing as both close", () => {
    const before = { events: [turn(), tool(), ask()] }
    const close = [event("approval.granted", "p"), event("tool.succeeded", "x")]
    expect(after("working", before, { events: close })).toEqual(quiet)
  })

  test("a rise finishes though a session.start or another tool's cancel follows", () => {
    for (const events of [[restart], [tool("z"), event("tool.cancelled", "z")]])
      expectLine(
        lineOf(
          "working",
          run(
            {
              0: { events: [turn()] },
              60: { events: flash },
              61: { events },
            },
            60 + rise + fall
          )
        ).slice(60),
        pulse
      )
  })

  test.each<[string, Line, Partial<StepInput>, Partial<StepInput>[]]>([
    [
      "a tool after its rise was cancelled",
      "working",
      { events: [turn(), tool()] },
      [{ events: [event("tool.cancelled", "x"), ...flash] }],
    ],
    [
      "a turn after a session.start",
      "thinking",
      { events: [turn()] },
      [{ events: [restart, turn("t2"), event("turn.ended", "t2")] }],
    ],
    [
      "a text after an interrupt",
      "speaking",
      { shown: says },
      [{ interrupted: true, shown: saysAndStops }],
    ],
  ])("%s still reaches 1", (_, name, before, [input]) => {
    const line = lineOf(name, run({ 0: before, 5: input! }, 5 + 2 * rise))
    expect(Math.max(...line.slice(5))).toBe(1)
  })

  test.each<[string, Line, LifecycleEvent[], Partial<StepInput>]>([
    [
      "the root speaks as a waiting subagent's tool is cancelled",
      "working",
      [turn(), tool(), tool("z", "a1"), ask("p", "a1")],
      { events: [event("tool.cancelled", "z", "a1")], shown: says },
    ],
    [
      "an agent waits as the second of its tools is cancelled",
      "working",
      [turn(), tool(), tool("y")],
      { events: [event("tool.cancelled", "y"), ask()] },
    ],
    [
      "the root works as a working subagent is cancelled",
      "thinking",
      [turn(), turn("s", "a1"), tool("z", "a1")],
      { events: [tool(), event("turn.cancelled", "s", "a1")] },
    ],
  ])("a cancel that didn't end the state leaves its rise: %s", (...given) => {
    const [, name, events, input] = given
    const frames = run({ 0: { events }, 5: input }, rise + 5)
    expectLine(lineOf(name, frames), [...rising(rise), ...falling(5)])
  })

  test("a subagent's tool lights though the last turn ends before it", () => {
    const events = [
      tool("z", "a1"),
      event("turn.ended", "t"),
      event("tool.succeeded", "z", "a1"),
    ]
    expectLine(after("working", { events: [turn()] }, { events }), pulse)
  })

  test("a tool lights only if it ran once its agent no longer waited", () => {
    const before = { events: [turn(), ask()] }
    const granted = event("approval.granted", "p")
    const early = { events: [...flash, granted] }
    expect(after("working", before, early)).toEqual(quiet)
    const late = { events: [granted, ...flash] }
    expectLine(after("working", before, late), pulse)
  })

  test.each<[Line, Partial<StepInput>, Partial<StepInput>]>([
    [
      "working",
      { events: [turn(), tool()] },
      { events: [event("tool.succeeded", "x"), ...flash] },
    ],
    [
      "speaking",
      { shown: says },
      { shown: [...stopsTalking, ...saysAndStops] },
    ],
    ["speaking", { shown: says }, { interrupted: true, shown: saysAndStops }],
  ])("%s holds at 1 for a rise if more ran whole", (name, before, input) => {
    expectLine(after(name, before, input), [
      ...rising(rise, 1),
      ...falling(fall),
    ])
  })

  test("a text that waiting hid lights nothing as it shows its last part", () => {
    const before = { events: [ask()], shown: says }
    const input = {
      events: [event("approval.granted", "p")],
      shown: saysAndStops,
    }
    expect(after("speaking", before, input)).toEqual(quiet)
  })

  test("a new tool lights beside an older one that waiting hid", () => {
    const before = { events: [turn(), tool(), ask()] }
    const events = [
      event("approval.granted", "p"),
      ...flash,
      event("tool.succeeded", "x"),
    ]
    expectLine(after("working", before, { events }), pulse)
  })

  test.each<[string, Partial<StepInput>]>([
    ["an interrupt", { interrupted: true, events: flash }],
    ["a session.start", { events: [restart, turn("t2"), ...flash] }],
  ])("a tool lights once %s has closed its agent's text", (_, input) => {
    const before = { events: [turn()], shown: says }
    expectLine(after("working", before, input), pulse)
  })

  test("a tool lights nothing on the tick its agent's text ends", () => {
    const before = { events: [turn()], shown: says }
    const input = { events: flash, shown: stopsTalking }
    expect(after("working", before, input)).toEqual(quiet)
  })

  test("a tool still lights while another agent waits", () => {
    const before = { events: [turn(), ask("p", "a1")] }
    expectLine(after("working", before, { events: flash }), pulse)
  })

  test("a text lights nothing while the root waits", () => {
    const input = { shown: saysAndStops }
    expect(after("speaking", { events: [ask()] }, input)).toEqual(quiet)
  })

  test("a turn with a tool was working, never thinking", () => {
    const whole = { events: [turn(), ...flash, event("turn.ended", "t")] }
    expectLine(after("working", {}, whole), pulse)
    expect(after("thinking", {}, whole)).toEqual(quiet)
  })

  test.each<[string, Line, Partial<StepInput>, LifecycleEvent[]]>([
    [
      "tool.cancelled",
      "working",
      { events: [turn()] },
      [tool("y"), event("tool.cancelled", "y")],
    ],
    [
      "turn.cancelled",
      "working",
      {},
      [turn(), tool(), event("turn.cancelled", "t")],
    ],
    ["turn.cancelled", "thinking", {}, [turn(), event("turn.cancelled", "t")]],
  ])("a %s gives %s no rise", (_, name, before, events) => {
    expect(after(name, before, { events })).toEqual(quiet)
  })

  test("nothing rises on the tick after a skipped gap", () => {
    const wake = { skippedTicks: 1000, events: flash }
    expect(after("working", { events: [turn()] }, wake)).toEqual(quiet)
    const said = { skippedTicks: 1000, shown: saysAndStops }
    expect(after("speaking", {}, said)).toEqual(quiet)
  })

  test("a tool during a fall rises from there, and during a rise adds nothing", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()] },
        3: { events: [event("tool.succeeded", "x")] },
        8: { events: flash },
        [rise + 20]: { events: flash },
      },
      2 * rise + 20 + fall
    )
    expectLine(lineOf("working", frames), [
      ...rising(rise),
      ...falling(20),
      ...rising(rise, falling(20).at(-1)),
      ...falling(fall),
    ])
  })
})

describe("an interrupt", () => {
  const stop: Partial<StepInput> = { interrupted: true }

  test("holds nothing that fell during a skipped gap", () => {
    const frames = run(
      { 0: { shown: saysAndStops }, 5: { ...stop, skippedTicks: 1000 } },
      10
    )
    expect(lineOf("speaking", frames).slice(5)).toEqual(zeros(5))
  })

  test.each([5, 60])(
    "holds speaking on its tick, then lets it fall, after %i ticks",
    (tick) => {
      const frames = run({ 0: { shown: says }, [tick]: stop }, tick + 1 + fall)
      const top = rising(tick).at(-1)!
      expectLine(lineOf("speaking", frames), [
        ...rising(tick),
        top,
        ...falling(fall, top),
      ])
    }
  )

  test("holds a rise whose text had already ended", () => {
    const frames = run({ 0: { shown: saysAndStops }, 5: stop }, 20)
    const top = rising(5).at(-1)!
    expectLine(lineOf("speaking", frames), [
      ...rising(5),
      top,
      ...falling(14, top),
    ])
  })

  test("leaves speaking falling if it was", () => {
    const talk = { 0: { shown: says }, 60: { shown: stopsTalking } }
    for (const finished of [talk, { 0: { shown: saysAndStops } }]) {
      const plain = lineOf("speaking", run(finished, 120))
      const stopped = run({ ...finished, 70: stop }, 120)
      expect(plain[70]).toBeLessThan(plain[69]!)
      expect(lineOf("speaking", stopped)).toEqual(plain)
    }
  })

  test.each([5, 60])(
    "leaves a tool still open lit, a rise under way included, after %i ticks",
    (tick) => {
      const frames = run(
        { 0: { events: [turn(), tool()] }, [tick]: stop },
        tick + 2 * rise
      )
      expectLine(lineOf("working", frames), rising(tick + 2 * rise))
    }
  )

  test("gives no thinking pulse, though the turn stays open", () => {
    const frames = run(
      {
        0: { events: [turn(), tool()], shown: says },
        60: stop,
        90: { events: [event("tool.cancelled", "x")] },
      },
      300
    )
    expect(lineOf("thinking", frames)).toEqual(zeros(300))
    expect(lineOf("working", frames)).toEqual(zeros(300))
  })

  const stopped = (input: Partial<StepInput>) =>
    run(
      {
        0: { events: [turn(), tool("x", "a1"), ask("p", "a2")], shown: says },
        60: stop,
        180: input,
      },
      180 + 2 * rise
    ).at(-1)!.thinking

  test.each<[string, Partial<StepInput>]>([
    ["a turn", { events: [turn("s", "a3")] }],
    ["a tool", { events: [tool("y", "a1")] }],
    ["an approval", { events: [ask("q", "a2")] }],
    [
      "a tool as short as a tick",
      {
        events: [tool("y", "a1"), event("tool.succeeded", "y", "a1")],
      },
    ],
    ["new text", { shown: saysAndStops }],
  ])("is over once %s starts", (_, input) => {
    expect(stopped(input)).toBe(1)
  })

  test.each<[string, Partial<StepInput>]>([
    ["nothing happens", {}],
    ["a duplicate turn starts", { events: [turn()] }],
    ["a duplicate tool starts", { events: [tool("x", "a1")] }],
    ["a duplicate approval starts", { events: [ask("p", "a2")] }],
    ["a tool ends", { events: [event("tool.succeeded", "x", "a1")] }],
    ["a text ends", { shown: stopsTalking }],
  ])("lasts while %s", (_, input) => {
    expect(stopped(input)).toBe(0)
  })

  test("text shown on its own tick keeps speaking up", () => {
    const frames = run(
      { 0: { shown: says }, 60: { interrupted: true, shown: says } },
      90
    )
    expectLine(lineOf("speaking", frames), rising(90))
  })
})

describe("a skipped gap", () => {
  test.each([5, 40, 90, 500])(
    "ages the lines by %i ticks as if they had run",
    (skippedTicks) => {
      const before: Log = {
        0: { events: [turn()] },
        20: { events: [tool()] },
        25: { events: [event("tool.succeeded", "x"), tool("s", "a1")] },
        28: { events: [event("tool.succeeded", "s", "a1")] },
      }
      const ran = run(before, 30 + skippedTicks + 40).slice(30 + skippedTicks)
      const skipped = run({ ...before, 30: { skippedTicks } }, 70).slice(30)
      for (const name of lines) {
        expect(lineOf(name, skipped)).toEqual(lineOf(name, ran))
      }
    }
  )

  test("an event on the tick after it starts its rise or its fall there", () => {
    const frames = run(
      {
        0: { events: [turn()] },
        30: { skippedTicks: 1000, events: [tool()] },
      },
      60
    )
    expectLine(lineOf("working", frames), [...zeros(30), ...rising(30)])
    expectLine(lineOf("thinking", frames), [...rising(30), ...falling(30)])
  })
})

test("the lines survive a JSON round trip on any tick", () => {
  const log: Log = {
    0: { events: [turn(), tool("x", "a1")], shown: says },
    5: { shown: stopsTalking },
    12: { events: [ask(), event("tool.succeeded", "x", "a1")] },
    40: { events: [event("approval.granted", "p"), tool()], shown: says },
    50: { interrupted: true },
    90: { events: [tool("y")] },
    100: { events: [event("turn.ended", "t")] },
  }
  let state = createState(creature, { seed: 1, tickHz: defaultHz })
  let restored = state
  for (let tick = 0; tick < 200; tick++) {
    const input: StepInput = {
      events: [],
      intents: [],
      shown: [],
      skippedTicks: 0,
      ...log[tick],
    }
    const next = step(creature, state, input)
    const again = step(creature, restored, input)
    expect(again.frame).toEqual(next.frame)
    state = next.state
    restored = JSON.parse(JSON.stringify(again.state)) as EngineState
    expect(restored).toEqual(state)
  }
})
