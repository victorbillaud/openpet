import { blink, blinkDefaults, breathing } from "@openpet/behaviors"
import { msToTicks } from "@openpet/core"
import { textFace } from "@openpet/renderer-text-face"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"

const tickHz = 60
const shortestVisibleBlink = msToTicks(100, tickHz)

function runsWhere<T>(items: readonly T[], hit: (item: T) => boolean) {
  const runs: T[][] = []
  items.forEach((item, i) => {
    if (!hit(item)) return
    if (i > 0 && hit(items[i - 1]!)) runs.at(-1)!.push(item)
    else runs.push([item])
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
  const shownBlinks = runsWhere(
    frames.map(textFace),
    (face) => !face.includes("◕")
  )

  test("shows every blink the engine sends", () => {
    expect(shownBlinks).toHaveLength(engineBlinks.length)
  })

  test("shows each blink long enough to read, with the eyes shut", () => {
    for (const faces of shownBlinks) {
      expect(faces.length).toBeGreaterThanOrEqual(shortestVisibleBlink)
      expect(faces.some((face) => face.includes("-‿-"))).toBe(true)
    }
  })

  test("keeps the blink within the engine's blink", () => {
    const length =
      msToTicks(blinkDefaults.closeMs, tickHz) +
      msToTicks(blinkDefaults.openMs, tickHz)
    for (const faces of shownBlinks) expect(faces.length).toBeLessThan(length)
  })
})
