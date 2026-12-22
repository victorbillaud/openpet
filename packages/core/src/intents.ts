import type { AttentionTarget, LookIntent } from "./attention.ts"
import type { DoIntent } from "./clips.ts"
import type { Emotion, FeelIntent, FeelLevel } from "./feel.ts"

/** @experimental What the mind expresses. */
export type Intent = FeelIntent | LookIntent | DoIntent

/** @experimental The feel an emoji in the mind's text gives. */
export interface EmojiFeel {
  readonly emotion: Emotion
  readonly level: FeelLevel
}

/** @experimental The intents a creature declares. Any other is dropped. */
export interface Intents {
  readonly feel?: readonly Emotion[]
  readonly look?: readonly AttentionTarget[]
  /** The clips the mind may do, by name. */
  readonly do?: readonly string[]
  /**
   * The emoji the mind may feel with, beside tags: the SDK's map, or your own
   * by emoji, which replaces it. Only the emotions in `feel` are active.
   */
  readonly emoji?: "default" | Readonly<Record<string, EmojiFeel>>
}
