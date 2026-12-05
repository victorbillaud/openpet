import {
  createIntentParser,
  type DroppedIntent,
  type ParsedText,
} from "@openpet/agent-kit"
import type { Creature, Intent, LifecycleEvent } from "@openpet/core"

/**
 * Provisional: the input log format isn't settled. Times are host ms from the
 * start. During a hidden range the host never advances the runtime, like a
 * hidden browser tab. Each text entry is one message the mind streams, with
 * its intent tags inline.
 */
export interface Fixture {
  readonly seconds: number
  readonly hidden?: readonly (readonly [fromMs: number, toMs: number])[]
  readonly events: readonly (readonly [
    atMs: number,
    type: string,
    id?: string,
  ])[]
  readonly text?: readonly (readonly [atMs: number, text: string])[]
}

export type Input =
  | { readonly event: LifecycleEvent; readonly intent?: never }
  | { readonly intent: Intent; readonly event?: never }

/**
 * Provisional: text appears at a constant rate from its entry's time, and an
 * intent fires when the text reaches it. Reigns' babble runs at 55 characters
 * a second (Disasterpeace, motion-and-feel knowledge).
 */
export const displayedPerSecond = 55
/** Splitting the text differently never changes the timeline. */
export const defaultChunk = 7

/**
 * The fixture's events and the intents its text expresses, in host time order,
 * events first at the same time, and each text as it shows, stripped of its
 * tags. Each text streams through its own parser in chunks of `chunk`
 * characters.
 */
export function inputsOf(
  creature: Creature,
  fixture: Fixture,
  chunk = defaultChunk
) {
  const timed: { atMs: number; input: Input }[] = fixture.events.map(
    ([atMs, type, id]) => ({
      atMs,
      input: {
        event: (id === undefined ? { type } : { type, id }) as LifecycleEvent,
      },
    })
  )
  const dropped: (DroppedIntent & { atMs: number })[] = []
  const texts: { atMs: number; text: string }[] = []
  const shownAt = (startMs: number, offset: number) =>
    startMs + (offset * 1000) / displayedPerSecond
  for (const [startMs, text] of fixture.text ?? []) {
    const parser = createIntentParser(creature.intents)
    const parts: ParsedText[] = []
    for (let at = 0; at < text.length; at += chunk) {
      parts.push(parser.push(text.slice(at, at + chunk)))
    }
    parts.push(parser.end())
    texts.push({ atMs: startMs, text: parts.map((part) => part.text).join("") })
    for (const { intents, dropped: lost } of parts) {
      for (const { offset, intent } of intents) {
        timed.push({ atMs: shownAt(startMs, offset), input: { intent } })
      }
      for (const tag of lost) {
        dropped.push({ ...tag, atMs: shownAt(startMs, tag.offset) })
      }
    }
  }
  return {
    inputs: timed.sort((a, b) => a.atMs - b.atMs),
    dropped: dropped.sort((a, b) => a.atMs - b.atMs),
    texts,
  }
}
