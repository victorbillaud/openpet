import { contractPrompt, createIntentParser } from "@openpet/agent-kit"
import {
  createState,
  emotions,
  feelLevels,
  lookTargets,
  type AttentionTarget,
  type Clip,
  type Emotion,
  type Intent,
  type Intents,
} from "@openpet/core"
import { expect, test } from "vitest"

const clip: Clip = {
  toward: { pleasantness: 1, energy: 0 },
  keys: {
    "face.mouthCurve": [
      [100, 0.1],
      [200, 0],
    ],
  },
}

function roundTrip(intents: Intents, examples: Intent[]) {
  const clips = Object.fromEntries(
    (intents.do ?? []).map((name) => [name, clip])
  )
  createState({ behaviors: [], clips, intents }, { seed: 1, tickHz: 60 })
  const prompt = contractPrompt(intents)
  const parser = createIntentParser(intents)
  const calls = [
    ...prompt.split("").map((unit) => parser.push(unit)),
    parser.end(),
  ]
  expect(calls.flatMap((call) => call.dropped)).toEqual([])
  const offsets: number[] = []
  let removed = 0
  const stripped = prompt.replace(/<[^>]+>/g, (tag, index: number) => {
    offsets.push(index - removed)
    removed += tag.length
    return ""
  })
  expect(calls.map((call) => call.text).join("")).toBe(stripped)
  expect(calls.flatMap((call) => call.intents)).toEqual(
    examples.map((intent, i) => ({ intent, offset: offsets[i] }))
  )
}

test("every declared verb has one example the loaded creature accepts across chunk boundaries", () => {
  for (const emotion of Object.keys(emotions) as Emotion[]) {
    const feel = { verb: "feel", emotion, level: "clearly" } as const
    roundTrip({ feel: [emotion] }, [feel])
    const prompt = contractPrompt({ feel: [emotion] })
    for (const level of Object.keys(feelLevels)) {
      expect(prompt).toContain(level)
      const parser = createIntentParser({ feel: [emotion] })
      expect(parser.push(`<feel ${emotion} ${level}/>`).intents).toEqual([
        { offset: 0, intent: { ...feel, level } },
      ])
    }
  }
  for (const target of Object.keys(lookTargets) as AttentionTarget[]) {
    roundTrip({ look: [target] }, [{ verb: "look", target }])
  }
  for (let length = 1; length <= 32; length++) {
    const name = "a" + "-0z".repeat(11).slice(0, length - 1)
    roundTrip({ feel: ["calm"], look: ["work"], do: [name] }, [
      { verb: "feel", emotion: "calm", level: "clearly" },
      { verb: "look", target: "work" },
      { verb: "do", clip: name },
    ])
    const bad = name + ">"
    expect(() =>
      createState(
        {
          behaviors: [],
          clips: { [bad]: clip },
          intents: { do: [bad] },
        },
        { seed: 1, tickHz: 60 }
      )
    ).toThrow(RangeError)
  }
})
