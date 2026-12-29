const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const mix = (a, b, t) => a + (b - a) * t
function ease(t) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
const pulse = (t, center, width) => Math.exp(-(((t - center) / width) ** 2))
const span = (t, start, duration) => ease((t - start) / duration)

export { clamp, ease, mix, pulse, span }
