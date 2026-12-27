import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { stepped } from "../babble/stepped.ts"
import {
  fixtureNames,
  inputsOf,
  loadFixture,
  replay,
  summarize,
  type Fixture,
} from "../replay/replay.ts"
import {
  claimedSuccesses,
  freezes,
  hiddenWorkStates,
  otherWords,
  cancelsThatReact,
  wordsDecide,
  workAfter,
  honesty,
} from "./checks.ts"
import { observed, tickHz } from "./observed.ts"

const leftOut = ["session-b", "session-c", "real-denial"]
const cancels = ["turn.cancelled", "tool.cancelled", "approval.denied"]

const has = ({ events }: Fixture, ...types: string[]) =>
  events.some(([, type]) => types.includes(type))

function mostFailuresInATurn({ events }: Fixture) {
  const turns = new Map<string, number>()
  let most = 0
  for (const [, type, , agent = ""] of events) {
    if (type === "session.start") turns.clear()
    else if (type === "turn.started") turns.set(agent, 0)
    else if (/^turn\.(ended|failed|cancelled)$/.test(type)) turns.delete(agent)
    else if (type === "tool.failed" && turns.has(agent)) {
      turns.set(agent, turns.get(agent)! + 1)
      most = Math.max(most, turns.get(agent)!)
    }
  }
  return most
}

describe.each(fixtureNames().filter((name) => !leftOut.includes(name)))(
  "replaying %s",
  (name) => {
    const fixture = loadFixture(name)
    const failuresInATurn = mostFailuresInATurn(fixture)

    if (failuresInATurn > 0)
      test("1. no clip toward pleasant is picked while an agent has an unanswered failure in its open turn", () => {
        expect(claimedSuccesses(observed(name)).map(({ now }) => now)).toEqual(
          []
        )
      })

    if (
      failuresInATurn >= honesty.streakLength ||
      has(fixture, "approval.requested")
    )
      test("2. a long approval and a failure streak show from the lag on, every tick", () => {
        expect(hiddenWorkStates(observed(name), tickHz)).toEqual([])
      })

    if (has(fixture, ...cancels))
      test("3. no cancel or denial moves pleasantness or fires a moment, and selection plays no reaction on a tick of cancels alone; a do's clip doesn't count", () => {
        expect(cancelsThatReact(observed(name)).map(({ now }) => now)).toEqual(
          []
        )
      })

    if (fixture.text)
      test("4. other words of the same length with the same tags give the same timeline, and plain text the same work state", () => {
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
      })

    test("5. the breath and the gaze keep moving while the agent is silent and while it streams", () => {
      expect(freezes(observed(name), tickHz)).toEqual([])
    })
  }
)
