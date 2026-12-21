// Generated from templates/contract.njk by pnpm generate:prompt.
import type { AttentionTarget, Emotion, Intents } from "@openpet/core"
import { activeEmoji } from "./emoji.ts"
import { levels } from "./vocabulary.ts"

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
  const emoji = [...activeEmoji(intents)]
    .map(([written, feel]) => `${written} ${feel.emotion} ${feel.level}`)
    .join(", ")
  const emotion = intents?.feel?.[0]
  const target = intents?.look?.[0]
  const clip = intents?.do?.[0]
  if (emotion) {
    lines.push(`feel expresses the tone your reply gives the user about the work. Use at most one feel per reply. Choose ${choices(intents.feel)}. Choose a level of ${Object.keys(levels).join(", ")}.
<feel ${emotion} clearly/>${replies[emotion]}`)
  }
  if (emoji)
    lines.push(
      `Each of these emoji in your text is a feel too: ${emoji}. One you would already use counts as your one feel. Don't add an emoji for the creature, and don't pair one with a feel tag.`
    )
  if (target) {
    lines.push(`look directs attention. Choose ${choices(intents.look)}.
${looks[target]}<look ${target}/>`)
  }
  if (clip) {
    lines.push(`do requests a clip. Choose ${choices(intents.do)}.
Here is <do ${clip}/>the result.`)
  }
  if (!lines.length) return ""
  return [
    "Compose your response exactly as you would without these instructions. Preserve its content, structure, detail and length.\n\nYou may annotate an exceptional moment with a cue for the creature. Silence is the default. Routine explanations, code, status updates and factual answers normally need no cue.\n\nThe following examples illustrate annotation syntax only.\nWhen a cue helps, place it inline where it belongs. Match the text and the observed work. Use only the listed lowercase names. Keep tags in prose outside code.",
    ...lines,
    "The file is in src.\nThis reply has no tags because a routine fact needs no cue.",
  ].join("\n")
}
