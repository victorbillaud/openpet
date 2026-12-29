import { clamp, ease, mix } from "./timing.js"
import { cheek, hair, tuftTransform, closeness } from "./outline.js"

const rad = Math.PI / 180

const palettes = {
  apricot: ["#ffab50", "#261c1a"],
  blue: ["#7497ff", "#12203c"],
  mint: ["#66d6ba", "#0c3028"],
  ink: ["#242426", "#fffdf7"],
}
function catEar(c, s, raise) {
  const a = (71 - 55 * raise) * rad
  const length = 50 + 6 * raise
  const tx = 56 + Math.sin(a) * length,
    ty = -44 - Math.cos(a) * length
  const dx = Math.cos(a),
    dy = Math.sin(a)
  c.save()
  c.scale(s, 1)
  c.beginPath()
  c.moveTo(20, -48)
  c.bezierCurveTo(35, -56, tx - 14 * dx - 8, ty - 14 * dy + 1, tx, ty)
  c.bezierCurveTo(
    tx + 13 * dx + 5,
    ty + 14 * dy,
    92,
    -42 + 12 * (1 - raise),
    88,
    -12
  )
  c.lineTo(39, -7)
  c.closePath()
  c.fill()
  c.restore()
}
function fillCurves(c, curves) {
  c.beginPath()
  c.moveTo(curves[0][0], curves[0][1])
  for (const [, , ...points] of curves) c.bezierCurveTo(...points)
  c.closePath()
  c.fill()
}
const body = [
  ...cheek,
  ...cheek
    .toReversed()
    .map(([x0, y0, x1, y1, x2, y2, x3, y3]) => [
      -x3,
      y3,
      -x2,
      y2,
      -x1,
      y1,
      -x0,
      y0,
    ]),
]
function tuft(c, s, raise, together) {
  const { a, stretch, root } = tuftTransform(raise, together)
  c.save()
  c.scale(s, 1)
  c.translate(root, -50)
  c.rotate(-a)
  c.scale(stretch, stretch)
  fillCurves(c, hair)
  c.restore()
}
function silhouette(c, shape, p) {
  if (shape === "cat") {
    catEar(c, -1, p.leftEar)
    catEar(c, 1, p.rightEar)
    c.beginPath()
    c.moveTo(0, -65)
    c.bezierCurveTo(69, -65, 104, -34, 104, 14)
    c.bezierCurveTo(104, 58, 66, 74, 0, 74)
    c.bezierCurveTo(-66, 74, -104, 58, -104, 14)
    c.bezierCurveTo(-104, -34, -69, -65, 0, -65)
  } else if (shape === "tuft") {
    const meet = closeness(p)
    tuft(c, -1, p.leftEar, meet)
    tuft(c, 1, p.rightEar, meet)
    fillCurves(c, body)
    return
  } else {
    c.beginPath()
    c.moveTo(0, -82)
    c.bezierCurveTo(78, -82, 100, -66, 100, -4)
    c.bezierCurveTo(100, 58, 78, 74, 0, 74)
    c.bezierCurveTo(-78, 74, -100, 58, -100, -4)
    c.bezierCurveTo(-100, -66, -78, -82, 0, -82)
  }
  c.closePath()
  c.fill()
}

function lowerLid(c, w, h, y, center, lift, arc) {
  const bottom = y + h * (1 - 0.53 * lift)
  const side = y + h * (0.68 - 0.37 * lift)
  const width = w * (0.62 + 0.145 * lift)
  if (!arc) {
    c.bezierCurveTo(w, side, width, bottom, 0, bottom)
    c.bezierCurveTo(-width, bottom, -w, side, -w, center)
    return
  }

  // Split the same oval at its midpoint so the corners stay round as the cheeks rise.
  const edge = mix((center + side) / 2, y + h * 0.063, arc)
  const outerX = mix((3 * w + width) / 4, w * 0.862, arc)
  const outerY = mix((center + 2 * side + bottom) / 4, y + h * 0.232, arc)
  const tipX = mix((4 * w + 3 * width) / 8, w * 0.652, arc)
  const tipY = mix((center + 3 * side + 4 * bottom) / 8, y + h * 0.232, arc)
  const innerX = mix((w + 2 * width) / 4, w * 0.442, arc)
  const innerY = mix((side + 3 * bottom) / 4, y + h * 0.232, arc)
  const bend = mix(width / 2, w * 0.277, arc)
  const middle = mix(bottom, y - h * 0.102, arc)
  c.bezierCurveTo(w, edge, outerX, outerY, tipX, tipY)
  c.bezierCurveTo(innerX, innerY, bend, middle, 0, middle)
  c.bezierCurveTo(-bend, middle, -innerX, innerY, -tipX, tipY)
  c.bezierCurveTo(-outerX, outerY, -w, edge, -w, center)
}

function eye(c, s, p, eyeOnly, small) {
  const h = clamp(s < 0 ? p.leftEye : p.rightEye, 0, 1.23)
  const far = s * p.x
  const w = 9.35 + (small ? 1.4 : 0) + 0.7 * eyeOnly - 0.055 * far
  const r = (small ? 11 : 10) + eyeOnly
  const k = ease(h / 0.165)
  const round = 3.1 + (small ? 1.1 : 0)
  const height = round + h * (11.7 + eyeOnly * 3.1)
  const curve = (1 - k) * (4.15 - 10.2 * p.cheer)
  c.save()
  c.translate((37 - Math.abs(p.x) * 0.11) * s, 0)
  c.rotate(s * (0.012 + p.purse * 0.025))
  c.beginPath()
  if (k < 1) {
    const size = mix(r * 0.82, w - round, k)
    c.lineWidth = 2 * round
    c.lineCap = "round"
    c.moveTo(-size, -curve * 0.46)
    c.quadraticCurveTo(0, curve * 1.72, size, -curve * 0.46)
    c.stroke()
  }
  if (k > 0) {
    const extent = mix(Math.min(r, w) * 0.45, w, k)
    const half = mix(0.7, height, k)
    const y = curve * 0.63
    const lift = clamp(p.cheek ?? 0) * k
    const center = y - lift * half * 0.17
    const arc = clamp(p.arc ?? 0) * k
    const top = half * (1 - 0.11 * arc)
    c.beginPath()
    c.moveTo(-extent, center)
    c.bezierCurveTo(
      -extent,
      y - top * 0.68,
      -extent * 0.64,
      y - top,
      0,
      y - top
    )
    c.bezierCurveTo(
      extent * 0.64,
      y - top,
      extent,
      y - top * 0.68,
      extent,
      center
    )
    lowerLid(c, extent, half, y, center, lift, arc)
    c.fill()
  }
  c.restore()
}
function mouth(c, p, small) {
  const jaw = clamp(p.jaw)
  const smile = clamp(p.smile, -0.4, 1.1)
  const w = 7.9 + 3.1 * jaw - 2.5 * p.purse
  const a = smile * 2.83
  const thin = small ? 5.7 : 4.15
  c.save()
  c.translate(2 * p.purse, 10.5)
  c.rotate(-0.16 * p.purse)
  c.lineCap = "round"
  c.lineJoin = "round"
  c.lineWidth = thin
  c.beginPath()
  c.moveTo(-w, -a)
  c.quadraticCurveTo(0, 9.1 * smile - 7.5 * jaw, w, -a)
  if (jaw > 0.015) {
    c.bezierCurveTo(
      w,
      smile * 3.5 + 15 * jaw,
      -w,
      smile * 3.5 + 15 * jaw,
      -w,
      -a
    )
    c.closePath()
    c.fill()
  }
  c.stroke()
  c.restore()
}
function paint(c, shape, p, x, y, scale, options = {}) {
  const [coat, features] = options.palette || palettes.apricot
  const eyeOnly =
    options.face === "eyes" || (options.face !== "mouth" && shape === "bot")
  const small = Boolean(options.tiny)
  const sy = p.height
  const sx = 1 - 0.46 * (sy - 1)
  c.save()
  c.translate(x + p.lean * scale, y + (74 * (1 - sy) - p.lift) * scale)
  c.scale(scale * sx, scale * sy)
  c.rotate(p.tilt * rad)
  c.fillStyle = coat
  silhouette(c, shape, p)
  face(c, p, features, eyeOnly, small, options.hideMouth)
  c.restore()
}
function face(
  c,
  p,
  features,
  eyeOnly = false,
  small = false,
  hideMouth = false
) {
  c.save()
  c.translate(p.x, (eyeOnly ? 0 : 4) + p.y)
  c.fillStyle = c.strokeStyle = features
  eye(c, -1, p, Number(eyeOnly), small)
  eye(c, 1, p, Number(eyeOnly), small)
  if (!eyeOnly && !hideMouth) mouth(c, p, small)
  c.restore()
}

function glint(c) {
  c.beginPath()
  c.moveTo(-1.42, -12.02)
  c.quadraticCurveTo(0, -15.24, 1.42, -12.02)
  c.bezierCurveTo(3.21, -5.9, 5.35, -3.1, 11.39, -1.5)
  c.quadraticCurveTo(14.61, 0, 11.39, 1.5)
  c.bezierCurveTo(5.35, 3.1, 3.21, 5.9, 1.42, 12.02)
  c.quadraticCurveTo(0, 15.24, -1.42, 12.02)
  c.bezierCurveTo(-3.21, 5.9, -5.35, 3.1, -11.39, 1.5)
  c.quadraticCurveTo(-14.61, 0, -11.39, -1.5)
  c.bezierCurveTo(-5.35, -3.1, -3.21, -5.9, -1.42, -12.02)
  c.closePath()
  c.fill()
}
function shine(c, light, dark) {
  if (light.size < 0.002 && light.burst < 0.002) return
  c.save()
  c.translate(light.x, light.y)
  c.fillStyle = dark ? "#b3a5ff" : "#7563ce"
  c.rotate(light.angle)
  if (light.burst > 0.002) {
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      c.save()
      c.translate(16, -12)
      c.scale(0.21 * light.burst, 0.21 * light.burst)
      glint(c)
      c.restore()
    }
  }
  if (light.size > 0.002) {
    c.scale(light.size, light.size)
    glint(c)
  }
  c.restore()
}
function draw(c, frame, x, y, scale, dark = false) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  if (frame.behind) shine(c, frame.light, dark)
  paint(c, "tuft", frame.p, 0, 0, 1)
  if (!frame.behind) shine(c, frame.light, dark)
  c.restore()
}

export { palettes, paint, face, shine, draw }
