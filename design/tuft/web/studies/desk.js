import * as cat from "../../src/cat.js"
import { clamp } from "../../src/timing.js"
import { paint as paintPet } from "../../src/flat.js"
import { draw as sketch } from "./sketches.js"

const one = (selector) => document.querySelector(selector)
const all = (selector) => Array.from(document.querySelectorAll(selector))
const desk = one("#desk")
const query = one("#query")
const typing = one("#typing")
const clear = one("#clear")
const transport = one("#transport")
const swap = one("#swap")
const guide = one("#guide")
const report = one("#report")
const views = all(".switcher button")
const drawings = all("[data-art]")
const pets = all(".pet")
const compact = matchMedia("(max-width:740px) and (orientation:portrait)")
const reduced = matchMedia("(prefers-reduced-motion:reduce)")
const atlas = new Map()
const params = new URL(location.href).searchParams

let mode = "demo",
  moving = !reduced.matches,
  seconds = 0,
  last = null,
  frame = 0
let custom = null,
  term = "",
  selection = false
swap.checked = params.get("swap") === "1"
for (const button of drawings) {
  const name = button.dataset.art
  const canvas = button.querySelector("canvas")
  sketch(canvas.getContext("2d"), name, 0, 0, canvas.width)
  button.title = cat.details[name]
}
function showResults(str, mark = false) {
  term = str
  selection = mark
  const scripted = mode === "demo" && !!str
  if (mode === "demo") query.value = str
  typing.hidden = !scripted
  typing.parentElement.classList.toggle("playing-text", scripted)
  typing.classList.toggle("selected", mark)
  if (scripted) {
    if (mark) {
      const extra = document.createElement("mark")
      extra.textContent = str[3]
      typing.replaceChildren(str.slice(0, 3), extra, str.slice(4))
    } else typing.textContent = str
  }
  const names = cat.search(str)
  clear.hidden = !str
  for (const item of drawings) {
    const visible = names.includes(item.dataset.art)
    item.setAttribute("aria-hidden", String(!visible))
    item.tabIndex = visible ? 0 : -1
    item.setAttribute(
      "aria-label",
      item.dataset.art === str
        ? "Show all drawings"
        : "Select " + item.dataset.art + ".svg"
    )
  }
  one("#empty").hidden = names.length !== 0
  if (mode === "live")
    report.textContent = names.length
      ? names.map((n) => n + ".svg").join(", ")
      : "No drawings found"
}
function paint() {
  const both = desk.dataset.view === "both"
  for (const [pet, item] of atlas) {
    const quick = (pet.id === "tuft") !== swap.checked
    const pose = cat.sample(seconds, quick, custom?.[Number(quick)])
    const { c, w, h, small } = item
    c.clearRect(0, 0, w, h)
    const unit = Math.min(w / 316, h / 284)
    drawPet(
      c,
      pet.id,
      pose,
      w / 2,
      h / 2 + 25 * unit,
      unit,
      both && pet.id === "cat",
      !both || compact.matches,
      small
    )
  }
}
function measure() {
  atlas.clear()
  const ratio = Math.max(1.5, Math.min(devicePixelRatio, 3))
  for (const pet of pets) {
    const cv = pet.querySelector("canvas")
    const box = cv.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const w = Math.round(box.width * ratio),
      h = Math.round(box.height * ratio)
    if (cv.width !== w) cv.width = w
    if (cv.height !== h) cv.height = h
    atlas.set(pet, { w, h, c: cv.getContext("2d"), small: box.width < 130 })
  }
  paint()
}
function choose(view) {
  const replay = mode === "idle" && moving && desk.dataset.view !== view
  desk.dataset.view = view
  for (const b of views)
    b.setAttribute("aria-pressed", String(b.dataset.view === view))
  for (const pet of pets) {
    const title =
      view === "both"
        ? "See " + pet.querySelector("span").textContent + " at desk size"
        : "See both together"
    pet.setAttribute("aria-label", title)
    pet.title = title
  }
  measure()
  if (replay) restart(1.05)
}
function toolbar() {
  const word = moving ? "Pause" : "Play"
  transport.querySelector("span").textContent = word
  transport
    .querySelector("use")
    .setAttribute("href", moving ? "#pause" : "#play")
  transport.setAttribute("aria-label", word + " motion")
  desk.classList.toggle("paused", !moving)
  const hints = {
    demo: "Type in the search box to take over.",
    idle: "Tap the search box to wake them.",
    live: "Try “mooon”, then remove one “o”.",
  }
  guide.textContent = hints[mode]
}
function updateDemo() {
  const [, text, mark = false] = cat.textAt(seconds)
  if (text !== term || mark !== selection) showResults(text, mark)
  if (seconds >= cat.length) takeOver("idle")
}
function tick(now) {
  frame = 0
  if (!moving || document.hidden) return
  if (last !== null) seconds += Math.min(0.08, (now - last) / 1000)
  last = now
  if (mode === "demo") updateDemo()
  paint()
  frame = requestAnimationFrame(tick)
}
function sync() {
  if (frame) cancelAnimationFrame(frame)
  last = null
  frame = 0
  paint()
  toolbar()
  if (moving && !document.hidden) frame = requestAnimationFrame(tick)
}
function restart(t = 0) {
  query.blur()
  mode = "demo"
  moving = true
  seconds = t
  custom = null
  const [, str, mark] = cat.textAt(t)
  showResults(str, mark)
  sync()
}
function takeOver(next = "live") {
  if (mode === next) return
  if (mode === "demo")
    custom = [cat.track(seconds, false), cat.track(seconds, true)]
  mode = next
  showResults(term)
  toolbar()
}
function react(kind) {
  custom = custom.map((cue, i) => ({
    at: seconds,
    kind,
    pose: cat.sample(seconds, Boolean(i), cue),
  }))
  if (!moving) seconds += kind === "rest" ? 1.95 : 1.04
}
function listen() {
  takeOver()
  const old = custom[0]
  if (term || !["rest", "peek"].includes(old.kind) || seconds - old.at < 2.1)
    return
  react("peek")
  paint()
}
function onSearch(value) {
  const was = term
  takeOver()
  const kind = cat.cueFor(was, value)
  const old = custom[0]
  const age = seconds - old.at
  const repeat = kind === old.kind && (kind === "snag" || age < 2.1)
  const correcting = kind === "look" && old.kind === "return" && age < 2.2
  if (!repeat && !correcting) react(kind)
  showResults(value)
  paint()
}
function clearSearch() {
  query.value = ""
  onSearch("")
  query.focus({ preventScroll: true })
}
query.addEventListener("focus", listen)
query.addEventListener("click", listen)
query.addEventListener("input", () => onSearch(query.value))
query.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault()
    clearSearch()
  }
  if (e.key === "Enter" && !e.isComposing) query.blur()
})
clear.addEventListener("click", clearSearch)
for (const button of drawings)
  button.addEventListener("click", () => {
    query.value = query.value === button.dataset.art ? "" : button.dataset.art
    onSearch(query.value)
  })
for (const button of views)
  button.addEventListener("click", () => choose(button.dataset.view))
for (const pet of pets)
  pet.addEventListener("click", () =>
    choose(desk.dataset.view === "both" ? pet.id : "both")
  )
transport.addEventListener("click", () => {
  moving = !moving
  sync()
})
one("#restart").addEventListener("click", () => restart())
swap.addEventListener("change", () => {
  if (moving && mode !== "live") {
    restart(1.05)
  } else {
    if (moving) custom = custom.map((cue) => ({ ...cue, at: seconds }))
    paint()
  }
  report.textContent = swap.checked
    ? "Cat springs up. Tuft takes a second look."
    : "Tuft springs up. Cat takes a second look."
})
document.addEventListener("keydown", (e) => {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.matches("button,input,select,a")
  )
    return
  if (e.key === " ") {
    e.preventDefault()
    transport.click()
  }
  if (e.key === "Escape") choose("both")
})
document.addEventListener("visibilitychange", sync)
new ResizeObserver(measure).observe(desk)
window.addEventListener("resize", measure)
compact.addEventListener("change", measure)
reduced.addEventListener("change", () => {
  moving = !reduced.matches
  sync()
})
choose(["cat", "tuft"].includes(params.get("pet")) ? params.get("pet") : "both")
showResults("")
sync()

function drawPet(
  ctx,
  shape,
  pose,
  x,
  y,
  unit,
  facingRight,
  perched = false,
  small = unit < 0.34
) {
  const p = facingRight ? { ...pose } : cat.mirror(pose)
  if (perched) {
    p.y += 6.1 * clamp(Math.abs(p.x) / 11)
    p.tilt -= Math.sign(p.x) * 2.1 * clamp(Math.abs(p.x) / 11)
    p.lift += 47 * Math.sin((p.tilt * Math.PI) / 180) ** 2
  }
  paintPet(ctx, shape, p, x, y, unit, { tiny: small })
}
