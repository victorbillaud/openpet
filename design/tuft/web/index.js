import { sample, moments, duration } from "../src/scene.js"
import { clamp, ease, mix } from "../src/timing.js"
import { tour, size, fit, flat, type, save } from "./art.js"
import * as webgl from "../src/webgl.js"
import * as software from "../src/software.js"

const $ = (id) => document.getElementById(id)
const dark = matchMedia("(prefers-color-scheme: dark)")
const reduced = matchMedia("(prefers-reduced-motion: reduce)")
const buttons = [...document.querySelectorAll("#views button")]
const deck = $("deck"),
  orbit = $("orbit"),
  paper = $("paper"),
  terminal = $("terminal")
const ascii = $("ascii"),
  cutout = $("flat"),
  c = cutout.getContext("2d")
const timeline = $("time"),
  play = $("run"),
  action = $("action"),
  hint = $("hint")
const cinema = $("cinema"),
  video = cinema.querySelector("video"),
  downloads = $("downloads")
const local = location.protocol === "file:"
timeline.max = duration
if (local) {
  for (const file of downloads.querySelectorAll("a[download]")) {
    file.removeAttribute("download")
    file.removeAttribute("href")
  }
}
const query = new URLSearchParams(location.search)
const pose = Object.keys(moments).includes(query.get("pose"))
  ? query.get("pose")
  : null
const views = buttons.map((b) => b.dataset.view)
const hasTime = pose !== null || query.has("at")
let view = views.includes(query.get("view")) ? query.get("view") : "3d"
const readyTime = pose
  ? moments[pose]
  : query.has("at")
    ? clamp(Number(query.get("at")) || 0, 0, duration)
    : reduced.matches
      ? moments.catch
      : 0
let time = readyTime,
  playing = !hasTime && !reduced.matches
let small = query.has("small") && view === "ascii",
  tiny = false
let first = playing && view === "3d" && !query.has("angle")
const home = () => ({ yaw: 0, elevation: 7.5, bend: 0 })
let camera = first
  ? tour(time)
  : { ...home(), yaw: clamp(Number(query.get("angle")) || 0, -360, 360) }
let model,
  detail,
  slowFrames = 0,
  manual = query.has("angle"),
  turn = null,
  grab = null,
  velocity = 0
let budget = 1100,
  unit2d = 1,
  queued = 0,
  previous = 0,
  dirty = true
let backdrop = null,
  currentAction = "",
  lastSecond = -1
const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
const active = () => view === "3d" || view === "all"

function build(soft = false) {
  const target = $("model")
  if (!soft) {
    try {
      model = webgl.create(target)
    } catch (error) {
      console.warn(
        "Tuft could not start WebGL. Using software rendering.",
        error
      )
      model = null
    }
  }
  if (soft || !model) {
    const backup = target.cloneNode(false)
    target.replaceWith(backup)
    model = software.create(backup)
  } else {
    target.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault()
        if (model.canvas === target) {
          build(true)
          resize()
        } else detail = null
      },
      { once: true }
    )
  }
}
function resize() {
  const ratio = clamp(devicePixelRatio || 1, 1, 2.4)
  if (!orbit.hidden) {
    if (!model) build()
    const { w, h } = size(orbit.clientWidth, orbit.clientHeight)
    fit(
      model.canvas,
      w,
      h,
      Math.min(
        model.gl ? ratio : Math.max(1.6, ratio),
        (model.gl ? 1700 : budget) / Math.max(w, 1)
      )
    )
  }
  if (!paper.hidden) {
    const area = size(paper.clientWidth, paper.clientHeight)
    fit(cutout, area.w, area.h, ratio)
    unit2d = tiny ? (cutout.width / area.w) * 0.168 : cutout.width / 373
  }
  if (!terminal.hidden) {
    const area = size(terminal.clientWidth, terminal.clientHeight)
    ascii.style.fontSize =
      Math.max(1, (small && view === "ascii" ? 16.1 : 12.95) * area.unit) + "px"
  }
  request()
}
function label(button, text, id) {
  button.setAttribute("aria-label", text)
  button.title = text
  button.querySelector("use").setAttribute("href", "#" + id)
}
function state() {
  label(play, playing ? "Pause" : "Play", playing ? "pause" : "play")
  if (!playing && time === duration) label(play, "Play again", "play")
}
function secondary() {
  const off =
    manual &&
    (Math.abs(wrap(camera.yaw)) > 1 || Math.abs(camera.elevation - 7.5) > 1)
  const [text, id] = active()
    ? off
      ? ["Front", "front"]
      : ["Spin", "spin"]
    : view === "ascii"
      ? small
        ? ["Large", "large"]
        : ["Small", "small"]
      : tiny
        ? ["Large", "large"]
        : ["Desk size", "small"]
  if (currentAction === text) return
  currentAction = text
  action.querySelector("span").textContent = text
  label(action, text, id)
}
function message() {
  hint.replaceChildren()
  if (active()) {
    hint.textContent =
      view === "3d" ? "Drag Tuft to turn." : "Drag the 3D Tuft to turn."
  } else if (view === "ascii" && local) {
    hint.append(
      "Run ",
      $("cli").querySelector("code").cloneNode(true),
      " in this folder."
    )
  } else if (view === "ascii") {
    const link = document.createElement("a")
    link.href = $("cli").href
    link.download = "tuft.cjs"
    link.textContent = "Download the CLI"
    hint.append(link)
  } else {
    hint.textContent = "Move the playhead to hold a pose."
  }
}
function select(name, update = true) {
  view = name
  deck.dataset.view = name
  if (update && first) stopTour(true)
  if (!active()) {
    if (turn || grab) camera = home()
    turn = null
    velocity = 0
    grab = null
    orbit.classList.remove("grab")
  }
  for (const b of buttons)
    b.setAttribute("aria-pressed", String(b.dataset.view === view))
  paper.hidden = !["flat", "all"].includes(view)
  orbit.hidden = !active()
  terminal.hidden = !["ascii", "all"].includes(view)
  if (update && !local) {
    const url = new URL(location.href)
    url.searchParams.set("view", name)
    url.searchParams.delete("small")
    history.replaceState(null, "", url)
  }
  message()
  secondary()
  resize()
}
function paint() {
  const frame = sample(time)
  if (!orbit.hidden) {
    const high = ease((camera.elevation - 25) / 24)
    model.render(frame, {
      ...camera,
      dark: dark.matches,
      width: 380 + 26 * high,
      y: 24 - 15 * high,
    })
  }
  if (!paper.hidden) {
    const unit = tiny && view === "all" ? cutout.width / 373 : unit2d
    flat(c, frame, unit, dark.matches, tiny && view === "flat")
  }
  if (!terminal.hidden) type(ascii, frame, small && view === "ascii")
  secondary()
  timeline.value = time
  timeline.style.setProperty("--p", (time * 100) / duration + "%")
  const second = Math.floor(time)
  if (lastSecond !== second) {
    $("clock").textContent = "0:" + String(second).padStart(2, "0")
    timeline.setAttribute("aria-valuetext", second + " seconds of " + duration)
    lastSecond = second
  }
  dirty = false
}
function request() {
  dirty = true
  if (!queued && !document.hidden) queued = requestAnimationFrame(tick)
}
function tick(now) {
  queued = 0
  const dt = previous ? clamp((now - previous) / 1000, 0, 0.115) : 0
  previous = now
  if (backdrop || document.hidden) {
    previous = 0
    return
  }
  if (model && active() && (playing || turn) && dt > 0) {
    const late = dt > (model.gl ? 0.058 : 0.041)
    slowFrames = Math.max(0, slowFrames + (late ? 1 : -1))
    if (slowFrames >= 5 && model.gl) {
      detail = model
      build(true)
      slowFrames = 0
      resize()
    } else if (slowFrames >= 9 && !model.gl && model.canvas.width > 540) {
      budget = Math.max(540, Math.round(model.canvas.width * 0.7))
      slowFrames = 0
      resize()
    }
  }
  if (playing) {
    time += dt
    if (time >= duration) {
      time -= duration
      first = false
    }
    if (first) {
      camera = tour(time)
      if (time >= 6.65) stopTour(true)
    }
  }
  if (turn) {
    turn.age += dt
    const k = ease(turn.age / turn.length)
    camera.yaw = mix(turn.start.yaw, turn.to, k)
    camera.elevation =
      mix(turn.start.elevation, 7.5, k) +
      (turn.spin ? 8.6 * Math.sin(k * Math.PI) : 0)
    camera.bend = -0.128 * Math.sin(k * Math.PI)
    if (turn.age >= turn.length) {
      camera = home()
      turn = null
      manual = false
    }
  } else if (!grab && manual && Math.abs(velocity) > 0.18) {
    camera.yaw = wrap(camera.yaw + velocity * dt)
    velocity *= Math.exp(-dt * 8.15)
  }
  if (manual && !grab && !turn) {
    camera.bend = mix(
      camera.bend,
      clamp(-velocity / 2020, -0.17, 0.17),
      1 - Math.exp(-dt * 21)
    )
    if (Math.abs(camera.bend) < 0.0008) camera.bend = 0
  }
  if (dirty || playing || turn || manual) paint()
  if (
    playing ||
    turn ||
    Math.abs(velocity) > 0.18 ||
    (!grab && manual && camera.bend)
  )
    request()
  else previous = 0
}
function stopTour(reset = false) {
  first = false
  if (reset) {
    camera = home()
    manual = false
  }
}
function toggle() {
  if (!playing && time >= duration) time = 0
  playing = !playing
  state()
  request()
}
function seek(t) {
  playing = false
  time = clamp(t, 0, duration)
  if (first) stopTour(true)
  if (turn) {
    turn = null
    manual = true
  }
  state()
  request()
}
function replay() {
  time = 0
  first = view === "3d" && !reduced.matches
  manual = false
  turn = null
  velocity = 0
  camera = first ? tour(0) : home()
  playing = true
  state()
  request()
}
function rotate(spin) {
  stopTour()
  velocity = 0
  const yaw = wrap(camera.yaw)
  if (reduced.matches) {
    camera = { ...home(), yaw: spin ? 180 : 0 }
    manual = spin
    turn = null
  } else {
    const length = spin ? 2.54 : 0.25 + Math.abs(yaw) * 0.003
    turn = {
      age: 0,
      length,
      start: { ...camera, yaw },
      to: spin ? 360 : 0,
      spin,
    }
    manual = false
  }
  request()
}
function adjust(x, y) {
  camera.yaw = wrap(camera.yaw + x)
  camera.elevation = clamp(camera.elevation + y, 0, 49)
  manual = true
  request()
}
orbit.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return
  stopTour()
  turn = null
  grab = {
    x: e.clientX,
    y: e.clientY,
    at: e.timeStamp,
    startX: e.clientX,
    startY: e.clientY,
    id: e.pointerId,
  }
  velocity = 0
  orbit.setPointerCapture(e.pointerId)
  orbit.classList.add("grab")
  request()
})
orbit.addEventListener("pointermove", (e) => {
  if (grab?.id !== e.pointerId) return
  const dt = Math.max(0.012, (e.timeStamp - grab.at) / 1000)
  const span = parseFloat(model.canvas.style.width) || 360
  const dx = ((e.clientX - grab.x) * 298) / span
  const dy = ((e.clientY - grab.y) * -117) / span
  velocity = clamp(mix(velocity, dx / dt, 0.64), -396, 396)
  if (!reduced.matches) camera.bend = clamp(-velocity / 2020, -0.17, 0.17)
  adjust(dx, dy)
  Object.assign(grab, { x: e.clientX, y: e.clientY, at: e.timeStamp })
})
function release(e) {
  if (grab?.id !== e.pointerId) return
  const tap = Math.hypot(grab.startX - e.clientX, grab.startY - e.clientY) < 4
  if (e.timeStamp - grab.at > 83 || reduced.matches || e.type !== "pointerup")
    velocity = 0
  grab = null
  orbit.classList.remove("grab")
  if (e.type === "pointerup" && tap) rotate(false)
  request()
}
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  orbit.addEventListener(name, release)
orbit.addEventListener("keydown", (e) => {
  if (e.key === "Home") {
    e.preventDefault()
    rotate(false)
    return
  }
  const dir = {
    ArrowLeft: [-15, 0],
    ArrowRight: [15, 0],
    ArrowUp: [0, 6],
    ArrowDown: [0, -6],
  }[e.key]
  if (!dir) return
  e.preventDefault()
  stopTour()
  velocity = 0
  turn = null
  adjust(...dir)
})
window.addEventListener("keydown", (e) => {
  if (backdrop || e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey)
    return
  if (e.code === "Space" && !e.target.closest("button,a,input")) {
    e.preventDefault()
    toggle()
  }
  if (e.key.toLowerCase() === "r") replay()
  if (/^[1-7]$/.test(e.key)) {
    seek(Object.values(moments)[Number(e.key) - 1])
    $("report").textContent = "Paused at " + time.toFixed(1) + " seconds."
  }
})
for (const button of buttons)
  button.addEventListener("click", () => select(button.dataset.view))
play.addEventListener("click", toggle)
$("again").addEventListener("click", replay)
action.addEventListener("click", () => {
  if (active()) rotate(currentAction === "Spin")
  else {
    if (view === "flat") tiny = !tiny
    else small = !small
    secondary()
    resize()
  }
})
timeline.addEventListener("input", () => seek(timeline.valueAsNumber))
timeline.addEventListener("keydown", (e) => {
  const jump = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[
    e.key
  ]
  if (!jump) return
  e.preventDefault()
  seek(time + jump * (e.shiftKey ? 1 : 1 / 24))
})
function open(dialog) {
  backdrop = dialog
  dialog.showModal()
}
for (const dialog of [cinema, downloads]) {
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close()
  })
  dialog.addEventListener("close", () => {
    if (dialog === cinema) video.pause()
    backdrop = null
    previous = 0
    request()
  })
}
$("files").addEventListener("click", () => {
  $("format").textContent =
    view === "ascii"
      ? "Plain text"
      : view === "all"
        ? "Three versions in one PNG"
        : "PNG with transparent background"
  open(downloads)
})
$("film").addEventListener("click", (e) => {
  if (!cinema.showModal || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
    return
  e.preventDefault()
  if (!video.src) video.src = e.currentTarget.href
  video.currentTime = 0
  open(cinema)
  video.play().catch(() => video.focus())
})
$("save").addEventListener("click", async () => {
  $("save").disabled = true
  try {
    const { blob, name } = await save(
      view,
      sample(time),
      detail || model,
      camera,
      small
    )
    const link = document.createElement("a")
    link.download = name
    link.href = URL.createObjectURL(blob)
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    $("report").textContent = "Saved " + name
    downloads.close()
  } catch {
    $("format").textContent = "Couldn’t save this frame. Try again."
  } finally {
    $("save").disabled = false
    if (active()) paint()
  }
})
document.addEventListener("visibilitychange", () => {
  previous = 0
  if (!document.hidden) request()
  else if (backdrop === cinema) video.pause()
})
dark.addEventListener("change", request)
reduced.addEventListener("change", () => {
  if (reduced.matches) {
    turn = null
    velocity = 0
    stopTour(true)
    seek(time)
  }
})
const observer = new ResizeObserver(resize)
observer.observe(deck)
window.addEventListener("resize", resize)
select(view, false)
state()
request()
