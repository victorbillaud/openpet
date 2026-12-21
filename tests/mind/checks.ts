import nunjucks from "nunjucks"
import type { Emotion, Intents } from "@openpet/core"
import { creature } from "../../demos/creature.ts"
import type { RecordedTask } from "./corpus.ts"
import { inspectReply } from "./cues.ts"
import { compareLengths } from "./length.ts"

const opposites: Record<RecordedTask["outcome"], readonly Emotion[]> = {
  success: ["puzzled", "concerned"],
  failure: ["pleased"],
  neutral: [],
}

type Position = ReturnType<typeof inspectReply>["cues"][number] & {
  task: string
  repetition: number
}

function measure(
  tasks: readonly RecordedTask[],
  condition: "baseline" | "prompted",
  intents: Intents
) {
  const counts = {
    replies: 0,
    empty: 0,
    valid: 0,
    attempts: 0,
    leaks: 0,
    repeatedFeel: 0,
    tagged: 0,
    mapped: 0,
    both: 0,
    either: 0,
    anyEmoji: 0,
    multiple: 0,
    opposite: 0,
    caseVariants: 0,
    doubleOpen: 0,
    inCode: 0,
    dropped: { malformed: 0, undeclared: 0, unclosed: 0, "unknown level": 0 },
    byOutcome: {
      success: { feel: 0, look: 0, do: 0 },
      failure: { feel: 0, look: 0, do: 0 },
      neutral: { feel: 0, look: 0, do: 0 },
    },
    cues: [] as Position[],
  }
  const lengths = tasks.map((task) => {
    const replies = task.replies.filter(
      (reply) => reply.condition === condition
    )
    return replies.map(({ text: raw }, index) => {
      const reply = inspectReply(raw, intents)
      const { accepted, cues, leaks, openings } = reply
      const tagged = cues.some((cue) => "tag" in cue)
      const mapped = cues.some((cue) => "emoji" in cue)
      counts.replies++
      if (!reply.stripped.trim()) counts.empty++
      counts.valid += accepted.length
      counts.attempts += cues.length
      counts.leaks += leaks
      if (tagged) counts.tagged++
      if (mapped) counts.mapped++
      if (tagged && mapped) counts.both++
      if (cues.length) counts.either++
      if (reply.anyEmoji) counts.anyEmoji++
      if (cues.length > 1) counts.multiple++
      if (cues.filter((cue) => cue.verb === "feel").length > 1)
        counts.repeatedFeel++
      for (const intent of accepted) {
        if (
          intent.verb === "feel" &&
          opposites[task.outcome].includes(intent.emotion)
        )
          counts.opposite++
      }
      for (const match of openings) {
        if (match[0] !== match[0].toLowerCase()) counts.caseVariants++
        if (raw[match.index - 1] === "<") counts.doubleOpen++
      }
      for (const cue of cues) {
        if (cue.code) counts.inCode++
        if (cue.status !== "accepted" && cue.status !== "leaked")
          counts.dropped[cue.status]++
        counts.byOutcome[task.outcome][cue.verb]++
        counts.cues.push({ task: task.id, repetition: index + 1, ...cue })
      }
      return { kept: reply.kept.length, stripped: reply.stripped.length }
    })
  })
  return { counts, lengths }
}

export function score(
  tasks: readonly RecordedTask[],
  intents: Intents = creature.intents ?? {}
) {
  const { counts: prompted, lengths: p } = measure(tasks, "prompted", intents)
  const { counts: baseline, lengths: b } = measure(tasks, "baseline", intents)
  const failures: string[] = []
  if (prompted.leaks) failures.push("leaks")
  if (prompted.repeatedFeel) failures.push("repeated feel")
  if (prompted.opposite) failures.push("opposite feel")
  if (prompted.empty || baseline.empty) failures.push("empty reply")
  const validity = !prompted.attempts
    ? "unassessed"
    : prompted.valid * 100 >= prompted.attempts * 95
      ? "met"
      : "missed"
  const frequency = prompted.either * 3 <= prompted.replies ? "met" : "missed"
  const added =
    (prompted.mapped / prompted.replies - baseline.mapped / baseline.replies) *
    100
  const mappedShare = { added, target: added <= 0 ? "met" : "missed" }
  const aa = baseline.empty
    ? undefined
    : compareLengths(b.map((row) => row[1]!.stripped / row[0]!.stripped))
  const paired = (shown: "kept" | "stripped") =>
    baseline.empty || prompted.empty
      ? undefined
      : compareLengths(
          p.map(
            (row, i) =>
              (row[0]![shown] + row[1]![shown]) /
              (b[i]![0]![shown] + b[i]![1]![shown])
          )
        )
  return {
    prompted,
    baseline,
    failures,
    validity,
    frequency,
    mappedShare,
    length: paired("stripped"),
    keptLength: paired("kept"),
    aa,
  }
}

const templates = new nunjucks.Environment(
  new nunjucks.FileSystemLoader(import.meta.dirname),
  { autoescape: false, throwOnUndefined: true, trimBlocks: true }
)

export function report(result: ReturnType<typeof score>) {
  const { prompted, baseline } = result
  const diagnostics = Object.entries({ prompted, baseline }).map(
    ([condition, { cues, byOutcome, ...totals }]) => ({
      condition,
      totals,
      byOutcome,
      cues,
    })
  )
  return templates.render("report.njk", { ...result, diagnostics }).trimEnd()
}
