import { createState, step, type DoIntent } from "@openpet/core"
import { serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { loadFixture, stepInputsOf } from "../replay/replay.ts"
import { run, tickHz, type Log } from "./log.ts"

const timeline = (log: Log) =>
  serializeTimeline({
    seed: 7,
    tickHz,
    frames: run(creature, 6, log).frames,
    events: [],
  })

const working: Log = [
  [0, { type: "session.start" }],
  [0.5, { type: "turn.started", id: "turn1" }],
]
const doing = (clip: string): DoIntent => ({ verb: "do", clip })

test("a declared do changes the timeline", () => {
  expect(
    firstDifference(
      timeline([...working, [2, doing("brighten")]]),
      timeline(working)
    )
  ).toBeDefined()
})

test("a do of wince, which the demo creature doesn't declare, is dropped: the timeline equals the one without it", () => {
  expect(
    firstDifference(
      timeline([...working, [2, doing("wince")]]),
      timeline(working)
    )
  ).toBeUndefined()
})

/** Each do that reaches the engine over `do-tags`, and whether it played. */
function judge() {
  const judged: [string, boolean][] = []
  let state = createState(creature, { seed: 7, tickHz })
  const fixture = loadFixture("do-tags")
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const next = step(creature, state, input)
    const played = next.state.player.doSeed !== state.player.doSeed
    for (const intent of input.intents) {
      if (intent.verb === "do") judged.push([intent.clip, played])
    }
    state = next.state
  }
  return judged
}

describe("replaying do-tags", () => {
  test("each do that reaches the engine plays or drops as the fixture says", () => {
    expect(judge()).toEqual([
      ["brighten", true],
      ["relief", false],
      ["relief", false],
      ["relief", false],
      ["brighten", false],
      ["relief", true],
    ])
  })
})

describe("a pleasant do after a failure in the same open turn", () => {
  const failed: Log = [
    ...working,
    [1, { type: "tool.started", id: "t1" }],
    [1.5, { type: "tool.failed", id: "t1" }],
  ]
  const later = (log: Log) =>
    serializeTimeline({
      seed: 7,
      tickHz,
      frames: run(creature, 32, log).frames,
      events: [],
    })
  /** Late enough that a recovery's reaction pause has ended. */
  const asked = (log: Log): Log => [...log, [30, doing("brighten")]]

  test("is dropped: the timeline equals the one without it", () => {
    expect(firstDifference(later(asked(failed)), later(failed))).toBeUndefined()
  })
})

describe("a pleasant do once the failing turn has ended", () => {
  const ended: Log = [
    [0, { type: "session.start" }],
    [0.2, { type: "turn.started", id: "turn1" }],
    [0.5, { type: "tool.started", id: "t1" }],
    [1, { type: "tool.failed", id: "t1" }],
    [1.5, { type: "tool.started", id: "t2" }],
    [2, { type: "tool.failed", id: "t2" }],
    [2.2, { type: "turn.ended", id: "turn1" }],
  ]
  const asked: Log = [...ended, [3, doing("relief")]]

  test("is dropped by the affect alone: no failure gate, pause or clip holds it", () => {
    const before = run(creature, 3, ended).state
    expect(before.work.unanswered).toEqual([])
    expect(before.player.play).toBeUndefined()
    expect(
      before.memory.filter(
        ({ key }) => key.kind === "reaction" || key.kind === "do"
      )
    ).toEqual([])
    expect(firstDifference(timeline(asked), timeline(ended))).toBeUndefined()
  })
})
