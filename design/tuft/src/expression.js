import { clamp, ease, mix, pulse } from "./timing.js"

const tau = 2 * Math.PI
const base = {
  x: 0,
  y: 0,
  leftEye: 1,
  rightEye: 1,
  cheer: 0,
  cheek: 0,
  arc: 0,
  smile: 0.52,
  jaw: 0,
  purse: 0,
  tilt: 0,
  lean: 0,
  height: 1,
  lift: 0,
  leftEar: 0.43,
  rightEar: 0.66,
}
const timing = { quiet: 2.85, clue: 3.4, snag: 3.95, done: 3.25 }
const keys = Object.keys(timing)
const rest = {
  ...base,
  x: 0,
  y: 7,
  height: 0.85,
  leftEar: 0.02,
  rightEar: 0.03,
  leftEye: 0,
  rightEye: 0,
  smile: 0.26,
}
const clue = {
  ...base,
  x: 11,
  y: -4,
  tilt: -5.5,
  lean: 4,
  height: 1.035,
  leftEar: 0.34,
  rightEar: 0.98,
  smile: 0.58,
}
const snag = {
  ...base,
  x: -9,
  y: 4,
  tilt: 12,
  lean: -4,
  height: 0.96,
  leftEar: 0.84,
  rightEar: 0.11,
  leftEye: 1.03,
  rightEye: 0.39,
  smile: -0.055,
  purse: 0.6,
}
const done = {
  ...base,
  x: 0,
  y: -1,
  height: 1.01,
  leftEar: 0.82,
  rightEar: 0.89,
  cheer: 1,
  leftEye: 0,
  rightEye: 0,
  smile: 1,
  jaw: 0.91,
}
const poses = { quiet: rest, clue, snag, done }

function transition(p, target, progress, subset) {
  const k = ease(progress)
  for (const prop of subset || Object.keys(target))
    p[prop] = mix(p[prop], target[prop], k)
}
const eyes = ["leftEye", "rightEye", "cheer"]
const lips = ["smile", "jaw", "purse"]
const body = ["tilt", "lean", "height", "lift"]
const gaze = ["x", "y"]
function turn(p, target, t, start, duration, props) {
  transition(p, target, (t - start) / duration, props)
}
function perform(key, t, previous = base, clock = t, look = null) {
  const p = { ...previous }
  if (key === "quiet") {
    turn(p, rest, t, 0, 0.38, gaze)
    turn(p, rest, t, 0.18, 0.39, eyes)
    turn(p, rest, t, 0.04, 0.32, lips)
    turn(p, rest, t, 0.14, 0.56, body)
    turn(p, rest, t, 0.01, 0.46, ["rightEar"])
    turn(p, rest, t, 0.13, 0.51, ["leftEar"])
    p.leftEar += 0.095 * pulse(t, 0.93, 0.091)
    p.height += 0.025 * pulse(t, 0.82, 0.16)
  }
  if (key === "clue") {
    turn(p, clue, t, 0, 0.104, gaze)
    turn(p, clue, t, 0.012, 0.135, eyes)
    turn(p, clue, t, 0.24, 0.23, lips)
    turn(p, clue, t, 0.103, 0.25, body)
    turn(p, clue, t, 0.062, 0.157, ["rightEar"])
    turn(p, clue, t, 0.204, 0.257, ["leftEar"])
    p.height += -0.033 * pulse(t, 0.079, 0.049) + 0.043 * pulse(t, 0.302, 0.073)
    p.tilt -= 2.35 * pulse(t, 0.334, 0.084)
    p.rightEar +=
      0.126 * pulse(t, 0.24, 0.069) -
      0.04 * pulse(t, 0.36, 0.069) +
      0.095 * pulse(t, 1.32, 0.081)
    p.leftEar += 0.1 * pulse(t, 0.45, 0.092)
    p.jaw += 0.29 * pulse(t, 0.235, 0.141)
    p.purse += 0.48 * pulse(t, 0.19, 0.16)
    const peek = ease((t - 1.42) / 0.12) - ease((t - 1.98) / 0.136)
    p.x -= 6.2 * peek
    p.y += 3 * peek
    if (look) {
      const weight = look.weight * ease(t / 0.18)
      const side = ease((look.x + 0.26) / 0.52)
      p.x = mix(p.x, look.x * 18, weight)
      p.y = mix(p.y, look.y * 11, weight)
      p.lean = mix(p.lean, look.x * 6, weight)
      p.tilt = mix(p.tilt, -7 * look.x, weight)
      p.leftEar = mix(p.leftEar, mix(0.98, 0.34, side), weight)
      p.rightEar = mix(p.rightEar, mix(0.34, 0.98, side), weight)
    }
  }
  if (key === "snag") {
    const stop = {
      ...base,
      x: -3,
      y: 2,
      leftEye: 1.16,
      rightEye: 1.16,
      leftEar: 0.64,
      rightEar: 0.6,
      smile: 0.12,
      jaw: 0.21,
      purse: 0.8,
      height: 1.025,
      tilt: 0,
    }
    turn(p, stop, t, 0, 0.09, gaze)
    turn(p, stop, t, 0.017, 0.114, eyes)
    turn(p, stop, t, 0.008, 0.148, lips)
    turn(p, stop, t, 0.04, 0.151, body)
    turn(p, stop, t, 0.071, 0.149, ["leftEar", "rightEar"])
    turn(p, snag, t, 0.27, 0.11, gaze)
    turn(p, snag, t, 0.307, 0.185, lips)
    turn(p, snag, t, 0.378, 0.285, body)
    turn(p, snag, t, 0.304, 0.14, ["leftEar"])
    turn(p, snag, t, 0.459, 0.203, ["rightEar"])
    turn(p, snag, t, 0.469, 0.155, eyes)
    p.leftEar += 0.203 * pulse(t, 0.438, 0.065) - 0.067 * pulse(t, 0.551, 0.066)
    p.rightEar -= 0.118 * pulse(t, 0.661, 0.066)
    p.tilt += 2.4 * pulse(t, 0.627, 0.098)
    p.height -= 0.025 * pulse(t, 0.593, 0.1)
    const check = ease((t - 1.29) / 0.112) - ease((t - 1.88) / 0.14)
    p.x += 8.25 * check
    p.y -= 2.6 * check
    p.rightEye += 0.32 * check
    p.tilt -= 2.5 * check
    p.leftEar += 0.126 * pulse(t, 2.095, 0.071)
    p.smile += 0.155 * ease((t - 2.27) / 0.57)
  }
  if (key === "done") {
    const windup = {
      ...base,
      x: 0,
      y: 3,
      height: 0.872,
      tilt: 0,
      leftEar: 0.28,
      rightEar: 0.24,
      smile: 0.81,
      cheer: 0.45,
      leftEye: 0,
      rightEye: 0,
    }
    turn(p, windup, t, 0, 0.15)
    turn(p, done, t, 0.151, 0.184, gaze)
    turn(p, done, t, 0.144, 0.137, eyes)
    turn(p, done, t, 0.195, 0.213, lips)
    turn(p, done, t, 0.131, 0.15, body)
    turn(p, done, t, 0.158, 0.165, ["rightEar"])
    turn(p, done, t, 0.268, 0.185, ["leftEar"])
    const flight = clamp((t - 0.186) / 0.417)
    p.lift += 21 * 4 * flight * (1 - flight)
    p.height +=
      0.09 * pulse(t, 0.255, 0.057) -
      0.121 * pulse(t, 0.615, 0.061) +
      0.033 * pulse(t, 0.741, 0.078)
    p.leftEar +=
      0.186 * pulse(t, 0.454, 0.07) -
      0.126 * pulse(t, 0.656, 0.077) +
      0.091 * pulse(t, 0.85, 0.077)
    p.rightEar +=
      0.134 * pulse(t, 0.351, 0.069) -
      0.115 * pulse(t, 0.595, 0.071) +
      0.079 * pulse(t, 0.74, 0.071)
    p.jaw *= 1 - ease((t - 1.374) / 0.441)
    p.leftEar -= 0.2 * ease((t - 1.31) / 0.64)
    p.rightEar -= 0.13 * ease((t - 1.48) / 0.69)
    p.tilt -= 2.1 * ease((t - 1.52) / 0.67)
  }
  if (key === "clue" || key === "snag") {
    const at = key === "clue" ? 2.619 : 2.506
    const phase = (t - at + 8.45) % 8.45
    const blink = Math.max(
      pulse(phase, 0.112, 0.065),
      pulse(phase, 3.98, 0.058),
      pulse(phase, 4.217, 0.049)
    )
    p.leftEye *= 1 - blink
    p.rightEye *= 1 - blink
  }
  const breath =
    Math.sin((tau * clock) / 3.36) * 0.009 +
    Math.sin((tau * clock) / 1.68 - 0.47) * 0.002
  p.height += breath * (key === "quiet" ? 1.39 : 1) * ease(t / 0.22)
  p.leftEar = clamp(p.leftEar, -0.055, 1.15)
  p.rightEar = clamp(p.rightEar, -0.055, 1.15)
  return p
}

export { perform, keys, poses, timing, base }
