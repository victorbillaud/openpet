import { describe, expect, test } from "vitest"
import {
  affectChannels,
  attentionChannels,
  reflexChannels,
} from "../src/index.ts"

const groups = { affectChannels, attentionChannels, reflexChannels }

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
      "attention.x": { ...line, range: [-1, 1] },
      "attention.y": { ...line, range: [-1, 1] },
      "reflex.breath": { ...line, range: [-1, 1] },
      "reflex.blink": { ...line, range: [0, 1] },
    })
  })
})
