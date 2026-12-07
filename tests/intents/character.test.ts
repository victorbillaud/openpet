import { createState, step, type FeelLevel } from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  affectOf,
  allEmotions,
  at,
  declaring,
  feel,
  run,
  tickHz,
  type Log,
} from "./log.ts"

const subject = declaring(allEmotions)
const levels: FeelLevel[] = ["slightly", "clearly", "strongly"]

test("after a log full of intents, the creature rests at its baseline and reacts as a fresh one", () => {
  const log: Log = [
    [0, { type: "turn.started", id: "turn1" }],
    ...allEmotions.flatMap((emotion, i) =>
      levels.map((level, j): Log[number] => [
        (i * levels.length + j) / 3,
        feel(emotion, level),
      ])
    ),
    [2, { type: "tool.failed", id: "t1" }],
    [4, { type: "tool.succeeded", id: "t2" }],
    [8, { type: "turn.ended", id: "turn1" }],
  ]
  const busy = run(subject, 10, log).state
  const quiet = step(subject, busy, {
    events: [],
    intents: [],
    shown: [],
    skippedTicks: at(600),
  }).state
  const settled = run(subject, 2, [], quiet)
  expect(affectOf(settled.frames.at(-1)!)).toEqual(creature.character!.baseline)

  const probe: Log = [[0, { type: "tool.failed", id: "probe" }]]
  const fresh = createState(subject, { seed: 7, tickHz })
  expect(run(subject, 5, probe, settled.state).frames.map(affectOf)).toEqual(
    run(subject, 5, probe, fresh).frames.map(affectOf)
  )
})
