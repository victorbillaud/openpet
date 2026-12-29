import { base } from "../../src/expression.js"
import { clamp, span, mix, pulse } from "../../src/timing.js"
import { paint } from "../../src/flat.js"
import * as cat from "../../src/cat.js"
import * as bay from "./bay.js"

const body = { x: 172, scale: 1 }
const rest = {
  ...base,
  x: 0,
  y: 2,
  height: 0.963,
  smile: 0.43,
  leftEye: 0.93,
  rightEye: 0.93,
  leftEar: 0.385,
  rightEar: 0.59,
}
const windowed = (t, a, b, rise, fall) => span(t, a, rise) - span(t, b, fall)
const askTime = 5.94
const peak = bay.painted + 1.39
function move(p, target, k) {
  for (const key in target) p[key] = mix(p[key], target[key], k)
  return p
}
function gaze(x, y, body) {
  const dx = x - body.x
  const a = dx / Math.hypot(dx, Math.max(47, (y + 74 * body.scale) * 0.565))
  return {
    x: a * 20.8,
    y: 10.4 - 2.7 * a * a + clamp((y - 70) / 45, -1.7, 2.4),
  }
}
function blink(p, t, at, w = 0.074) {
  const k = 1 - pulse(t, at, w)
  p.leftEye *= k
  p.rightEye *= k
}
function idle(p, t) {
  const a = t * 1.62
  p.height += 0.0075 * Math.sin(a) + 0.002 * Math.sin(a * 2 - 0.55)
  return p
}
function drawAlong(t, body) {
  const p = { ...rest }
  const pen = bay.pen(t - 0.082)
  const head = bay.pen(t - 0.211)
  const watch = gaze(pen.x, pen.y, body)
  const side = gaze(head.x, head.y, body).x / 20.8
  move(p, watch, span(t, 0.015, 0.154))
  move(
    p,
    { leftEye: 0.765, rightEye: 0.79, purse: 0.58, smile: 0.11 },
    span(t, 0.12, 0.33)
  )
  move(
    p,
    {
      height: 0.932,
      lean: side * 6.4,
      tilt: -side * 5.64,
      leftEar: 0.32 - 0.192 * side,
      rightEar: 0.32 + 0.192 * side,
    },
    span(t, 0.16, 0.41)
  )
  p.leftEar += 0.17 * pulse(t, 0.28, 0.112) + 0.032 * Math.sin(t * 3.86)
  p.rightEar += 0.034 * Math.sin(t * 2.7 - 0.81)
  p.height += 0.025 * pulse(t, 0.276, 0.14)
  blink(p, t, 1.535, 0.063)
  const inspect = windowed(t, 1.81, 2.51, 0.284, 0.395)
  p.leftEye -= 0.26 * inspect
  p.rightEye += 0.076 * inspect
  p.leftEar += 0.36 * inspect
  p.rightEar -= 0.09 * inspect
  p.tilt += 5.92 * inspect
  p.smile -= 0.16 * inspect
  p.leftEar += 0.097 * pulse(t, 2.59, 0.094)
  return p
}
function asking(t, body, hover = 0) {
  const p = drawAlong(Math.min(t, 4.52), body)
  if (t < 4.26) return idle(p, t)
  move(
    p,
    { height: 1.002, lean: 0, tilt: 1, smile: 0.028, purse: 0.86, jaw: 0.23 },
    span(t, 4.26, 0.339)
  )
  move(p, { leftEye: 1.035, rightEye: 1.035 }, span(t, 4.28, 0.201))
  move(p, gaze(bay.slot(-1), bay.skyY, body), span(t, 4.382, 0.149))
  move(
    p,
    { lean: -3.51, tilt: 4.71, leftEar: 0.95, rightEar: 0.337 },
    span(t, 4.477, 0.229)
  )
  p.leftEar += 0.126 * pulse(t, 4.682, 0.068)
  move(p, gaze(bay.slot(1), bay.skyY, body), span(t, 4.784, 0.125))
  move(
    p,
    { lean: 4.1, tilt: -5.35, leftEar: 0.49, rightEar: 0.943 },
    span(t, 4.869, 0.251)
  )
  p.rightEar += 0.133 * pulse(t, 5.08, 0.067)
  move(
    p,
    { x: 0, y: -1.6, leftEye: 1.069, rightEye: 1.049 },
    span(t, 5.235, 0.163)
  )
  blink(p, t, 5.292, 0.063)
  move(p, { smile: 0.06, purse: 1.24, jaw: 0.49 }, span(t, 5.22, 0.243))
  move(p, { height: 1.034, lean: -1.93, tilt: 9.33 }, span(t, 5.315, 0.443))
  move(p, { leftEar: 0.982 }, span(t, 5.367, 0.298))
  move(p, { rightEar: 0.22 }, span(t, 5.477, 0.316))
  p.tilt += 0.92 * pulse(t, 5.764, 0.086)
  p.leftEar += 0.132 * pulse(t, 5.652, 0.071) - 0.072 * pulse(t, 5.774, 0.093)
  p.rightEar -= 0.051 * pulse(t, 5.783, 0.087)
  move(p, { jaw: 0, smile: 0.32, purse: 0.148 }, span(t, 5.629, 0.328))
  move(
    p,
    {
      tilt: 5.86,
      leftEar: 0.816,
      rightEar: 0.32,
      leftEye: 0.994,
      rightEye: 0.994,
      height: 0.981,
      lean: -0.68,
      y: 1.04,
    },
    span(t, 6.98, 1.36)
  )
  p.rightEar += 0.103 * pulse(t, 6.49, 0.117)
  blink(p, t, 7.19, 0.079)
  move(
    p,
    { ...rest, tilt: 1.86, leftEar: 0.645, rightEar: 0.388 },
    span(t, 10.38, 1.48)
  )
  if (t > 10.6) {
    const quiet = (t - 10.6) % 21.4
    blink(p, quiet, 1.74)
    blink(p, quiet, 8.35, 0.098)
    blink(p, quiet, 14.01)
    blink(p, quiet, 19.74)
    const glance = windowed(quiet, 4.52, 6.93, 0.245, 0.31)
    move(p, gaze(176, 143, body), glance * 0.82)
    p.leftEar -= 0.126 * glance
    p.rightEar += 0.09 * pulse(quiet, 15.2, 0.106)
  }
  const side = Math.sign(hover)
  if (side) {
    const high = side > 0 ? "rightEar" : "leftEar"
    const low = side > 0 ? "leftEar" : "rightEar"
    move(
      p,
      {
        ...gaze(bay.slot(side), bay.skyY, body),
        tilt: -side * 5.3,
        lean: side * 4,
        smile: 0.49,
        jaw: 0,
        purse: 0.12,
        [high]: 0.88,
        [low]: 0.39,
      },
      Math.abs(hover)
    )
  }
  return idle(p, t)
}
function painting(age, pick, body) {
  const { at, side, hover } = pick
  const p = asking(at, body, hover)
  const high = side > 0 ? "rightEar" : "leftEar"
  const low = side > 0 ? "leftEar" : "rightEar"
  const target = gaze(bay.slot(side), bay.skyY, body)
  move(p, { ...target, leftEye: 1.04, rightEye: 1.04 }, span(age, 0.015, 0.166))
  move(
    p,
    {
      tilt: -side * 3.4,
      height: 1.008,
      lean: side * 2.7,
      jaw: 0,
      purse: 0.08,
      smile: 0.556,
    },
    span(age, 0.054, 0.21)
  )
  move(p, { [high]: 0.89, [low]: 0.537 }, span(age, 0.07, 0.217))
  p[high] += 0.157 * pulse(age, 0.257, 0.069)
  const nod = pulse(age, 0.427, 0.126)
  p.height -= 0.129 * nod - 0.046 * pulse(age, 0.635, 0.115)
  p.y += 4.68 * nod
  blink(p, age, 0.425, 0.078)
  p[high] -= 0.344 * pulse(age, 0.508, 0.129)
  p[low] -= 0.191 * pulse(age, 0.462, 0.137)
  p[low] += 0.244 * pulse(age, 0.698, 0.143)
  const sweep = span(age, 0.853, 1.359)
  const x = mix(bay.slot(side), 172 - 105 * side, sweep)
  const y = mix(bay.skyY, 154, sweep)
  move(p, gaze(x, y, body), span(age, 0.66, 0.23))
  move(
    p,
    {
      leftEye: 0.834,
      rightEye: 0.817,
      smile: 0.172,
      purse: 0.52,
      lean: 0,
      tilt: side * 3.18,
      height: 0.944,
      leftEar: 0.31,
      rightEar: 0.43,
    },
    span(age, 0.725, 0.45)
  )
  p[low] += 0.27 * sweep
  p.lean -= 3.514 * side * sweep
  p[high] += 0.139 * pulse(age, 1.633, 0.121)
  move(p, gaze(176, 143, body), span(age, 2.185, 0.222))
  p.leftEye -= 0.187 * pulse(age, 2.356, 0.126)
  return p
}
function result(age, pick, body) {
  const p = painting(Math.min(age, bay.painted), pick, body)
  if (age <= bay.painted) return p
  const t = age - bay.painted
  const side = pick.side
  const source = side === 1 ? p : cat.mirror(p)
  const q = cat.sample(t, false, { kind: "return", at: 0, pose: source }, "arc")
  const face = side === 1 ? q : cat.mirror(q)
  const check = windowed(t, 0.235, 0.527, 0.156, 0.176)
  const target = gaze(
    mix(176, bay.slot(side), check),
    mix(143, bay.skyY, check),
    body
  )
  move(face, target, 1 - span(t, 0.68, 0.295))
  face.tilt -= 2.38 * check * side
  if (t > 3.75) {
    const dt = t - 3.75
    const settled = idle({ ...rest }, dt)
    const beat = dt % 18.77
    blink(settled, beat, 0.689)
    blink(settled, beat, 6.273, 0.082)
    blink(settled, beat, 12.121)
    blink(settled, beat, 12.395, 0.071)
    const glance = windowed(beat, 3.271, 4.91, 0.197, 0.29)
    move(settled, gaze(176, 143, body), glance)
    settled.leftEar += 0.122 * pulse(beat, 4.47, 0.138)
    settled.tilt += 1.36 * glance
    move(face, settled, span(dt, 0, 0.49))
  }
  return move(p, face, span(t, 0, 0.074))
}
function frame(t, pick = null, where = body, hover = 0, previous = null) {
  const active = pick && t >= pick.at
  const side = active ? pick.side : 0
  const age = active ? t - pick.at : -1
  const reset = previous ? 1 - span(t, 4.19, 0.47) : 0
  let p = active ? result(age, pick, where) : asking(t, where, hover)
  if (reset) {
    const old = result(previous.time - previous.pick.at, previous.pick, where)
    p = move(p, old, reset)
  }
  return {
    p,
    t,
    side,
    age,
    hover: active ? pick.hover * (1 - span(age, 0, 0.15)) : hover,
    where,
    reset,
    previous,
  }
}
function draw(c, state, dark = false) {
  const { p, t, side, age, hover, where, reset, previous } = state
  const lift = p.lift + 47 * Math.sin((p.tilt * Math.PI) / 180) ** 2
  paint(c, "tuft", { ...p, lift }, where.x, -74 * where.scale, where.scale, {
    tiny: where.scale < 0.49,
  })
  bay.draw(c, t, side, age, hover, dark)
  if (reset) {
    c.save()
    c.globalAlpha = reset
    bay.draw(
      c,
      previous.time,
      previous.pick.side,
      previous.time - previous.pick.at,
      0,
      dark
    )
    c.restore()
  }
}
function card(c, side) {
  const scale = c.canvas.width / 445
  c.fillStyle = "#fcfbf8"
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  c.save()
  c.scale(scale, scale)
  c.translate(50.5, 215.5)
  draw(c, frame(askTime + peak, { at: askTime, side, hover: 0 }))
  c.restore()
}

export { body, frame, draw, card, askTime, peak }
