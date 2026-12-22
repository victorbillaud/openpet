import { mkdirSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  agentChannels,
  attentionChannels,
  reflexChannels,
  type Frame,
} from "@openpet/contract"
import {
  fixtureNames,
  loadFixture,
  momentsOf,
  replay,
} from "../tests/replay/replay.ts"
import { creature } from "./creature.ts"
import { labelOf, lanes } from "./lanes.ts"
import { rowOf } from "./web/marks.ts"

const out = new URL("../plots/", import.meta.url)
const width = 1200
const chart = { top: 30, height: 240 }
const laneHeight = 14
const shared = { height: 26, gap: 8, color: "#2b6cb0" }
const sharedChannels = Object.entries({
  ...agentChannels,
  ...reflexChannels,
  ...attentionChannels,
})
const left = 150
const maxPoints = 2400

const lines = [
  { channel: "affect.pleasantness", color: "#2f7d4f" },
  { channel: "affect.energy", color: "#c2551c" },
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
  const replayed = replay(creature, fixture, 7)
  const { frames, events, sent, dropped, tickHz } = replayed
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
  const textTop = lanesTop + lanes.length * laneHeight
  const momentsTop = textTop + laneHeight + 10
  const clipsTop = momentsTop + momentLanes.length * laneHeight
  const sharedTop = clipsTop + laneHeight + 14
  const height =
    sharedTop + sharedChannels.length * (shared.height + shared.gap)
  const buckets = Array.from(
    { length: Math.ceil(frames.length / every) },
    (_, i) => frames.slice(i * every, (i + 1) * every)
  )
  // Each bucket's lowest and highest frame, so a long session keeps its blinks.
  const pointsOf = (channel: string, yOf: (value: number) => number) =>
    buckets
      .flatMap((bucket) => {
        const valueOf = (frame: Frame) => frame.channels[channel]!
        const low = bucket.reduce((a, b) => (valueOf(b) < valueOf(a) ? b : a))
        const high = bucket.reduce((a, b) => (valueOf(b) > valueOf(a) ? b : a))
        const ends = low.tick < high.tick ? [low, high] : [high, low]
        return ends.map(
          (frame) =>
            `${x(frame.tick).toFixed(1)},${yOf(valueOf(frame)).toFixed(1)}`
        )
      })
      .join(" ")

  const polylines = lines.map(
    ({ channel, color }) =>
      `<polyline fill="none" stroke="${color}" stroke-width="1.5" points="${pointsOf(channel, y)}"/>`
  )
  const legend = lines.map(
    ({ channel, color }, i) =>
      `<text x="${left + i * 180}" y="18" fill="${color}">${channel}</text>`
  )
  const axis = [1, 0.5, 0, -0.5, -1].map(
    (value) =>
      `<line x1="${left}" x2="${width - 20}" y1="${y(value)}" y2="${y(value)}" stroke="${value === 0 ? "#999" : "#e3e3e3"}"/>` +
      `<text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value}</text>`
  )
  const seconds = (frames.length - 1) / tickHz
  const inMinutes = seconds >= 120
  const everySeconds = inMinutes ? 60 * Math.ceil(seconds / 1200) : 5
  const timeTicks = Array.from(
    { length: Math.floor(seconds / everySeconds) + 1 },
    (_, i) => i * everySeconds
  ).map(
    (at) =>
      `<text x="${x(at * tickHz)}" y="${chart.top + chart.height + 16}" text-anchor="middle">${inMinutes ? `${at / 60} min` : `${at} s`}</text>`
  )
  const laneRows = lanes.map((type, i) => {
    const rowY = lanesTop + i * laneHeight
    const marks = sent
      .filter((input) => rowOf(input) === i)
      .map(({ tick, event, intent }) => {
        const mark = `<line x1="${x(tick).toFixed(1)}" x2="${x(tick).toFixed(1)}" y1="${rowY}" y2="${rowY + laneHeight - 3}" stroke="${type === "tool.failed" ? "#b3261e" : "#555"}"/>`
        const label = intent
          ? labelOf(intent)
          : event && "agent" in event && event.agent
        return label
          ? `${mark}<text x="${(x(tick) + 2).toFixed(1)}" y="${rowY + 9}" font-size="8">${label}</text>`
          : mark
      })
    return `<text x="${left - 8}" y="${rowY + 10}" text-anchor="end">${type}</text>${marks.join("")}`
  })
  const textRow =
    `<text x="${left - 8}" y="${textTop + 10}" text-anchor="end">text shown</text>` +
    sent
      .filter((input) => "shown" in input)
      .map(
        ({ tick }) =>
          `<rect x="${x(tick).toFixed(1)}" y="${textTop + 2}" width="2" height="${laneHeight - 6}" fill="#555"/>`
      )
      .join("")
  const clipRow =
    `<text x="${left - 8}" y="${clipsTop + 10}" text-anchor="end" fill="#b0306a">clip event</text>` +
    events
      .map(({ tick, event }) => {
        if (event.kind !== "clip") return ""
        const { name: clip, size, lengthMs } = event.payload
        const end = x(tick + (lengthMs * tickHz) / 1000)
        return (
          `<rect x="${x(tick).toFixed(1)}" y="${clipsTop}" width="${(end - x(tick)).toFixed(1)}" height="${laneHeight - 3}" fill="#b0306a"/>` +
          `<text x="${(end + 3).toFixed(1)}" y="${clipsTop + 10}" font-size="9" fill="#b0306a">${clip}, size ${size.toFixed(2)}</text>`
        )
      })
      .join("")
  const sharedRows = sharedChannels.map(([channel, { range }], i) => {
    const [low, high] = range
    const top = sharedTop + i * (shared.height + shared.gap)
    const yOf = (value: number) =>
      top + ((high - value) * shared.height) / (high - low)
    const edges = range.map(
      (value) =>
        `<line x1="${left}" x2="${width - 20}" y1="${yOf(value)}" y2="${yOf(value)}" stroke="#e3e3e3"/>` +
        `<text x="${width - 16}" y="${yOf(value) + 4}" font-size="9" fill="#777">${value}</text>`
    )
    return (
      edges.join("") +
      `<text x="${left - 8}" y="${top + shared.height / 2 + 4}" text-anchor="end" fill="${shared.color}">${channel}</text>` +
      `<polyline fill="none" stroke="${shared.color}" stroke-width="1.2" points="${pointsOf(channel, yOf)}"/>`
    )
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
    `<title>${name}: the affect, the clips and the shared lines over engine ticks, demo creature, seed 7</title>`,
    `<rect width="100%" height="100%" fill="white"/>`,
    ...axis,
    ...timeTicks,
    ...polylines,
    ...legend,
    ...laneRows,
    textRow,
    ...momentRows,
    clipRow,
    ...sharedRows,
    `</svg>`,
  ].join("\n")
  const path = fileURLToPath(new URL(`${name}.svg`, out))
  writeFileSync(path, svg + "\n")
  console.log(path)
}
