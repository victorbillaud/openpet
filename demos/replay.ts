import { mkdirSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  fixtureNames,
  loadFixture,
  momentsOf,
  replay,
} from "../tests/replay/replay.ts"
import { creature } from "./creature.ts"

const out = new URL("../plots/", import.meta.url)
const width = 1200
const chart = { top: 30, height: 240 }
const laneHeight = 14
const left = 150
const maxPoints = 2400

const lines = [
  { channel: "affect.pleasantness", color: "#2f7d4f" },
  { channel: "affect.energy", color: "#c2551c" },
]
const lanes = [
  "session.start",
  "turn.started",
  "turn.ended",
  "tool.started",
  "tool.succeeded",
  "tool.failed",
  "approval.requested",
  "approval.resolved",
  "feel",
]
const momentLanes = Object.keys(creature.moments ?? {}).sort()

const names = process.argv.slice(2)
const known = fixtureNames()
for (const name of names) {
  if (!known.includes(name)) {
    throw new Error(`No fixture named ${name}. Known: ${known.join(", ")}.`)
  }
}

mkdirSync(out, { recursive: true })
for (const name of names.length ? names : known) {
  const fixture = loadFixture(name)
  const { frames, sent, dropped, tickHz } = replay(creature, fixture, 7)
  const moments = momentsOf(creature, fixture, tickHz)
  for (const { atMs, tag, reason } of dropped) {
    console.error(
      `${name}: dropped ${tag} at ${atMs.toFixed(0)} ms (${reason})`
    )
  }
  const x = (tick: number) =>
    left + ((width - left - 20) * tick) / Math.max(1, frames.length - 1)
  const y = (value: number) => chart.top + ((1 - value) * chart.height) / 2
  const every = Math.ceil(frames.length / maxPoints)
  const lanesTop = chart.top + chart.height + 30
  const momentsTop = lanesTop + lanes.length * laneHeight + 10
  const height = momentsTop + momentLanes.length * laneHeight + 30

  const polylines = lines.map(({ channel, color }) => {
    const points = frames
      .filter((_, i) => i % every === 0 || i === frames.length - 1)
      .map(
        (frame) =>
          `${x(frame.tick).toFixed(1)},${y(frame.channels[channel]!).toFixed(1)}`
      )
      .join(" ")
    return `<polyline fill="none" stroke="${color}" stroke-width="1.5" points="${points}"/>`
  })
  const legend = lines.map(
    ({ channel, color }, i) =>
      `<text x="${left + i * 180}" y="18" fill="${color}">${channel}</text>`
  )
  const axis = [1, 0.5, 0, -0.5, -1].map(
    (value) =>
      `<line x1="${left}" x2="${width - 20}" y1="${y(value)}" y2="${y(value)}" stroke="${value === 0 ? "#999" : "#e3e3e3"}"/>` +
      `<text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value}</text>`
  )
  const minutes = Math.floor(frames.length / tickHz / 60)
  const timeTicks = Array.from({ length: minutes + 1 }, (_, m) => m)
    .filter((m) => m % Math.max(1, Math.ceil(minutes / 20)) === 0)
    .map(
      (m) =>
        `<text x="${x(m * 60 * tickHz)}" y="${chart.top + chart.height + 16}" text-anchor="middle">${m} min</text>`
    )
  const laneRows = lanes.map((type, i) => {
    const rowY = lanesTop + i * laneHeight
    const marks = sent
      .filter(({ event, intent }) => (event?.type ?? intent?.verb) === type)
      .map(({ tick, intent }) => {
        const mark = `<line x1="${x(tick).toFixed(1)}" x2="${x(tick).toFixed(1)}" y1="${rowY}" y2="${rowY + laneHeight - 3}" stroke="${type === "tool.failed" ? "#b3261e" : "#555"}"/>`
        return intent
          ? `${mark}<text x="${(x(tick) + 2).toFixed(1)}" y="${rowY + 9}" font-size="8">${intent.emotion} ${intent.level}</text>`
          : mark
      })
    return `<text x="${left - 8}" y="${rowY + 10}" text-anchor="end">${type}</text>${marks.join("")}`
  })
  const momentRows = momentLanes.map((moment, i) => {
    const rowY = momentsTop + i * laneHeight
    const marks = moments
      .filter((fired) => fired.name === moment)
      .map(
        ({ tick }) =>
          `<rect x="${(x(tick) - 2).toFixed(1)}" y="${rowY}" width="4" height="${laneHeight - 3}" fill="#6a3fb5"/>`
      )
    return `<text x="${left - 8}" y="${rowY + 10}" text-anchor="end" fill="#6a3fb5">${moment}</text>${marks.join("")}`
  })

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="sans-serif" font-size="11">`,
    `<title>${name}: affect over engine ticks, demo creature, seed 7</title>`,
    `<rect width="100%" height="100%" fill="white"/>`,
    ...axis,
    ...timeTicks,
    ...polylines,
    ...legend,
    ...laneRows,
    ...momentRows,
    `</svg>`,
  ].join("\n")
  const path = fileURLToPath(new URL(`${name}.svg`, out))
  writeFileSync(path, svg + "\n")
  console.log(path)
}
