import { span, pulse } from "../src/timing.js"
import { paint, draw } from "../src/flat.js"
import * as ascii from "../src/ascii.js"

const font =
  'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace'
const page = "#fcfbf8"
function tour(time) {
  const around = span(time, 3.737, 1.171)
  const home = span(time, 5.044, 1.162)
  const turn = around - home
  const yaw = -24 + 24 * span(time, 0.2, 2.1) - 175 * around - 185 * home
  const elevation = 7.5 + 3 * (1 - span(time, 0.35, 1.93)) + 9 * turn
  const bend =
    0.117 * pulse(time, 4.4, 0.318) -
    0.037 * pulse(time, 4.934, 0.104) +
    0.133 * pulse(time, 5.69, 0.325) -
    0.05 * pulse(time, 6.237, 0.106)
  return { yaw, elevation, bend }
}
function size(w, h) {
  const unit = Math.min(w / 373, h / 296, 2.97)
  return { unit, w: Math.round(unit * 373), h: Math.round(unit * 296) }
}
function fit(canvas, w, h, ratio) {
  const dw = Math.max(2, Math.round(w * ratio)),
    dh = Math.max(2, Math.round(h * ratio))
  if (canvas.width !== dw || canvas.height !== dh) {
    canvas.width = dw
    canvas.height = dh
  }
  canvas.style.width = w + "px"
  canvas.style.height = h + "px"
}

function flat(c, frame, unit, night, small = false) {
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  const x = c.canvas.width / 2,
    y = c.canvas.height / 2 + 24 * unit
  if (!small) draw(c, frame, x, y, unit, night)
  else
    paint(c, "tuft", frame.p, x, c.canvas.height / 2 + 14 * unit, unit, {
      tiny: true,
    })
}
function type(element, frame, small = false) {
  const { lines, roles } = ascii.draw(frame, small)
  element.style.transform = small ? "none" : "translateY(-.88em)"
  const art = lines.join("\n")
  if (element.textContent === art) return
  const fragment = document.createDocumentFragment()
  lines.forEach((line, i) => {
    if (i) fragment.append("\n")
    let run = 0
    while (run < line.length) {
      const role = roles[i][run]
      let end = run + 1
      while (end < line.length && roles[i][end] === role) end++
      let text = line.slice(run, end)
      if (role) {
        const el = document.createElement(role === 1 ? "b" : "i")
        el.textContent = text
        fragment.append(el)
      } else fragment.append(text)
      run = end
    }
  })
  element.replaceChildren(fragment)
}
function print(c, frame, x, y, unit, options = {}) {
  const { lines, roles, h, w } = ascii.draw(frame, options.small)
  const scale = (options.small ? 16.1 : 12.95) * unit
  const line = scale * 1.11
  const ink = options.dark
    ? ["#ffb260", "#f7f6f1", "#b3a5ff"]
    : ["#ae561b", "#242323", "#7563ce"]
  c.save()
  c.textAlign = "center"
  c.textBaseline = "middle"
  c.font = "550 " + scale + "px " + font
  const width = c.measureText("0").width
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      const char = lines[i][j]
      if (char === " ") continue
      const part = roles[i][j]
      c.font = (part ? "750 " : "550 ") + scale + "px " + font
      c.fillStyle = ink[part]
      c.fillText(
        char,
        x + (j - (w - 1) / 2) * width,
        y + (i - (h - 1) / 2) * line - (options.small ? 0 : scale * 0.88)
      )
    }
  }
  c.restore()
}

function save(view, frame, model, camera, small) {
  if (view === "ascii") {
    const txt =
      ascii
        .text(frame, small)
        .split("\n")
        .map((l) => l.trimEnd())
        .join("\n") + "\n"
    return Promise.resolve({
      blob: new Blob([txt], { type: "text/plain;charset=utf-8" }),
      name: "tuft.txt",
    })
  }
  const canvas = document.createElement("canvas"),
    c = canvas.getContext("2d")
  const together = view === "all"
  canvas.width = together ? 2880 : 1600
  canvas.height = together ? 1080 : 1600
  if (together) {
    c.fillStyle = page
    c.fillRect(0, 0, canvas.width, canvas.height)
  }
  const unit = (together ? 960 : canvas.width) / (together ? 375 : 384)
  const y = canvas.height * 0.5
  if (together || view === "flat") {
    draw(c, frame, together ? 480 : 800, y + 24 * unit, unit, false)
  }
  if (together || view === "3d") {
    const source = model.canvas
    const w = source.width,
      h = source.height
    source.width = together ? 1200 : 1600
    source.height = canvas.height
    try {
      model.render(frame, {
        ...camera,
        width: source.width / unit,
        dark: false,
      })
      c.drawImage(source, (canvas.width - source.width) / 2, 0)
    } finally {
      source.width = w
      source.height = h
    }
  }
  if (together) print(c, frame, 2400, y, unit)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve({ blob, name: "tuft-" + view + ".png" })
      else reject(Error("Could not create PNG"))
    })
  })
}

export { tour, size, fit, flat, type, print, save }
