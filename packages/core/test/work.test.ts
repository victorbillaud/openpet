import { describe, expect, test } from "vitest"
import {
  createState,
  msToTicks,
  step,
  type Creature,
  type EngineState,
  type LifecycleEvent,
  type Open,
  type WorkState,
} from "../src/index.ts"
import { noWork, stepWork, workDefaults } from "../src/work.ts"

const tickHz = 60
const creature: Creature = { behaviors: [] }

type Log = Readonly<
  Record<
    number,
    | readonly LifecycleEvent[]
    | { skipped: number; events: readonly LifecycleEvent[] }
  >
>

/** The open work after each tick of `log`, keyed by tick. */
function workOf(
  log: Log,
  total = Math.max(...Object.keys(log).map(Number)) + 1
) {
  let state: EngineState = createState(creature, { seed: 1, tickHz })
  const after: WorkState[] = []
  for (let tick = 0; tick < total; tick++) {
    const entry = log[tick] ?? []
    const { skipped, events } =
      "skipped" in entry ? entry : { skipped: 0, events: entry }
    state = step(creature, state, {
      events,
      intents: [],
      shown: [],
      skippedTicks: skipped,
    }).state
    after.push(state.work)
  }
  return after
}

const listsOf = ({ turns, tools, approvals }: WorkState) => ({
  turns,
  tools,
  approvals,
})

const ids = (open: readonly Open[]) =>
  open.map(({ agent, id }) => (agent === undefined ? id : `${agent}/${id}`))

const root = (type: LifecycleEvent["type"], id: string): LifecycleEvent =>
  ({ type, id }) as LifecycleEvent
const sub = (type: LifecycleEvent["type"], id: string): LifecycleEvent =>
  ({ type, id, agent: "a1" }) as LifecycleEvent

describe("the open work", () => {
  test("keys each entry by its agent and its id", () => {
    const after = workOf({
      0: [root("turn.started", "t1"), sub("turn.started", "t1")],
      1: [sub("turn.ended", "t1")],
    })
    expect(ids(after[0]!.turns)).toEqual(["t1", "a1/t1"])
    expect(ids(after[1]!.turns)).toEqual(["t1"])
  })

  test("ignores a start already open, so the first one wins", () => {
    const after = workOf({
      0: [root("tool.started", "x")],
      5: [root("tool.started", "x"), root("approval.requested", "x")],
      6: [root("approval.requested", "x")],
    })
    expect(after[6]!.tools).toEqual([{ id: "x", at: 0, order: 0 }])
    expect(after[6]!.approvals).toEqual([{ id: "x", at: 5, order: 2 }])
  })

  test("closes nothing on an end with no open start, or one of another kind", () => {
    const after = workOf({
      0: [root("turn.started", "x"), root("tool.started", "y")],
      1: [root("tool.succeeded", "x"), root("turn.ended", "y")],
    })
    expect(listsOf(after[1]!)).toEqual(listsOf(after[0]!))
  })

  test.each(["turn.ended", "turn.failed", "turn.cancelled"] as const)(
    "a %s closes the turn with its agent's tools and approvals, and leaves other agents' alone",
    (end) => {
      const after = workOf({
        0: [
          root("turn.started", "t1"),
          root("tool.started", "x"),
          root("approval.requested", "p"),
          sub("turn.started", "s"),
          sub("tool.started", "x"),
          sub("approval.requested", "p"),
        ],
        1: [root(end, "t1")],
      })
      expect(ids(after[1]!.turns)).toEqual(["a1/s"])
      expect(ids(after[1]!.tools)).toEqual(["a1/x"])
      expect(ids(after[1]!.approvals)).toEqual(["a1/p"])
    }
  )

  test("a new turn closes its agent's open one, with that agent's tools and approvals", () => {
    const after = workOf({
      0: [
        root("turn.started", "t1"),
        root("tool.started", "x"),
        root("approval.requested", "p"),
        sub("turn.started", "s"),
      ],
      1: [root("turn.started", "t2")],
    })
    expect(ids(after[1]!.turns)).toEqual(["a1/s", "t2"])
    expect(after[1]!.tools).toEqual([])
    expect(after[1]!.approvals).toEqual([])
  })

  test.each(["approval.granted", "approval.denied"] as const)(
    "an approval with no open turn stays pending until %s",
    (end) => {
      const after = workOf({
        0: [root("approval.requested", "p")],
        1: { skipped: msToTicks(30 * 60_000, tickHz), events: [] },
        2: [root(end, "p")],
      })
      expect(ids(after[1]!.approvals)).toEqual(["p"])
      expect(after[2]!.approvals).toEqual([])
    }
  )

  test("a tool that returned closes, by its own agent and id", () => {
    const after = workOf({
      0: [root("tool.started", "x"), sub("tool.started", "x")],
      1: [root("tool.started", "y"), root("tool.ended", "x")],
    })
    expect(ids(after[1]!.tools)).toEqual(["a1/x", "y"])
  })

  test("nothing closes on a timer", () => {
    const after = workOf({
      0: [
        root("turn.started", "t1"),
        root("tool.started", "x"),
        root("approval.requested", "p"),
      ],
      1: { skipped: msToTicks(30 * 60_000, tickHz), events: [] },
      2: [],
    })
    expect(after[2]).toEqual(after[0])
  })

  test("a wake tick still opens and closes", () => {
    const after = workOf({
      0: [root("turn.started", "t1")],
      1: {
        skipped: 1000,
        events: [root("turn.ended", "t1"), root("tool.started", "x")],
      },
    })
    expect(after[1]!.turns).toEqual([])
    expect(after[1]!.tools).toEqual([{ id: "x", at: 1001, order: 2 }])
  })

  test("session.start closes everything", () => {
    const after = workOf({
      0: [
        root("turn.started", "t1"),
        root("tool.started", "x"),
        sub("approval.requested", "p"),
      ],
      1: [{ type: "session.start" }, root("tool.started", "y")],
    })
    expect(after[1]).toEqual({
      turns: [],
      tools: [{ id: "y", at: 1, order: 4 }],
      approvals: [],
      seen: 5,
      unanswered: [],
    })
  })

  test("an unknown type changes nothing", () => {
    const after = workOf({
      0: [root("turn.started", "t1")],
      1: [{ type: "turn.paused", id: "t1" } as unknown as LifecycleEvent],
    })
    expect(listsOf(after[1]!)).toEqual(listsOf(after[0]!))
  })

  test("gives each event its place among all the events the run has seen", () => {
    const after = workOf({
      0: [root("turn.started", "t1"), sub("tool.started", "x")],
      2: [{ type: "session.start" }, root("tool.started", "y")],
    })
    expect(after[0]!.seen).toBe(2)
    expect(after[0]!.tools).toEqual([
      { agent: "a1", id: "x", at: 0, order: 1, inTurn: true },
    ])
    expect(after[2]!.tools).toEqual([{ id: "y", at: 2, order: 3 }])
  })
})

describe("a tool that returned", () => {
  const failing = [
    root("turn.started", "t"),
    root("tool.started", "x"),
    root("tool.failed", "x"),
  ]

  test("answers no failure, even when it started after it", () => {
    const after = workOf({
      0: failing,
      1: [root("tool.started", "y"), root("tool.ended", "y")],
      2: [root("tool.succeeded", "y")],
    })
    expect(after[1]!.unanswered).toEqual([{ order: 2 }])
    expect(after[2]!.unanswered).toEqual([{ order: 2 }])
  })

  test("may still fail: its late failure stands until a later tool succeeds", () => {
    const after = workOf({
      0: [root("turn.started", "t"), root("tool.started", "x")],
      1: [root("tool.ended", "x")],
      2: [root("tool.failed", "x")],
      3: [root("tool.started", "y"), root("tool.succeeded", "y")],
    })
    expect(after.map(({ unanswered }) => unanswered)).toEqual([
      [],
      [],
      [{ order: 3 }],
      [],
    ])
  })
})

describe("the cap", () => {
  const max = workDefaults.maxOpen
  const agents = (count: number, type: LifecycleEvent["type"], id: string) =>
    Array.from(
      { length: count },
      (_, i) => ({ type, id, agent: `a${i}` }) as LifecycleEvent
    )

  test.each(["tool.started", "approval.requested"] as const)(
    "a %s past it closes the oldest of its list silently",
    (type) => {
      const { work, tracked } = stepWork(
        noWork,
        agents(max + 1, type, "x"),
        0,
        { count: 0 }
      )
      const list = type === "tool.started" ? work.tools : work.approvals
      expect(list).toHaveLength(max)
      expect(list[0]!.agent).toBe("a1")
      expect(tracked.at(-1)!.closed).toEqual([
        expect.objectContaining({ agent: "a0", id: "x" }),
      ])
    }
  )

  test("a turn.started past it closes the oldest turn silently, with that agent's tools and approvals", () => {
    const { work, tracked } = stepWork(
      noWork,
      [
        sub("tool.started", "x"),
        sub("approval.requested", "p"),
        root("tool.started", "y"),
        ...agents(max + 1, "turn.started", "t").map((event, i) =>
          i === 1 ? sub("turn.started", "t") : event
        ),
      ],
      0,
      { count: 0 }
    )
    expect(work.turns).toHaveLength(max)
    expect(ids(work.turns)).not.toContain("a0/t")
    expect(ids(work.tools)).toEqual(["a1/x", "y"])
    expect(
      tracked.at(-1)!.closed.map(({ kind, agent, id }) => [kind, agent, id])
    ).toEqual([["turn", "a0", "t"]])
    const lastStart = stepWork(
      work,
      agents(max + 2, "turn.started", "t").slice(max + 1),
      1,
      {
        count: 0,
      }
    )
    expect(
      lastStart.tracked[0]!.closed.map(({ kind, agent }) => [kind, agent])
    ).toEqual([
      ["turn", "a1"],
      ["tool", "a1"],
      ["approval", "a1"],
    ])
  })

  test("a turn it closes takes its agent's failure mark, and no other agent's", () => {
    const z = (type: LifecycleEvent["type"], id: string) =>
      ({ type, id, agent: "z" }) as LifecycleEvent
    const failing = stepWork(
      noWork,
      [
        z("turn.started", "t"),
        root("turn.started", "t"),
        z("tool.started", "x"),
        z("tool.failed", "x"),
        root("tool.started", "y"),
        root("tool.failed", "y"),
      ],
      0,
      { count: 0 }
    ).work
    expect(failing.unanswered).toEqual([{ agent: "z", order: 3 }, { order: 5 }])
    const { work } = stepWork(
      failing,
      agents(max - 1, "turn.started", "s"),
      1,
      { count: 0 }
    )
    expect(ids(work.turns)).not.toContain("z/t")
    expect(work.unanswered).toEqual([{ order: 5 }])
  })
})
