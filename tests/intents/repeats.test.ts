import { beforeAll, expect, test } from "vitest"
import {
  allEmotions,
  declaring,
  farthest,
  feel,
  run,
  type Log,
  type Run,
} from "./log.ts"

const subject = declaring(allEmotions)
let quiet: Run
beforeAll(() => {
  quiet = run(subject, 30)
})

test.each(["curious", "hesitant"] as const)(
  "%s clearly every 0.5 s for 10 s moves the affect no further than once",
  (emotion) => {
    const once = run(subject, 30, [[1, feel(emotion, "clearly")]])
    const repeated: Log = Array.from({ length: 21 }, (_, i) => [
      1 + i / 2,
      feel(emotion, "clearly"),
    ])
    expect(farthest(run(subject, 30, repeated), quiet)).toBeLessThanOrEqual(
      farthest(once, quiet) + 1e-12
    )
  }
)
