import { mix, span, pulse } from "../../src/timing.js"
import { star } from "../../src/star.js"
import { shine } from "../../src/flat.js"

const width = 344,
  height = 194
const skyY = 47
const slot = (side) => 172 + side * 57
const paper = new Path2D()
paper.roundRect(0, 0, width, height, 18)
const day = {
  sky: "#ffe8c9",
  haze: "#ffdbac",
  far: "#efb299",
  mist: "#f7c4a4",
  sea: "#75cdd1",
  depth: "#49b2bc",
  ripple: "#319fae",
  glitter: "#fff7dd",
  hills: "#79acaa",
  slope: "#93bfaf",
  rock: "#367c82",
  shadow: "#215864",
  grass: "#648f67",
  tower: "#fffbe5",
  shade: "#ffe2ae",
  stripe: "#ec6042",
  cap: "#813936",
  lamp: "#ffdf77",
  sail: "#fffbeb",
  sail2: "#ffdfa7",
  mast: "#974236",
  hull: "#e85c40",
  hem: "#9e3b35",
  leaf: "#214f50",
  leaf2: "#316c62",
  flower: "#ffe19b",
  border: "#603f28",
}
const night = {
  sky: "#302f68",
  haze: "#564c87",
  far: "#7e75a6",
  mist: "#9385af",
  sea: "#526199",
  depth: "#394c88",
  ripple: "#283d73",
  glitter: "#ffeab1",
  hills: "#534c81",
  slope: "#66598e",
  rock: "#313464",
  shadow: "#20264f",
  grass: "#454675",
  tower: "#e6dddc",
  shade: "#aaa9ce",
  stripe: "#ba5260",
  cap: "#291f4a",
  lamp: "#ffdf75",
  sail: "#ffefc2",
  sail2: "#c2bbd4",
  mast: "#e6bc90",
  hull: "#ed8463",
  hem: "#8d445f",
  leaf: "#171f43",
  leaf2: "#232954",
  flower: "#fad995",
  border: "#090e30",
}
const paths = new Map()
function path(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d))
  return paths.get(d)
}
function fill(c, d, color) {
  c.fillStyle = color
  c.fill(path(d))
}
function line(c, d, color, size = 1.5) {
  c.strokeStyle = color
  c.lineWidth = size
  c.stroke(path(d))
}
function oval(c, x, y, rx, ry, color) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}
function bar(c, x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}
function glint(c, x, y, size, color, angle = 0) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  c.rotate(angle)
  fill(
    c,
    "M-.85 -3.2 Q0 -5.9 .85 -3.2 Q1.36 -1.32 3.2 -.85 Q5.9 0 3.2 .85 Q1.36 1.32 .85 3.2 Q0 5.9 -.85 3.2 Q-1.36 1.32 -3.2 .85 Q-5.9 0 -3.2 -.85 Q-1.36 -1.32 -.85 -3.2",
    color
  )
  c.restore()
}
function sun(c, x, y, r, color) {
  c.save()
  c.translate(x, y)
  c.scale(r / 15, r / 15)
  oval(c, 0, 0, 15, 15, color)
  for (let i = 0; i < 8; i++) {
    line(c, "M0 -21v-3.8", color, 3.8)
    c.rotate(Math.PI / 4)
  }
  c.restore()
}
function moon(c, x, y, r, color) {
  c.save()
  c.translate(x, y)
  c.scale(r / 19, r / 19)
  fill(
    c,
    "M3.3 -18.6 C5 -18.3 5.4 -16.9 4.1 -15.8 C-6.1 -6.4 1.3 9 15.1 6 C17.7 5.5 18.2 6.8 17.2 8.6 C10.4 22.3 -10.6 23.1 -17.5 7 C-23 -5.1 -12.4 -21.2 3.3 -18.6Z",
    color
  )
  glint(c, 12.3, -7.7, 1.04, color)
  c.restore()
}
const stars = [
  [29, 53, 0.77],
  [48, 25, 0.39],
  [76, 37, 0.55],
  [108, 17, 0.29],
  [118, 69, 0.87],
  [139, 36, 0.48],
  [161, 61, 0.38],
  [181, 19, 0.78],
  [195, 84, 0.34],
  [239, 14, 0.32],
  [264, 76, 0.56],
  [279, 40, 0.44],
  [307, 26, 0.84],
  [328, 51, 0.34],
  [14, 17, 0.23],
  [207, 69, 0.28],
]
function sky(c, p, dark, t) {
  bar(c, -2, -2, 348, 127, p.sky)
  fill(c, "M-2 86 Q49 71 112 83 T246 84 Q294 83 346 61 V124 H-2Z", p.haze)
  if (dark) {
    moon(c, slot(1), skyY, 20, "#ffecaa")
    for (const [x, y, size] of stars) {
      const scale = size * (0.87 + 0.13 * Math.cos(t * 2.7 + x))
      if (size < 0.4) oval(c, x, y, 1.1, 0.99, "#eadde5")
      else glint(c, x, y, scale, "#fff0c1")
    }
  } else {
    sun(c, slot(-1), skyY, 17.4, "#ff9748")
    c.save()
    c.translate(2.5 * Math.sin(t * 0.36), 0)
    fill(
      c,
      "M-9 37 H5 Q6 27 18 29 C24 13 52 15 52 33 Q63 31 68 39 H-9Z",
      "#fff7e6"
    )
    fill(
      c,
      "M251 38 Q255 30 264 31 Q267 13 285 16 Q296 17 300 28 Q316 24 322 38Z",
      "#fff7e6"
    )
    fill(c, "M148 71 Q155 63 165 64 Q175 51 187 64 Q200 61 204 71Z", "#fff7e6")
    c.restore()
    for (const [x, y, scale] of [
      [204, 47, 0.97],
      [223, 33, 0.76],
      [239, 51, 0.58],
    ]) {
      c.save()
      c.translate(
        x + 5.6 * Math.sin(t * 0.55),
        y + 1.9 * Math.sin(x + t * 1.65)
      )
      c.scale(scale, scale * (0.86 + 0.25 * Math.sin(t * 4.3 + y)))
      line(c, "M-7 -2.4 Q-2.1 -2.4 0 2.2 Q2.7 -2.5 7 -2.4", "#7d5240", 1.8)
      c.restore()
    }
  }
}
const farLeft =
  "M-10 73 C22 69 44 87 76 83 C113 76 117 101 165 107 Q182 110 192 117"
const farRight =
  "M146 117 Q160 109 173 110 C212 110 217 80 255 84 Q280 87 299 71 Q324 54 355 63"
const nearRight = "M213 124 C229 104 260 110 273 96 C300 67 324 93 354 65"
const nearLeft =
  "M-6 89 C27 96 47 86 69 91 C95 96 90 112 123 119 Q136 121 142 127"
const leftRock =
  "M-4 108 Q7 98 27 101 C49 104 63 99 79 112 Q86 118 106 120 Q114 122 120 131 H-4Z"
const rightRock =
  "M249 139 C255 126 275 130 282 119 C298 95 315 111 327 100 Q340 92 349 93 V139Z"
const front =
  "M173 200 Q195 188 222 187 C251 186 253 177 271 171 C286 166 293 171 311 156 Q326 143 350 145 V206Z"
const beach =
  "M-8 157 Q21 151 43 162 Q50 165 63 165 Q72 165 84 171 Q111 184 149 189 Q162 192 165 199 H-8Z"
const tower = "M46 94 L50 65 H58 L62 94Z"
const roof = "M46 59 L53 53 Q54 52 55 53 L62 59Z"
const cabin = "M48.5 64.5 V59 H59.5 V64.5"
const leftSail = "M-2 -37 Q-18 -21 -21 -7 L-2 -7Z"
const rightSail = "M1 -32 Q12 -24 17 -8 H1Z"
const boat = "M-23 -4 Q-10 -2 23 -4 Q18 4 11 5 H-13 Q-20 4 -23 -4Z"
function lighthouse(c, p, dark, t) {
  if (dark) {
    c.save()
    c.translate(54, 62)
    c.rotate(0.064 * Math.sin(t * 0.64) - 0.08)
    c.globalAlpha *= 0.13
    fill(c, "M0 0 L104 -15 Q106 -4 105 13Z", "#ffe599")
    c.restore()
  }
  fill(c, tower, p.tower)
  fill(c, "M56 66 L58 66 L62 94 H56Z", p.shade)
  fill(c, "M48.8 74 H59.2 L60.3 82 H47.7Z", p.stripe)
  fill(c, "M52 93 V89 C52 86 56 86 56 89 V93Z", p.cap)
  bar(c, 53, 68, 2, 3, p.cap)
  bar(c, 48, 59, 12, 6, p.cap)
  bar(c, 50.2, 59.7, 7.6, 4.1, p.lamp)
  line(c, "M47 64.9 H61", p.cap, 2.1)
  line(c, "M54 54 V50", p.cap, 1.48)
  fill(c, roof, p.stripe)
  if (dark) {
    c.save()
    c.globalAlpha *= 0.21 + 0.06 * Math.sin(t * 2)
    oval(c, 54, 61.8, 8, 7.4, "#ffe584")
    c.restore()
  }
}
function pine(c, x, y, h, color) {
  c.save()
  c.translate(x, y)
  c.scale(h / 36, h / 36)
  fill(
    c,
    "M-1.5 0 L-1.5 -4 H-9 Q-11 -4 -9.8 -6 L-5 -14 H-7 Q-8.5 -14 -7.5 -15.7 L-3.2 -23 H-5 Q-6 -23 -5.3 -24.4 L-1.2 -34.9 Q0 -37.5 1.2 -34.9 L5.3 -24.4 Q6 -23 5 -23 H3.2 L7.5 -15.7 Q8.5 -14 7 -14 H5 L9.8 -6 Q11 -4 9 -4 H1.5 V0Z",
    color
  )
  c.restore()
}
function coast(c, p, dark, t) {
  fill(c, farLeft + " H-10Z", p.mist)
  fill(c, farRight + " V117Z", p.far)
  bar(c, -2, 117, 348, 80, p.sea)
  fill(
    c,
    "M-2 135 Q48 126 107 139 C170 152 215 127 342 140 L347 193 V197 H-2Z",
    p.depth
  )
  water(c, p, dark, t)
  fill(c, nearRight + " V124Z", p.hills)
  lighthouse(c, p, dark, t)
  fill(c, nearLeft + " H-6Z", p.slope)
  for (const [x, y, h] of [
    [12, 99, 19],
    [24, 96, 24],
    [34, 97, 15],
    [77, 97, 10],
    [312, 105, 24],
    [321, 105, 14],
    [331, 106, 32],
    [349, 102, 19],
  ])
    pine(c, x, y, h, p.rock)
  fill(c, leftRock, p.rock)
  fill(c, rightRock, p.rock)
  fill(
    c,
    "M-2 112 C27 96 28 120 50 115 Q62 112 77 124 Q89 131 103 131 H-2Z",
    p.shadow
  )
  fill(
    c,
    "M274 139 C299 136 282 122 312 123 C326 123 332 104 352 105 V139Z",
    p.shadow
  )
}
const ripples = [
  [40, 137, 19],
  [84, 152, 6],
  [66, 144, 14],
  [133, 133, 10],
  [140, 174, 16],
  [214, 132, 11],
  [222, 154, 21],
  [253, 163, 9],
  [304, 145, 10],
  [36, 148, 5],
  [188, 178, 4],
  [101, 165, 5],
  [162, 124, 3],
  [252, 144, 6],
  [205, 164, 5],
]
function water(c, p, dark, t) {
  for (const [x, y, s] of ripples) {
    const offset = 3.48 * Math.sin(x + t * 1.1)
    const length = s * (0.88 + 0.12 * Math.sin(t * 2 + y))
    c.beginPath()
    c.moveTo(x + offset - length, y)
    c.lineTo(x + offset + length, y)
    c.lineWidth = s > 10 ? 1.69 : 1.41
    c.strokeStyle = x % 2 ? p.ripple : p.sea
    c.stroke()
  }
  for (let i = 0; i < 8; i++) {
    const w = 4.5 + 2.49 * i + 3.45 * Math.sin(t * 1.83 + i)
    const x =
      slot(dark ? 1 : -1) +
      Math.sin(i * 28) * i * 1.95 +
      3 * Math.sin(i + t * 2.19)
    const y = 122 + i * 7.28 + Math.sin(i * 0.39) * 1.6
    c.save()
    c.globalAlpha *= 0.83 - i * 0.059
    c.strokeStyle = p.glitter
    c.lineWidth = 1.5 + 0.17 * i
    c.beginPath()
    c.moveTo(x - w, y)
    c.lineTo(x + w, y)
    c.stroke()
    c.restore()
  }
}
function sailing(c, p, t) {
  const x = 176 + 8.23 * Math.sin(t * 0.63)
  const y = 151 + 0.85 * Math.sin(t * 2.26)
  oval(c, x, y + 7, 20.2, 2.21, p.ripple)
  c.save()
  c.translate(x, y)
  c.rotate(0.041 * Math.sin(t * 2.26 + 0.2))
  line(c, "M-.5 -4 L-.5 -41", p.mast, 1.18)
  fill(c, leftSail, p.sail)
  fill(c, rightSail, p.sail2)
  fill(c, boat, p.hull)
  fill(c, "M-20 1 Q0 2 19 0 Q16 4 11 5 H-13 Q-17 4 -20 1Z", p.hem)
  fill(c, "M0 -41 l-10 2.3 L0 -35Z", p.hull)
  c.restore()
  c.save()
  c.translate(x, y)
  line(c, "M-30 4 Q-22 6 -11 5.4 M8 5 H24 M-24 10 H-10", p.sail2, 1.32)
  c.restore()
}
function foreground(c, p, dark, t) {
  fill(c, beach, p.grass)
  fill(c, front, p.leaf2)
  fill(c, "M-3 167 C25 158 44 172 64 172 Q96 177 105 196 H-3Z", p.leaf2)
  fill(
    c,
    "M-2 175 Q12 161 24 177 Q38 165 51 183 Q68 172 82 191 L99 197 H-2Z",
    p.leaf
  )
  fill(
    c,
    "M195 197 Q220 189 241 191 Q280 182 291 175 Q304 165 311 168 Q336 150 351 158 V198Z",
    p.leaf
  )
  for (const [x, y, h] of [
    [326, 166, 43],
    [308, 172, 26],
    [341, 164, 30],
  ])
    pine(c, x, y, h, p.leaf)
  const flowers = [
    [19, 166, 2.35],
    [44, 171, 2.15],
    [58, 181, 1.7],
    [73, 177, 1.44],
    [84, 186, 2.16],
    [244, 185, 1.61],
    [275, 174, 1.94],
    [287, 183, 1.66],
    [312, 176, 2.23],
    [328, 169, 1.93],
    [263, 189, 1.11],
  ]
  for (const [x, y, s] of flowers) {
    const a = 0.8 * Math.sin(t * 1.35 + x)
    if (!dark) {
      c.beginPath()
      c.moveTo(x, y + s * 4.7)
      c.lineTo(x + a, y + 1)
      c.lineWidth = 1.1
      c.strokeStyle = "#9eae61"
      c.stroke()
    }
    oval(
      c,
      x + a,
      y + (dark ? 2.45 * Math.sin(t * 1.19 + x) : 0),
      s,
      s * 0.96,
      p.flower
    )
  }
}
function landscape(c, side, t) {
  const dark = side > 0,
    p = dark ? night : day
  sky(c, p, dark, t)
  coast(c, p, dark, t)
  sailing(c, p, t)
  foreground(c, p, dark, t)
}

function stroke(d, start, finish) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "path")
  svg.setAttribute("d", d)
  const length = svg.getTotalLength()
  const n = Math.ceil(length)
  const points = Array.from({ length: n + 1 }, (_, i) =>
    svg.getPointAtLength((i / n) * length)
  )
  function spot(t) {
    const f = span(t, start, finish - start) * n
    const i = Math.min(Math.floor(f), n - 1)
    const a = points[i],
      b = points[i + 1]
    return { x: mix(a.x, b.x, f - i), y: mix(a.y, b.y, f - i) }
  }
  return { shape: path(d), spot, length, start, finish }
}
const lines = [
  stroke(
    "M9 92 C27 96 47 86 69 91 C95 96 90 112 123 119 Q136 121 142 127",
    0.35,
    1.46
  ),
  stroke("M155 144 Q158 130 174 114 V144 Z", 1.64, 2.14),
  stroke("M177 119 Q188 127 193 143 H177Z", 2.24, 2.61),
  stroke(
    "M153 147 Q166 149 199 147 Q194 155 187 156 H163 Q156 155 153 147Z",
    2.75,
    3.21
  ),
  stroke("M213 124 C229 104 260 110 273 96 C300 67 321 93 335 78", 3.41, 4.25),
]
function pen(t) {
  let a = { x: 74, y: 84 },
    at = 0.065
  for (const segment of lines) {
    if (t < segment.start) {
      const b = segment.spot(segment.start)
      const u = span(t, at, segment.start - at)
      return {
        x: mix(a.x, b.x, u),
        y: mix(a.y, b.y, u) - u * (1 - u) * 40,
        off: 4 * u * (1 - u),
      }
    }
    if (t <= segment.finish) return segment.spot(t)
    a = segment.spot(segment.finish)
    at = segment.finish
  }
  const u = span(t, at, 0.48)
  return {
    x: mix(a.x, 172, u),
    y: mix(a.y, skyY, u) - u * (1 - u) * 90,
    off: 4 * u * (1 - u),
  }
}
function sketch(c, t, dark) {
  const ink = dark ? "#b9acf0" : "#7666b4"
  const tint = dark ? "#37334c" : "#f1eefa"
  const light = dark ? "#615986" : "#cac2e4"
  const pass = (at, duration, fn) => {
    if (t <= at) return
    c.save()
    c.globalAlpha *= span(t, at, duration)
    fn()
    c.restore()
  }
  pass(0.65, 0.92, () => {
    fill(c, farLeft + " H-10Z", tint)
    fill(c, nearLeft + " H-6Z", tint)
    line(c, farLeft, light, 1.18)
    line(c, leftRock, light, 1.25)
    line(c, "M-2 91 L14 92", ink, 2.06)
    line(c, "M47 90 L50 65 H58 L61 90 M47 65 H61 M54 52V49", ink, 1.6)
    line(c, roof, ink, 1.55)
    line(c, cabin, ink, 1.55)
    line(c, "M50 76 H58 M54 86 V89", light, 2.36)
  })
  pass(1.63, 0.93, () => {
    line(c, "M117 117 H166 M181 117 H233", light, 1.3)
    line(c, beach, light, 1.3)
    line(
      c,
      "M35 139h24m12 6h12m24 -7h24m-42 19h8m25 11h20m-80 -14h-7",
      light,
      1.6
    )
  })
  pass(2.545, 0.69, () => {
    line(
      c,
      "M175.5 111V147 M175 111L167 113L174 115 M146 155H155 M189 156H201 M164 162H178",
      ink,
      1.38
    )
  })
  pass(3.35, 0.8, () => {
    fill(c, farRight + " V117Z", tint)
    fill(c, nearRight + " V124Z", tint)
    line(c, farRight, light, 1.18)
    line(c, rightRock, light, 1.25)
    line(c, front, light, 1.45)
    line(c, "M334.6 78 Q342 75 348 70", ink, 2.06)
    line(
      c,
      "M228 132h9m11 15h13m-43 5h20m40 0h19m-52 10h10m-43 8h-12",
      light,
      1.6
    )
  })
  c.save()
  c.strokeStyle = ink
  c.lineWidth = 2.06
  for (const segment of lines) {
    if (t < segment.start) break
    const u = span(t, segment.start, segment.finish - segment.start)
    c.setLineDash(u === 1 ? [] : [segment.length * u, segment.length + 2])
    c.stroke(segment.shape)
  }
  c.restore()
}

const choiceTime = 4.7
const painted = 2.52
const endRadius = 286
function symbol(c, side, scale, ring, dark) {
  const night = side > 0
  const color = night ? (dark ? "#c5b6ff" : "#735bbf") : "#ff9943"
  c.save()
  c.translate(slot(side), skyY)
  c.scale(scale, scale)
  if (ring > 0) {
    c.save()
    c.globalAlpha *= ring
    oval(
      c,
      0,
      0,
      27,
      27,
      night ? (dark ? "#403856" : "#f3efff") : dark ? "#45372f" : "#fff4df"
    )
    c.lineWidth = 1.2
    c.strokeStyle = night
      ? dark
        ? "#66598d"
        : "#dbd0ff"
      : dark
        ? "#826045"
        : "#ffdfaa"
    c.stroke()
    c.restore()
  }
  if (night) moon(c, 0, 0, 14.4, color)
  else sun(c, 0, 0, 10.2, color)
  c.restore()
}
function question(c, t, side, age, hover, dark) {
  for (const which of [-1, 1]) {
    const enter = which < 0 ? 4.37 : 4.7
    if (t <= enter || (side && which !== side && t - age <= enter)) continue
    const k = span(t, enter, 0.225) + 0.075 * pulse(t, enter + 0.24, 0.062)
    const focus = Math.max(0, hover * which)
    const chosen = side === which
    const animation = !side
      ? 1
      : chosen
        ? 1 - 0.114 * pulse(age, 0.095, 0.071) + 0.15 * span(age, 0.107, 0.33)
        : 1 - span(age, 0.039, 0.266)
    if (animation > 0)
      symbol(
        c,
        which,
        k * animation * (1 + 0.095 * focus),
        1 - span(age, 0.18, 0.39),
        dark
      )
  }
}
function spark(c, t, side, age, dark) {
  const at = pen(t)
  const size = 0.52 + 0.17 * (at.off || 0) + 0.19 * span(t, 4.32, 0.42)
  let light = star(at.x, at.y, size, 0.24 * Math.sin(t * 5.7))
  if (!side) {
    light.size *= 1 - span(t, 4.79, 0.215)
    light.burst = 0.68 * pulse(t, 5.01, 0.094)
  } else {
    const k = span(age, 0.095, 0.617)
    light.x = mix(at.x, slot(side), k)
    light.y = mix(at.y, skyY, k) - 4 * k * (1 - k) * 22
    light.angle = side * k * 1.57
    light.size *=
      1 - span(t, 4.79, 0.215) + span(t, 4.79, 0.215) * span(age, 0, 0.135)
    light.size *= 1 - span(age, 0.6, 0.139)
    light.burst = 0.84 * pulse(age, 0.737, 0.121)
  }
  shine(c, light, dark)
}
function draw(c, t, side, age, hover, dark) {
  c.save()
  c.lineJoin = "round"
  c.lineCap = "round"
  const done = side && age >= painted
  c.clip(paper)
  if (!done) {
    bar(c, -2, -2, width + 4, height + 4, dark ? "#242424" : "#fff")
    sketch(c, t, dark)
    if (age < 1.17) question(c, t, side, age, hover, dark)
  }
  if (side && age > 0.72) {
    c.save()
    if (!done) {
      c.beginPath()
      c.arc(
        slot(side),
        skyY,
        span(age, 0.72, painted - 0.72) * endRadius,
        0,
        Math.PI * 2
      )
      c.clip()
    }
    landscape(c, side, Math.max(0, age - 1.5))
    c.restore()
  }
  if (!side || age < 1.12) spark(c, t, side, age, dark)
  c.restore()
  c.save()
  c.lineWidth = 0.98
  c.strokeStyle = dark ? "#4c484f" : "#e0dbd9"
  c.globalAlpha *= 1 - span(age, 0.76, 1.5)
  c.stroke(paper)
  c.restore()
}

export { draw, pen, slot, skyY, height, choiceTime, painted }
