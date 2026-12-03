import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

/**
 * Provisional: the input log format isn't settled.
 * @typedef {[atMs: number, type: string] | [atMs: number, type: string, id: string]} TimedEvent
 * @typedef {{ seconds: number, events: TimedEvent[] }} Fixture
 */

const tailSeconds = 30

/**
 * A typed prompt, a skill command or a task notification starts a turn. A
 * local command such as /clear and an interrupt notice get no reply.
 * @param {unknown} content
 */
function isPrompt(content) {
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content) &&
          content.every((block) => block.type === "text")
        ? content.map((block) => block.text).join("")
        : undefined
  if (text === undefined) return false
  return !/^(<command-name>|<local-command-|\[Request interrupted)/.test(text)
}

/**
 * A message from another Claude session is meta, yet it starts a turn when
 * none is open. Arriving mid-turn, it joins the open one.
 * @param {any} entry
 */
const isPeerMessage = (entry) =>
  entry.type === "user" &&
  entry.isMeta === true &&
  entry.origin?.kind === "peer" &&
  entry.promptSource === "system" &&
  typeof entry.message?.content === "string"

/**
 * Reduces a Claude Code transcript to lifecycle event types, times and
 * renamed ids. No text, tool name, path or exit code survives.
 * @param {string} transcript JSON Lines, one entry per line.
 * @returns {Fixture}
 */
function reduceSession(transcript) {
  const entries = transcript
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .filter((entry) => typeof entry.timestamp === "string")
  if (entries.length === 0) throw new Error("The transcript has no entries.")
  const origin = Date.parse(entries[0].timestamp)

  /** @type {Map<string, string>} */
  const ids = new Map()
  /** @param {string} id */
  const rename = (id) => {
    if (!ids.has(id)) ids.set(id, `t${ids.size + 1}`)
    return /** @type {string} */ (ids.get(id))
  }
  const started = new Set()
  const ended = new Set()
  let turnOpen = false

  /** @type {TimedEvent[]} */
  const events = [[0, "session.start"]]
  for (const entry of entries) {
    if (entry.isSidechain) continue
    const at = Date.parse(entry.timestamp) - origin
    const content = entry.message?.content
    if (entry.type === "system" && entry.subtype === "turn_duration") {
      events.push([at, "turn.ended"])
      turnOpen = false
    } else if (
      (entry.type === "user" && !entry.isMeta && isPrompt(content)) ||
      (isPeerMessage(entry) && !turnOpen)
    ) {
      events.push([at, "turn.started"])
      turnOpen = true
    } else if (entry.type === "assistant" && Array.isArray(content)) {
      for (const block of content) {
        if (block.type !== "tool_use" || started.has(block.id)) continue
        started.add(block.id)
        events.push([at, "tool.started", rename(block.id)])
      }
    } else if (entry.type === "user" && Array.isArray(content)) {
      for (const block of content) {
        if (block.type !== "tool_result" || ended.has(block.tool_use_id)) {
          continue
        }
        ended.add(block.tool_use_id)
        const type = block.is_error ? "tool.failed" : "tool.succeeded"
        events.push([at, type, rename(block.tool_use_id)])
      }
    }
  }
  events.sort((a, b) => a[0] - b[0])
  const last = /** @type {TimedEvent} */ (events.at(-1))
  return { seconds: Math.ceil(last[0] / 1000) + tailSeconds, events }
}

/** @param {Fixture} fixture */
function summarize({ seconds, events }) {
  /** @type {Record<string, number>} */
  const counts = {}
  let streak = 0
  let longestStreak = 0
  let longestGap = 0
  let previous = 0
  for (const [at, type] of events) {
    counts[type] = (counts[type] ?? 0) + 1
    if (type === "tool.failed")
      longestStreak = Math.max(longestStreak, ++streak)
    if (type === "tool.succeeded") streak = 0
    longestGap = Math.max(longestGap, at - previous)
    previous = at
  }
  return [
    `${seconds} s, ${events.length} events`,
    ...Object.entries(counts).map(([type, count]) => `${type}: ${count}`),
    `longest error streak: ${longestStreak}`,
    `longest gap: ${(longestGap / 1000).toFixed(1)} s`,
  ].join("\n")
}

/** @param {Fixture} fixture */
function formatFixture({ seconds, events }) {
  const lines = events.map(
    (event) => `    [${event.map((part) => JSON.stringify(part)).join(", ")}]`
  )
  return `{\n  "seconds": ${seconds},\n  "events": [\n${lines.join(",\n")}\n  ]\n}\n`
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = process.argv[2]
  if (!file) {
    console.error("Usage: node scripts/reduce-session.mjs <transcript.jsonl>")
    process.exit(1)
  }
  const fixture = reduceSession(readFileSync(file, "utf8"))
  process.stdout.write(formatFixture(fixture))
  console.error(summarize(fixture))
}

export { formatFixture, reduceSession, summarize }
