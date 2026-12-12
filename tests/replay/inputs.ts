import {
  createReveal,
  type DroppedIntent,
  type ParsedText,
  type AnchoredIntent,
} from "@openpet/agent-kit"
import type {
  Creature,
  Intent,
  LifecycleEvent,
  Presence,
  Runtime,
} from "@openpet/core"

/**
 * Provisional: the input log format isn't settled. Times are host ms from the
 * start. During a hidden range the host never advances the runtime, like a
 * hidden browser tab. Each text entry is one message the mind streams, with
 * its intent tags inline.
 */
export interface Fixture {
  readonly seconds: number
  readonly presence?: readonly (readonly [atMs: number, level: Presence])[]
  readonly hidden?: readonly (readonly [fromMs: number, toMs: number])[]
  readonly events: readonly (readonly [
    atMs: number,
    type: string,
    id?: string,
    agent?: string,
  ])[]
  readonly text?: readonly (readonly [atMs: number, text: string])[]
  /** The user's Stops. At the same time, a Stop comes before the events. */
  readonly interrupts?: readonly number[]
}

/** `shown` is the code units of the stripped text shown, and `ended` ends the text. */
export type Input =
  | {
      readonly presence: Presence
      readonly event?: never
      readonly intent?: never
    }
  | { readonly event: LifecycleEvent; readonly intent?: never }
  | { readonly intent: Intent; readonly event?: never }
  | { readonly shown: number; readonly event?: never; readonly intent?: never }
  | { readonly ended: true; readonly event?: never; readonly intent?: never }
  | {
      readonly interrupt: true
      readonly event?: never
      readonly intent?: never
    }

/** Hands an input to the runtime the way a host would. */
export function sendTo(runtime: Runtime, input: Input): void {
  if ("presence" in input) runtime.presence(input.presence)
  else if (input.event) runtime.send(input.event)
  else if (input.intent) runtime.express(input.intent)
  else if ("shown" in input) runtime.showText(input.shown)
  else if ("interrupt" in input) runtime.interrupt()
  else runtime.endText()
}

/**
 * Provisional: text appears at a constant rate from its entry's time, and an
 * intent fires when the text reaches it. Reigns' babble runs at 55 characters
 * a second (Disasterpeace, motion-and-feel knowledge).
 */
export const displayedPerSecond = 55
/** When the text that starts at `startMs` reaches `offset` code units. */
export const shownAt = (startMs: number, offset: number) =>
  startMs + (offset * 1000) / displayedPerSecond
/** Splitting the text differently never changes the timeline. */
export const defaultChunk = 7

/**
 * The fixture's interrupts, events, the intents its text expresses and the
 * text it shows, in host time order, interrupts then events first at the
 * same time, and each text as it shows, stripped of its tags, with its
 * intents. Each text streams through its own parser in chunks of `chunk`
 * characters. Each code unit of a stripped text shows when
 * the text reaches it, and the text ends after its last one. An interrupt
 * stops the text showing when it comes: nothing of it shows from then on,
 * neither its end nor the intents it hadn't reached.
 */
export function inputsOf(
  creature: Creature,
  fixture: Fixture,
  chunk = defaultChunk
) {
  const timed: { atMs: number; input: Input }[] = [
    ...(fixture.presence ?? []).map(([atMs, presence]) => ({
      atMs,
      input: { presence },
    })),
    ...(fixture.interrupts ?? []).map((atMs) => ({
      atMs,
      input: { interrupt: true } as const,
    })),
    ...fixture.events.map(([atMs, type, id, agent]) => ({
      atMs,
      input: {
        event: (id === undefined
          ? { type }
          : agent === undefined
            ? { type, id }
            : { type, id, agent }) as LifecycleEvent,
      },
    })),
  ]
  const dropped: (DroppedIntent & { atMs: number })[] = []
  const texts: {
    atMs: number
    text: string
    intents: readonly AnchoredIntent[]
    /** When an interrupt stopped it showing. */
    cutAtMs?: number
  }[] = []
  for (const [startMs, text] of fixture.text ?? []) {
    let atMs = startMs
    const record = (input: Input) => timed.push({ atMs, input })
    const reveal = createReveal(
      {
        showText: (shown) => record({ shown }),
        endText: () => record({ ended: true }),
        express: (intent) => record({ intent }),
        // The fixture already supplies the interrupt, once for all texts.
        interrupt: () => {},
      },
      creature.intents,
      { manual: true }
    )
    const parts: ParsedText[] = []
    for (let at = 0; at < text.length; at += chunk) {
      parts.push(reveal.push(text.slice(at, at + chunk)))
    }
    parts.push(reveal.end())
    const stripped = parts.map((part) => part.text).join("")
    const [cutAtMs] = (fixture.interrupts ?? [])
      .filter((atMs) => atMs > startMs)
      .sort((a, b) => a - b)
    const shows = (atMs: number) => cutAtMs === undefined || atMs < cutAtMs
    texts.push({
      atMs: startMs,
      text: stripped,
      intents: parts.flatMap((part) => part.intents),
      ...(cutAtMs === undefined ? {} : { cutAtMs }),
    })
    for (let unit = 0; unit <= stripped.length; unit++) {
      atMs = shownAt(startMs, unit)
      if (!shows(atMs)) {
        reveal.cut()
        break
      }
      reveal.showTo(unit)
    }
    for (const { dropped: lost } of parts) {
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
