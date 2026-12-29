import { draw } from "../src/flat.js"
import { duration, moments, sample } from "../src/scene.js"

const button = document.querySelector("button")
const canvas = document.querySelector("canvas")
const context = canvas.getContext("2d")
const dark = matchMedia("(prefers-color-scheme: dark)")
const reduced = matchMedia("(prefers-reduced-motion: reduce)")
const scale = canvas.width / 373

let playing = !reduced.matches
let time = playing ? 0 : moments.catch
let visible = false
let last
let request

function paint() {
  const { width, height } = canvas
  context.clearRect(0, 0, width, height)
  draw(
    context,
    sample(time),
    width / 2,
    height / 2 + 24 * scale,
    scale,
    dark.matches
  )
}

function tick(now) {
  time += (now - (last ?? now)) / 1000
  last = now
  if (time >= duration) {
    time = 0
    playing = false
    sync()
    return
  }
  paint()
  request = requestAnimationFrame(tick)
}

function sync() {
  cancelAnimationFrame(request)
  last = undefined
  button.title = playing ? "Pause hide-and-seek" : "Play hide-and-seek"
  button.setAttribute("aria-label", button.title)
  paint()
  if (playing && visible && !document.hidden)
    request = requestAnimationFrame(tick)
}

button.addEventListener("click", () => {
  playing = !playing
  sync()
})
dark.addEventListener("change", paint)
reduced.addEventListener("change", () => {
  if (reduced.matches) {
    time = moments.catch
    playing = false
    sync()
  }
})
document.addEventListener("visibilitychange", sync)
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  sync()
}).observe(canvas)
