import type { AttentionTarget, LookIntent } from "./attention.ts"
import type { DoIntent } from "./clips.ts"
import type { Emotion, FeelIntent } from "./feel.ts"

/** @experimental What the mind expresses. */
export type Intent = FeelIntent | LookIntent | DoIntent

/** @experimental The intents a creature declares. Any other is dropped. */
export interface Intents {
  readonly feel?: readonly Emotion[]
  readonly look?: readonly AttentionTarget[]
  /** The clips the mind may do, by name. */
  readonly do?: readonly string[]
}
