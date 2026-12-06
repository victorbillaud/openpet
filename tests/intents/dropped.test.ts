import type { Creature, Intent } from "@openpet/core"
import { serializeTimeline } from "@openpet/testing"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { declaring, feel, run, tickHz, type Log } from "./log.ts"

const timeline = (subject: Creature, log: Log) =>
  serializeTimeline({
    seed: 7,
    tickHz,
    frames: run(subject, 20, log).frames,
    events: [],
  })

const work: Log = [
  [0, { type: "turn.started", id: "turn1" }],
  [1, { type: "tool.started", id: "t1" }],
  [2, { type: "tool.failed", id: "t1" }],
  [6, { type: "turn.ended", id: "turn1" }],
]
const curious = declaring(["curious"])
const unknownLevel = {
  verb: "feel",
  emotion: "curious",
  level: "wildly",
} as unknown as Intent

test("a declared intent changes the timeline", () => {
  expect(
    timeline(curious, [...work, [3, feel("curious", "clearly")]])
  ).not.toBe(timeline(curious, work))
})

test.each([
  [
    "for an emotion the creature doesn't declare",
    curious,
    feel("pleased", "strongly"),
  ],
  ["at an unknown level", curious, unknownLevel],
  [
    "to a creature declaring no emotions",
    declaring([]),
    feel("curious", "strongly"),
  ],
  [
    "to a creature declaring no intents",
    { ...creature, intents: undefined },
    feel("curious", "strongly"),
  ],
])(
  "an intent %s is dropped: the timeline equals the one without it",
  (_, subject, intent) => {
    const declared: Log = [...work, [3, feel("curious", "clearly")]]
    const withIt: Log = [...declared, [1.5, intent], [3, intent]]
    expect(
      firstDifference(timeline(subject, withIt), timeline(subject, declared))
    ).toBeUndefined()
  }
)
