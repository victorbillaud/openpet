import { clamp } from "../../src/timing.js"
import * as smiles from "./smile-motion.js"
import * as sets from "./eyes.js"

const one = (selector) => document.querySelector(selector)
const faces = one("#faces")
const portrait = one("#detail canvas")
const transport = one("#transport")
const freeze = one("#freeze")
const slow = one("#slow")
const eyesOnly = one("#eyes-only")
const zoom = one("#zoom")
const report = one("#status")
const narrow = matchMedia("(max-width:680px) and (orientation:portrait)")
const reduced = matchMedia("(prefers-reduced-motion:reduce)")
const params = new URLSearchParams(location.search)
const variant = params.get("eyes")
const curves = sets.isCurveStudy(params)
const takes = curves ? sets.curves : sets.original
const lineup = one("#lineup")
const buttons = takes.map((eyes) => {
  const button = one("#take").content.firstElementChild.cloneNode(true)
  const description = document.createElement("span")
  description.id = "about-" + eyes
  description.className = "reader"
  description.textContent = smiles.descriptions[eyes]
  button.dataset.eyes = eyes
  button.setAttribute("aria-describedby", description.id)
  button.querySelector("span").textContent = smiles.labels[eyes]
  lineup.append(button)
  faces.append(description)
  return button
})
const canvases = Array.from(faces.querySelectorAll("canvas"))
if (curves) {
  one("#switch-set").href = "./smile.html"
  one("#switch-set").textContent = "First smiles"
  document.title = "OpenPet · Eye curves"
  one("h1 span").textContent = "Eye curves"
  faces.classList.add("curves")
  faces.setAttribute("aria-label", "The same smile with four eye movements")
}
eyesOnly.checked = params.get("mouth") === "off"
let selected = takes.includes(variant) ? variant : curves ? "arc" : "lift"
let closeUp = params.get("view") === "close"
let held = reduced.matches || params.get("hold") === "1"
let moving = !held
let clock = held ? smiles.peak : 1.04
let views = [],
  previous = null,
  request = 0

function paint() {
  for (const { c, w, h, y, unit, small, eyes } of views) {
    c.clearRect(0, 0, w, h)
    smiles.draw(c, eyes, clock, w / 2, y, unit, small, eyesOnly.checked)
  }
}
function measure() {
  const ratio = clamp(devicePixelRatio, 1.5, 3)
  views = []
  for (const canvas of canvases) {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) continue
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio)
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    const eyes = canvas === portrait ? selected : canvas.parentNode.dataset.eyes
    const large = canvas === portrait
    const unit = large
      ? Math.min(w / 238, h / 214)
      : curves
        ? Math.min(w / 263, h / 236)
        : Math.min(w / 316, h / 284)
    const y = h / 2 + unit * (large || curves ? 20 : 25)
    views.push({
      c: canvas.getContext("2d"),
      w,
      h,
      y,
      unit,
      small: width < 130,
      eyes,
    })
  }
  paint()
}
function view() {
  const focused = narrow.matches || closeUp
  const name = smiles.labels[selected]
  faces.classList.toggle("focused", focused)
  portrait.setAttribute("aria-label", name + " close-up")
  zoom.querySelector("span").textContent = focused
    ? curves
      ? "All four"
      : "All three"
    : "Close-up"
  zoom.querySelector("use").setAttribute("href", focused ? "#all" : "#look")
  for (const button of buttons) {
    const active = button.dataset.eyes === selected
    if (focused) button.setAttribute("aria-pressed", String(active))
    else button.removeAttribute("aria-pressed")
  }
  const play = one("#at-play"),
    work = one("#at-work")
  const query = "?eyes=" + selected + (curves ? "&set=curves" : "")
  play.href = "./play.html" + query + (curves ? "&start=smile" : "")
  work.href = "./work.html" + query + "&start=smile"
  play.title = name + " at play"
  work.title = name + " at work"
  measure()
}
function step(now) {
  request = 0
  if (!moving || document.hidden) return
  if (previous !== null) {
    const dt = clamp((now - previous) / 1000, 0, 0.08)
    clock = (clock + dt * (slow.checked ? 0.5 : 1)) % smiles.duration
  }
  previous = now
  paint()
  request = requestAnimationFrame(step)
}
function sync() {
  if (request) cancelAnimationFrame(request)
  previous = null
  request = 0
  transport.title = moving ? "Pause" : "Play"
  transport.setAttribute("aria-label", transport.title)
  transport
    .querySelector("use")
    .setAttribute("href", moving ? "#pause" : "#play")
  freeze.setAttribute("aria-pressed", String(held))
  freeze.querySelector("span").textContent = held ? "Resume" : "Hold smile"
  paint()
  if (moving && !document.hidden) request = requestAnimationFrame(step)
}
function hold(value) {
  held = value
  moving = !held
  if (held) clock = smiles.peak
  report.textContent = held ? "Paused at the widest smile." : "Playing."
  sync()
}
for (const button of buttons) {
  button.addEventListener("click", () => {
    const next = button.dataset.eyes
    if (!narrow.matches) closeUp = next !== selected || !closeUp
    selected = next
    view()
  })
}
eyesOnly.addEventListener("change", () => {
  report.textContent = eyesOnly.checked ? "Mouth hidden." : "Full face."
  paint()
})
zoom.addEventListener("click", () => {
  closeUp = !closeUp
  view()
})
freeze.addEventListener("click", () => hold(!held))
transport.addEventListener("click", () => {
  held = false
  moving = !moving
  report.textContent = moving ? "Playing." : "Paused."
  sync()
})
one("#replay").addEventListener("click", () => {
  clock = 0
  hold(false)
})
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === "Escape" && closeUp && !narrow.matches) {
    closeUp = false
    view()
  }
  if (event.key === " " && !event.target.matches("a,button,input")) {
    event.preventDefault()
    transport.click()
  }
})
document.addEventListener("visibilitychange", sync)
narrow.addEventListener("change", view)
reduced.addEventListener("change", () => hold(reduced.matches))
const observer = new ResizeObserver(measure)
for (const canvas of canvases) observer.observe(canvas)
view()
sync()
