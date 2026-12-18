import { expect, test } from "vitest"
import { classify, compareLengths } from "./length.ts"

test.each([
  [0.9, 1.1, "within target"],
  [0.5, 0.899, "clear shortening"],
  [1.101, 1.2, "clear lengthening"],
  [0.8, 0.9, "inconclusive"],
  [1.1, 1.2, "inconclusive"],
  [0.8, 1.2, "inconclusive"],
])("classifies both endpoints %s and %s", (low, high, expected) => {
  expect(classify(low, high)).toBe(expected)
})

test("resamples whole tasks with replacement and repeats the seed for A/A", () => {
  const ratios = Array.from({ length: 18 }, (_, i) => (i + 1) ** 2)
  const expected = {
    median: 90.5,
    low: 30.5,
    high: 173,
    classification: "clear lengthening",
    within: false,
  }
  expect(compareLengths(ratios)).toEqual(expected)
  expect(compareLengths(ratios)).toEqual(expected)
})

test("interpolating adjacent task ratios preserves an inclusive boundary", () => {
  const ratios = [
    ...Array<number>(10).fill(0.86),
    ...Array<number>(10).fill(0.94),
  ]
  expect(compareLengths(ratios)).toMatchObject({ median: 0.9, within: true })
})
