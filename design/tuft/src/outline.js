import { clamp, ease } from "./timing.js"

const rad = Math.PI / 180
function tuftTransform(raise, together) {
  const a = clamp(-43 + 41 * ease(raise / 0.13) + 69 * raise, -44, 87) * rad
  const stretch = 0.91 + 0.13 * ease(raise / 0.56)
  return { a, stretch, root: 16 - 9 * together }
}
const closeness = (p) => ease((Math.min(p.leftEar, p.rightEar) - 0.7) / 0.18)
function tuftTip(p) {
  const { a, stretch, root } = tuftTransform(p.rightEar, closeness(p))
  const x = root + stretch * (63 * Math.cos(a) - 17 * Math.sin(a))
  const y = -50 - stretch * (63 * Math.sin(a) + 17 * Math.cos(a))
  const angle = p.tilt * rad
  return {
    x:
      p.lean +
      (1 - 0.46 * (p.height - 1)) * (x * Math.cos(angle) - y * Math.sin(angle)),
    y:
      74 * (1 - p.height) -
      p.lift +
      p.height * (x * Math.sin(angle) + y * Math.cos(angle)),
  }
}

const cheek = [
  [0, -74, 56, -74, 101, -25, 101, 20],
  [101, 20, 101, 59, 68, 74, 0, 74],
]
const hair = [
  [-7, 15, 1, -29, 34, -35, 57, -22],
  [57, -22, 79, -9, 68, 21, 45, 12],
  [45, 12, 29, 6, 8, 11, -3, 21],
]
function cubic([x0, y0, x1, y1, x2, y2, x3, y3], t) {
  const s = 1 - t
  const a = s * s * s,
    b = 3 * t * s * s,
    c = 3 * t * t * s,
    d = t * t * t
  return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]
}

export { cheek, hair, cubic, tuftTransform, closeness, tuftTip }
