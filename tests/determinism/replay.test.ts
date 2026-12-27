import { defaultTickHz } from "@openpet/core"
import { serializeEvents, serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { inputsOf } from "../replay/inputs.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  summarize,
} from "../replay/replay.ts"

describe.each(fixtureNames())("replaying %s with the demo creature", (name) => {
  const fixture = loadFixture(name)
  const first = replay(creature, fixture, 7)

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
  const first = replay(creature, fixture, 7)
  test.each([1, whole])(
    "in chunks of %i characters gives the same timeline, the same events and the same inputs",
    (chunk) => {
      const chunked = replay(creature, fixture, 7, defaultTickHz, chunk)
      expect(
        firstDifference(serializeTimeline(chunked), serializeTimeline(first))
      ).toBeUndefined()
      expect(
        firstDifference(serializeEvents(chunked), serializeEvents(first))
      ).toBeUndefined()
      const inputs = (chunk?: number) =>
        JSON.stringify(inputsOf(creature, fixture, chunk).inputs)
      expect(firstDifference(inputs(chunk), inputs())).toBeUndefined()
    }
  )
})
