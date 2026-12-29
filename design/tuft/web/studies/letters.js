import { clamp, ease } from "../../src/timing.js"

// Each letter has an advance, a main stroke and optional strokes made after a pen lift.
const pen = {
  a: [
    26,
    "M0 -7 C7 -14 10 -24 17 -24 C23 -24 22 -17 19 -12 C15 -5 10 1 6 0 C-1 -2 6 -23 17 -23 C21 -23 21 -20 20 -17 L22 -24 C20 -14 16 -1 21 -1 Q23 -1 26 -7",
  ],
  b: [
    25,
    "M0 -7 C8 -16 18 -35 14 -44 C10 -51 5 -34 4 -19 C3 -9 2 -2 3 0 C5 -11 11 -24 17 -23 C27 -22 18 2 9 0 C2 -2 12 -5 16 -4 Q21 -3 25 -7",
  ],
  c: [
    22,
    "M0 -7 C4 -13 9 -23 15 -24 C20 -25 20 -20 17 -17 C16 -23 13 -25 8 -20 C-4 -5 6 10 22 -7",
  ],
  d: [
    27,
    "M0 -7 C7 -14 10 -24 17 -24 C23 -24 22 -17 19 -12 C15 -5 10 1 6 0 C-2 -2 6 -23 17 -23 C21 -23 21 -20 20 -17 C21 -29 25 -47 23 -47 C21 -48 14 -1 21 -1 Q24 -1 27 -7",
  ],
  e: [22, "M0 -7 C8 -10 19 -15 17 -21 C15 -28 3 -20 4 -9 C4 2 12 3 22 -7"],
  f: [
    21,
    "M0 -7 C7 -14 21 -42 15 -46 C8 -51 6 -24 7 -5 C8 16 1 23 0 15 C-1 6 4 -1 12 -4 Q18 -5 21 -7",
    "M1 -20 Q11 -22 20 -22",
  ],
  g: [
    27,
    "M0 -7 C7 -14 10 -24 17 -24 C23 -24 22 -17 19 -12 C15 -5 10 1 6 0 C-1 -2 5 -22 16 -23 C22 -24 21 -19 20 -17 L22 -24 C20 -12 23 14 14 17 C6 20 7 11 15 4 Q22 -2 27 -7",
  ],
  h: [
    29,
    "M0 -7 C12 -24 19 -45 13 -46 C6 -47 4 -24 4 0 C8 -13 14 -24 20 -23 C27 -22 13 -1 22 -1 Q25 -1 29 -7",
  ],
  i: [13, "M0 -7 Q3 -11 6 -23 C4 -14 1 0 7 0 Q10 0 13 -7", "M7 -33 L7.5 -34.4"],
  j: [
    15,
    "M0 -7 C5 -15 10 -23 10 -23 C9 -10 12 16 4 17 C-4 18 -4 9 3 3 Q11 -3 15 -7",
    "M10 -33 L10.4 -34.4",
  ],
  k: [
    25,
    "M0 -7 C15 -29 18 -46 13 -46 C5 -46 4 -21 4 0 Q9 -21 20 -24",
    "M6 -11 C15 -17 11 12 25 -7",
  ],
  l: [16, "M0 -7 C7 -17 18 -45 12 -46 C4 -48 0 -7 6 -1 Q10 4 16 -7"],
  m: [
    43,
    "M0 -7 C5 -15 7 -24 6 -23 L4 0 C6 -9 14 -25 19 -23 C23 -21 18 -10 18 -1 C21 -13 28 -25 33 -23 C39 -21 27 1 36 -1 Q39 -2 43 -7",
  ],
  n: [
    29,
    "M0 -7 Q6 -17 6 -23 L4 -1 C8 -13 14 -25 20 -23 C26 -21 14 -1 23 -1 Q26 -2 29 -7",
  ],
  o: [
    25,
    "M0 -7 C5 -13 8 -25 16 -24 C23 -23 19 0 9 0 C-1 0 2 -22 14 -24 C21 -25 16 -9 25 -7",
  ],
  p: [
    26,
    "M0 -7 C4 -13 7 -19 7 -23 L4 17 C4 -1 10 -26 18 -23 C26 -20 16 4 9 0 C6 -2 11 -4 16 -4 Q22 -4 26 -7",
  ],
  q: [
    27,
    "M0 -7 C7 -14 10 -24 17 -24 C23 -24 22 -17 19 -12 C15 -5 10 1 6 0 C-1 -2 6 -23 17 -23 C21 -23 21 -20 20 -17 L22 -24 C20 -12 19 10 21 17 Q22 1 27 -7",
  ],
  r: [
    23,
    "M0 -7 Q10 -24 6 -26 C1 -27 4 -17 15 -21 C20 -23 6 -1 16 -1 Q20 -1 23 -7",
  ],
  s: [
    22,
    "M0 -7 Q9 -16 13 -24 C6 -17 19 -9 12 -2 C8 2 0 -1 2 -5 C4 -9 14 3 22 -7",
  ],
  t: [
    18,
    "M0 -7 C7 -18 13 -42 11 -41 C9 -40 2 -1 10 0 Q14 0 18 -7",
    "M-1 -24 Q9 -26 20 -26",
  ],
  u: [
    28,
    "M0 -7 Q6 -16 7 -23 C3 -8 2 1 8 0 C16 -1 20 -19 21 -23 C20 -12 17 0 22 -1 Q25 -1 28 -7",
  ],
  v: [
    24,
    "M0 -7 Q5 -16 5 -23 C6 6 12 6 18 -13 C22 -26 15 -26 17 -19 Q19 -9 24 -7",
  ],
  w: [
    35,
    "M0 -7 Q5 -16 5 -23 C4 6 13 7 16 -19 C15 9 26 3 29 -13 C32 -26 25 -26 27 -19 Q30 -9 35 -7",
  ],
  x: [25, "M0 -7 Q6 -28 10 -21 C14 -14 13 10 25 -7", "M20 -23 Q12 -13 3 -1"],
  y: [
    27,
    "M0 -7 Q5 -16 6 -23 C3 -6 3 2 10 0 C17 -2 21 -21 21 -23 C19 -2 21 15 13 17 C4 19 6 10 14 4 Q23 -4 27 -7",
  ],
  z: [
    24,
    "M0 -7 L5 -21 Q12 -24 19 -23 L6 -5 C16 -10 21 4 15 14 C9 21 1 15 10 7 Q17 1 24 -7",
  ],
  A: [
    38,
    "M-1 -1 C7 -14 19 -44 23 -44 C29 -41 22 9 38 -7",
    "M2 -15 Q16 -19 33 -19",
  ],
  B: [
    36,
    "M7 -41 Q5 -24 5 0",
    "M-1 -34 C14 -53 48 -40 20 -25 Q13 -22 9 -22 C42 -29 33 4 6 0",
  ],
  C: [37, "M29 -31 C45 -49 13 -51 5 -24 C-3 3 17 8 34 -9"],
  D: [40, "M9 -41 L6 0", "M0 -36 C20 -54 43 -37 32 -15 C26 -4 13 3 3 -2"],
  E: [
    33,
    "M29 -34 C34 -51 4 -43 8 -30 Q9 -22 23 -24 C11 -25 -4 -14 4 -4 Q14 5 31 -7",
  ],
  F: [
    33,
    "M0 -33 C4 -44 18 -41 32 -43",
    "M16 -41 Q12 -22 11 -2",
    "M5 -20 L27 -23",
  ],
  G: [
    39,
    "M30 -31 C41 -48 16 -50 6 -26 C-6 2 19 7 27 -9 C32 -22 24 -21 17 -17 L34 -19",
  ],
  H: [
    38,
    "M10 -43 Q6 -21 5 -1",
    "M32 -43 Q23 2 32 -1 Q36 -3 38 -7",
    "M-1 -19 Q14 -24 33 -24",
  ],
  I: [23, "M1 -41 L22 -43", "M12 -41 L10 -1", "M1 0 L21 -2"],
  J: [31, "M5 -40 L30 -43", "M22 -41 C20 -15 24 1 10 0 Q-1 -1 1 -11"],
  K: [39, "M9 -43 L5 -1", "M34 -44 C20 -27 4 -19 6 -17 C18 -24 23 7 39 -7"],
  L: [
    33,
    "M-1 -23 C15 -33 25 -44 17 -46 C6 -47 12 -9 3 -2 C-6 5 4 -7 14 -4 C22 -1 27 0 33 -7",
  ],
  M: [
    48,
    "M0 -2 Q7 -44 11 -44 C15 -44 17 -10 18 -8 C22 -14 31 -44 36 -44 C40 -44 31 12 48 -7",
  ],
  N: [42, "M2 -1 C5 -22 8 -44 10 -44 Q13 -44 28 -3 C31 2 30 -39 39 -44"],
  O: [40, "M24 -42 C12 -44 1 -26 4 -11 C7 9 31 0 34 -24 C37 -44 19 -50 12 -36"],
  P: [
    36,
    "M10 -41 C8 -30 6 -11 5 -1",
    "M0 -35 C12 -52 39 -45 30 -28 C25 -19 16 -18 7 -18",
  ],
  Q: [
    41,
    "M24 -42 C12 -44 1 -26 4 -11 C7 9 31 0 34 -24 C37 -44 19 -50 12 -36",
    "M19 -11 Q26 1 39 5",
  ],
  R: [
    39,
    "M10 -41 L5 -1",
    "M0 -35 C14 -54 44 -42 25 -25 Q19 -20 8 -19 C20 -24 25 8 39 -7",
  ],
  S: [34, "M28 -34 C36 -47 11 -47 6 -34 C1 -22 32 -20 26 -8 C22 2 7 4 1 -6"],
  T: [34, "M-2 -35 C4 -45 19 -40 33 -43", "M17 -41 Q14 -26 14 -1"],
  U: [
    41,
    "M8 -42 C-4 -1 14 21 30 -25 C34 -37 34 -42 34 -42 C33 -31 26 10 41 -7",
  ],
  V: [37, "M2 -42 C8 -36 6 -6 11 -1 Q25 -18 34 -44"],
  W: [51, "M4 -42 C6 8 10 11 24 -33 C22 11 31 14 47 -43"],
  X: [37, "M4 -42 Q16 -19 31 0", "M31 -41 L2 -2"],
  Y: [34, "M2 -41 Q8 -30 14 -20", "M31 -43 Q11 -21 10 -2"],
  Z: [35, "M2 -38 Q17 -44 30 -42 L1 -1 Q17 -5 32 -3", "M10 -20 L25 -21"],
  0: [32, "M22 -43 C7 -46 -4 -5 9 -1 C26 4 35 -42 19 -42"],
  1: [19, "M0 -31 L12 -42 L9 -1"],
  2: [29, "M1 -31 C10 -56 41 -41 13 -14 L1 -1 Q13 -5 27 -3"],
  3: [29, "M2 -35 C17 -52 36 -38 11 -23 C35 -25 23 10 0 -3"],
  4: [29, "M16 -42 L-1 -13 L27 -14", "M20 -34 L18 -1"],
  5: [29, "M27 -42 L6 -40 L4 -22 C28 -30 31 4 3 -2"],
  6: [29, "M24 -42 C7 -36 1 -18 4 -6 C8 7 28 -1 23 -16 C21 -23 12 -23 5 -15"],
  7: [29, "M1 -39 Q13 -43 26 -42 Q12 -18 8 -1"],
  8: [
    29,
    "M13 -24 C-2 -33 9 -47 20 -42 C34 -34 16 -26 6 -16 C-8 1 22 7 24 -7 Q25 -16 13 -24",
  ],
  9: [29, "M23 -33 C22 -49 1 -43 3 -28 C5 -17 24 -23 24 -35 Q24 -13 7 -1"],
  æ: [
    38,
    "M0 -7 C7 -14 10 -24 17 -24 C23 -24 22 -17 19 -12 C15 -5 10 1 6 0 C-1 -2 6 -23 17 -23 C21 -23 21 -20 20 -17 L22 -24 Q20 -16 20 -8 C32 -14 36 -20 32 -23 C25 -27 17 -14 20 -6 C23 4 31 0 38 -7",
  ],
  Æ: [
    49,
    "M-1 -1 Q21 -30 28 -42 C24 -23 20 -2 23 -1 Q33 1 47 -4",
    "M8 -16 Q23 -21 42 -21",
    "M25 -41 L47 -43",
  ],
  œ: [
    38,
    "M0 -7 C5 -13 8 -25 16 -24 C23 -23 19 0 9 0 C-1 0 2 -22 14 -24 C21 -25 16 -9 20 -8 C32 -14 36 -20 32 -23 C25 -27 17 -14 20 -6 C23 4 31 0 38 -7",
  ],
  Œ: [
    58,
    "M34 -40 C21 -51 2 -31 4 -11 C7 9 32 0 34 -24 C37 -44 19 -50 12 -36",
    "M56 -43 L33 -41 L29 0 L54 -3",
    "M32 -21 L49 -23",
  ],
  ß: [
    27,
    "M0 -7 C5 -16 7 -39 3 -8 L1 13 C4 -13 3 -44 17 -43 C25 -42 17 -29 12 -23 C9 -19 20 -19 20 -10 C20 -1 9 3 8 -3 Q20 0 27 -7",
  ],
  ð: [
    26,
    "M3 -38 C17 -32 23 -15 15 -4 C6 8 -1 -7 7 -18 C13 -26 19 -24 19 -16 Q18 -9 26 -7",
    "M1 -28 L16 -40",
  ],
  " ": [16],
  "-": [21, "M2 -14 L17 -15"],
  _: [26, "M1 5 L23 5"],
  "'": [10, "M6 -39 L3 -29"],
  ",": [12, "M6 -3 L1 5"],
  ".": [10, "M5 -2 L5 -3"],
  "!": [12, "M7 -43 L5 -13", "M5 -3 L5 -2"],
  "?": [26, "M2 -32 C10 -53 37 -41 16 -23 Q10 -18 11 -12", "M10 -3 L10 -2"],
  "&": [
    36,
    "M34 -20 C28 -1 -2 9 3 -9 C7 -21 30 -31 22 -40 C15 -50 5 -30 16 -17 Q23 -8 34 -1",
  ],
}
const variants = {
  Ł: [...pen.L, "M0 -15 L20 -24"],
  ł: [...pen.l, "M0 -15 L16 -22"],
  Ø: [...pen.O, "M2 -1 L35 -44"],
  ø: [...pen.o, "M2 0 L22 -25"],
  Đ: [...pen.D, "M0 -19 L17 -21"],
  Ð: [...pen.D, "M0 -19 L17 -21"],
  đ: [...pen.d, "M16 -34 L31 -35"],
  ı: [pen.i[0], pen.i[1]],
}
const accents = {
  "\u0304": "M-6 -32 L6 -32",
  "\u0306": "M-5 -35 Q0 -26 5 -35",
  "\u0307": "M0 -33 L.5 -34.3",
  "\u030b": "M-5 -30 L0 -36 M2 -30 L7 -36",
  "\u031b": "M5 -23 Q14 -24 11 -30",
  "\u0323": "M0 6 L.3 7",
  "\u0328": "M6 -1 Q-4 9 6 11",
  "\u0300": "M-4 -35 L3 -30",
  "\u0301": "M-3 -30 L4 -36",
  "\u0302": "M-6 -30 L0 -36 L6 -31",
  "\u0303": "M-7 -32 Q-4 -36 0 -33 T7 -34",
  "\u0308": "M-5 -32 L-4.9 -32.9 M4 -32.7 L4.1 -33.6",
  "\u030a": "M0 -31 C-5 -31 -5 -38 0 -38 C5 -38 5 -31 0 -31",
  "\u0327": "M-1 1 Q-5 5 -1 5 C5 5 -1 12 -5 11",
  "\u030c": "M-6 -36 L0 -30 L6 -36",
}
const mix = (a, b, k) => a + (b - a) * k
const cache = new Map()
function trace(d) {
  if (cache.has(d)) return cache.get(d)
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", d)
  const length = path.getTotalLength()
  const steps = Math.max(2, Math.ceil(length / 1.26))
  const dots = []
  for (let i = 0; i <= steps; i++) {
    const pt = path.getPointAtLength((length * i) / steps)
    dots.push({ x: pt.x, y: pt.y })
  }
  const result = { dots, length }
  cache.set(d, result)
  return result
}
function strokes(text) {
  const paths = [],
    marks = []
  let cursor = 0,
    i = 0
  const run =
    text
      .normalize("NFD")
      .replace(/[’‘]/g, "'")
      .replace(/[–‑—]/g, "-")
      .match(/.\p{M}*/gu) || []
  for (const part of run) {
    const [ch, ...extras] = Array.from(part)
    const glyph = pen[ch] || variants[ch]
    if (!glyph || extras.some((e) => !accents[e])) return null
    const [width, d, ...lifts] = glyph
    const cap = /[A-Z0-9ÆØŒŁĐÐ]/.test(ch)
    const by = 0.62 * Math.sin(i * 2.347)
    function add(target, curve, ox = 0, oy = 0) {
      for (const str of curve.split(/(?=M)/)) {
        const { dots, length } = trace(str)
        const line = dots.map((p) => ({
          x: cursor + ox + p.x - (p.y + oy) * 0.155,
          y: by + oy + p.y,
        }))
        target.push({ line, length })
      }
    }
    if (d) add(paths, d)
    if (!extras.length || !["i", "j"].includes(ch)) {
      for (const stroke of lifts)
        add("tij!?".includes(ch) ? marks : paths, stroke)
    }
    let dy = cap ? -22 : 0
    for (const accent of extras) {
      const below = /[\u0323\u0327\u0328]/.test(accent)
      add(marks, accents[accent], width / 2, below ? 0 : dy)
      if (!below) dy -= 9
    }
    cursor += width
    i++
  }
  if (!paths.length) return null
  if (marks.length) marks[0].finish = true
  return paths.concat(marks)
}
function rightToLeft(text) {
  const letter = text.match(/\p{L}/u)?.[0]
  return !!letter && /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(letter)
}
function estimate(text) {
  const temp = document.createElement("canvas").getContext("2d")
  const rtl = rightToLeft(text)
  temp.direction = rtl ? "rtl" : "ltr"
  temp.font = "46px system-ui, sans-serif"
  const metrics = temp.measureText(text)
  const height =
    metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
  const scale = Math.min(
    1.05,
    248 / Math.max(1, metrics.width),
    60 / Math.max(1, height)
  )
  const width = metrics.width * scale
  const center = rtl ? 11 : -11
  const from = center - (rtl ? -1 : 1) * (width / 2 + 2)
  const to = center * 2 - from
  const baseline =
    (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) *
    0.5 *
    scale
  return {
    text,
    scale,
    rtl,
    width,
    center,
    from,
    to,
    baseline,
    duration: clamp(1.84 + width / 67, 2.24, 6.42),
    start: { x: from, y: 0 },
    end: { x: to, y: 0 },
    seal: { x: to + (rtl ? -18 : 18), y: -9 },
  }
}
function plan(text) {
  const paths = strokes(text)
  if (!paths) return estimate(text)
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  let total = 0
  for (const { line, length } of paths) {
    total += length
    for (const pt of line) {
      left = Math.min(left, pt.x)
      right = Math.max(right, pt.x)
      top = Math.min(top, pt.y)
      bottom = Math.max(bottom, pt.y)
    }
  }
  const scale = Math.min(1.09, 245 / (right - left), 61 / (bottom - top))
  const width = (right - left) * scale
  const center = (right + left) / 2
  const mid = (top + bottom) / 2
  let time = 0,
    previous = null,
    check = null
  for (const item of paths) {
    for (const pt of item.line) {
      pt.x = (pt.x - center) * scale - 11
      pt.y = (pt.y - mid) * scale
    }
    const first = item.line[0]
    const distance = previous
      ? Math.hypot(previous.x - first.x, previous.y - first.y)
      : 0
    const lift = distance < 1.6 ? 0 : Math.min(0.25, 0.105 + distance / 407)
    item.lift = lift
    item.join = distance < 1.6 && !!previous
    if (item.finish) {
      check = time
      time += 0.43
    }
    time += lift
    item.at = time
    time += Math.max(0.079, ((1.9 + total / 215) * item.length) / total)
    item.until = time
    previous = item.line.at(-1)
  }
  const factor = Math.min(1, 8 / time)
  for (const item of paths) {
    item.at *= factor
    item.until *= factor
    item.lift *= factor
  }
  const weight = clamp(3.35 * scale, 2.18, 3.8)
  return {
    text,
    paths,
    weight,
    scale,
    width,
    check: check === null ? null : check * factor,
    duration: time * factor,
    start: paths[0].line[0],
    end: previous,
    seal: { x: width / 2 + 13, y: -10 },
  }
}
function sample(plan, seconds) {
  const t = clamp(seconds, 0, plan.duration)
  if (!plan.paths) {
    const k = ease(t / plan.duration)
    return {
      x: mix(plan.from, plan.to, k),
      y: Math.sin(k * 21) * 6,
      stop: 0,
      ratio: k,
    }
  }
  let previous = plan.start
  for (const [i, item] of plan.paths.entries()) {
    if (t < item.at) {
      const k = ease(1 - (item.at - t) / item.lift)
      const first = item.line[0]
      return {
        x: mix(previous.x, first.x, k),
        y: mix(previous.y, first.y, k) - 11 * 4 * k * (1 - k),
        stop: i,
        ratio: 0,
        off: 4 * k * (1 - k),
      }
    }
    if (t < item.until) {
      const k = (t - item.at) / (item.until - item.at)
      const ratio = mix(k, ease(k), item.join ? 0.26 : 0.67)
      const pos = (item.line.length - 1) * ratio
      const n = Math.floor(pos)
      const a = item.line[n],
        b = item.line[n + 1] || a
      return {
        x: mix(a.x, b.x, pos - n),
        y: mix(a.y, b.y, pos - n),
        stop: i,
        ratio,
      }
    }
    previous = item.line.at(-1)
  }
  return { ...previous, stop: plan.paths.length, ratio: 1 }
}
function write(c, plan, tip, color) {
  c.save()
  c.strokeStyle = c.fillStyle = color
  c.lineCap = c.lineJoin = "round"
  if (!plan.paths) {
    c.font = 46 * plan.scale + "px system-ui, sans-serif"
    c.textBaseline = "alphabetic"
    c.textAlign = "center"
    c.direction = plan.rtl ? "rtl" : "ltr"
    c.beginPath()
    c.rect(
      plan.rtl ? tip.x : -170,
      -46,
      plan.rtl ? 170 - tip.x : 170 + tip.x,
      92
    )
    if (tip.ratio < 1) c.clip()
    c.fillText(plan.text, plan.center, plan.baseline)
  } else {
    for (let i = 0; i < plan.paths.length && i <= tip.stop; i++) {
      const { line, length } = plan.paths[i]
      if (i === tip.stop && !tip.ratio) break
      const n =
        i === tip.stop
          ? Math.floor(tip.ratio * (line.length - 1))
          : line.length - 1
      c.beginPath()
      c.moveTo(line[0].x, line[0].y)
      for (let j = 1; j <= n; j++) c.lineTo(line[j].x, line[j].y)
      if (i === tip.stop) c.lineTo(tip.x, tip.y)
      c.lineWidth = plan.weight * (length < 3 ? 1.32 : 1)
      c.stroke()
    }
  }
  c.restore()
}

export { plan, sample, write, rightToLeft }
