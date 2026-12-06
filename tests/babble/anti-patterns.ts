import type { Syllable } from "@openpet/contract"

/** Provisional, no source: how long after its text ends an utterance may still sound. */
export const endTailMs = 1000
/** Provisional: Reigns keeps its babble under a couple of seconds (Disasterpeace, motion-and-feel knowledge). */
export const maxBabbleLengthMs = 2500

/** One text and the syllables its utterances played, none cancelled. */
export interface SpokenText {
  /** The frame time of the tick its end reached the engine, if it did. */
  readonly endedMs?: number
  readonly syllables: readonly {
    readonly timeMs: number
    readonly payload: Syllable
  }[]
}

/**
 * Babble outlasts the text: each text with a syllable that ends more than
 * `endTailMs` after its end, or whose syllables sum to more than
 * `maxBabbleLengthMs`.
 */
export function babbleOutlastsText(texts: readonly SpokenText[]): SpokenText[] {
  return texts.filter(({ endedMs, syllables }) => {
    const length = syllables.reduce(
      (sum, { payload }) => sum + payload.lengthMs,
      0
    )
    const late =
      endedMs !== undefined &&
      syllables.some(
        ({ timeMs, payload }) => timeMs + payload.lengthMs > endedMs + endTailMs
      )
    return late || length > maxBabbleLengthMs
  })
}
