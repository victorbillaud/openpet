import { affectChannels } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, replay } from "../replay/replay.ts"

const roundingSlack = 1 + 1e-12

describe.each(fixtureNames())("the demo creature replaying %s", (name) => {
  const { frames, tickHz } = replay(creature, loadFixture(name), 7)
  const rateCap = 1 / tickHz

  test.each(Object.keys(affectChannels))(
    "%s never jumps: no frame moves it more than the rate cap",
    (channel) => {
      const values = frames.map((frame) => frame.channels[channel]!)
      let largestStep = 0
      let largest = 0
      values.forEach((value, i) => {
        largest = Math.max(largest, Math.abs(value))
        if (i > 0) {
          largestStep = Math.max(largestStep, Math.abs(value - values[i - 1]!))
        }
      })
      expect(largestStep).toBeLessThanOrEqual(rateCap * roundingSlack)
      expect(largest).toBeLessThanOrEqual(1)
    }
  )
})
