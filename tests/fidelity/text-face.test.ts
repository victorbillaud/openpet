import { blink, blinkDefaults, breathing } from "@openpet/behaviors"
import { msToTicks } from "@openpet/core"
import { textFace } from "@openpet/renderer-text-face"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"

const tickHz = 60
const shortestVisibleBlink = msToTicks(100, tickHz)

const maxDoubleGap = msToTicks(blinkDefaults.doubleGapMaxMs, tickHz)

function runsWhere<T>(items: readonly T[], hit: (item: T) => boolean) {
  const runs: number[][] = []
  items.forEach((item, i) => {
    if (!hit(item)) return
    if (i > 0 && hit(items[i - 1]!)) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  return runs
}

describe.each([1, 2, 3])("the text face over ten minutes, seed %i", (seed) => {
  const { frames } = record(
    { behaviors: [breathing(), blink()] },
    { seed, seconds: 600, tickHz }
  )
  const engineBlinks = runsWhere(
    frames,
    (frame) => frame.channels["body.eyeOpenness"] !== 1
  )
  const faces = frames.map(textFace)
  const shownBlinks = runsWhere(faces, (face) => !face.includes("◕"))

  test("shows every blink the engine sends", () => {
    expect(shownBlinks).toHaveLength(engineBlinks.length)
  })

  test("shows both blinks of every double blink", () => {
    const doubles = engineBlinks.flatMap((second, i) => {
      const first = engineBlinks[i - 1]
      return first && second[0]! - first[0]! <= maxDoubleGap
        ? [[first, second]]
        : []
    })
    expect(doubles.length).toBeGreaterThan(0)
    const shownStarts = new Set(shownBlinks.map((run) => run[0]))
    for (const run of doubles.flat()) {
      expect(run.some((tick) => shownStarts.has(tick))).toBe(true)
    }
  })

  test("shows each blink long enough to read, with the eyes shut", () => {
    for (const run of shownBlinks) {
      expect(run.length).toBeGreaterThanOrEqual(shortestVisibleBlink)
      expect(run.some((tick) => faces[tick]!.includes("-‿-"))).toBe(true)
    }
  })

  test("keeps the blink within the engine's blink", () => {
    const length =
      msToTicks(blinkDefaults.closeMs, tickHz) +
      msToTicks(blinkDefaults.openMs, tickHz)
    for (const run of shownBlinks) expect(run.length).toBeLessThan(length)
  })
})
