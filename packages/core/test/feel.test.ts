import { expect, test } from "vitest"
import {
  createState,
  emotions,
  feelLevels,
  type Creature,
  type Emotion,
} from "../src/index.ts"

const medianEvent = 0.2

test("no two emotions sit closer than one median event at clearly", () => {
  const points = Object.values(emotions)
  for (const [i, a] of points.entries()) {
    for (const b of points.slice(i + 1)) {
      const gap = Math.hypot(
        a.pleasantness - b.pleasantness,
        a.energy - b.energy
      )
      expect(gap * feelLevels.clearly).toBeGreaterThanOrEqual(medianEvent)
    }
  }
})

test("the vocabulary holds six to eight emotions", () => {
  const count = Object.keys(emotions).length
  expect(count).toBeGreaterThanOrEqual(6)
  expect(count).toBeLessThanOrEqual(8)
})

test("the levels grow from slightly to strongly", () => {
  expect(feelLevels.slightly).toBeLessThan(feelLevels.clearly)
  expect(feelLevels.clearly).toBeLessThan(feelLevels.strongly)
})

test("a creature may declare any subset of the vocabulary", () => {
  const creature: Creature = {
    behaviors: [],
    intents: { feel: ["curious", "calm"] },
  }
  expect(() => createState(creature, { seed: 1, tickHz: 60 })).not.toThrow()
})

test("a creature can't declare an emotion outside the vocabulary", () => {
  const creature: Creature = {
    behaviors: [],
    intents: { feel: ["curious", "sad" as Emotion] },
  }
  expect(() => createState(creature, { seed: 1, tickHz: 60 })).toThrow(
    /sad, which isn't in the feel vocabulary/
  )
})
