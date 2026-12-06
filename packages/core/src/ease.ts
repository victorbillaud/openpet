/**
 * @experimental Eases in and out of `x` in [0, 1]. A polynomial rather than a
 * sine: engines may differ in the last bits of `Math.sin`, never of `+`, `-`
 * and `*`.
 */
export function smoothstep(x: number): number {
  return x * x * (3 - 2 * x)
}
