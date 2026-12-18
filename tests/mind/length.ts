import { randomInt } from "@openpet/core"

const bootstrapSeed = 7
const resamples = 10_000
const lower = 0.9
const upper = 1.1

export function classify(low: number, high: number) {
  if (low >= lower && high <= upper) return "within target"
  if (high < lower) return "clear shortening"
  if (low > upper) return "clear lengthening"
  return "inconclusive"
}

function percentile(sorted: readonly number[], fraction: number) {
  const index = (sorted.length - 1) * fraction
  const left = sorted[Math.floor(index)]!
  const right = sorted[Math.ceil(index)]!
  if (left === right) return left
  const value = left + (right - left) * (index - Math.floor(index))
  // The midpoint of 0.86 and 0.94 can land one floating-point step below 0.90.
  if (Math.abs(value - lower) <= Number.EPSILON) return lower
  if (Math.abs(value - upper) <= Number.EPSILON) return upper
  return value
}

export function compareLengths(taskRatios: readonly number[]) {
  const ascending = (a: number, b: number) => a - b
  let seed = bootstrapSeed
  const medians = Array.from({ length: resamples }, () => {
    const sample = taskRatios.map(() => {
      const draw = randomInt(seed, 0, taskRatios.length - 1)
      seed = draw.seed
      return taskRatios[draw.value]!
    })
    return percentile(sample.sort(ascending), 0.5)
  }).sort(ascending)
  const low = percentile(medians, 0.025)
  const high = percentile(medians, 0.975)
  const median = percentile([...taskRatios].sort(ascending), 0.5)
  return {
    median,
    within: median >= lower && median <= upper,
    low,
    high,
    classification: classify(low, high),
  }
}
