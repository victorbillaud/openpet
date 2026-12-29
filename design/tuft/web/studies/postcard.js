import { clamp, mix } from "../../src/timing.js"
import * as postcard from "./postcard-motion.js"
import * as bay from "./bay.js"

const one = (selector) => document.querySelector(selector)
const picture = one("#picture")
const canvas = one("#bay")
const c = canvas.getContext("2d")
const sun = one("#sun")
const moon = one("#moon")
const transport = one("#transport")
const replay = one("#replay")
const scale = one("#scale")
const actions = one("#actions")
const hint = one("#hint")
const change = one("#change")
const save = one("#save")
const report = one("#report")
const reduced = matchMedia("(prefers-reduced-motion:reduce)")
const dark = matchMedia("(prefers-color-scheme:dark)")
const params = new URLSearchParams(location.search)
let compact = params.get("view") === "desk"
let moving = !reduced.matches
let time = moving
  ? params.get("start") === "sky"
    ? 4.18
    : 0
  : postcard.askTime
let viewport,
  pick = null,
  previous = null,
  hover = 0,
  aim = 0
let request = 0,
  last = null,
  phase = "",
  nextFocus = false

function measure() {
  picture.classList.toggle("compact", compact)
  const { width, height } = picture.getBoundingClientRect()
  if (!width || !height) return
  const ratio = clamp(devicePixelRatio, 1.5, 3)
  const unit = width / 368
  const top = height - (bay.height + 12) * unit
  const body = compact
    ? { x: 253, scale: Math.min(0.33, 52 / (202 * unit)) }
    : postcard.body
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  viewport = { body, unit: unit * ratio, w: canvas.width, h: canvas.height }
  for (const [button, side] of [
    [sun, -1],
    [moon, 1],
  ]) {
    button.style.left = (12 + bay.slot(side)) * unit + "px"
    button.style.top = top + bay.skyY * unit + "px"
  }
  paint()
}
function controls(state) {
  const done = state.side && state.age >= bay.painted
  const status = done
    ? "done"
    : state.side
      ? "painting"
      : time >= bay.choiceTime + 0.09
        ? "asking"
        : "drawing"
  sun.hidden = !!state.side || time < bay.choiceTime - 0.2
  moon.hidden = !!state.side || time < bay.choiceTime + 0.09
  actions.hidden = !done
  hint.hidden = status !== "asking" || (moving && time < 7.36)
  if (status === phase) return
  phase = status
  const sky = state.side === 1 ? "night" : "day"
  const message = {
    drawing: "Tuft follows a violet star as it sketches a sailboat in a bay.",
    asking: "Tuft looks at you. Choose the sun for day or the moon for night.",
    painting: "Tuft watches the " + sky + " sky fill the bay.",
    done:
      "Tuft has finished a " +
      sky +
      " scene. You can save the card or change the sky.",
  }[status]
  canvas.setAttribute("aria-label", message)
  report.textContent = message
  if (nextFocus && (status === "asking" || done)) {
    nextFocus = false
    const active = document.activeElement
    if (active === document.body || active.closest("[hidden]")) {
      const next = done ? save : sun
      next.focus({ preventScroll: true })
    }
  }
}
function paint() {
  if (!viewport) return
  const { body, unit, w, h } = viewport
  const state = postcard.frame(time, pick, body, hover, previous)
  c.resetTransform()
  c.clearRect(0, 0, w, h)
  c.setTransform(
    unit,
    0,
    0,
    unit,
    w / 2 - unit * 172,
    h - unit * (bay.height + 12)
  )
  postcard.draw(c, state, dark.matches)
  controls(state)
}
function step(now) {
  request = 0
  if (!moving || document.hidden) return
  const dt = last === null ? 0 : clamp((now - last) / 1000, 0, 0.08)
  last = now
  time += dt
  if (previous && time > 4.67) previous = null
  hover = mix(hover, aim, 1 - Math.exp(-dt / 0.083))
  if (Math.abs(aim - hover) < 0.001) hover = aim
  paint()
  request = requestAnimationFrame(step)
}
function sync() {
  if (request) cancelAnimationFrame(request)
  last = null
  request = 0
  transport.title = moving ? "Pause" : "Play"
  transport.setAttribute("aria-label", transport.title)
  transport
    .querySelector("use")
    .setAttribute("href", moving ? "#pause" : "#play")
  scale
    .querySelector("use")
    .setAttribute("href", compact ? "#expand" : "#shrink")
  scale.querySelector("span").textContent = compact ? "Close-up" : "Desk size"
  paint()
  if (moving && !document.hidden) request = requestAnimationFrame(step)
}
function choose(side, keyboard) {
  if (pick) return
  pick = { at: time, side, hover }
  nextFocus = keyboard
  aim = hover = 0
  if (!moving) time = pick.at + postcard.peak
  sync()
}
function reset(again, keyboard) {
  previous = again && moving ? { pick, time } : null
  pick = null
  aim = hover = 0
  nextFocus = again && keyboard
  if (!again) moving = true
  time = again ? (moving ? 4.19 : postcard.askTime) : 0
  sync()
}
for (const [button, side] of [
  [sun, -1],
  [moon, 1],
]) {
  button.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") aim = side
  })
  button.addEventListener("pointerleave", () => {
    if (aim === side) aim = 0
  })
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) aim = side
  })
  button.addEventListener("blur", () => {
    if (aim === side) aim = 0
  })
  button.addEventListener("click", (event) => choose(side, event.detail === 0))
}
transport.addEventListener("click", () => {
  moving = !moving
  sync()
})
change.addEventListener("click", (event) => reset(true, event.detail === 0))
replay.addEventListener("click", () => reset(false, false))
scale.addEventListener("click", () => {
  compact = !compact
  measure()
  sync()
})
save.addEventListener("click", () => {
  if (!pick || time < pick.at + bay.painted) return
  const card = document.createElement("canvas")
  card.width = card.height = 1800
  postcard.card(card.getContext("2d"), pick.side)
  const a = document.createElement("a")
  a.download = pick.side === 1 ? "tuft-by-moonlight.png" : "tuft-in-the-sun.png"
  a.href = card.toDataURL("image/png")
  document.body.append(a)
  a.click()
  a.remove()
  report.textContent = "Saved the postcard."
})
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === " " && !event.target.matches("a,button")) {
    event.preventDefault()
    transport.click()
  }
})
document.addEventListener("visibilitychange", sync)
new ResizeObserver(measure).observe(picture)
dark.addEventListener("change", paint)
reduced.addEventListener("change", () => {
  moving = !reduced.matches
  if (!moving) {
    time = pick ? pick.at + postcard.peak : postcard.askTime
    aim = hover = 0
    previous = null
  }
  sync()
})
measure()
sync()
