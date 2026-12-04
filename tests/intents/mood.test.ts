import { expect, test } from "vitest"
import { allEmotions, at, declaring, feel, run, type Log } from "./log.ts"

test("feel never moves the mood", () => {
  const subject = declaring(allEmotions)
  const work: Log = [
    [0, { type: "turn.started", id: "turn1" }],
    ...Array.from({ length: 40 }, (_, i): Log[number] => [
      1 + i,
      { type: "tool.failed", id: `t${i}` },
    ]),
    [45, { type: "turn.ended", id: "turn1" }],
  ]
  const feels: Log = Array.from({ length: 120 }, (_, i) => [
    i / 2,
    feel(allEmotions[i % allEmotions.length]!, "strongly"),
  ])
  const without = run(subject, 90, work).moods
  const felt = run(subject, 90, [...work, ...feels]).moods
  expect(without[at(45)]!.pleasantness).toBeLessThan(-0.01)
  expect(felt).toEqual(without)
})
