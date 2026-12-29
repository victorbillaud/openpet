import { perform, base } from "./expression.js"
import { clamp, ease, mix, pulse } from "./timing.js"

const windowed = (t, a, b, rise, fall) =>
  ease((t - a) / rise) - ease((t - b) / fall)
const gaze = ["x", "y"]
const lids = ["leftEye", "rightEye", "cheer"]
const mouth = ["jaw", "smile", "purse"]
const posture = ["height", "lean", "lift", "tilt"]
const near = ["rightEar"]
const far = ["leftEar"]
const neutral = {
  ...base,
  height: 0.956,
  x: 3,
  y: 3,
  leftEye: 0.9,
  rightEye: 0.9,
  smile: 0.39,
  leftEar: 0.38,
  rightEar: 0.59,
}
const listening = {
  ...base,
  x: 14,
  y: -4,
  leftEar: 0.34,
  rightEar: 0.97,
  lean: 4,
  height: 1.023,
  tilt: -4.7,
  smile: 0.58,
}
const checking = {
  ...base,
  x: 13,
  y: 4,
  leftEar: 0.12,
  rightEar: 0.93,
  lean: 5,
  tilt: -12,
  height: 0.96,
  smile: -0.05,
  leftEye: 0.43,
  rightEye: 1.02,
  purse: 0.57,
}
const pleased = {
  ...base,
  height: 0.98,
  x: 0,
  y: 0,
  smile: 0.91,
  cheer: 0.78,
  leftEye: 0,
  rightEye: 0,
  leftEar: 0.62,
  rightEar: 0.78,
}
const tucked = {
  ...neutral,
  y: 6,
  height: 0.85,
  smile: 0.2,
  leftEar: 0.02,
  rightEar: 0.025,
  leftEye: 0,
  rightEye: 0,
}
const details = {
  sun: "A golden sun over coral hills",
  moon: "A crescent moon in a starry blue sky",
  boat: "A red sailboat on green water",
}
const drawings = Object.keys(details)
const search = (term) =>
  drawings.filter((name) => (name + ".svg").includes(term.toLowerCase().trim()))
const sequence = [
  [0, ""],
  [1.46, "m"],
  [1.92, "mo"],
  [2.34, "moo"],
  [2.88, "mooo"],
  [3.08, "mooon"],
  [5.44, "mooon", true],
  [6.36, "moon"],
  [11.7, ""],
]
const length = 15
const textAt = (t) => sequence.findLast(([at]) => t >= at) || sequence[0]
const read = (query) => search(query).length
function cueFor(before, after) {
  if (!after.trim()) return "rest"
  if (!read(after)) return "snag"
  return before && !read(before) ? "return" : "look"
}
function turn(p, target, t, at, duration, fields) {
  const k = ease((t - at) / duration)
  for (const key of fields) p[key] = mix(p[key], target[key], k)
}
function soften(p, t, at) {
  turn(p, neutral, t, at, 0.34, gaze)
  turn(p, neutral, t, at + 0.08, 0.45, posture)
  turn(p, neutral, t, at + 0.17, 0.52, mouth)
  turn(p, neutral, t, at + 0.13, 0.34, lids)
  turn(p, neutral, t, at + 0.23, 0.62, far)
  turn(p, neutral, t, at + 0.12, 0.5, near)
}
function mirror(p) {
  return {
    ...p,
    x: -p.x,
    lean: -p.lean,
    tilt: -p.tilt,
    leftEye: p.rightEye,
    rightEye: p.leftEye,
    leftEar: p.rightEar,
    rightEar: p.leftEar,
  }
}
function listen(p, t, quick) {
  const first = quick ? 0.09 : 0
  turn(p, listening, t, first, 0.135, gaze)
  turn(p, listening, t, first, 0.19, lids)
  turn(p, listening, t, 0.21, 0.24, mouth)
  turn(p, listening, t, quick ? 0.123 : 0.23, quick ? 0.24 : 0.36, posture)
  turn(p, listening, t, quick ? 0.01 : 0.19, quick ? 0.145 : 0.27, near)
  turn(p, listening, t, quick ? 0.141 : 0.36, 0.39, far)
  p.rightEar += quick
    ? 0.122 * pulse(t, 0.17, 0.061) - 0.08 * pulse(t, 0.295, 0.073)
    : 0.067 * pulse(t, 0.46, 0.085)
  p.leftEar += quick
    ? 0.14 * pulse(t, 0.41, 0.122)
    : 0.09 * pulse(t, 0.862, 0.109)
  p.height += quick
    ? 0.054 * pulse(t, 0.295, 0.08)
    : 0.012 * pulse(t, 0.56, 0.154)
  p.tilt -= quick ? 2.45 * pulse(t, 0.32, 0.067) : 0.5 * pulse(t, 0.57, 0.11)
  p.y += 6.8 * ease((t - (quick ? 0.53 : 0.68)) / 0.14)
  p.x -= 3 * ease((t - 0.85) / 0.21)
  p.jaw += 0.16 * pulse(t, 0.26, 0.12)
  p.purse += 0.36 * pulse(t, 0.21, 0.12)
  if (t > 3.68) soften(p, t, 3.68)
}
function deliberateSnag(p, t) {
  const still = {
    ...listening,
    height: 1,
    leftEar: 0.5,
    rightEar: 0.65,
    tilt: 0,
    x: 10,
    y: 2,
    smile: 0.2,
  }
  turn(p, still, t, 0.135, 0.09, gaze)
  turn(p, still, t, 0.15, 0.13, lids)
  turn(p, still, t, 0.18, 0.17, mouth)
  turn(p, still, t, 0.21, 0.18, posture)
  turn(p, still, t, 0.26, 0.18, near)
  turn(p, still, t, 0.29, 0.21, far)
  const blink = pulse(t, 0.46, 0.075)
  p.leftEye *= 1 - blink
  p.rightEye *= 1 - blink
  turn(p, checking, t, 0.58, 0.134, gaze)
  turn(p, checking, t, 0.6, 0.35, lids)
  turn(p, checking, t, 0.56, 0.31, mouth)
  turn(p, checking, t, 0.56, 0.432, posture)
  turn(p, checking, t, 0.44, 0.177, near)
  turn(p, checking, t, 0.71, 0.29, far)
  p.leftEar -= 0.067 * pulse(t, 1, 0.085)
  p.rightEar += 0.122 * pulse(t, 0.61, 0.077)
  p.tilt -= 1.42 * pulse(t, 0.992, 0.123)
  const glance = windowed(t, 1.56, 2.18, 0.114, 0.125)
  p.x -= 7.8 * glance
  p.y -= 7.2 * glance
  p.leftEye += 0.13 * glance
  p.tilt += 1.75 * glance
  p.rightEar += 0.108 * pulse(t, 2.42, 0.09)
}
function deliberateReturn(p, t, eyes) {
  const found = {
    ...neutral,
    x: 13,
    y: 4,
    leftEye: 1.07,
    rightEye: 1.07,
    smile: 0.06,
    leftEar: 0.23,
    rightEar: 0.91,
    tilt: -6,
  }
  turn(p, found, t, 0.082, 0.107, gaze)
  turn(p, found, t, 0.14, 0.196, lids)
  turn(p, found, t, 0.09, 0.19, mouth)
  turn(p, found, t, 0.17, 0.334, posture)
  turn(p, found, t, 0.288, 0.245, near)
  turn(p, found, t, 0.354, 0.217, far)
  p.x -= 6 * windowed(t, 0.45, 0.67, 0.092, 0.13)
  turn(p, pleased, t, 0.76, 0.304, gaze)
  const arc = eyes === "high" ? 1 : eyes === "arc" ? 0.64 : 0
  const lift = eyes === "lift" || arc > 0
  turn(p, lift || eyes === "open" ? neutral : pleased, t, 0.94, 0.325, lids)
  if (lift) {
    const rise = ease((t - 0.98) / 0.345)
    const settle = ease((t - 1.42) / 0.405)
    const release = 1 - ease((t - 1.826) / 0.538)
    p.cheek += rise * (1 - 0.32 * settle) * release
    p.arc += arc * rise * (1 - 0.11 * settle) * release
  }
  turn(p, pleased, t, 0.79, 0.291, mouth)
  turn(p, pleased, t, 0.75, 0.41, posture)
  turn(p, pleased, t, 0.93, 0.381, near)
  turn(p, pleased, t, 0.673, 0.265, far)
  p.leftEar += 0.266 * pulse(t, 0.924, 0.092) - 0.09 * pulse(t, 1.1, 0.089)
  p.tilt += 3.8 * pulse(t, 1.38, 0.338)
  p.height += 0.021 * pulse(t, 1.09, 0.12) - 0.033 * pulse(t, 1.38, 0.181)
  turn(p, { ...neutral, smile: 0.66, tilt: 1 }, t, 1.97, 0.41, lids)
  turn(p, { ...neutral, smile: 0.66, tilt: 1 }, t, 2.13, 0.53, mouth)
  p.rightEar += 0.18 * pulse(t, 2.71, 0.095)
  soften(p, t, 3.1)
}
const fullPose = Object.keys(base)
function act(key, t, from, quick, eyes) {
  let p = { ...from }
  if (p.cheek) {
    const remaining = 1 - ease(t / 0.19)
    p.cheek *= remaining
    p.arc *= remaining
  }
  if (key === "look") listen(p, t, quick)
  if (key === "snag") {
    if (quick) {
      p = mirror(perform("snag", t, mirror(p), t))
      p.rightEar += 0.305 * pulse(t, 0.168, 0.069)
      p.leftEar -= 0.076 * pulse(t, 0.213, 0.093)
      p.y -= 4.96 * windowed(t, 1.23, 1.87, 0.114, 0.147)
      p.x += 1.8 * ease((t - 0.66) / 0.26)
    } else deliberateSnag(p, t)
    soften(p, t, 4.35)
  }
  if (key === "return") {
    if (quick) {
      const dt = Math.max(0, t - 0.126)
      p = perform("done", dt, p, dt)
      p.rightEar += 0.154 * pulse(t, 0.112, 0.057)
      soften(p, t, 2.47)
      p.leftEar += 0.244 * pulse(t, 3.32, 0.083) - 0.064 * pulse(t, 3.45, 0.078)
    } else deliberateReturn(p, t, eyes)
  }
  if (key === "peek") {
    const dt = t - (quick ? 0.01 : 0.17)
    const awake = {
      ...tucked,
      rightEar: 0.89,
      x: 10,
      tilt: -6,
      lean: 2,
      height: 0.912,
      rightEye: 0.76,
      smile: 0.36,
    }
    turn(p, awake, dt, 0, 0.24, near)
    p.rightEar +=
      0.13 * pulse(dt, 0.24, 0.093) - 0.093 * pulse(dt, 0.365, 0.095)
    turn(p, awake, dt, 0.21, 0.21, gaze)
    turn(p, awake, dt, 0.27, 0.25, lids)
    turn(p, awake, dt, 0.37, 0.31, posture)
    turn(p, awake, dt, 0.41, 0.26, mouth)
    turn(p, tucked, dt, 1.15, 0.22, lids)
    turn(p, tucked, dt, 1.21, 0.38, posture)
    turn(p, tucked, dt, 1.25, 0.25, mouth)
    turn(p, tucked, dt, 1.25, 0.29, gaze)
    turn(p, tucked, dt, 1.39, 0.46, near)
  }
  if (key === "rest") {
    const slow = quick ? 0 : 0.34
    const ready = {
      ...neutral,
      leftEar: quick ? 0.39 : 0.44,
      rightEar: quick ? 0.67 : 0.46,
    }
    turn(p, ready, t, 0.02, 0.4, fullPose)
    turn(p, tucked, t, slow + 0.72, 0.44, lids)
    turn(p, tucked, t, slow + 0.83, 0.57, posture)
    turn(p, tucked, t, slow + 0.79, 0.6, mouth)
    turn(p, tucked, t, slow + 0.67, 0.71, gaze)
    turn(p, tucked, t, slow + 0.85, 0.48, far)
    turn(p, tucked, t, slow + 1, 0.48, near)
    p.height += 0.018 * pulse(t, slow + 1.53, 0.152)
    p.rightEar += 0.057 * pulse(t, slow + 1.76, 0.112)
  }
  return p
}
function initial(quick) {
  return quick
    ? { ...neutral, leftEar: 0.32, rightEar: 0.64 }
    : { ...neutral, leftEar: 0.4, rightEar: 0.49 }
}
function prepare(quick) {
  const cues = [{ at: 0, kind: "start", pose: initial(quick) }]
  for (let i = 1; i < sequence.length; i++) {
    const [at, query] = sequence[i]
    const prev = cues[cues.length - 1]
    const kind = cueFor(sequence[i - 1][1], query)
    if (kind === prev.kind) continue
    cues.push({
      at,
      kind,
      pose: act(prev.kind, at - prev.at, prev.pose, quick),
    })
  }
  return cues
}
const tracks = [prepare(false), prepare(true)]
function track(t, quick) {
  const cues = tracks[Number(quick)]
  return cues.findLast((c) => t >= c.at) || cues[0]
}
function sample(t, quick, custom, eyes) {
  const cue = custom || track(t, quick)
  const dt = Math.max(0, t - cue.at)
  const p = act(cue.kind, dt, cue.pose, quick, eyes)
  const rhythm = quick ? 3.14 : 3.88
  const phase = (t * 2 * Math.PI) / rhythm + (quick ? 0 : 1.46)
  p.height += 0.008 * Math.sin(phase) + 0.002 * Math.sin(2 * phase - 0.5)
  let blink = 0
  if (cue.kind === "start") blink = pulse(dt, quick ? 1.014 : 0.535, 0.068)
  if (cue.kind === "look" && dt > 1.3)
    blink = pulse(dt, quick ? 2.58 : 1.92, 0.071)
  if (cue.kind === "return") blink = pulse(dt, quick ? 4.05 : 4.7, 0.074)
  if (dt > 4.9 && cue.kind !== "rest" && cue.kind !== "peek") {
    const k = dt % (quick ? 5.68 : 6.25)
    blink = pulse(k, 1.4, 0.071)
    p.rightEar += 0.079 * pulse(k, 3.31, 0.145)
  }
  p.leftEye *= 1 - blink
  p.rightEye *= 1 - blink
  p.leftEar = clamp(p.leftEar, -0.06, 1.16)
  p.rightEar = clamp(p.rightEar, -0.06, 1.16)
  return p
}

export { details, search, textAt, cueFor, sample, track, length, mirror }
