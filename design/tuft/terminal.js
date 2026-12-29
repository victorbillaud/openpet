import { emitKeypressEvents } from "node:readline"
import { basename } from "node:path"
import { duration, moments, sample } from "./src/scene.js"
import * as ascii from "./src/ascii.js"

const poses = Object.keys(moments)

function frame(seconds = 0, { small = false } = {}) {
  if (!Number.isFinite(seconds)) throw TypeError("Expected seconds as a number")
  return ascii.text(sample(seconds), small)
}

function still(name = "hello", opts = {}) {
  if (!poses.includes(name))
    throw RangeError("Choose a pose from " + poses.join(", "))
  const lines = frame(moments[name], opts)
    .split("\n")
    .filter((line) => line.trim())
  const inset = Math.min(...lines.map((line) => line.search(/\S/)))
  return lines.map((line) => line.slice(inset).trimEnd()).join("\n")
}

export { duration, moments, frame, still }
if (import.meta.main) main(process.argv.slice(2))

function main(args) {
  const { stdin, stdout } = process
  const script = basename(process.argv[1])
  const help = [
    "Tuft  /  OpenPet",
    "",
    "  node " + script + "                   Play hide-and-seek",
    "  node " + script + " --small           Compact version",
    "  node " + script + " --pose peek       Print one still",
    "  node " + script + " --once            Play the scene once",
    "  node " + script + " --plain           Skip color",
    "",
    "  Poses  " + poses.join("  "),
    "",
    "  Space pauses, left and right step, R replays, S changes size.",
    "  C toggles color. Keys 1 to 7 pause at a pose. Q exits.",
    "  A pipe or a basic terminal gets a plain ASCII still.",
    "",
  ].join("\n")
  let pose = null,
    small = false,
    once = false,
    plain = false
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === "--help" || arg === "-h") return stdout.write(help)
    if (arg === "--small") small = true
    else if (arg === "--once") once = true
    else if (arg === "--plain" || arg === "--no-color") plain = true
    else if (arg === "--pose" && poses.includes(args[i + 1])) pose = args[++i]
    else {
      process.stderr.write(
        (arg === "--pose"
          ? "Choose one of " + poses.join(", ")
          : "Unknown option " + arg) + "\n"
      )
      process.exitCode = 2
      return
    }
  }
  if (pose || !stdin.isTTY || !stdout.isTTY || process.env.TERM === "dumb") {
    stdout.write(still(pose || "hello", { small }) + "\n")
    return
  }
  let color =
    !plain && !("NO_COLOR" in process.env) && stdout.getColorDepth() >= 8
  const now = () => Number(process.hrtime.bigint() / 1000000n) / 1000
  let base = 0,
    started = now(),
    paused = false,
    active = true
  let last = "",
    timer
  const esc = "\x1b["
  const reset = esc + "0m"
  const palette = [esc + "38;5;215m", esc + "1;39m", esc + "1;35m"]
  const elapsed = () => base + (paused ? 0 : now() - started)
  const move = (x, y) => esc + y + ";" + x + "H"
  const rawBefore = stdin.isRaw
  const footer = "Space pause   S size   Q quit"

  function ink(line, roles) {
    if (!color) return line
    let out = "",
      previous = -1
    for (let i = 0; i < line.length; i++) {
      const tag = roles[i]
      if (previous !== tag) {
        out += reset + palette[tag]
        previous = tag
      }
      out += line[i]
    }
    return out + reset
  }
  function show() {
    if (!active || stdout.writableNeedDrain) return
    const t = elapsed()
    if (once && t >= duration) return stop()
    const { columns: w, rows: h } = stdout
    const compact = small || w <= ascii.large.width || h < ascii.large.height
    const art = ascii.draw(sample(t), compact)
    const x = Math.max(1, 1 + Math.floor((w - art.w) / 2))
    const y = Math.max(1, 1 + Math.floor((h - art.h) / 2))
    let out = ""
    if (w > art.w && h >= art.h) {
      out = art.lines
        .map((line, i) => move(x, y + i) + ink(line, art.roles[i]))
        .join("")
      if (w > footer.length + 1 && h > art.h + 4) {
        const label = paused ? "Space play    S size   Q quit" : footer
        out +=
          move(1 + Math.floor((w - label.length) / 2), h - 1) +
          (color ? esc + "2m" : "") +
          label +
          reset
      }
    } else if (h && w >= 3) {
      const resize = `Resize to ${ascii.small.width + 1}x${ascii.small.height}  Q quit`
      const label = w >= resize.length ? resize : w >= 8 ? "Q quit" : "Q"
      out = move(1, 1) + label
    }
    if (out !== last) stdout.write((last ? "" : esc + "2J") + out)
    last = out
  }
  function clear() {
    last = ""
    show()
  }
  function seek(t, hold = paused) {
    base = ((t % duration) + duration) % duration
    started = now()
    paused = hold
  }
  function press(text, info) {
    if (!active) return
    const key = info?.sequence || text
    if (["q", "Q", "\x03", "\x04", "\x1b"].includes(key)) return stop()
    if (key === " ") seek(elapsed(), !paused)
    else if (key === "r" || key === "R") seek(0, false)
    else if (key === "s" || key === "S") {
      small = !small
      last = ""
    } else if (key === "c" || key === "C") color = !color
    else if (key === esc + "C" || key === esc + "D")
      seek(elapsed() + (key === esc + "C" ? 0.25 : -0.25), true)
    else if (/^[1-7]$/.test(key)) seek(moments[poses[Number(key) - 1]], true)
    show()
  }
  function stop() {
    if (!active) return
    active = false
    clearInterval(timer)
    stdout.off("resize", clear)
    stdin.off("keypress", press)
    stdin.pause()
    if (!stdin.destroyed) stdin.setRawMode(Boolean(rawBefore))
    stdout.write(reset + esc + "?25h" + esc + "?1049l")
  }
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP", "exit"])
    process.once(name, stop)
  process.once("uncaughtExceptionMonitor", stop)
  stdin.on("end", stop)
  stdout.on("resize", clear)
  stdin.setEncoding("utf8")
  stdin.setRawMode(true)
  emitKeypressEvents(stdin)
  stdin.on("keypress", press)
  stdout.write(esc + "?1049h" + esc + "?25l")
  show()
  timer = setInterval(() => {
    if (!paused) show()
  }, 1000 / 24)
}
