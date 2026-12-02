import type { Interpolation } from "@openpet/contract"

type Interpolate = (from: number, to: number, t: number) => number

const kinds: Readonly<Record<Interpolation, Interpolate>> = {
  // This form lands exactly on `to` at t = 1, where from + (to - from) * t
  // can miss it in the last bit.
  linear: (from, to, t) => from * (1 - t) + to * t,
}

/**
 * @experimental A channel's value at `t` from one frame (0) to the next (1),
 * by the channel's interpolation.
 */
export function interpolate(
  kind: Interpolation,
  from: number,
  to: number,
  t: number
): number {
  return kinds[kind](from, to, t)
}
