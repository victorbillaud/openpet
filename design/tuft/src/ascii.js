import { cheek, hair, cubic, tuftTransform, closeness } from "./outline.js"

const large = { width: 47, height: 19 }
const small = { width: 25, height: 9 }
const points = (curves) =>
  curves.flatMap((curve) =>
    Array.from({ length: 33 }, (_, i) => cubic(curve, i / 32))
  )
const side = points(cheek)
const body = [...side, ...side.map(([x, y]) => [-x, y]).reverse()]
const petal = points(hair)
function portrait({ p, light, behind }) {
  const { width: w, height: h } = large
  const sx = 0.128,
    sy = sx * 0.535
  const cx = (w - 1) / 2 + sx * p.lean,
    cy = h - 2 - (74 * p.height + p.lift) * sy
  const c = Math.cos((p.tilt * Math.PI) / 180),
    s = Math.sin((p.tilt * Math.PI) / 180)
  const rx = sx * (1 - 0.46 * (p.height - 1)),
    ry = sy * p.height
  const screen = (x, y) => [
    cx + rx * (c * x - s * y),
    cy + ry * (c * y + s * x),
  ]
  const mask = new Uint8Array(w * h * 16)
  const paint = (points) => {
    const pts = points.map(([x, y]) => [(x + 0.5) * 4, (y + 0.5) * 4])
    for (let row = 0; row < 4 * h; row++) {
      const at = row + 0.5
      const hits = []
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i],
          [x1, y1] = pts[(i + 1) % pts.length]
        if ((y0 <= at && y1 > at) || (y0 > at && y1 <= at))
          hits.push(x0 + ((at - y0) * (x1 - x0)) / (y1 - y0))
      }
      hits.sort((a, b) => a - b)
      for (let k = 0; k < hits.length; k += 2)
        mask.fill(
          1,
          row * 4 * w + Math.round(hits[k]),
          row * 4 * w + Math.round(hits[k + 1])
        )
    }
  }
  paint(body.map(([x, y]) => screen(x, y)))
  for (const side of [-1, 1]) {
    const { a, stretch, root } = tuftTransform(
      side < 0 ? p.leftEar : p.rightEar,
      closeness(p)
    )
    const ca = Math.cos(a) * stretch,
      sa = Math.sin(a) * stretch
    paint(
      petal.map(([x, y]) =>
        screen(side * (root + x * ca + y * sa), -50 + y * ca - x * sa)
      )
    )
  }
  const rows = Array.from({ length: h }, () => Array(w).fill(" "))
  const roles = Array.from({ length: h }, () => Array(w).fill(0))
  const put = (x, y, ch, tag = 0) => {
    x = Math.round(x)
    y = Math.round(y)
    if (x < 0 || x >= w || y < 0 || y >= h) return
    rows[y][x] = ch
    roles[y][x] = tag
  }
  function glyphs(x, y, str, tag = 1) {
    for (let i = 0; i < str.length; i++)
      put(x + i - (str.length - 1) / 2, y, str[i], tag)
  }
  for (let i = 0; i < h; i++)
    for (let j = 0; j < w; j++) {
      let weight = 0,
        top = 0
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 4; col++) {
          const pix = mask[(i * 4 + row) * 4 * w + j * 4 + col]
          weight += pix
          top += row < 2 ? pix : -pix
        }
      if (weight < 2) continue
      const edge = weight < 10 ? (top > 0 ? "'" : ".") : ":"
      put(j, i, edge)
    }
  const [center, eye] = screen(p.x, p.y + 4)
  const span = 5
  const mouth = Math.round(eye) + 1
  glyphs(center, mouth - 1, "       ")
  glyphs(center, mouth, "       ")
  for (const sign of [-1, 1]) {
    const high = sign < 0 ? p.leftEye : p.rightEye
    const x = center + sign * span
    const y =
      Math.round(eye) +
      ((p.tilt > 7 && sign > 0) || (p.tilt < -7 && sign < 0) ? 1 : 0)
    for (let i = -1; i <= 1; i++) glyphs(x, y + i, "   ")
    glyphs(
      x,
      y,
      high < 0.23 ? "_" : high < 0.52 ? "~" : p.cheek > 0.45 ? "o" : "O"
    )
  }
  glyphs(
    center,
    mouth,
    p.smile > 0.66
      ? " \\_/ "
      : p.smile > 0.22
        ? "  u  "
        : p.leftEye < 0.16
          ? "  .  "
          : "  -  "
  )
  if (light && light.size > 0.12) {
    const x = Math.round((w - 1) / 2 + light.x * sx)
    let y = Math.max(0, Math.round(h - 2 + (light.y - 74) * sy))
    if (!behind || !mask[(y * 4 + 2) * w * 4 + x * 4 + 2]) {
      while (y > 0 && rows[y][x] !== " ") y--
      put(x, y, light.size < 0.55 ? "+" : "*", 2)
      if (light.size > 0.76) {
        for (const [a, b, ch] of [
          [-1, 0, "-"],
          [1, 0, "-"],
          [0, -1, "."],
          [0, 1, "'"],
        ]) {
          if (rows[y + b]?.[x + a] === " ") put(x + a, y + b, ch, 2)
        }
      }
    }
  }
  const lines = rows.map((row) => row.join(""))
  return { lines, roles, w, h }
}

const tufts = [
  ["", "", "__", "  '-."],
  ["", "  __", "_/  )", "  '-."],
  ["  _", " / )", "_|/", "  '-."],
]
const flip = { "(": ")", ")": "(", "/": "\\", "\\": "/" }
function compact({ p, light, behind, perch = 0, bounce = 0 }) {
  const { width: w, height: h } = small
  const rows = Array.from({ length: h }, () => Array(w).fill(" "))
  const roles = Array.from({ length: h }, () => Array(w).fill(0))
  const mid = 12 + Math.round(p.lean / 9)
  const head = 4
  const put = (x, y, ch, tag = 0) => {
    rows[y][x] = ch
    roles[y][x] = tag
  }
  const face = mid + Math.round(p.x / 13)
  put(mid, head, "_")
  put(mid, 7, "_")
  let tipX = 0,
    tipY = 0
  for (const s of [-1, 1]) {
    const lifted = s < 0 ? p.leftEar : p.rightEar
    const top = tufts[lifted < 0.128 ? 0 : lifted < 0.704 ? 1 : 2]
    if (s > 0) {
      const first = top.findIndex((v) => v.trim().length)
      tipX =
        mid +
        1 +
        Math.round((top[first].search(/\S/) + top[first].length - 1) / 2)
      tipY = head + first - 3
    }
    const half = [...top, "     )", "___..'"]
    half.forEach((v, i) => {
      for (let j = 0; j < v.length; j++) {
        const ch = v[j]
        if (ch !== " ")
          put(mid + s * (1 + j), i + 2, s < 0 ? flip[ch] || ch : ch)
      }
    })
    const eye = s < 0 ? p.leftEye : p.rightEye
    put(face + 3 * s, 6, eye < 0.18 ? "-" : eye < 0.53 ? "~" : "o", 1)
  }
  const mouth =
    p.smile < 0.25 ? (p.leftEye < 0.16 ? "." : "-") : p.smile > 0.4 ? "u" : "v"
  put(face, 6, mouth, 1)
  if (light && light.size > 0.17) {
    let x = Math.round(12 + light.x * 0.066)
    let y = Math.round(7 - (74 - light.y) * 0.026)
    if (perch > 0) {
      x = Math.round(x + (tipX - x) * perch)
      y = Math.round(y + (tipY - y) * perch) - bounce
    }
    y = Math.max(0, y)
    const covered =
      behind &&
      rows[y].slice(0, x + 1).some((ch) => ch !== " ") &&
      rows[y].slice(x).some((ch) => ch !== " ")
    if (!covered) {
      while (y > 0 && rows[y][x] !== " ") y--
      put(x, y, light.size < 0.61 ? "+" : "*", 2)
    }
  }
  return { lines: rows.map((row) => row.join("")), roles, w, h }
}
const draw = (frame, mini = false) => (mini ? compact(frame) : portrait(frame))
const text = (frame, mini = false) => draw(frame, mini).lines.join("\n")

export { draw, text, large, small }
