import type { Affect } from "./affect.ts"

/**
 * @experimental The SDK's fixed `feel` vocabulary: reactions to the work, each
 * at a point on pleasantness and energy. Provisional: one point every 60° on
 * the unit circle, so neighbors sit 1.0 apart, which is Vector's median event
 * (0.2, motion-and-feel knowledge) at `clearly`. Directions follow Warriner,
 * Kuperman & Brysbaert 2013 valence and arousal norms; the angle in each
 * comment is the word's own there. 0.87 rounds sin 60° up to keep a full step.
 */
export const emotions = Object.freeze({
  /** 0°. Warriner: 1°. */
  pleased: Object.freeze({ pleasantness: 1, energy: 0 }),
  /** 60°. Warriner: 45°. */
  curious: Object.freeze({ pleasantness: 0.5, energy: 0.87 }),
  /** 120°. Warriner: 155°, from a norm too near neutral to fix an angle. */
  puzzled: Object.freeze({ pleasantness: -0.5, energy: 0.87 }),
  /** 180°. Warriner: 210°, from a norm too near neutral to fix an angle. */
  concerned: Object.freeze({ pleasantness: -1, energy: 0 }),
  /** 240°. Warriner: 221°. */
  hesitant: Object.freeze({ pleasantness: -0.5, energy: -0.87 }),
  /** 300°. Warriner: 306°. */
  calm: Object.freeze({ pleasantness: 0.5, energy: -0.87 }),
}) satisfies Readonly<Record<string, Affect>>

/** @experimental */
export type Emotion = keyof typeof emotions

/**
 * @experimental How far each level moves the affect along its emotion's point,
 * before the character's expressiveness scales it. Provisional: `clearly` is
 * Vector's median event, 0.2 (motion-and-feel knowledge), and each level
 * doubles the one below, so the steps read as equal ratios. No source for the
 * ratio.
 */
export const feelLevels = Object.freeze({
  slightly: 0.1,
  clearly: 0.2,
  strongly: 0.4,
})

/** @experimental */
export type FeelLevel = keyof typeof feelLevels

/** @experimental The mind asks to feel an emotion at a level. It carries no timing. */
export interface FeelIntent {
  readonly verb: "feel"
  readonly emotion: Emotion
  readonly level: FeelLevel
}

/** @experimental What the mind expresses. `look` and `do` come later. */
export type Intent = FeelIntent

/** @experimental The intents a creature declares. Any other is dropped. */
export interface Intents {
  readonly feel?: readonly Emotion[]
}
