import { affectChannels } from "@openpet/contract"
import type { Creature } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, replay } from "../replay/replay.ts"

const roundingSlack = 1 + 1e-12

const expressive: Creature = {
  ...creature,
  character: { ...creature.character!, expressiveness: 4 },
}

const creatures: [string, Creature][] = [
  ["the demo creature", creature],
  ["the demo creature at expressiveness 4", expressive],
]

const valuesOf = (subject: Creature, name: string) => {
  const { frames, tickHz } = replay(subject, loadFixture(name), 7)
  return {
    tickHz,
    channels: Object.keys(affectChannels).map(
      (channel) =>
        [channel, frames.map((frame) => frame.channels[channel]!)] as const
    ),
  }
}

describe.each(creatures)("%s", (_, subject) => {
  describe.each(fixtureNames())("replaying %s", (name) => {
    const { tickHz, channels } = valuesOf(subject, name)
    const rateCap = 1 / tickHz

    test.each(channels)(
      "%s never jumps: no frame moves it more than the rate cap",
      (_, values) => {
        let largestStep = 0
        let largest = 0
        values.forEach((value, i) => {
          largest = Math.max(largest, Math.abs(value))
          if (i > 0) {
            largestStep = Math.max(
              largestStep,
              Math.abs(value - values[i - 1]!)
            )
          }
        })
        expect(largestStep).toBeLessThanOrEqual(rateCap * roundingSlack)
        expect(largest).toBeLessThanOrEqual(1)
      }
    )
  })
})

test("the expressive creature reaches the ±1 clamp in some replay", () => {
  const reached = fixtureNames().some((name) =>
    valuesOf(expressive, name).channels.some(([, values]) =>
      values.some((value) => Math.abs(value) === 1)
    )
  )
  expect(reached).toBe(true)
}, 60_000)
