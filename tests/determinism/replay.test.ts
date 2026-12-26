import { defaultTickHz } from "@openpet/core"
import { serializeEvents, serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { displayedPerSecond, inputsOf } from "../replay/inputs.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  summarize,
} from "../replay/replay.ts"

const first = (name: string) => replay(creature, loadFixture(name), 7)

describe.each(fixtureNames())("replaying %s with the demo creature", (name) => {
  const fixture = loadFixture(name)
  const first = replay(creature, fixture, 7)

  test("gives a byte-identical timeline and the same events twice", () => {
    const second = replay(creature, fixture, 7)
    expect(
      firstDifference(serializeTimeline(second), serializeTimeline(first))
    ).toBeUndefined()
    expect(
      firstDifference(serializeEvents(second), serializeEvents(first))
    ).toBeUndefined()
  })

  test("matches the stored timeline", async () => {
    await expect(summarize(first)).toMatchFileSnapshot(
      `__snapshots__/replay-${name}.jsonl`
    )
  })
})

const withText = fixtureNames().filter((name) => loadFixture(name).text)

describe.each(withText)("streaming the text of %s", (name) => {
  const fixture = loadFixture(name)
  const whole = Math.max(...fixture.text!.map(([, text]) => text.length))
  test.each([1, 2, 3, 5, whole])(
    "in chunks of %i characters gives the same timeline, the same events and the same inputs",
    (chunk) => {
      const chunked = replay(creature, fixture, 7, defaultTickHz, chunk)
      expect(
        firstDifference(
          serializeTimeline(chunked),
          serializeTimeline(first(name))
        )
      ).toBeUndefined()
      expect(
        firstDifference(serializeEvents(chunked), serializeEvents(first(name)))
      ).toBeUndefined()
      const inputs = (chunk?: number) =>
        JSON.stringify(inputsOf(creature, fixture, chunk).inputs)
      expect(firstDifference(inputs(chunk), inputs())).toBeUndefined()
    }
  )

  test("shows each text one code unit at a time, when it reaches it, then ends it", () => {
    const { inputs, texts } = inputsOf(creature, fixture)
    const ends = inputs.flatMap(({ atMs, input }, at) =>
      "ended" in input ? [{ atMs, at }] : []
    )
    const whole = texts.filter(({ cutAtMs }) => cutAtMs === undefined)
    expect(ends).toHaveLength(whole.length)
    whole.forEach(({ atMs: startMs, text }, i) => {
      const end = ends.find(
        ({ atMs }) =>
          atMs === startMs + (text.length * 1000) / displayedPerSecond
      )!
      expect(end, `the end of text ${i}`).toBeDefined()
      expect(inputs[end.at - 1]!.input).toEqual({ shown: 1 })
    })
    const shown = inputs.filter(({ input }) => "shown" in input)
    const unitsBefore = ({ atMs, text, cutAtMs }: (typeof texts)[number]) =>
      [...Array(text.length).keys()].filter(
        (unit) =>
          cutAtMs === undefined ||
          atMs + ((unit + 1) * 1000) / displayedPerSecond < cutAtMs
      ).length
    expect(shown).toHaveLength(
      texts.reduce((sum, text) => sum + unitsBefore(text), 0)
    )
    for (const { input } of shown) expect(input).toEqual({ shown: 1 })
  })
})
