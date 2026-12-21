import type { Emotion, FeelLevel } from "@openpet/core"

/** @experimental */
export const levels = {
  slightly: true,
  clearly: true,
  strongly: true,
} satisfies Record<FeelLevel, true>

const emotions = {
  pleased: true,
  curious: true,
  puzzled: true,
  concerned: true,
  hesitant: true,
  calm: true,
} satisfies Record<Emotion, true>

export function isLevel(word: unknown): word is FeelLevel {
  return typeof word === "string" && Object.hasOwn(levels, word)
}

export function isEmotion(word: unknown): word is Emotion {
  return typeof word === "string" && Object.hasOwn(emotions, word)
}
