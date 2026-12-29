import { clamp } from "../../src/timing.js"
import * as work from "./work-motion.js"
import { selectedEyes } from "./eyes.js"

const one = (selector) => document.querySelector(selector)
const page = one(".page")
const station = one("#station")
const studio = one("#studio")
const c = studio.getContext("2d")
const input = one("#name")
const transport = one("#transport")
const action = one("#action")
const replay = one("#replay")
const scale = one("#scale")
const save = one("#download")
const report = one("#report")
const dark = matchMedia("(prefers-color-scheme:dark)")
const reduced = matchMedia("(prefers-reduced-motion:reduce)")
const params = new URLSearchParams(location.search)

const eyes = selectedEyes(params)
let job = work.demo()
let moving = !reduced.matches
let compact = params.get("view") === "desk"
const start = params.get("start") === "smile" ? job.done - 1.34 : 0
let elapsed = moving ? start : job.done + 1.44,
  previous = null,
  request = 0
let snapshot = null,
  viewport = null,
  state = null,
  complete = !moving
let still = !moving

function measure() {
  station.classList.toggle("compact", compact)
  const { width, height } = station.getBoundingClientRect()
  if (!width || !height) return
  const ratio = clamp(devicePixelRatio, 1.5, 3)
  const unit = width / 368
  const s = Math.min(0.325, 52 / (202 * unit))
  const body = compact ? { scale: s, x: 116, y: 74 * (1 - s) } : work.large
  studio.width = Math.round(width * ratio)
  studio.height = Math.round(height * ratio)
  viewport = { body, unit: unit * ratio, w: studio.width, h: studio.height }
  paint()
}
function paint() {
  if (!viewport) return
  const { body, unit, w, h } = viewport
  state = work.frame(job, elapsed, body, eyes)
  c.resetTransform()
  c.clearRect(0, 0, w, h)
  c.translate(w / 2, h - 192 * unit)
  c.scale(unit, unit)
  work.draw(c, state, body, dark.matches, !!snapshot)
  if (!complete && job.ink && elapsed >= job.done) {
    complete = true
    report.textContent = "Tuft finished writing " + job.name + "."
  }
}
function describe(button, text, symbol) {
  button.title = text
  button.setAttribute("aria-label", text)
  button.querySelector("use").setAttribute("href", "#" + symbol)
}
function fitKeyboard() {
  const screen = window.visualViewport
  const keyboard =
    snapshot &&
    screen &&
    screen.scale <= 1.05 &&
    (window.innerHeight - screen.height > 104 ||
      (screen.width < 530 && screen.height < 500))
  page.classList.toggle("keyboard", !!keyboard)
  if (keyboard)
    page.style.setProperty("--room", Math.floor(screen.height) + "px")
  else page.style.removeProperty("--room")
}
function controls() {
  const editing = !!snapshot
  station.classList.toggle("editing", editing)
  fitKeyboard()
  describe(transport, moving ? "Pause" : "Play", moving ? "pause" : "play")
  describe(replay, editing ? "Cancel" : "Replay", editing ? "close" : "loop")
  scale
    .querySelector("use")
    .setAttribute("href", compact ? "#expand" : "#shrink")
  scale.querySelector("span").textContent = compact ? "Close-up" : "Desk size"
  action.querySelector("span").textContent = editing
    ? "Write it"
    : job.name === work.word
      ? "Try your name"
      : "New name"
  action.disabled = editing && !input.value.trim()
  save.disabled = editing
  studio.setAttribute(
    "aria-label",
    editing
      ? "Tuft attends to the typing."
      : "Tuft watches a violet star write “" + job.name + "”."
  )
}
function step(now) {
  request = 0
  if (!moving || document.hidden) return
  if (previous !== null) elapsed += clamp((now - previous) / 1000, 0, 0.08)
  previous = now
  paint()
  request = requestAnimationFrame(step)
}
function sync() {
  if (request) cancelAnimationFrame(request)
  request = 0
  previous = null
  controls()
  paint()
  if (moving && !document.hidden) request = requestAnimationFrame(step)
}
function begin() {
  if (snapshot) return
  snapshot = { job, elapsed, complete, still }
  job = work.entry("", null, [], state?.p ?? work.idle)
  elapsed = 0
  still = false
  report.textContent = ""
  sync()
}
function cancel() {
  if (!snapshot) return
  input.blur()
  input.value = ""
  job = snapshot.job
  elapsed = snapshot.elapsed
  complete = snapshot.complete
  still = snapshot.still
  snapshot = null
  sync()
}
function restart() {
  job = work.demo(job.name)
  elapsed = 0
  complete = still = false
  moving = true
  report.textContent = ""
  sync()
}
input.addEventListener("focus", begin)
input.addEventListener("input", () => {
  begin()
  const str = input.value
  job.keys.push({ str, at: elapsed })
  action.disabled = !str.trim()
  if (!moving) elapsed += 0.76
  paint()
})
one("#panel").addEventListener("pointerdown", (event) => {
  if (page.classList.contains("keyboard") && event.target.closest("button"))
    event.preventDefault()
})
station.addEventListener("submit", (event) => {
  event.preventDefault()
  if (!snapshot) {
    input.focus({ preventScroll: true })
    return
  }
  const name = input.value.trim().normalize("NFC")
  if (!name) {
    input.focus()
    return
  }
  input.blur()
  input.value = ""
  const at = Math.max(elapsed + 0.24, (job.keys[0]?.at || 0) + 0.59)
  if (job.keys.at(-1)?.str !== name) job.keys.push({ str: name, at: elapsed })
  job = work.entry(name, at, job.keys, job.from)
  snapshot = null
  complete = false
  still = !moving
  if (still) elapsed = job.done + 1.44
  sync()
})
function toggle() {
  if (still && !snapshot) {
    restart()
    return
  }
  moving = !moving
  sync()
}
transport.addEventListener("click", toggle)
replay.addEventListener("click", () => (snapshot ? cancel() : restart()))
scale.addEventListener("click", () => {
  compact = !compact
  controls()
  measure()
})
save.addEventListener("click", () => {
  if (!job.ink) return
  const image = document.createElement("canvas")
  image.width = image.height = 1440
  work.card(image.getContext("2d"), job.ink, eyes)
  const a = document.createElement("a")
  a.download = "tuft-card.png"
  a.href = image.toDataURL("image/png")
  document.body.append(a)
  a.click()
  a.remove()
  report.textContent = "Saved a picture of Tuft and the name."
})
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing)
    return
  if (event.key === "Escape" && snapshot) {
    event.preventDefault()
    cancel()
    return
  }
  if (event.target.matches("a,button,input")) return
  if (event.key === " ") {
    event.preventDefault()
    toggle()
  }
})
document.addEventListener("visibilitychange", sync)
window.visualViewport?.addEventListener("resize", fitKeyboard)
new ResizeObserver(measure).observe(station)
dark.addEventListener("change", paint)
reduced.addEventListener("change", () => {
  if (reduced.matches) moving = false
  else if (still) {
    restart()
    return
  } else moving = true
  sync()
})
measure()
sync()
