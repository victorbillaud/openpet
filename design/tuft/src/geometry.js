import { clamp, ease } from "./timing.js"
import {
  cheek,
  hair as petalCurves,
  cubic,
  tuftTransform,
  closeness,
} from "./outline.js"
import { face } from "./flat.js"

const pi = Math.PI,
  rad = pi / 180
const { sin, cos, hypot } = Math
const add = (a, b) => a.map((v, i) => v + b[i])
const sub = (a, b) => a.map((v, i) => v - b[i])
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = ([x, y, z], [a, b, c]) => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
]
const unit = (v) => {
  const d = hypot(...v) || 1
  return v.map((x) => x / d)
}
const axes = (x, y, z, p = [0, 0, 0]) => [...x, 0, ...y, 0, ...z, 0, ...p, 1]
const translate = (x, y, z) => axes([1, 0, 0], [0, 1, 0], [0, 0, 1], [x, y, z])
const scale = (x, y = x, z = x) => axes([x, 0, 0], [0, y, 0], [0, 0, z])
const rx = (a) => axes([1, 0, 0], [0, cos(a), sin(a)], [0, -sin(a), cos(a)])
const ry = (a) => axes([cos(a), 0, -sin(a)], [0, 1, 0], [sin(a), 0, cos(a)])
const rz = (a) => axes([cos(a), sin(a), 0], [-sin(a), cos(a), 0], [0, 0, 1])
const transform = (m, x, y, z, w = 1) =>
  [0, 1, 2].map((i) => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12] * w)
function multiply(a, b) {
  const out = []
  for (let i = 0; i < 16; i += 4)
    out.push(...transform(a, b[i], b[i + 1], b[i + 2], b[i + 3]), b[i + 3])
  return out
}
const chain = (...all) => all.reduce(multiply)
// The drawing uses canvas coordinates. The mesh has its y axis pointing up.
const flipY = (curve) => curve.map((value, i) => (i % 2 ? -value : value))
const [top, base] = cheek.map(flipY)
const [outside, end, inside] = petalCurves.map(flipY)
const profile = (t) => (t <= 0.5 ? cubic(top, t * 2) : cubic(base, 2 * t - 1))
const depth = 0.859
function peach(t, a) {
  const [r, y] = profile(t)
  return [r * sin(a), y, depth * r * cos(a)]
}

const tip = (66 - Math.sqrt(66 * 66 - 4 * 21 * 22)) / (2 * 21)
const length = cubic(end, tip)[0]
function atX(c, x, start = 0, stop = 1) {
  for (let i = 0; i < 24; i++) {
    const t = (start + stop) / 2
    if (cubic(c, t)[0] < x) start = t
    else stop = t
  }
  return cubic(c, (start + stop) / 2)[1]
}
const rings = new Map()
function petal(t, a) {
  if (!rings.has(t)) {
    const x = -2 + (length + 2) * sin((t * pi) / 2)
    const high = x <= 57 ? atX(outside, x) : atX(end, x, 0, tip)
    const low = x <= 45 ? atX(inside, x, 1, 0) : atX(end, x, 1, tip)
    rings.set(t, [x, (high + low) * 0.5, t === 1 ? 0 : (high - low) * 0.5])
  }
  const [x, y, r] = rings.get(t)
  return [x, y + r * cos(a), -r * 0.875 * sin(a) + 7.6 * (t * t - t)]
}
function glint(t, a) {
  const sector = (a / (pi / 2) + 4) % 4
  const quadrant = Math.floor(sector)
  const s = sector - quadrant
  const [x, y] =
    s < 0.1
      ? cubic([13.63, 0, 13.63, 0.47, 13.09, 0.94, 12.02, 1.42], s * 10)
      : s < 0.9
        ? cubic(
            [12.02, 1.42, 5.9, 3.21, 3.21, 5.9, 1.42, 12.02],
            (s - 0.1) / 0.8
          )
        : cubic(
            [1.42, 12.02, 0.94, 13.09, 0.47, 13.63, 0, 13.63],
            (s - 0.9) * 10
          )
  const b = (quadrant * pi) / 2
  const radius = sin(t * pi)
  const d = hypot(x, y)
  const z = 3.96 * cos(t * pi) * (1 - (0.22 * radius * radius * (d - 6)) / 7)
  return [
    radius * (x * cos(b) - y * sin(b)),
    radius * (x * sin(b) + y * cos(b)),
    z,
  ]
}
function surface(fn, rows, cols, both = false) {
  const vertices = [],
    indices = []
  const step = 0.00012
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    for (let j = 0; j < cols; j++) {
      const a = (j * 2 * pi) / cols
      const u = clamp(t, 0.0002, 0.9998)
      const along = sub(fn(u + step, a), fn(u - step, a))
      const around = sub(fn(u, a + step), fn(u, a - step))
      const n = unit(cross(along, around))
      const p = fn(t, a)
      vertices.push(...p, ...n)
      if (i === rows) continue
      const k = i * cols + j,
        m = i * cols + ((j + 1) % cols)
      indices.push(k, k + cols, m, m, k + cols, m + cols)
    }
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
    both,
  }
}
function meshes(quick = false) {
  return {
    body: surface(peach, quick ? 34 : 72, quick ? 64 : 128),
    hair: surface(petal, quick ? 22 : 44, quick ? 28 : 52),
    star: surface(glint, quick ? 14 : 28, quick ? 48 : 80),
  }
}

const bottom = Array.from({ length: 101 }, (_, i) => profile(1 - i * 0.0031))
function hair(p, side, bend) {
  const raise = side < 0 ? p.leftEar : p.rightEar
  const { a, root, stretch } = tuftTransform(raise, closeness(p))
  const lean = -0.098 + 0.118 * side + 0.096 * (raise - 0.5) + bend * side
  return chain(
    translate(side * root, 50, -2 + side * 2),
    scale(side, 1, 1),
    rz(a),
    ry(-lean),
    scale(stretch)
  )
}
function scene(frame, yaw = 0, elevation = 7, bend = 0) {
  const { p, light } = frame
  const width = 1 - 0.46 * (p.height - 1)
  const tilt = -p.tilt * rad
  const pitch = (p.y * 0.28 - 3.85) * rad
  const look = p.x * 0.36 * rad
  const swivel = ry(yaw * rad)
  const deform = chain(scale(width, p.height, width), rz(tilt), rx(pitch))
  let floor = 0,
    contact = [0, -74, 0]
  const slope = hypot(deform[1], deform[9] * depth)
  for (const [r, y] of bottom) {
    const d = slope * r - y * deform[5]
    if (d < floor || !slope) continue
    floor = d
    contact = [
      (-r * deform[1]) / slope,
      y,
      (-r * deform[9] * depth * depth) / slope,
    ]
  }
  const contactHeight = slope ? floor : 74 * p.height
  const body = chain(
    swivel,
    translate(p.lean, contactHeight - 74 + p.lift, 0),
    ry(look),
    deform
  )
  const l = hair(p, -1, bend),
    r = hair(p, 1, bend)
  const left = multiply(body, l),
    right = multiply(body, r)
  const la = transform(l, 25, 8, 0),
    lb = transform(l, 51, 6, 0)
  const ra = transform(r, 25, 8, 0),
    rb = transform(r, 51, 6, 0)
  const view = rx(elevation * rad)
  const stars = []
  const dot = light || { size: 0, burst: 0 }
  const meet = frame.perch || 0
  const seat = transform(right, 63, 17, 0)
  const spot = transform(swivel, dot.x || 0, -(dot.y || 0), frame.depth || 0)
  const at = spot.map(
    (x, i) => x + meet * (seat[i] + (i === 1 ? 12.4 + (frame.hop || 0) : 0) - x)
  )
  const addStar = (pos, size, rotation) => {
    if (size < 0.001) return
    stars.push(
      chain(
        translate(...pos),
        rx(-elevation * rad),
        rz(-rotation),
        ry(0.24 * sin(yaw * rad + rotation)),
        scale(size)
      )
    )
  }
  addStar(at, dot.size, dot.angle)
  if (dot.burst > 0.002) {
    for (let i = 0; i < 4; i++) {
      const a = pi * 0.5 * i + 0.65
      addStar(
        add(at, [cos(a) * 20, sin(a) * 20, 0]),
        dot.burst * 0.22,
        dot.angle
      )
    }
  }
  const center = transform(body, ...contact)
  const visible = [p.leftEar, p.rightEar].map((x) => ease((x - 0.04) / 0.115))
  return {
    p,
    body,
    visible,
    l,
    r,
    left,
    right,
    la,
    lb,
    ra,
    rb,
    view,
    stars,
    at,
    light: dot.size,
    lift: p.lift,
    floor: center,
    yaw,
    elevation,
    width,
  }
}

function mask(c, p) {
  const w = c.canvas.width,
    h = c.canvas.height
  c.resetTransform()
  c.clearRect(0, 0, w, h)
  c.translate(w * 0.5, h * 0.5)
  c.scale(w / 160, h / 64)
  face(c, { ...p, x: p.x * 0.54, y: p.y * 0.68 }, "#fff")
}

export { meshes, scene, mask, multiply, unit, dot, cross, scale }
