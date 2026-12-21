import type { EmojiFeel, FeelIntent, Intents } from "@openpet/core"
import { isEmoji } from "./graphemes.ts"
import { isEmotion, isLevel } from "./vocabulary.ts"

/**
 * The map `intents.emoji: "default"` turns on. Provisional: each emoji is
 * chosen for what readers take from it, then checked against its emotion's
 * direction in feel.ts. No source rated emoji inside a work update, so that
 * they read the same there is a judgment. The angles are an emoji's centred
 * valence and arousal in two sets of norms, Scheffler & Nenchev 2024 (107 face
 * emoji) then Emoji-SP (Ferré et al. 2023), each about the scale's midpoint
 * and about the set's mean. All four must sit nearest the same emotion.
 * Intensity is Krekhov et al. 2022, from 1 to 7. Every entry is `clearly`, as
 * no source relates an emoji to a level.
 *
 * 😀 reads as joy more often than 😃, but one of its angles is 26° off.
 * Curious, puzzled and hesitant have no entry. 🤔 and 🧐 rate too near neutral
 * to fix an angle. The faces that point at puzzled read as surprise, anger,
 * fear or grief, and the only one that points at hesitant, 🥱, as tired or
 * bored.
 */
const defaultEmoji = {
  /** 0°. Norms: 360°, 353°, 350°, 2°. Read as "joy", then "laughing". Intensity 4.8. */
  "😃": { emotion: "pleased", level: "clearly" },
  /** 180°. Norms: 161°, 171°, 177°, 169°. Read as "sad, disappointed", never as worried. Intensity 4.2. */
  "😞": { emotion: "concerned", level: "clearly" },
  /** 300°. Norms: 314°, 310°, 300°, 291°. Read as "satisfied, relaxed". Intensity not rated. */
  "😌": { emotion: "calm", level: "clearly" },
} satisfies Readonly<Record<string, EmojiFeel>>

/**
 * @experimental The feel each active emoji gives, in the map's order: those
 * whose emotion the creature declares. Throws `RangeError` on a malformed map.
 */
export function activeEmoji(
  intents?: Intents
): ReadonlyMap<string, FeelIntent> {
  const active = new Map<string, FeelIntent>()
  if (intents?.emoji === undefined) return active
  const map = intents.emoji === "default" ? defaultEmoji : intents.emoji
  // A Map or a list has no emoji keys to check, so it would pass as empty.
  if (Object.prototype.toString.call(map) !== "[object Object]")
    throw new RangeError('intents.emoji takes "default" or a map of emoji.')
  for (const [emoji, feel] of Object.entries(map)) {
    const { emotion, level } = Object(feel)
    if (!isEmoji(emoji))
      throw new RangeError(
        `intents.emoji needs one valid emoji per key, not ${JSON.stringify(emoji)}.`
      )
    if (!isEmotion(emotion) || !isLevel(level))
      throw new RangeError(
        `intents.emoji needs an emotion and a level for ${emoji}.`
      )
    if (intents.feel?.includes(emotion))
      active.set(emoji, { verb: "feel", emotion, level })
  }
  return active
}
