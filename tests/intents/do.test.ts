import {
  createState,
  feelLevels,
  step,
  type DoIntent,
  type Fact,
} from "@openpet/core"
import { serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import {
  loadFixture,
  momentsOf,
  replay,
  stepInputsOf,
} from "../replay/replay.ts"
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

test.each(["wince", "wave"])(
  "a do of %s, which the demo creature doesn't declare, is dropped: the timeline equals the one without it",
  (clip) => {
    expect(
      firstDifference(
        timeline([...working, [2, doing(clip)]]),
        timeline(working)
      )
    ).toBeUndefined()
  }
)

interface Judged {
  readonly tick: number
  readonly clip: string
  readonly played: boolean
  readonly factor?: number
  /** The clip playing or cued once selection ran, when the do was judged. */
  readonly playing?: string
  readonly pauses: readonly Fact["key"]["kind"][]
  readonly held: readonly string[]
  /** The frame's pleasantness, from the creature's baseline. */
  readonly pleasantness: number
}

/** Each do that reaches the engine over `do-tags`, and each moment fired while a do's clip played. */
function judge() {
  const fixture = loadFixture("do-tags")
  const baseline = creature.character!.baseline.pleasantness
  const judged: Judged[] = []
  const firedWhileDoing: number[] = []
  let doing = false
  let state = createState(creature, { seed: 7, tickHz })
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const next = step(creature, state, input)
    const { player, memory, claims } = next.state
    const fired = memory.some(
      (fact) => fact.key.kind === "moment" && !state.memory.includes(fact)
    )
    if (doing && state.player.play && fired) {
      firedWhileDoing.push(next.frame.tick)
    }
    const played = player.doSeed !== state.player.doSeed
    for (const intent of input.intents) {
      if (intent.verb !== "do") continue
      const judgedAgainst = played
        ? memory.filter(({ key }) => key.kind !== "do")
        : memory
      judged.push({
        tick: next.frame.tick,
        clip: intent.clip,
        played,
        ...(played ? { factor: player.play!.factor } : {}),
        ...(played || !player.play ? {} : { playing: player.play.clip }),
        pauses: judgedAgainst
          .filter(({ key }) => key.kind === "reaction" || key.kind === "do")
          .map(({ key }) => key.kind),
        held: creature.behaviors.flatMap(({ name, claims: group = [] }) =>
          Object.hasOwn(claims, name) ? group : []
        ),
        pleasantness: next.frame.channels["affect.pleasantness"]! - baseline,
      })
    }
    if (player.play?.tick === 0) doing = played
    state = next.state
  }
  return { judged, firedWhileDoing }
}

describe("replaying do-tags", () => {
  const { judged, firedWhileDoing } = judge()
  const slightly = feelLevels.slightly * creature.character!.expressiveness

  test("each do that reaches the engine plays or drops as the fixture says", () => {
    expect(judged.map(({ clip, played }) => [clip, played])).toEqual([
      ["brighten", true],
      ["relief", false],
      ["relief", false],
      ["relief", false],
      ["brighten", false],
      ["relief", true],
    ])
  })

  test("the first plays with nothing against it", () => {
    expect(judged[0]).toMatchObject({ pauses: [], held: [] })
    expect(judged[0]!.pleasantness).toBeGreaterThanOrEqual(-slightly)
  })

  test("the second is dropped while the first's clip plays", () => {
    expect(judged[1]!.playing).toBe("brighten")
  })

  test("the third is dropped under the do pause, after that clip ended", () => {
    expect(judged[2]).toMatchObject({ pauses: ["do"], held: [] })
    expect(judged[2]!.playing).toBeUndefined()
    expect(judged[2]!.pleasantness).toBeGreaterThanOrEqual(-slightly)
  })

  test("the fourth is dropped: a subagent's two failures pull pleasantness down and arm the failure gate, and nothing else holds", () => {
    expect(judged[3]).toMatchObject({ pauses: [], held: [] })
    expect(judged[3]!.playing).toBeUndefined()
    expect(judged[3]!.pleasantness).toBeLessThan(-slightly)
  })

  test("the fifth is dropped under the pause after the recovery's reaction, which ended", () => {
    expect(judged[4]).toMatchObject({ pauses: ["reaction"], held: [] })
    expect(judged[4]!.playing).toBeUndefined()
    expect(judged[4]!.pleasantness).toBeGreaterThanOrEqual(-slightly)
  })

  test("the sixth plays, at a factor other than the first's", () => {
    expect(judged[5]).toMatchObject({ pauses: [], held: [] })
    expect(judged[5]!.pleasantness).toBeGreaterThanOrEqual(-slightly)
    expect(judged[5]!.factor).not.toBe(judged[0]!.factor)
  })

  test("the parser drops the dos of wave and wince, which the creature doesn't declare", () => {
    const { dropped } = replay(creature, loadFixture("do-tags"), 7)
    expect(dropped.map(({ tag, reason }) => [tag, reason])).toEqual([
      ["<do wave/>", "undeclared"],
      ["<do wince/>", "undeclared"],
    ])
  })

  test("a moment fires, and never while a do's clip plays", () => {
    expect(momentsOf(creature, loadFixture("do-tags"))).not.toEqual([])
    expect(firedWhileDoing).toEqual([])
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

  test.each<[string, Log]>([
    [
      "a later tool's success",
      [
        [2, { type: "tool.started", id: "t2" }],
        [2.5, { type: "tool.succeeded", id: "t2" }],
      ],
    ],
    ["the turn's end", [[10, { type: "turn.ended", id: "turn1" }]]],
  ])("plays after %s", (_, after) => {
    const log = [...failed, ...after]
    expect(firstDifference(later(asked(log)), later(log))).toBeDefined()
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
