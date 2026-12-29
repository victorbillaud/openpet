import { clamp, mix, pulse, span } from "./timing.js"
import { tuftTip } from "./outline.js"
import { sample, mirror } from "./cat.js"

const duration = 17
const radius = 13
const point = (x, y) => ({ x, y })
const star = (x, y, size = 1, angle = 0, burst = 0) => ({
  x,
  y,
  size,
  angle,
  burst,
})
const home = point(138, -57)
const hiding = point(140, 5)
function cubic(a, b, c, d, k) {
  const s = 1 - k
  const f = (key) =>
    s * s * s * a[key] +
    3 * s * s * k * b[key] +
    3 * s * k * k * c[key] +
    k * k * k * d[key]
  return point(f("x"), f("y"))
}
function between(a, b, k) {
  const p = {}
  for (const field in a) p[field] = mix(a[field], b[field], k)
  return p
}
function cat(t, eyes) {
  const p = sample(t, false, null, eyes)
  p.rightEar -= 0.077 * pulse(t, 8.07, 0.062) - 0.031 * pulse(t, 8.21, 0.074)
  return p
}
function perch(p) {
  const tip = tuftTip(p)
  return point(tip.x, tip.y - radius + 1.1)
}
const touch = 8.02
const launch = 9.025
const landingSpot = perch(cat(touch))
const launchSpot = perch(cat(launch))
function position(t) {
  if (t < 1.46)
    return cubic(
      home,
      point(115, -65),
      point(150, -97),
      point(145, -9),
      span(t, 0.14, 1.32)
    )
  if (t < 2.88)
    return cubic(
      point(145, -9),
      point(144, 17),
      point(128, 12),
      hiding,
      span(t, 1.46, 1.29)
    )
  if (t < 7.13) return hiding
  if (t < touch) {
    const k = (t - 7.13) / (touch - 7.13)
    return cubic(
      hiding,
      point(152, -20),
      point(93, -176),
      landingSpot,
      k * k * (2 - k)
    )
  }
  if (t < launch) {
    const here = perch(cat(t))
    const a = clamp((t - touch) / 0.272)
    const b = clamp((t - touch - 0.272) / 0.129)
    here.y -= 6.9 * 4 * a * (1 - a) + 1.4 * 4 * b * (1 - b)
    return here
  }
  if (t < 10.47) {
    const k = (t - launch) / (10.47 - launch)
    return cubic(
      launchSpot,
      point(-10, -178),
      point(-88, -158),
      point(-128, -59),
      k
    )
  }
  if (t < 12)
    return cubic(
      point(-128, -59),
      point(-147, -11),
      point(-134, 13),
      point(-152, 15),
      span(t, 10.47, 1.18)
    )
  return cubic(
    point(150, 29),
    point(129, 2),
    point(156, -45),
    home,
    span(t, 14.24, 2.4)
  )
}
function sparkle(t) {
  const { x, y } = position(t)
  let size = 1,
    angle = 0,
    burst = 0
  if (t < 4) {
    angle = 0.13 * Math.sin(t * 4.2) - 0.14 * Math.sin(t * 6.4)
    size = 1 + 0.088 * Math.sin(t * 4.2) + 0.18 * pulse(t, 2.71, 0.057)
    size *= 1 - span(t, 2.736, 0.144)
    burst = pulse(t, 2.907, 0.096)
  } else if (t < 12) {
    size = span(t, 6.305, 0.131) * (1 + 0.184 * pulse(t, 6.47, 0.078))
    burst = pulse(t, 6.47, 0.117)
    angle = 0.21 * Math.sin((t - 6.36) * 6.7) * (1 - span(t, 6.9, 0.4))
    angle += (Math.PI / 2) * span(t, 7.18, 0.804)
    angle += 0.14 * pulse(t, 8.11, 0.107)
    angle -= Math.PI * 0.98 * span(t, launch, 1.54)
    size *= 1 - span(t, 11.27, 0.34)
  } else {
    size = span(t, 14.165, 0.245)
    angle = -0.49 * (1 - span(t, 14.16, 2.84))
  }
  return star(x, y, size, angle, burst)
}
function direct(p, x, y, weight) {
  const distance = Math.max(83, Math.hypot(x, y))
  const dx = x / distance,
    dy = y / distance
  p.x = mix(p.x, 17 * dx, weight)
  p.y = mix(p.y, 13 * dy, weight)
}
function story(time, eyes) {
  const t = clamp(time, 0, duration)
  const light = sparkle(t)
  let p = cat(t, eyes)
  if (t >= 8.4 && t < 11.7) {
    const q = position(t - 0.113)
    const k = span(t, 8.4, 0.31) - span(t, 11.33, 0.37)
    direct(p, q.x, q.y, k)
    p.lean += k * q.x * 0.029
    p.tilt -= k * q.x * 0.029
    p.leftEar += 0.242 * pulse(t, 10.51, 0.366)
  }
  if (t >= 14.26) {
    const dt = t - 14.26
    const peek = sample(dt, false, { kind: "peek", at: 0, pose: cat(14.26) })
    const open = span(dt, 0.99, 0.69)
    p = between(peek, cat(0), open)
    p.leftEar += 0.13 * pulse(dt, 1.61, 0.12)
    p.rightEar += 0.052 * pulse(dt, 1.8, 0.093)
    p.height += 0.025 * pulse(dt, 1.53, 0.129)
    direct(p, light.x, light.y, span(dt, 0.42, 0.31) - span(dt, 1.99, 0.23))
    p.smile += 0.25 * pulse(dt, 2.12, 0.317)
  }
  return {
    p,
    light,
    hidden: (t >= 2.88 && t < 6.36) || (t >= 11.56 && t < 14.26),
  }
}
function toss(p, age, side, eyes) {
  const t = 6.36 + age
  const weight = span(t, 7.36, 0.35) - span(t, 11.31, 0.39)
  if (weight > 0) {
    const match = story(t, eyes).p
    p = between(p, side > 0 ? match : mirror(match), weight)
  }
  const light = sparkle(Math.min(t, 11.68))
  light.x *= side
  light.y += span(t, 11.68, 0.7) * 2.1 * Math.sin((t - 11.68) * 1.53)
  light.angle *= side
  light.size = 1
  return { p, light, hidden: false }
}
function rest(t) {
  const p = sample(t + 2.25, false, { kind: "waiting", at: 0, pose: cat(0) })
  const u = Math.min(1, t)
  p.height = mix(cat(0).height, p.height, u)
  const light = star(
    home.x + 2.1 * Math.sin(t * 1.35),
    home.y + 3.1 * Math.sin(t * 1.95),
    1,
    0.1 * Math.sin(t * 1.9)
  )
  const k = span(t, 1.14, 0.28) - span(t, 1.92, 0.17)
  direct(p, light.x, light.y, k * 0.64)
  p.rightEar += 0.125 * pulse(t, 1.43, 0.107)
  return { p, light, hidden: false }
}

export { duration, story, rest, toss, star, direct }
