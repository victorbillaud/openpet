import { describe, expect, test } from "vitest"
import {
  affectChannels,
  agentChannels,
  attentionChannels,
  reflexChannels,
} from "../src/index.ts"

const groups = {
  affectChannels,
  agentChannels,
  attentionChannels,
  reflexChannels,
}

describe("the shared channels", () => {
  test.each(Object.entries(groups))(
    "%s are frozen all the way down",
    (_, channels) => {
      expect(Object.isFrozen(channels)).toBe(true)
      for (const meta of Object.values(channels)) {
        expect(Object.isFrozen(meta)).toBe(true)
        expect(Object.isFrozen(meta.range)).toBe(true)
      }
    }
  )

  test("add, move linearly between frames, and state their ranges", () => {
    const all = Object.entries(Object.assign({}, ...Object.values(groups)))
    const line = { blend: "add", interpolation: "linear" }
    expect(Object.fromEntries(all)).toEqual({
      "affect.pleasantness": { ...line, range: [-1, 1] },
      "affect.energy": { ...line, range: [-1, 1] },
      "agent.waiting": { ...line, range: [0, 1] },
      "agent.speaking": { ...line, range: [0, 1] },
      "agent.working": { ...line, range: [0, 1] },
      "agent.thinking": { ...line, range: [0, 1] },
      "attention.x": { ...line, range: [-1, 1] },
      "attention.y": { ...line, range: [-1, 1] },
      "reflex.breath": { ...line, range: [-1, 1] },
      "reflex.blink": { ...line, range: [0, 1] },
    })
  })

  test("list the agent's states in the order a badge reads them", () => {
    expect(Object.keys(agentChannels)).toEqual([
      "agent.waiting",
      "agent.speaking",
      "agent.working",
      "agent.thinking",
    ])
  })
})
