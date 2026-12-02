/**
 * @experimental Provisional: the generator isn't settled. This is mulberry32,
 * built from 32-bit integer operations so every JavaScript engine gives the
 * same bits.
 */
export function nextRandom(seed: number): { value: number; seed: number } {
  const next = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(next ^ (next >>> 15), next | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next }
}

/** @experimental A whole number from `min` to `max`, both included. */
export function randomInt(
  seed: number,
  min: number,
  max: number
): { value: number; seed: number } {
  const next = nextRandom(seed)
  return {
    value: min + Math.floor(next.value * (max - min + 1)),
    seed: next.seed,
  }
}

/**
 * @experimental Provisional: how behaviors draw isn't settled. Each behavior
 * draws from its own stream keyed by its name, so adding a behavior never
 * shifts another behavior's draws.
 */
export function streamSeed(seed: number, key: string): number {
  let hash = (seed ^ 0x811c9dc5) | 0
  for (let i = 0; i < key.length; i++) {
    hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193)
  }
  return hash | 0
}
