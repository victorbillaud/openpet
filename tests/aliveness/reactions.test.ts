import { brighten, relief, wince } from "@openpet/behaviors"
import { createState, step, type Creature } from "@openpet/core"
import { expect, test } from "vitest"

const tickHz = 60
const rest = (channel: string) => (channel === "face.eyeOpenness" ? 1 : 0)

test.each([wince(), relief(), brighten()])(
  "$name, picked once, returns to rest on its own within 2 s and stays there",
  (reaction) => {
    const creature: Creature = {
      behaviors: [reaction],
      moments: {
        oops: {
          on: "tool.failed",
          counts: "tool.failed",
          atLeast: 1,
          cooldownMs: 0,
        },
      },
      pools: { oops: { reactions: [reaction.name] } },
    }
    let state = createState(creature, { seed: 1, tickHz })
    const away: number[] = []
    for (let tick = 0; tick < 60 * tickHz; tick++) {
      const next = step(creature, state, {
        events: tick === 0 ? [{ type: "tool.failed", id: "t1" }] : [],
        intents: [],
        skippedTicks: 0,
      })
      const atRest = Object.keys(reaction.channels).every(
        (channel) => next.frame.channels[channel] === rest(channel)
      )
      if (!atRest) away.push(tick)
      state = next.state
    }
    expect(away[0]).toBe(1)
    expect(away.at(-1)).toBeLessThan(2 * tickHz)
    expect(away).toHaveLength(away.at(-1)!)
  }
)
