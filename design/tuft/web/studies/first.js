const root = document.getElementById("pet-ear-study")
const stage = root.querySelector(".cast")
const large = root.querySelector(".sun").getContext("2d")
const small = root.querySelector(".dot").getContext("2d")
const letters = root.querySelector(".type")
const buttons = Array.from(root.querySelectorAll("button"))
const status = root.querySelector(".reader")
const motion = matchMedia("(prefers-reduced-motion: reduce)")
const theme = matchMedia("(prefers-color-scheme: dark)")
const pi = Math.PI
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const bell = (x, at, w) => Math.exp(-(((x - at) / w) ** 2))
const settle = (x, speed = 1) => {
  x = clamp(x * speed, 0, 1.3)
  return 1 - Math.exp(-7 * x) * (Math.cos(8 * x) + 0.875 * Math.sin(8 * x))
}
const poses = {
  quiet: {
    left: -70,
    right: -70,
    h: 0.79,
    lean: 0,
    turn: 0,
    x: 0,
    y: 8,
    open: 0,
    smile: 0.18,
    jaw: 0,
    joy: 0,
    pinch: 0,
  },
  clue: {
    left: -20,
    right: 66,
    h: 1,
    lean: 5,
    turn: -5,
    x: 11,
    y: -5,
    open: 1,
    smile: 0.63,
    jaw: 0,
    joy: 0,
    pinch: 0,
  },
  snag: {
    left: 29,
    right: -53,
    h: 0.94,
    lean: -5,
    turn: 9,
    x: -10,
    y: 5,
    open: 0.83,
    smile: -0.06,
    jaw: 0,
    joy: 0,
    pinch: 1,
  },
  done: {
    left: 42,
    right: 42,
    h: 1.02,
    lean: 0,
    turn: 0,
    x: 0,
    y: -1,
    open: 0,
    smile: 1,
    jaw: 1,
    joy: 1,
    pinch: 0,
  },
}
const descriptions = {
  quiet:
    "Both ears tuck in, the eyes close and the body settles into a breathing pebble.",
  clue: "The eyes look up. One ear opens and the body leans toward the clue.",
  snag: "The creature tips the other way, narrows one eye and purses its mouth.",
  done: "Both ears spring up, one just after the other, with a hop and a crescent smile.",
}
const fields = Object.keys(poses.quiet)
let mode = "clue",
  since = performance.now(),
  previous = { ...poses.quiet },
  current = { ...poses.clue }
let lastFrame = 0,
  visible = true,
  frameId = 0,
  replay = false
let targetX = 0,
  targetY = 0,
  lookX = 0,
  lookY = 0,
  following = 0,
  aim = 0
const pigment = (a, b, t) => a.map((v, i) => lerp(v, b[i], clamp(t)))
function rgb(c, a = 1) {
  return "rgba(" + c.join(",") + "," + a + ")"
}
let colors, body, paw, ears
function palette() {
  const fg = getComputedStyle(root).color.match(/[0-9.]+/g) || []
  const dark = fg.length >= 3 ? Number(fg[1]) > 135 : theme.matches
  colors = dark
    ? {
        rim: [255, 231, 173],
        light: [255, 214, 124],
        skin: [255, 167, 61],
        depth: [214, 90, 35],
        inside: [240, 99, 53],
        tip: [255, 157, 86],
        ink: [52, 28, 30],
        blush: [252, 84, 38],
        glint: [255, 247, 221],
        shade: [18, 9, 25],
        line: [255, 219, 153],
        sole: [197, 79, 31],
      }
    : {
        rim: [255, 239, 188],
        light: [255, 216, 124],
        skin: [255, 169, 61],
        depth: [214, 88, 31],
        inside: [232, 86, 40],
        tip: [255, 162, 94],
        ink: [53, 29, 25],
        blush: [252, 78, 40],
        glint: [255, 250, 231],
        shade: [119, 55, 31],
        line: [91, 44, 28],
        sole: [189, 83, 27],
      }
  body = piece("body", 184, 142, 0, 0)
  paw = piece("foot", 44, 25, 0, 0)
  ears = new Map()
}
function piece(kind, w, h, ang, side) {
  const tile = document.createElement("canvas")
  const rate = kind === "ear" ? 2 : 3
  const W = (tile.width = Math.ceil(w * rate)),
    H = (tile.height = Math.ceil(h * rate))
  const ctx = tile.getContext("2d")
  const img = ctx.createImageData(W, H)
  const data = img.data
  const a = (ang * pi) / 180,
    ca = Math.cos(a),
    sa = Math.sin(a)
  const folded = smooth((16 - ang) / 69)
  const C = colors
  let seed = 1217
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const X = (i + 0.5) / rate,
        Y = (j + 0.5) / rate
      let u,
        v,
        dx,
        dy,
        z,
        coverage,
        inner = 0,
        roll = 0
      if (kind === "ear") {
        const t = (X - 3) / 80
        if (t <= 0 || t >= 1) continue
        const bend = 19 + 3 * folded
        const curve = 50 - bend * Math.sin(pi * t)
        const wid = 12 + 21 * t
        u = 2 * t - 1
        v = (Y - curve) / wid
        const d = 1 - u * u - v * v
        if (d <= 0) continue
        coverage = clamp(d * 22)
        z = Math.sqrt(d)
        const ax = u * 0.57 + (v * (bend * pi * Math.cos(pi * t) - 21 * v)) / 80
        const ay = v
        dx = side * (ax * ca + ay * sa)
        dy = ay * ca - ax * sa
        inner =
          smooth(
            (0.65 - (u - 0.22) ** 2 * 1.44 - (v - 0.265) ** 2 * 1.9) / 0.22
          ) * smooth((ang + 12) / 45)
        roll = v
      } else {
        const foot = kind === "foot"
        v = (Y - h / 2) / (h / 2 - 1)
        const taper = foot ? 0.08 : 0.16
        const rw = (w / 2 - (foot ? 1.5 : 6)) * (1 + taper * v)
        u = (X - w / 2) / rw
        const nx = foot ? 2.14 : 2.22
        const ny = v < 0 ? 2.06 : foot ? 2.45 : 3.06
        const d = 1 - Math.abs(u) ** nx - Math.abs(v) ** ny
        if (d <= 0) continue
        coverage = clamp(d * rate * h * 0.23)
        z = Math.sqrt(d)
        dx =
          (0.5 * nx * Math.sign(u) * Math.abs(u) ** (nx - 1)) / (1 + taper * v)
        dy = 0.5 * ny * Math.sign(v) * Math.abs(v) ** (ny - 1) - dx * taper * u
      }
      const norm = Math.hypot(dx, dy, z)
      const nx = dx / norm,
        ny = dy / norm,
        nz = z / norm
      const illum = clamp(0.43 + 0.61 * (-0.54 * nx - 0.75 * ny + 0.38 * nz))
      const wrap = Math.pow(1 - nz, 2)
      const base = pigment(C.depth, C.skin, smooth(illum * 1.5 + 0.09))
      let color = pigment(base, C.light, Math.pow(illum, 1.65))
      color = pigment(
        color,
        C.rim,
        0.58 * Math.pow(illum, 6) + 0.32 * wrap * clamp(0.65 - ny)
      )
      if (kind === "ear") {
        color = pigment(color, C.depth, 0.32 * smooth((-u + 0.31) / 1.18))
        color = pigment(
          color,
          pigment(C.inside, C.tip, 0.28 + roll * 0.65 + u * 0.36),
          inner * 0.92
        )
      }
      if (kind === "foot") color = pigment(color, C.depth, 0.13)
      const index = (j * W + i) * 4
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const grain = 12 * (seed / 4294967296 - 0.5)
      for (let d = 0; d < 3; d++) data[index + d] = color[d] + grain
      data[index + 3] = 255 * coverage
    }
  ctx.putImageData(img, 0, 0)
  return tile
}
function spot(ctx, x, y, w, h, color, alpha, soft = false) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(w, h)
  if (soft) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, rgb(color, alpha))
    g.addColorStop(0.52, rgb(color, alpha * 0.46))
    g.addColorStop(1, rgb(color, 0))
    ctx.fillStyle = g
  } else ctx.fillStyle = rgb(color, alpha)
  ctx.beginPath()
  ctx.arc(0, 0, 1, 0, pi * 2)
  ctx.fill()
  ctx.restore()
}
function drawEar(c, s, angle) {
  const k = Math.round(angle / 4) * 4
  const index = s + "," + k
  if (!ears.has(index)) ears.set(index, piece("ear", 86, 80, k, s))
  c.save()
  c.translate(s * 35, -109)
  c.scale(s, 1)
  c.rotate((-angle * pi) / 180)
  c.drawImage(ears.get(index), -3, -50, 86, 80)
  c.restore()
}
function drawFace(c, p) {
  const C = colors
  c.save()
  c.translate(p.x, -65 + p.y)
  c.lineCap = "round"
  c.lineJoin = "round"
  c.strokeStyle = rgb(C.ink)
  for (const s of [-1, 1]) {
    c.save()
    c.translate(s * (34 - Math.abs(p.x) * 0.084), 0)
    const height = clamp(p.open * (1 - (s > 0 ? 0.48 : 0.1) * p.pinch))
    const folded = 1 - smooth(height * 5)
    const width = 8.3 - s * p.x * 0.037
    spot(c, s * 10, 14, 19, 10, C.blush, 0.31 + 0.19 * p.joy, true)
    if (folded < 0.99) {
      const ry = 2 + height * 10.4
      c.save()
      c.rotate(s * (0.055 + 0.06 * p.pinch))
      spot(c, 0, 1, width + 3, ry + 3, C.depth, 0.45, true)
      c.beginPath()
      c.ellipse(0, 0, width, ry, 0, 0, 2 * pi)
      const lens = c.createLinearGradient(0, -ry, 0, ry)
      lens.addColorStop(0, rgb(pigment(C.ink, C.shade, 0.24)))
      lens.addColorStop(0.52, rgb(C.ink))
      lens.addColorStop(1, rgb(pigment(C.ink, C.depth, 0.29)))
      c.fillStyle = lens
      c.fill()
      spot(
        c,
        -2.3,
        -ry * 0.48,
        2.1,
        2.35 * height + 0.01,
        C.glint,
        0.99 * height
      )
      c.restore()
    }
    if (folded > 0.01) {
      c.globalAlpha = folded
      c.beginPath()
      c.moveTo(-8.8, 0.4 + p.joy * 1.5)
      c.quadraticCurveTo(0, 6 - p.joy * 16, 8.8, 0.4 + p.joy * 1.5)
      c.lineWidth = 4.4 + p.joy * 0.9
      c.stroke()
    }
    c.restore()
  }
  c.translate(2 * p.pinch, 10)
  const smile = p.smile,
    jaw = clamp(p.jaw)
  const w = 6.9 + 3.3 * jaw - 1.6 * p.pinch
  c.rotate(-p.pinch * 0.15)
  c.beginPath()
  c.moveTo(-w, -1.7 * smile)
  c.quadraticCurveTo(0, 8.9 * smile - 7 * jaw, w, -1.7 * smile)
  c.lineWidth = 3.65
  if (jaw > 0.06) {
    c.bezierCurveTo(
      w * 0.97,
      2 + 14 * jaw,
      -w * 0.97,
      2 + 14 * jaw,
      -w,
      -1.7 * smile
    )
    c.closePath()
    c.fillStyle = rgb(C.ink)
    c.fill()
    c.lineWidth = 2.2
    c.stroke()
    c.save()
    c.clip()
    spot(c, 0, 13 * jaw, 8, 6 * jaw, C.tip, 0.95)
    c.restore()
  } else {
    c.stroke()
  }
  c.restore()
}
function drawLarge(p) {
  const c = large,
    C = colors
  c.setTransform(3, 0, 0, 3, 450, 654)
  c.clearRect(-150, -218, 300, 250)
  const squish = 1 - 0.34 * (p.h - 1)
  spot(c, 0, 4, 109, 14, C.shade, 0.15 - 0.003 * p.hop, true)
  spot(c, -1, 3, 78, 7, C.shade, 0.32 * (1 - p.hop / 26), true)
  c.save()
  c.translate(p.lean * 0.27, -p.hop)
  c.scale(squish, p.h)
  c.translate(p.lean, -62)
  c.rotate((p.turn * pi) / 180)
  c.translate(0, 62)
  drawEar(c, -1, p.left)
  drawEar(c, 1, p.right)
  c.drawImage(body, -92, -141, 184, 142)
  drawFace(c, p)
  c.restore()
  for (const s of [-1, 1]) {
    const x = s * (41 + 2 * p.joy) * squish + p.lean * 0.44
    const y = -4 - p.hop * 0.91
    c.save()
    c.translate(x, y)
    c.rotate(s * (-0.1 - 0.014 * p.hop))
    c.scale(1, 0.74 + 0.26 * p.h)
    spot(c, 0, -1, 27, 15, C.sole, 0.55, true)
    c.drawImage(paw, -22, -12.5, 44, 25)
    c.restore()
  }
}
function drawPixels(pose) {
  const p = { ...pose }
  for (const [field, step] of [
    ["h", 0.04],
    ["left", 6],
    ["right", 6],
  ]) {
    const base = poses[mode][field]
    p[field] = base + Math.round((p[field] - base) / step) * step
  }
  const c = small,
    C = colors
  const W = 34,
    H = 30,
    base = 27 - Math.round(p.hop / 8)
  c.clearRect(0, 0, W, H)
  const pixel = (x, y, w, h, tone) => {
    c.fillStyle = rgb(tone)
    c.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const outline = C.line
  const mask = new Uint8Array(W * H)
  const w = 1 - 0.34 * (p.h - 1)
  const a = (p.turn * pi) / 180,
    ca = Math.cos(a),
    sa = Math.sin(a)
  const shade = [outline, C.depth, C.skin, C.light, C.rim, C.inside]
  function ear(x, y, ang) {
    const theta = (ang * pi) / 180
    const xx = x - 35,
      yy = y + 109
    const t = (xx * Math.cos(theta) - yy * Math.sin(theta)) / 80
    if (t <= 0 || t >= 1) return 0
    const v =
      (xx * Math.sin(theta) +
        yy * Math.cos(theta) +
        (19 + 3 * smooth((16 - ang) / 69)) * Math.sin(pi * t)) /
      (12 + 21 * t)
    const u = 2 * t - 1
    if (u * u + v * v > 1) return 0
    return ang > 12 && (u - 0.21) ** 2 + (v - 0.25) ** 2 * 1.55 < 0.47
      ? 5
      : v > 0.29
        ? 2
        : 3
  }
  for (let j = 1; j < H - 1; j++)
    for (let i = 1; i < W - 1; i++) {
      const xx = ((i - 16.5) * 8 - p.lean * 0.27) / w - p.lean
      const yy = ((j - base + 0.5) * 8) / p.h + 62
      const x = xx * ca + yy * sa,
        y = yy * ca - xx * sa - 62
      const v = (y + 70) / 70,
        u = x / (86 * (1 + 0.16 * v))
      let tone = ear(-x, y, p.left) || ear(x, y, p.right)
      const r = Math.abs(u) ** 2.22 + Math.abs(v) ** (v < 0 ? 2.06 : 3.06)
      if (r <= 1)
        tone =
          v > 0.78 || (r > 0.78 && u + v > 0.55)
            ? 1
            : v > 0.45 || u + v > 0.56
              ? 2
              : v < -0.65 && u < -0.18 && r > 0.55
                ? 4
                : 3
      mask[i + j * W] = tone
    }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = i + j * W,
        tone = mask[k]
      if (tone) pixel(i, j, 1, 1, shade[tone])
      else if (mask[k + 1] || mask[k - 1] || mask[k - W] || mask[k + W])
        pixel(i, j, 1, 1, outline)
    }
  const fx = Math.round(17 + (p.lean + p.x) / 9)
  const fy = Math.round(base + (p.h * (p.y - 67)) / 8)
  for (const s of [-1, 1]) {
    const x = fx + s * 5,
      y = fy + Math.round(s * Math.sin(a) * 4)
    if (p.open > 0.3) {
      const h = p.pinch > 0.6 && s > 0 ? 2 : 3
      pixel(x - 1, y - 1, 2, h, C.ink)
      if (h === 3) pixel(x - 1, y - 1, 1, 1, C.glint)
    } else {
      const joy = p.joy > 0.48
      pixel(x - 2, y, 1, 1, C.ink)
      pixel(x + 1, y, 1, 1, C.ink)
      pixel(x - 1, y + (joy ? -1 : 1), 2, 1, C.ink)
    }
    pixel(x + s * 2 - 1, y + 2, 2, 1, C.tip)
    const x0 = 17 + s * 5
    pixel(x0 - 2, base - 1, 4, 3, outline)
    pixel(x0 - 2, base - 1, 4, 2, C.skin)
    pixel(x0 - 1, base - 1, 2, 1, C.light)
  }
  if (p.jaw > 0.4) {
    pixel(fx - 2, fy + 1, 4, 2, C.ink)
    pixel(fx - 1, fy + 3, 2, 1, C.inside)
  } else if (p.smile > 0.4) {
    pixel(fx - 2, fy + 1, 1, 1, C.ink)
    pixel(fx + 1, fy + 1, 1, 1, C.ink)
    pixel(fx - 1, fy + 2, 2, 1, C.ink)
  } else pixel(fx - 1, fy + 1, 2, 1, C.ink)
}
function drawType(p) {
  const highL = p.left > 14,
    highR = p.right > 14
  const low = p.h < 0.87 && p.open < 0.4
  const eye = p.open < 0.28 ? (p.joy > 0.5 ? "∩" : "–") : "•"
  const right = p.pinch > 0.55 ? "–" : eye
  const mouth =
    p.jaw > 0.4 ? "▽" : p.smile > 0.37 ? "ᴗ" : p.pinch > 0.55 ? "·" : "-"
  const face = eye + " " + mouth + " " + right
  const offset = p.x > 5 ? 1 : p.x < -5 ? -1 : 0
  const rows = [
    (highL ? "  ╭╮" : "    ") + "   " + (highR ? "╭╮  " : "    "),
    (highL ? "╭─╯╰" : "╭───") + "───" + (highR ? "╯╰─╮" : "───╮"),
    (highL ? "│ " : "╰╮") +
      " ".repeat(1 + offset) +
      face +
      " ".repeat(1 - offset) +
      (highR ? " │" : "╭╯"),
    (highL ? "╰─" : " ╰") + "╮╭───╮╭" + (highR ? "─╯" : "╯ "),
    "  ╰╯   ╰╯  ",
  ]
  if (low) {
    rows[1] = "           "
    rows[2] = "╭─────────╮"
    rows[3] = "╰╮ " + face + " ╭╯"
    rows[4] = " ╰───────╯ "
  }
  const value = rows.join(String.fromCharCode(10))
  if (letters.textContent !== value) {
    const lineBreak = String.fromCharCode(10)
    const chars = Array.from(value, (ch) => {
      if (ch === lineBreak) return document.createTextNode(ch)
      const span = document.createElement("span")
      span.textContent = ch
      return span
    })
    letters.replaceChildren(...chars)
  }
  letters.style.transform = "translateY(" + -p.hop * 0.41 + "px)"
}
function solve(t, dt) {
  const reduced = motion.matches
  const elapsed = reduced ? 3 : (t - since) / 1000
  const p = {},
    dest = poses[mode]
  const joy = mode === "done",
    rest = mode === "quiet",
    snag = mode === "snag"
  const delay = joy ? 0.138 : rest ? 0.045 : 0.012
  const progress = elapsed - delay
  for (const name of fields) {
    let k
    if (name === "left" || name === "right") {
      const later = name === (snag ? "right" : "left")
      const lag = later ? (joy ? 0.147 : 0.143) : 0.045
      k = settle(progress - lag, rest ? 1.04 : 1.77)
    } else if (name === "x" || name === "y" || name === "open")
      k = smooth(elapsed / (rest ? 0.45 : 0.125))
    else k = settle(progress - 0.086, rest ? 0.79 : 1.15)
    p[name] = lerp(previous[name], dest[name], reduced ? 1 : k)
  }
  p.hop = 0
  if (!reduced) {
    const b = (t / 1000) * pi * (rest ? 0.52 : 0.64)
    const breathing = Math.sin(b) * 0.009 + Math.sin(b * 2 - 0.55) * 0.002
    p.h += breathing
    if (joy) {
      const flight = clamp((elapsed - 0.19) / 0.395)
      p.hop = 4 * flight * (1 - flight) * 19
      p.h +=
        -0.14 * bell(elapsed, 0.13, 0.057) +
        0.065 * bell(elapsed, 0.248, 0.055) -
        0.12 * bell(elapsed, 0.604, 0.052) +
        0.025 * bell(elapsed, 0.704, 0.058)
      p.left -=
        15 * bell(elapsed, 0.139, 0.085) - 8 * bell(elapsed, 0.735, 0.085)
      p.right -=
        11 * bell(elapsed, 0.12, 0.074) - 6 * bell(elapsed, 0.63, 0.079)
      p.jaw *= 1 - smooth((elapsed - 1.42) / 0.48)
    } else if (!rest) {
      const cycle = elapsed % 6.45
      const blink = Math.max(bell(cycle, 2.73, 0.064), bell(cycle, 6.12, 0.058))
      p.open *= 1 - blink
      if (snag) {
        p.x += 5 * bell(cycle, 1.24, 0.23)
        p.turn += 3 * bell(cycle, 0.82, 0.16)
        p.left += 7 * bell(cycle, 4.52, 0.118)
      } else {
        p.h -= 0.04 * bell(elapsed, 0.067, 0.047)
        p.right += 8 * bell(cycle, 1.11, 0.095) + 5 * bell(cycle, 4.93, 0.11)
        p.left += 2.1 * Math.sin(b - 0.43)
      }
    }
    if (replay) {
      const windup = bell(elapsed, 0.115, 0.074)
      if (!rest) {
        p.open *= 1 - windup
        p.left -= (snag || joy ? 59 : 21) * windup
        p.right -= (snag ? 12 : 65) * windup
        p.turn *= 1 - windup
        p.x *= 1 - windup
      } else {
        p.left += 7 * bell(elapsed, 0.39, 0.093)
        p.h += 0.035 * bell(elapsed, 0.27, 0.15)
      }
    }
    const friction = 1 - Math.exp(-dt / 86)
    lookX = lerp(lookX, targetX, friction)
    lookY = lerp(lookY, targetY, friction)
    following = lerp(
      following,
      mode === "clue" ? aim : 0,
      1 - Math.exp(-dt / 149)
    )
    if (following > 0.001) {
      p.x = lerp(p.x, lookX * 16, following)
      p.y = lerp(p.y, lookY * 10, following)
      const side = smooth((lookX + 0.23) / 0.46)
      p.left = lerp(
        p.left,
        lerp(poses.clue.right, poses.clue.left, side),
        following
      )
      p.right = lerp(
        p.right,
        lerp(poses.clue.left, poses.clue.right, side),
        following
      )
      p.turn = lerp(p.turn, -6 * lookX, following)
      p.lean = lerp(p.lean, 7 * lookX, following)
    }
  }
  return p
}
function draw(t) {
  current = solve(t, clamp(t - lastFrame, 0, 50))
  lastFrame = t
  drawLarge(current)
  drawPixels(current)
  drawType(current)
}
function tick(t) {
  frameId = 0
  if (!visible || document.hidden || motion.matches) return
  if (t - lastFrame >= (t - since < 1100 || following > 0.001 ? 15 : 30))
    draw(t)
  frameId = requestAnimationFrame(tick)
}
function run() {
  draw(performance.now())
  if (!frameId && !motion.matches && visible && !document.hidden)
    frameId = requestAnimationFrame(tick)
}
function select(key) {
  if (!Object.hasOwn(poses, key)) return
  replay = mode === key
  mode = key
  previous = { ...current }
  since = performance.now()
  for (const b of buttons)
    b.setAttribute("aria-pressed", String(b.dataset.moment === key))
  stage.setAttribute(
    "aria-label",
    "One little creature in pixels, soft clay and type. " + descriptions[key]
  )
  status.textContent = descriptions[key]
  run()
}
buttons.forEach((b) =>
  b.addEventListener("click", () => select(b.dataset.moment))
)
stage.addEventListener("pointermove", (ev) => {
  if (mode !== "clue" || motion.matches) return
  const r = stage.getBoundingClientRect()
  targetX = clamp(((ev.clientX - r.left) / r.width - 0.5) * 3, -1, 1)
  targetY = clamp(((ev.clientY - r.top) / r.height - 0.57) * 2, -1, 1)
  aim = 1
})
stage.addEventListener("pointerleave", () => {
  aim = 0
})
motion.addEventListener("change", run)
theme.addEventListener("change", () => {
  palette()
  run()
})
document.addEventListener("visibilitychange", run)
new IntersectionObserver((entries) => {
  visible = entries[0].isIntersecting
  if (visible) run()
}).observe(root)
palette()
run()
