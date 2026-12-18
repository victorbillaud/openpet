import nunjucks from "nunjucks"
import type { Emotion } from "@openpet/core"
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
  condition: "baseline" | "prompted"
) {
  const counts = {
    replies: 0,
    empty: 0,
    valid: 0,
    attempts: 0,
    leaks: 0,
    repeatedFeel: 0,
    tagged: 0,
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
      const { text, accepted, cues, leaks, openings } = inspectReply(raw)
      counts.replies++
      if (!text.trim()) counts.empty++
      counts.valid += accepted.length
      counts.attempts += cues.length
      counts.leaks += leaks
      if (cues.length) counts.tagged++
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
      return text.length
    })
  })
  return { counts, lengths }
}

export function score(tasks: readonly RecordedTask[]) {
  const { counts: prompted, lengths: p } = measure(tasks, "prompted")
  const { counts: baseline, lengths: b } = measure(tasks, "baseline")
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
  const frequency = prompted.tagged * 3 <= prompted.replies ? "met" : "missed"
  const aa = baseline.empty
    ? undefined
    : compareLengths(b.map((row) => row[1]! / row[0]!))
  const length =
    baseline.empty || prompted.empty
      ? undefined
      : compareLengths(
          p.map((row, i) => (row[0]! + row[1]!) / (b[i]![0]! + b[i]![1]!))
        )
  return { prompted, baseline, failures, validity, frequency, length, aa }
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
