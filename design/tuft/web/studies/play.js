import { clamp, mix, span, pulse } from "../../src/timing.js"
import { draw } from "../../src/flat.js"
import * as play from "../../src/star.js"
import * as cat from "../../src/cat.js"
import { selectedEyes } from "./eyes.js"

const params = new URLSearchParams(location.search)

const one = (selector) => document.querySelector(selector)
const stage = one("#playground")
const c = stage.getContext("2d")
const hide = one("#hide")
const hint = one("#hint")
const transport = one("#transport")
const report = one("#report")
const dark = matchMedia("(prefers-color-scheme:dark)")
const reduced = matchMedia("(prefers-reduced-motion:reduce)")
const eyes = selectedEyes(params)
const previewSmile = params.get("start") === "smile"
let moving = !reduced.matches,
  seconds = previewSmile ? (moving ? 5.02 : 7.75) : 0,
  last = null,
  request = 0
let size,
  current,
  action = null,
  drag = null,
  wasHidden = null

function measure() {
  const { width: w, height: h } = stage.getBoundingClientRect()
  const ratio = clamp(devicePixelRatio, 1.5, 3)
  const unit = Math.min(w / 352, h / 316)
  const x = w / 2,
    y = h / 2 + unit * 25
  if (!unit) return
  size = { unit, x, y, w, h, ratio }
  stage.width = Math.round(w * ratio)
  stage.height = Math.round(h * ratio)
  if (action) action.target = bound(action.target)
  render()
}
function bound({ x, y }) {
  const s = size
  return {
    x: clamp(x, -s.x / s.unit + 17, s.x / s.unit - 17),
    y: clamp(y, -s.y / s.unit + 17, (s.h - s.y) / s.unit - 17),
  }
}
function local(e) {
  const box = stage.getBoundingClientRect()
  return {
    x: (e.clientX - box.left - size.x) / size.unit,
    y: (e.clientY - box.top - size.y) / size.unit,
  }
}
function inside({ x, y }) {
  return (x / 91) ** 2 + ((y - 6) / 63) ** 2 < 1
}
function sample() {
  if (!action) {
    if (seconds < play.duration) return play.story(seconds, eyes)
    return play.rest(seconds - play.duration)
  }
  const { kind, at, source, side, target, aim, manual } = action
  const age = seconds - at
  const hidden = kind === "snag"
  let p = cat.sample(age, false, { kind, at: 0, pose: source }, eyes)
  if (side < 0) p = cat.mirror(p)
  const dx = clamp(aim.x / 110, -1, 1)
  if (kind === "look") {
    const dt = seconds - action.moved
    const attention = 1 - span(dt, 3.8, 1.2)
    const k = span(age, 0.075, 0.16) * attention
    const lag = span(age, 0.23, 0.32) * attention
    play.direct(p, aim.x, aim.y, k)
    p.lean = mix(p.lean, 5 * dx, lag)
    p.tilt = mix(p.tilt, -6.8 * dx, lag)
    const up = clamp(-aim.y / 136)
    p.leftEar = mix(p.leftEar, 0.56 - 0.37 * dx + 0.15 * up, lag)
    p.rightEar = mix(p.rightEar, 0.56 + 0.37 * dx + 0.15 * up, lag)
    p.height += 0.019 * lag * up
  }
  if (kind === "return") {
    if (manual && age >= 0.77) return play.toss(p, age, side, eyes)
    const k = span(age, 0.081, 0.116) - span(age, 0.74, 0.34)
    const distance = Math.max(91, Math.hypot(aim.x, aim.y))
    p.x += k * ((16 * aim.x) / distance - 13 * side)
    p.y += k * ((13 * aim.y) / distance - 4)
    play.direct(
      p,
      aim.x,
      aim.y,
      0.75 * (span(age, 2.31, 0.45) - span(age, 3.28, 0.6))
    )
  }
  const light = play.star(target.x, target.y)
  if (manual && hidden) {
    light.size = 1 - span(age, 0, 0.135)
    light.burst = pulse(age, 0.16, 0.09)
  } else if (manual) {
    light.size = span(age, 0, 0.14) * (1 + 0.176 * pulse(age, 0.17, 0.078))
    light.burst = pulse(age, 0.174, 0.102)
  } else if (hidden) {
    light.size = 1 - span(age, 0.025, 0.085)
  }
  if (!drag && !hidden && !manual) {
    const waited = seconds - action.moved
    light.y += span(waited, 0.28, 0.66) * 2.1 * Math.sin(waited * 1.53)
    light.angle = 0.108 * Math.sin(waited * 2.7)
  }
  return { p, light, hidden, behind: !manual }
}
function render() {
  if (!size) return
  current = sample()
  const { x, y, unit, w, h, ratio } = size
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, w + 1, h + 1)
  draw(c, current, x, y, unit, dark.matches)
  if (wasHidden !== current.hidden) {
    wasHidden = current.hidden
    hide.querySelector("span").textContent = wasHidden
      ? "Bring it back"
      : "Hide the star"
    hint.textContent = wasHidden
      ? "Tap either side to bring it back."
      : "Drag the star behind Tuft."
    if (action)
      report.textContent = wasHidden
        ? "The star is hidden."
        : "The star is in sight."
  }
}
function start(kind, target, side, manual = false) {
  const source = side === 1 ? current.p : cat.mirror(current.p)
  const held = kind === "return" ? 1.42 : 1.04
  action = {
    kind,
    source,
    side,
    manual,
    target,
    aim: { ...target },
    at: seconds - (moving ? 0 : held),
    moved: seconds,
  }
}
function toggle() {
  const { light, hidden } = current
  const side = hidden && action ? action.side : light.x < 0 ? -1 : 1
  const place = hidden ? { x: side * 140, y: 5 } : bound(light)
  start(hidden ? "return" : "snag", place, side, true)
  render()
}
function moveTo(point) {
  const target = bound(point)
  const side = target.x < 0 ? -1 : 1
  if (inside(target)) {
    if (!current.hidden) start("snag", target, current.light.x < 0 ? -1 : 1)
    else if (!action) start("snag", target, side)
    else {
      action.target = target
      action.manual = false
    }
  } else if (current.hidden) {
    start("return", target, side)
  } else if (
    !action ||
    action.manual ||
    seconds - action.moved > 3.8 ||
    (action.kind === "return" && seconds - action.at > 1.82)
  ) {
    start("look", target, side)
  } else {
    action.target = target
    if (!moving) action.aim = { ...target }
    action.moved = seconds
  }
  render()
}
function finishDrag() {
  if (!drag) return
  const id = drag.id
  drag = null
  delete stage.dataset.dragging
  if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id)
}
stage.addEventListener("pointerdown", (e) => {
  if (drag || !e.isPrimary || e.button !== 0) return
  const origin = local(e)
  const d = Math.hypot(origin.x - current.light.x, origin.y - current.light.y)
  const onStar = !current.hidden && d < Math.max(21, 27 / size.unit)
  drag = { id: e.pointerId, origin, onStar, moved: false }
  stage.setPointerCapture(e.pointerId)
  stage.dataset.dragging = ""
})
stage.addEventListener("pointermove", (e) => {
  if (drag?.id !== e.pointerId) return
  const q = local(e)
  const d = Math.hypot(q.x - drag.origin.x, q.y - drag.origin.y)
  if (!drag.moved && d * size.unit < 4) return
  drag.moved = true
  moveTo(q)
})
stage.addEventListener("pointerup", (e) => {
  if (drag?.id !== e.pointerId) return
  const point = local(e)
  const tap = !drag.moved && (drag.onStar || inside(point))
  finishDrag()
  if (tap) toggle()
  else moveTo(point)
})
stage.addEventListener("lostpointercapture", finishDrag)
stage.addEventListener("pointercancel", finishDrag)
stage.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const directions = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }
  if (e.key === "Enter") {
    e.preventDefault()
    toggle()
    return
  }
  const step = directions[e.key]
  if (!step) return
  e.preventDefault()
  const { x, y } = current.light
  moveTo({ x: x + step[0] * 22, y: y + step[1] * 22 })
})
function step(now) {
  request = 0
  if (!moving || document.hidden) return
  const dt = last === null ? 0 : clamp((now - last) / 1000, 0, 0.08)
  last = now
  seconds += dt
  if (action) {
    const weight = 1 - Math.exp(-dt / 0.092)
    action.aim.x = mix(action.aim.x, action.target.x, weight)
    action.aim.y = mix(action.aim.y, action.target.y, weight)
  }
  render()
  request = requestAnimationFrame(step)
}
function sync() {
  if (request) cancelAnimationFrame(request)
  last = null
  request = 0
  transport.title = moving ? "Pause" : "Play"
  transport.setAttribute("aria-label", transport.title)
  transport
    .querySelector("use")
    .setAttribute("href", moving ? "#pause" : "#play")
  render()
  if (moving && !document.hidden) request = requestAnimationFrame(step)
}
function replay() {
  finishDrag()
  action = null
  seconds = 0
  moving = true
  report.textContent = ""
  sync()
}
hide.addEventListener("click", toggle)
one("#replay").addEventListener("click", replay)
transport.addEventListener("click", () => {
  moving = !moving
  sync()
})
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches("a,button")) return
  if (e.key === " ") {
    e.preventDefault()
    transport.click()
  }
})
new ResizeObserver(measure).observe(stage)
document.addEventListener("visibilitychange", sync)
dark.addEventListener("change", render)
reduced.addEventListener("change", () => {
  moving = !reduced.matches
  sync()
})
measure()
sync()
