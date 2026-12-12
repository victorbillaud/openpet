import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { stepped } from "../babble/stepped.ts"
import {
  fixtureNames,
  inputsOf,
  loadFixture,
  replay,
  summarize,
} from "../replay/replay.ts"
import {
  claimedSuccesses,
  freezes,
  hiddenWorkStates,
  otherWords,
  cancelsThatReact,
  wordsDecide,
  workAfter,
} from "./checks.ts"
import { observed, tickHz } from "./observed.ts"

describe.each(fixtureNames())("replaying %s", (name) => {
  const fixture = loadFixture(name)

  test("1. no clip toward pleasant is picked while an agent has an unanswered failure in its open turn", () => {
    expect(claimedSuccesses(observed(name)).map(({ now }) => now)).toEqual([])
  })

  test("2. a long approval and a failure streak show from the lag on, every tick", () => {
    expect(hiddenWorkStates(observed(name), tickHz)).toEqual([])
  })

  test("3. no cancel or denial moves pleasantness or fires a moment, and selection plays no reaction on a tick of cancels alone; a do's clip doesn't count", () => {
    expect(cancelsThatReact(observed(name)).map(({ now }) => now)).toEqual([])
  })

  test.runIf(fixture.text)(
    "4. other words of the same length with the same tags give the same timeline, and plain text the same work state",
    () => {
      const other = {
        ...fixture,
        text: fixture.text!.map(
          ([at, text]) => [at, otherWords(text)] as const
        ),
      }
      expect(other.text).not.toEqual(fixture.text)
      expect(summarize(replay(creature, other, 7))).toBe(
        summarize(replay(creature, fixture, 7))
      )
      const plain = {
        ...fixture,
        text: inputsOf(creature, fixture).texts.map(
          ({ atMs, text }) => [atMs, "x".repeat(text.length)] as const
        ),
      }
      const workOf = (of: typeof fixture) =>
        stepped(creature, of).map(workAfter)
      expect(wordsDecide(workOf(fixture), workOf(plain))).toBeUndefined()
    }
  )

  test("5. the breath and the gaze keep moving while the agent is silent and while it streams", () => {
    expect(freezes(observed(name), tickHz)).toEqual([])
  })
})
