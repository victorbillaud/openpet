import type { AttentionTarget, Emotion, Intent, Intents } from "@openpet/core"
import { levels } from "./parser.ts"

const rules = {
  feel: "feel expresses the tone your reply gives the user about the work. Use at most one feel per reply.",
  look: "look directs attention.",
  do: "do requests a clip.",
} satisfies Record<Intent["verb"], string>

const replies = {
  pleased: "All tests passed.",
  curious: "What happens with an empty file?",
  puzzled: "The two counts disagree.",
  concerned: "The backup failed.",
  hesitant: "We may need another check first.",
  calm: "The build is running as expected.",
} satisfies Record<Emotion, string>

const looks = {
  user: "Which file should I open?",
  work: "I'll check the logs.",
  away: "Let's pause here.",
} satisfies Record<AttentionTarget, string>

function choices(names: readonly string[] | undefined) {
  return [...new Set(names)].join(", ")
}

/** @experimental System prompt for the loaded creature. Empty when it declares no intents. */
export function contractPrompt(intents?: Intents): string {
  const lines: string[] = []
  const emotion = intents?.feel?.[0]
  const target = intents?.look?.[0]
  const clip = intents?.do?.[0]
  if (emotion) {
    lines.push(
      `${rules.feel} Choose ${choices(intents.feel)}. Choose a level of ${Object.keys(levels).join(", ")}.`,
      `<feel ${emotion} clearly/>${replies[emotion]}`
    )
  }
  if (target) {
    lines.push(
      `${rules.look} Choose ${choices(intents.look)}.`,
      `${looks[target]}<look ${target}/>`
    )
  }
  if (clip) {
    lines.push(
      `${rules.do} Choose ${choices(intents.do)}.`,
      `Here is <do ${clip}/>the result.`
    )
  }
  if (!lines.length) return ""
  return [
    "Compose your response exactly as you would without these instructions. Preserve its content, structure, detail and length.",
    "",
    "You may annotate an exceptional moment with a cue for the creature. Silence is the default. Routine explanations, code, status updates and factual answers normally need no cue.",
    "",
    "The following examples illustrate annotation syntax only.",
    "When a cue helps, place it inline where it belongs. Match the text and the observed work. Use only the listed lowercase names. Keep tags in prose outside code.",
    ...lines,
    "The file is in src.",
    "This reply has no tags because a routine fact needs no cue.",
  ].join("\n")
}
