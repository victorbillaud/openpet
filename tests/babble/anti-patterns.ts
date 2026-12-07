import type { Syllable } from "@openpet/contract"

/** Provisional, no source: how long after its text ends an utterance may still sound. */
export const endTailMs = 1000
/** Provisional: Reigns keeps its babble under a couple of seconds (Disasterpeace, motion-and-feel knowledge). */
export const maxBabbleLengthMs = 2500

/** Provisional: Celeste's bank ratio, 10 of 40, an analogy. */
export const maxEmphasisShare = 0.25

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

/**
 * Repeated syllable: each syllable with the role and the pitch step of the
 * one before it. `syllables` are the ones played, in order, none cancelled.
 */
export function repeatedSyllables<S extends { readonly payload: Syllable }>(
  syllables: readonly S[]
): S[] {
  return syllables.filter((syllable, i) => {
    const before = syllables[i - 1]?.payload
    return (
      before?.role === syllable.payload.role &&
      before.pitchStep === syllable.payload.pitchStep
    )
  })
}

/** The share of `openings`, the syllables of openings, that is emphasized. */
export const emphasisShare = (
  openings: readonly { readonly payload: Syllable }[]
): number =>
  openings.filter(({ payload }) => payload.role === "emphasized").length /
  openings.length

/**
 * Each syllable that starts before one published before it has ended.
 * `syllables` are the ones played, in order, none cancelled, each with its
 * onset and its length in whole ticks: times in ms don't add up exactly.
 */
export function overlappingSyllables<
  S extends { readonly onset: number; readonly ticks: number },
>(syllables: readonly S[]): S[] {
  let end = -Infinity
  return syllables.filter(({ onset, ticks }) => {
    const overlaps = onset < end
    end = Math.max(end, onset + ticks)
    return overlaps
  })
}
