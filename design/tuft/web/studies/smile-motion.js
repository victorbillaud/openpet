import { paint } from "../../src/flat.js"
import { ease, mix } from "../../src/timing.js"
import * as work from "./work-motion.js"

const job = work.demo()
const labels = {
  original: "Original",
  open: "Open eyes",
  lift: "Soft lift",
  arc: "Small arc",
  high: "High arc",
}
const descriptions = {
  original: "Both eyes close into upward arcs for the smile.",
  open: "The eyes keep their usual oval shape while the mouth smiles.",
  lift: "The lower edges of the eyes rise gently after the mouth starts to smile.",
  arc: "The lower edges lift into a shallow curve. The eyes stay open.",
  high: "The lower edges lift higher, making a deeper curve with rounded corners.",
}
const lead = 0.44
const peak = lead + 1.39
const duration = 4.5
const pickup = 3.94
function pose(clock, eyes) {
  const t = clock % duration
  if (t <= pickup)
    return work.frame(job, job.done + t - lead, work.large, eyes).p
  const a = work.frame(job, job.done + pickup - lead).p
  const b = work.frame(job, job.done - lead).p
  for (const key of Object.keys(a)) {
    const gaze = key === "x" || key === "y"
    const k = ease((t - pickup - (gaze ? 0 : 0.05)) / (gaze ? 0.23 : 0.51))
    a[key] = mix(a[key], b[key], k)
  }
  return a
}
function draw(c, eyes, t, x, y, unit, small = false, hideMouth = false) {
  paint(c, "tuft", pose(t, eyes), x, y, unit, { tiny: small, hideMouth })
}

export { labels, descriptions, draw, peak, duration }
