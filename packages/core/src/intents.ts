import type { AttentionTarget, LookIntent } from "./attention.ts"
import type { Emotion, FeelIntent } from "./feel.ts"

/** @experimental What the mind expresses. `do` comes later. */
export type Intent = FeelIntent | LookIntent

/** @experimental The intents a creature declares. Any other is dropped. */
export interface Intents {
  readonly feel?: readonly Emotion[]
  readonly look?: readonly AttentionTarget[]
}
