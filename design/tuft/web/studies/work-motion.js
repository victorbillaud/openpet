import { clamp, span, mix, pulse } from "../../src/timing.js"
import { paint, shine } from "../../src/flat.js"
import { star } from "../../src/star.js"
import * as cat from "../../src/cat.js"
import * as letters from "./letters.js"

const wait = 2.46
const line = 127
const dock = { x: 142, y: line }
const large = { x: 0, y: 0, scale: 1 }
const word = "OpenPet"
const firstKeys = [0.81, 1.04, 1.25, 1.53, 2.38, 2.62, 2.94]
const idle = {
  ...cat.sample(0, false),
  x: 0,
  y: 2,
  smile: 0.46,
  leftEar: 0.38,
  rightEar: 0.56,
}
const between = (t, a, b, rise, fall) => span(t, a, rise) - span(t, b, fall)
function turn(p, target, k) {
  for (const key in target) p[key] = mix(p[key], target[key], k)
  return p
}
function gaze(x, y, body) {
  const dx = x - body.x,
    dy = y - body.y
  const a = dx / Math.hypot(dx, Math.max(47, dy * 0.68))
  return { x: a * 19.5, y: 12 - 2.6 * a * a + clamp((y - line) / 12, -2, 2) }
}
function breathe(p, t) {
  const phase = t * 1.63 + 0.95
  p.height += 0.008 * Math.sin(phase) + 0.002 * Math.sin(phase * 2 - 0.5)
  return p
}
function blink(p, t, at, w = 0.079) {
  const k = 1 - pulse(t, at, w)
  p.leftEye *= k
  p.rightEye *= k
}
function quiet(t) {
  const p = breathe({ ...idle }, t)
  const cycle = t % 17.3
  for (const at of [0.491, 5.75, 11.44, 11.75]) blink(p, cycle, at)
  const glance = between(cycle, 7.14, 8.04, 0.24, 0.31)
  p.x -= 3.9 * glance
  p.y += 4.5 * glance
  p.leftEar += 0.08 * pulse(cycle, 7.4, 0.142)
  p.rightEar += 0.059 * pulse(cycle, 12.15, 0.161)
  return p
}
function entry(name, submitted, keys, from = idle) {
  const ink = submitted == null ? null : letters.plan(name)
  return {
    name,
    keys,
    from,
    ink,
    submitted,
    done: ink ? submitted + wait + ink.duration : null,
  }
}
function demo(text = word) {
  const letters = Intl.Segmenter
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
          text
        ),
        (part) => part.segment
      )
    : Array.from(text)
  const keys = letters.map((_, i) => ({
    at:
      text === word
        ? firstKeys[i]
        : 0.74 + i * Math.min(0.255, 2.88 / letters.length),
    str: letters.slice(0, i + 1).join(""),
  }))
  return entry(text, (keys.at(-1)?.at ?? 1) + 0.79, keys)
}
function listen(job, t, body) {
  const p = turn({ ...job.from }, quiet(t), span(t, 0.03, 0.43))
  const events = job.keys.filter((k) => k.at <= t)
  if (!events.length) return { p, text: "" }
  let amount = 0,
    ears = 0,
    head = 0,
    eyes = 0,
    shift = 0,
    wiggle = 0
  for (const key of events) {
    const dt = t - key.at
    amount = Math.max(amount, between(dt, 0, 2.4, 0.19, 2.1))
    ears = Math.max(ears, between(dt, 0, 2.6, 0.24, 1.68))
    head = Math.max(head, between(dt, 0.17, 2.3, 0.44, 1.6))
    eyes = Math.max(eyes, between(dt, 0.083, 1.47, 0.128, 0.26))
    shift = mix(
      shift,
      Math.min(110, Array.from(key.str).length * 5.7),
      span(dt, 0.061, 0.16)
    )
    wiggle += 0.019 * pulse(dt, 0.145, 0.077)
  }
  const since = t - events[0].at
  const direction = body.x > 0 ? -1 : 1
  const aim = gaze(
    letters.rightToLeft(events.at(-1).str) ? -shift : shift,
    line,
    body
  )
  turn(
    p,
    { leftEye: 1.04, rightEye: 1.04, cheer: 0, smile: 0.45, purse: 0, jaw: 0 },
    amount
  )
  turn(p, aim, eyes)
  turn(
    p,
    {
      height: 1.022 + 0.006 * Math.sin(t * 1.73),
      lean: 3 * direction,
      tilt: -4.4 * direction,
    },
    head
  )
  const near = direction === 1 ? "rightEar" : "leftEar"
  const far = direction === 1 ? "leftEar" : "rightEar"
  p[near] =
    mix(p[near], 0.94, ears) +
    0.137 * pulse(since, 0.254, 0.078) -
    0.092 * pulse(since, 0.4, 0.09) +
    wiggle
  p[far] =
    mix(p[far], 0.44, head) +
    0.18 * pulse(since, 0.7, 0.15) -
    0.12 * pulse(since, 1.42, 0.235)
  p.tilt -= 1.35 * direction * pulse(since, 1.4, 0.222)
  p.height += 0.019 * pulse(since, 0.51, 0.133)
  p.jaw += 0.167 * pulse(since, 0.38, 0.146)
  blink(p, since, 1.844, 0.066)
  if (since > 4.6) blink(p, (since - 4.6) % 5.63, 1.7)
  return { p, text: events.at(-1).str }
}
function ponder(start, t, body) {
  const p = { ...start }
  const side = body.x ? 1 : -1
  const high = side === 1 ? "rightEar" : "leftEar"
  const low = side === 1 ? "leftEar" : "rightEar"
  const look = { x: 15 * side, y: -11.5 }
  turn(p, look, span(t, 0.242, 0.127))
  turn(
    p,
    { leftEye: 0.91, rightEye: 0.86, smile: 0.04, purse: 0.83, jaw: 0.13 },
    span(t, 0.27, 0.25)
  )
  turn(
    p,
    { lean: side * 3, tilt: -8.5 * side, height: 0.986 },
    span(t, 0.32, 0.43)
  )
  p[low] =
    mix(p[low], 0.185, span(t, 0.29, 0.45)) - 0.047 * pulse(t, 0.773, 0.111)
  p[high] =
    mix(p[high], 0.91, span(t, 0.5, 0.326)) + 0.114 * pulse(t, 0.841, 0.095)
  blink(p, t, 0.265, 0.083)
  p.x -= side * 7.4 * span(t, 1.086, 0.137)
  p.tilt += side * 1.52 * span(t, 1.09, 0.24)
  p[low] += 0.139 * pulse(t, 1.263, 0.132)
  turn(
    p,
    {
      x: 2,
      y: 1,
      leftEye: 1.063,
      rightEye: 1.063,
      smile: 0.54,
      purse: 0,
      jaw: 0.08,
    },
    span(t, 1.535, 0.22)
  )
  turn(
    p,
    { lean: 0, tilt: 0, height: 1.025, leftEar: 0.725, rightEar: 0.735 },
    span(t, 1.64, 0.282)
  )
  p[low] += 0.18 * pulse(t, 1.888, 0.09)
  p.height += 0.021 * pulse(t, 1.907, 0.1)
  if (t > 0) breathe(p, t)
  return p
}
function focus(ink, t, body) {
  const elapsed = clamp(t, 0, ink.duration)
  const q = letters.sample(ink, elapsed)
  let eyeX = 0,
    eyeY = 0,
    posture = 0
  for (const offset of [-0.085, -0.037, 0, 0.041, 0.087]) {
    const near = letters.sample(ink, elapsed + offset)
    const far = letters.sample(ink, elapsed + offset * 3.3 - 0.13)
    eyeX += near.x * 0.2
    eyeY += near.y * 0.2
    posture += far.x * 0.2
  }
  const g = gaze(eyeX, line + eyeY, body)
  const side = gaze(posture, line, body).x / 19.5
  const p = {
    ...idle,
    ...g,
    lean: side * 6.8,
    height: 0.931,
    tilt: -5.12 * side,
    smile: 0.17,
    leftEar: 0.322 - 0.168 * side,
    rightEar: 0.347 + 0.168 * side,
    leftEye: 0.755,
    rightEye: 0.79,
    purse: 0.58,
  }
  p.height += 0.004 * Math.sin(2.6 * elapsed)
  p.leftEar += 0.046 * Math.sin(3.12 * elapsed)
  p.rightEar += 0.048 * Math.sin(2.57 * elapsed - 0.8)
  if (ink.check != null) {
    const dt = t - ink.check
    const k = between(dt, -0.06, 0.4, 0.221, 0.365)
    p.leftEar += 0.28 * k
    p.tilt += 2.68 * k
    p.leftEye -= 0.26 * k
    p.y -= 2 * k
    p.smile -= 0.157 * k
    p.rightEar += 0.11 * pulse(dt, 0.536, 0.083)
  }
  blink(p, t, ink.duration * 0.456, 0.077)
  return { p, q }
}
function landing(ink, t, body, eyes) {
  const source = focus(ink, ink.duration, body).p
  const facing = ink.end.x < body.x ? -1 : 1
  const from = facing < 0 ? cat.mirror(source) : source
  let p = cat.sample(t, false, { kind: "return", at: 0, pose: from }, eyes)
  if (facing < 0) p = cat.mirror(p)
  const k = between(t, 0, 0.68, 0.155, 0.295)
  const check = between(t, 0.282, 0.543, 0.133, 0.154)
  const x = mix(ink.end.x, ink.start.x * 0.58, check)
  const target = gaze(x, line, body)
  turn(p, target, k)
  p.tilt += 2.56 * check * facing
  if (t > 3.74) turn(p, quiet(t - 3.74), span(t, 3.74, 0.44))
  return p
}
function frame(job, t, body = large, eyes) {
  const { ink, submitted } = job
  const { p: start, text } = listen(
    job,
    submitted == null ? t : Math.min(t, submitted),
    body
  )
  const light = star(dock.x, dock.y, 0.715, 0.06 * Math.sin(t * 2.7))
  if (!ink || t < submitted)
    return { p: start, light, text, alpha: 1, caret: true }
  const dt = t - submitted
  const penTime = dt - wait
  if (penTime < 0) {
    const p = ponder(start, dt, body)
    const k = span(dt, 1.695, 0.765)
    light.x = mix(dock.x, ink.start.x, k)
    light.y = mix(dock.y, line + ink.start.y, k) - 16 * 4 * k * (1 - k)
    light.angle += 1.57 * k
    light.size = 0.715 + 0.211 * pulse(dt, 1.68, 0.148) - 0.211 * k
    const follow = gaze(light.x, light.y, body)
    turn(p, follow, span(dt, 1.754, 0.227))
    turn(p, focus(ink, 0, body).p, span(dt, 1.92, 0.54))
    return { p, light, text, alpha: 1 - span(dt, 0.135, 0.44), caret: false }
  }
  const { p, q } = focus(ink, penTime, body)
  light.x = q.x
  light.y = line + q.y
  light.angle = 0.137 * Math.sin(penTime * 4.4)
  light.size = 0.504 + (q.off || 0) * 0.111
  if (penTime < ink.duration) return { p, light, ink, q }
  const end = t - job.done
  const k = span(end, 0.04, 0.48)
  light.x = mix(q.x, ink.seal.x, k)
  light.y = line + mix(q.y, ink.seal.y, k) - 4 * k * (1 - k) * 16
  light.size = 0.504 + 0.284 * k + 0.124 * pulse(end, 0.49, 0.092)
  light.angle =
    0.137 * Math.sin(ink.duration * 4.4) * (1 - k) - Math.PI * 0.5 * k
  light.burst = 0.77 * pulse(end, 0.507, 0.121)
  return { p: landing(ink, end, body, eyes), light, ink, q }
}
function paper(c, dark) {
  c.save()
  c.beginPath()
  c.roundRect(-171, 74, 342, 106, 16.5)
  c.fillStyle = dark ? "#242424" : "#ffffff"
  c.fill()
  c.strokeStyle = dark ? "#40403f" : "#e4e2dc"
  c.lineWidth = 0.92
  c.stroke()
  c.restore()
}
function note(c, state, dark, editing) {
  if (state.ink) {
    c.save()
    c.globalAlpha = state.alpha ?? 1
    c.translate(0, line)
    letters.write(c, state.ink, state.q, dark ? "#baadff" : "#6754b9")
    c.restore()
  } else if (!editing && state.alpha > 0) {
    c.save()
    c.globalAlpha = state.alpha
    c.fillStyle = dark ? "#f7f6f1" : "#242323"
    c.font = "500 21px Arial, sans-serif"
    c.textAlign = "center"
    c.textBaseline = "middle"
    const rtl = letters.rightToLeft(state.text)
    c.direction = rtl ? "rtl" : "ltr"
    const width = c.measureText(state.text).width
    c.fillText(state.text, 0, line + 1, 242)
    if (state.caret)
      c.fillRect(
        (rtl ? -1 : 1) * (Math.min(width, 242) / 2 + 1.4),
        line - 12,
        0.98,
        24
      )
    c.restore()
  }
  shine(c, state.light, dark)
}
function draw(
  c,
  state,
  { x, y, scale } = large,
  dark = false,
  editing = false
) {
  const p = { ...state.p }
  p.lift += 47 * Math.sin((p.tilt * Math.PI) / 180) ** 2
  paint(c, "tuft", p, x, y, scale, { tiny: scale < 0.49 })
  paper(c, dark)
  note(c, state, dark, editing)
}
function card(c, ink, eyes) {
  const pos = letters.sample(ink, ink.duration)
  const scale = c.canvas.width / 408
  c.fillStyle = "#fcfbf8"
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  c.save()
  c.translate(c.canvas.width / 2, c.canvas.height * 0.43)
  c.scale(scale, scale)
  paint(c, "tuft", landing(ink, 1.53, large, eyes), 0, -8, 1.08)
  c.translate(0, 1.5)
  note(
    c,
    { ink, q: pos, light: star(ink.seal.x, line + ink.seal.y, 0.81) },
    false
  )
  c.restore()
}

export { demo, large, entry, frame, draw, card, word, idle }
