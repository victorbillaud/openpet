import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { pathToFileURL } from "node:url"

/**
 * Provisional: the input log format isn't settled.
 * @typedef {[atMs: number, type: string] | [atMs: number, type: string, id: string] | [atMs: number, type: string, id: string, agent: string]} TimedEvent
 * @typedef {{ seconds: number, events: TimedEvent[] }} Fixture
 */

const tailSeconds = 30

const promptBlocks = new Set(["text", "image", "document"])

/**
 * The text of a typed message: a string, or blocks of text, images and
 * documents.
 * @param {unknown} content
 */
function textOf(content) {
  if (typeof content === "string") return content
  if (
    !Array.isArray(content) ||
    !content.every((block) => promptBlocks.has(block.type))
  ) {
    return undefined
  }
  return content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("")
}

/** @param {any} entry */
const isInterrupt = (entry) =>
  entry?.type === "user" &&
  !entry.isMeta &&
  textOf(entry.message?.content)?.startsWith("[Request interrupted") === true

/**
 * A typed prompt, a skill command or a task notification starts a turn. A
 * local command such as /clear and an interrupt notice get no reply.
 * @param {unknown} content
 */
function isPrompt(content) {
  const text = textOf(content)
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
 * The entries of a transcript that carry a time, compact summaries left out.
 * @param {string} transcript JSON Lines, one entry per line.
 * @returns {any[]}
 */
const entriesOf = (transcript) =>
  transcript
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .filter(
      (entry) => typeof entry.timestamp === "string" && !entry.isCompactSummary
    )

/** @param {any} entry */
const decidedByUser = (entry) =>
  typeof entry.permissionDecision?.source === "string" &&
  entry.permissionDecision.source.startsWith("user_")

/**
 * Reduces a Claude Code transcript, and its subagents' transcripts, to
 * lifecycle event types, times and renamed ids. No text, tool name, path or
 * exit code survives. A permission the user decided is an approval, the
 * user's stop is a cancel, and each subagent's transcript is one turn under
 * an agent of its own.
 * @param {string} transcript JSON Lines, one entry per line.
 * @param {string[]} [subagents] The subagents' transcripts, in any order.
 * @returns {Fixture}
 */
function reduceSession(transcript, subagents = []) {
  const entries = entriesOf(transcript)
  if (entries.length === 0) throw new Error("The transcript has no entries.")
  if (!entries.some((entry) => entry.subtype === "turn_duration")) {
    throw new Error(
      "The reducer needs a Claude Code CLI transcript, which marks each turn's end with turn_duration."
    )
  }
  const runs = subagents
    .map(entriesOf)
    .filter((run) => run.length > 0)
    .sort((a, b) => Date.parse(a[0].timestamp) - Date.parse(b[0].timestamp))
  let origin = Infinity
  for (const entry of [...entries, ...runs.flat()]) {
    origin = Math.min(origin, Date.parse(entry.timestamp))
  }
  /** @param {any} entry */
  const timeOf = (entry) => Date.parse(entry.timestamp) - origin

  /** @type {Map<string, string>} */
  const ids = new Map()
  /** @param {string} id */
  const rename = (id) => {
    if (!ids.has(id)) ids.set(id, `t${ids.size + 1}`)
    return /** @type {string} */ (ids.get(id))
  }
  /** The entry after each tool_use's entry. */
  const after = new Map()
  const ended = new Set()
  let turns = 0

  /** @type {TimedEvent[]} */
  const events = [[0, "session.start"]]
  /**
   * @param {number} at
   * @param {string} type
   * @param {string} id
   * @param {string | undefined} agent
   */
  const push = (at, type, id, agent) =>
    events.push(agent === undefined ? [at, type, id] : [at, type, id, agent])

  /**
   * Reads one entry's tool calls and results. A result the user stopped, a
   * rejection followed by an interrupt notice or a tool cut by the user's
   * interrupt while it ran, is a cancel. A permission the user decided asks
   * for approval when the call started, and so does a rejection with no
   * interrupt notice after it, a permission prompt answered No. Where the
   * result says whether the rejection came before the run or stopped it,
   * `toolDenialBeforeRun` or `toolCallEnded`, that decides instead: a
   * prompt answered No or Esc is a denial, a run the user stopped a cancel
   * with no approval, since no grant is recorded. A rejection
   * denies it when the result came. A grant has no time of its own, so it
   * comes with the entry after the call: provisional, from the slice 8a grill
   * (Q13). A permission rejected by settings, the classifier or a hook,
   * anything but the user, cancels the tool and asks for no approval.
   * @param {any[]} list
   * @param {number} index
   * @param {string | undefined} agent
   */
  const readTools = (list, index, agent) => {
    const entry = list[index]
    const at = timeOf(entry)
    const content = entry.message?.content
    if (!Array.isArray(content)) return
    if (entry.type === "assistant") {
      for (const block of content) {
        if (block.type !== "tool_use" || after.has(block.id)) continue
        after.set(block.id, { at, next: list[index + 1] ?? entry })
        push(at, "tool.started", rename(block.id), agent)
      }
      return
    }
    if (entry.type !== "user") return
    const rejected = entry.toolUseResult === "User rejected tool use"
    const beforeRun = entry.toolDenialBeforeRun === true
    const duringRun = entry.toolCallEnded === "stopped_during_run"
    const stopped =
      rejected && !beforeRun && (duringRun || isInterrupt(list[index + 1]))
    const refused = rejected && !stopped
    const asked = refused || decidedByUser(entry)
    const denied =
      refused || (asked && entry.permissionDecision.decision === "reject")
    const ruledOut = !asked && entry.permissionDecision?.decision === "reject"
    for (const block of content) {
      if (block.type !== "tool_result" || ended.has(block.tool_use_id)) {
        continue
      }
      ended.add(block.tool_use_id)
      const id = rename(block.tool_use_id)
      const call = after.get(block.tool_use_id)
      if (asked && call) {
        push(call.at, "approval.requested", id, agent)
        if (denied) push(at, "approval.denied", id, agent)
        else push(timeOf(call.next), "approval.granted", id, agent)
      }
      const cut =
        block.is_error &&
        textOf(block.content)?.startsWith("[Request interrupted by user") ===
          true
      const type =
        denied || ruledOut || (stopped && block.is_error) || cut
          ? "tool.cancelled"
          : block.is_error
            ? "tool.failed"
            : "tool.succeeded"
      push(at, type, id, agent)
    }
  }

  /** @type {string | undefined} */
  let openTurn
  entries.forEach((entry, index) => {
    if (entry.isSidechain) return
    const at = timeOf(entry)
    const content = entry.message?.content
    if (entry.type === "system" && entry.subtype === "turn_duration") {
      if (openTurn) events.push([at, "turn.ended", openTurn])
      openTurn = undefined
    } else if (isInterrupt(entry)) {
      if (openTurn) events.push([at, "turn.cancelled", openTurn])
      openTurn = undefined
    } else if (
      (entry.type === "user" && !entry.isMeta && isPrompt(content)) ||
      (isPeerMessage(entry) && !openTurn)
    ) {
      // Claude Code queues input typed mid-turn as attachments, so a prompt
      // finds a turn open only when that turn died without a turn_duration.
      // Ending it here keeps turns from overlapping.
      if (openTurn) events.push([at, "turn.ended", openTurn])
      openTurn = `turn${++turns}`
      events.push([at, "turn.started", openTurn])
    } else readTools(entries, index, undefined)
  })
  runs.forEach((run, i) => {
    const agent = `a${i + 1}`
    const turn = `turn${++turns}`
    push(timeOf(run[0]), "turn.started", turn, agent)
    run.forEach((_, index) => readTools(run, index, agent))
    const last = run.at(-1)
    const end = isInterrupt(last) ? "turn.cancelled" : "turn.ended"
    push(timeOf(last), end, turn, agent)
  })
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
  // Claude Code keeps a session's subagents beside its transcript.
  const folder = join(dirname(file), basename(file, ".jsonl"), "subagents")
  const subagents = existsSync(folder)
    ? readdirSync(folder)
        .filter((name) => /^agent-.*\.jsonl$/.test(name))
        .map((name) => readFileSync(join(folder, name), "utf8"))
    : []
  const fixture = reduceSession(readFileSync(file, "utf8"), subagents)
  process.stdout.write(formatFixture(fixture))
  console.error(summarize(fixture))
}

export { formatFixture, reduceSession, summarize }
