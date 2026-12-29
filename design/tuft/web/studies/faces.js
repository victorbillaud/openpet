import { perform, keys, poses, timing, base } from "../../src/expression.js"
import { paint, palettes } from "../../src/flat.js"
import { clamp } from "../../src/timing.js"

const get = (selector) => document.querySelector(selector)
const all = (selector) => Array.from(document.querySelectorAll(selector))
const stage = get("#stage")
const portrait = get("#portrait")
const toggle = get("#autoplay")
const options = get("#face")
const tiny = get("#tiny")
const description = get("#description")
const portraits = all(".specimen")
const focusButtons = all("[data-focus]")
const scenes = all("[data-scene]")
const colors = all("[data-color]")
const shapes = portraits.map((b) => b.dataset.shape)
const labels = Object.fromEntries(
  portraits.map((b) => [b.dataset.shape, b.textContent.trim()])
)
const mobile = matchMedia("(max-width:680px) and (orientation:portrait)")
const dark = matchMedia("(prefers-color-scheme:dark)")
const reduced = matchMedia("(prefers-reduced-motion:reduce)")
const params = new URL(location.href).searchParams
const query = (name, list, fallback) =>
  list.includes(params.get(name)) ? params.get(name) : fallback

let selection = query("shape", shapes, "cat")
let focused = params.has("shape")
let coat = query("color", Object.keys(palettes), "apricot")
let miniature = params.get("size") === "32"
let active = query("moment", keys, "clue")
let running = !reduced.matches && !params.has("moment")
let animate = !reduced.matches
let previous = active === "snag" ? { ...poses.clue } : { ...base }
let current = previous
let clock = 0,
  elapsed = 0,
  last = null,
  frame = 0
let aim = null
const look = { x: 0, y: 0, weight: 0 }
const sizes = new Map()
for (const shape of shapes) {
  for (const place of [
    get('[data-shape="' + shape + '"] span'),
    get('[data-focus="' + shape + '"]'),
  ]) {
    const icon = document.createElement("canvas")
    icon.className = "mini"
    icon.dataset.kind = shape
    icon.setAttribute("aria-hidden", "true")
    place.prepend(icon)
  }
}
const canvases = all("#stage canvas")
options.value = query("face", ["auto", "eyes", "mouth"], "auto")
const meanings = {
  quiet: "The eyes ease shut as the ears tuck in.",
  clue: "The gaze lifts, then one ear turns toward the clue.",
  snag: "A quick stop, a second look, one narrowed eye and a tilted head.",
  done: "A small hop and two crescent eyes. The second ear springs up a little late.",
}
const motionText = () => (running ? "Pause sequence" : "Play sequence")
function setPressed(button, on) {
  button.setAttribute("aria-pressed", String(on))
}
function showMoment() {
  for (const button of scenes)
    setPressed(button, button.dataset.scene === active)
  stage.setAttribute("aria-label", meanings[active])
}
function startScene(key) {
  previous = { ...current }
  active = key
  elapsed = 0
  look.weight = 0
  aim = null
  showMoment()
  redraw()
}
function setRunning(on) {
  running = on
  toggle.setAttribute("aria-label", motionText())
  toggle.title = motionText()
  toggle.querySelector("use").setAttribute("href", running ? "#pause" : "#play")
  if (on) animate = true
  if (reduced.matches && !running) animate = false
}
function palette() {
  return coat === "ink" && dark.matches
    ? ["#fffdf7", "#242426"]
    : palettes[coat]
}
function refreshTools() {
  for (const button of colors) {
    setPressed(button, coat === button.dataset.color)
    const paintColor =
      button.dataset.color === "ink" && dark.matches
        ? "#fffdf7"
        : palettes[button.dataset.color][0]
    button.style.setProperty("--paint", paintColor)
  }
  setPressed(tiny, miniature)
  tiny.title = miniature ? "Hide 32-pixel icons" : "Show 32-pixel icons"
  stage.classList.toggle("tiny", miniature)
  measure()
}
function refreshFocus() {
  stage.classList.toggle("focused", focused)
  for (const button of portraits) {
    if (mobile.matches) setPressed(button, button.dataset.shape === selection)
    else button.removeAttribute("aria-pressed")
  }
  for (const button of focusButtons)
    setPressed(button, button.dataset.focus === selection)
  portrait.setAttribute("aria-label", labels[selection] + " up close")
  measure()
}
function focusOn(shape, keyboard = false) {
  focused = shape !== "all"
  if (focused) selection = shape
  refreshFocus()
  if (keyboard && !mobile.matches) {
    const target = focused
      ? get('[data-focus="' + selection + '"]')
      : get('[data-shape="' + selection + '"]')
    target.focus()
  }
}

function measure() {
  const ratio = Math.min(3, window.devicePixelRatio || 1)
  sizes.clear()
  for (const canvas of canvases) {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) continue
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio)
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    sizes.set(canvas, { w, h, ratio, context: canvas.getContext("2d") })
  }
  redraw()
}
function paintStage() {
  for (const [canvas, { w, h, ratio, context: c }] of sizes) {
    const kind =
      canvas === portrait
        ? selection
        : canvas.dataset.kind || canvas.parentElement.dataset.shape
    const icon =
      miniature &&
      canvas !== portrait &&
      (mobile.matches || canvas.dataset.kind)
    const unit = icon ? (32 * ratio) / 268 : Math.min(w / 316, h / 284)
    const optionsForShape = {
      face: options.value,
      palette: palette(),
      tiny: Boolean(icon) || w / ratio < 136,
    }
    c.clearRect(0, 0, w, h)
    paint(c, kind, current, w * 0.5, h * 0.5 + 25 * unit, unit, optionsForShape)
  }
}
function redraw() {
  current = animate
    ? perform(active, elapsed, previous, clock, look)
    : poses[active]
  paintStage()
}
function tick(time) {
  frame = 0
  if (document.hidden || !animate) return
  const dt = last === null ? 0 : clamp((time - last) / 1000, 0, 0.08)
  last = time
  elapsed += dt
  clock += dt
  if (running && elapsed >= timing[active]) {
    startScene(keys[(keys.indexOf(active) + 1) % keys.length])
  }
  if (aim && active === "clue") {
    const follow = 1 - Math.exp(-dt / 0.094)
    look.x += (aim.x - look.x) * follow
    look.y += (aim.y - look.y) * follow
  }
  look.weight +=
    ((aim && active === "clue" ? 1 : 0) - look.weight) *
    (1 - Math.exp(-dt / 0.127))
  redraw()
  frame = requestAnimationFrame(tick)
}
function resume() {
  last = null
  if (frame) cancelAnimationFrame(frame)
  frame = 0
  redraw()
  if (animate && !document.hidden) frame = requestAnimationFrame(tick)
}
function follow(e) {
  if (active !== "clue" || !animate) return
  const { x, y, width, height } = stage.getBoundingClientRect()
  aim = {
    x: clamp(2.6 * ((e.clientX - x) / width - 0.5), -1, 1),
    y: clamp(2.7 * ((e.clientY - y) / height - 0.59), -1, 1),
  }
}
for (const button of scenes) {
  button.addEventListener("click", () => {
    setRunning(false)
    startScene(button.dataset.scene)
    description.textContent = meanings[active]
  })
}
toggle.addEventListener("click", () => {
  setRunning(!running)
  if (running) startScene(keys[(keys.indexOf(active) + 1) % keys.length])
  resume()
})
stage.addEventListener("pointermove", follow)
stage.addEventListener("pointerdown", follow)
stage.addEventListener("pointerleave", () => {
  aim = null
})
stage.addEventListener("pointercancel", () => {
  aim = null
})
for (const b of portraits)
  b.addEventListener("click", (e) => focusOn(b.dataset.shape, e.detail === 0))
for (const b of focusButtons)
  b.addEventListener("click", (e) => focusOn(b.dataset.focus, e.detail === 0))
for (const b of colors)
  b.addEventListener("click", () => {
    coat = b.dataset.color
    refreshTools()
  })
options.addEventListener("change", redraw)
tiny.addEventListener("click", () => {
  miniature = !miniature
  refreshTools()
})
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key === "Escape" && focused && !mobile.matches) focusOn("all", true)
  if (e.target.matches("button,select,a,input")) return
  if (e.key === " ") {
    e.preventDefault()
    toggle.click()
  }
  if (e.key >= "1" && e.key <= "4" && e.key.length === 1)
    scenes[+e.key - 1].click()
})
document.addEventListener("visibilitychange", resume)
dark.addEventListener("change", refreshTools)
reduced.addEventListener("change", () => {
  animate = !reduced.matches
  setRunning(animate)
  resume()
})
mobile.addEventListener("change", refreshFocus)
new ResizeObserver(measure).observe(stage)
window.addEventListener("resize", measure)
setRunning(running)
showMoment()
refreshTools()
refreshFocus()
resume()
