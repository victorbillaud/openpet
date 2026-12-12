import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { stepped } from "../babble/stepped.ts"
import type { Fixture } from "../replay/replay.ts"
import { otherWords, wordsDecide, workAfter } from "./checks.ts"

const workOf = (fixture: Fixture) => stepped(creature, fixture).map(workAfter)

describe("the words check", () => {
  test("otherWords keeps tags, spaces and length, and changes every word", () => {
    const text =
      "Fix x1 <feel calm clearly/>now, <do brighten/>ok <feel concerned"
    expect(otherWords(text)).toBe(
      "xxy yx <feel calm clearly/>xxx, <do brighten/>xx <feel concerned"
    )
  })

  test("otherWords swaps the words after a bare < in prose, and keeps an unclosed tag", () => {
    expect(otherWords("a < b and c > d")).toBe("x < x xxx x > x")
    expect(otherWords("1<2 is <dog> fine")).toBe("x<x xx <xxx> xxxx")
    expect(otherWords("Ok <do wave\nnow")).toBe("xx <do wave\nxxx")
  })

  test("catches a text that changes an open list", () => {
    const fixture: Fixture = {
      seconds: 3,
      events: [
        [0, "session.start"],
        [100, "turn.started", "turn1"],
      ],
    }
    const changed: Fixture = {
      ...fixture,
      events: [...fixture.events, [1000, "tool.started", "t1"]],
    }
    const opened = workOf(changed).findIndex(({ tools }) => tools.length > 0)
    expect(opened).toBeGreaterThan(0)
    expect(wordsDecide(workOf(fixture), workOf(changed))).toBe(opened)
  })
})
