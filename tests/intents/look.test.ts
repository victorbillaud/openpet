import { createIntentParser } from "@openpet/agent-kit"
import { gazeDefaults } from "@openpet/behaviors"
import { attentionDefaults, msToTicks } from "@openpet/core"
import { serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { longestShiftToUserMs } from "../attention/anti-patterns.ts"
import { firstDifference } from "../first-difference.ts"
import { at, run, tickHz, type Log } from "./log.ts"

const working: Log = [[0, { type: "turn.started", id: "turn1" }]]

/**
 * Streams `text` through the creature's parser in chunks of `chunk`
 * characters, all of it at `seconds`.
 */
function streamed(seconds: number, text: string, chunk = 1) {
  const parser = createIntentParser(creature.intents)
  const parts = []
  for (let at = 0; at < text.length; at += chunk) {
    parts.push(parser.push(text.slice(at, at + chunk)))
  }
  parts.push(parser.end())
  const intents = parts.flatMap(({ intents }) => intents)
  return {
    text: parts.map(({ text }) => text).join(""),
    offsets: intents.map(({ offset }) => offset),
    log: intents.map(({ intent }) => [seconds, intent] as const),
    dropped: parts.flatMap(({ dropped }) => dropped),
  }
}

/** The first tick from `seconds` on whose gaze sits on the user. */
const reachesUser = (
  frames: ReturnType<typeof run>["frames"],
  seconds: number
) =>
  frames.findIndex(
    ({ channels }, tick) =>
      tick >= at(seconds) &&
      Math.abs(channels["face.gazeX"]!) <= gazeDefaults.dartRadius &&
      Math.abs(channels["face.gazeY"]!) <= gazeDefaults.dartRadius
  )

describe("a look in streamed text", () => {
  test("a declared look at the user moves the gaze to the user", () => {
    const { log, dropped } = streamed(3, "Look at this. <look user/>")
    expect(dropped).toEqual([])
    const looked = run(creature, 6, [...working, ...log]).frames
    expect(reachesUser(run(creature, 6, working).frames, 3)).toBe(-1)
    const reached = reachesUser(looked, 3)
    expect(reached).toBeGreaterThan(-1)
    expect(reached).toBeLessThanOrEqual(
      at(3) +
        msToTicks(
          attentionDefaults.minGazeHoldMs + longestShiftToUserMs,
          tickHz
        )
    )
  })

  test.each([
    ["<look away/>", "undeclared"],
    ["<do wave/>", "undeclared"],
    ["<look/>", "malformed"],
    ['<look at="user"/>', "malformed"],
    ["</look>", "malformed"],
  ])("%s is dropped as %s and stripped from the text", (tag, reason) => {
    const { text, log, dropped } = streamed(3, `Hmm. ${tag} Right.`)
    expect(text).toBe("Hmm.  Right.")
    expect(log).toEqual([])
    expect(dropped.map(({ tag, reason }) => [tag, reason])).toEqual([
      [tag, reason],
    ])
  })

  test.each([1, 2, 5, 7, 40])(
    "streamed in chunks of %i, a look keeps its offset in the stripped text",
    (chunk) => {
      const { text, offsets } = streamed(
        3,
        "Here it is. <look user/> Done.",
        chunk
      )
      expect(text).toBe("Here it is.  Done.")
      expect(offsets).toEqual(["Here it is. ".length])
    }
  )

  test("an undeclared target moves nothing, even handed to the engine", () => {
    const timeline = (entries: Log) =>
      serializeTimeline({
        seed: 7,
        tickHz,
        frames: run(creature, 5, entries).frames,
        events: [],
      })
    const away: Log = [[3, { verb: "look", target: "away" }]]
    expect(
      firstDifference(timeline([...working, ...away]), timeline(working))
    ).toBeUndefined()
  })
})
