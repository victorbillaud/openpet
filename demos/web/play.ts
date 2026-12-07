import type { DroppedIntent } from "@openpet/agent-kit"
import type { Creature, Runtime } from "@openpet/core"
import {
  displayedPerSecond,
  inputsOf,
  sendTo,
  type Fixture,
} from "../../tests/replay/inputs.ts"

export type StreamEntry =
  | { readonly kind: "event"; readonly atMs: number; readonly type: string }
  | { readonly kind: "text"; readonly atMs: number; readonly text: string }
  | ({ readonly kind: "dropped"; readonly atMs: number } & Pick<
      DroppedIntent,
      "tag" | "reason"
    >)
  | { readonly kind: "ended"; readonly atMs: number }

export interface Playback {
  /** Since the first advance. */
  readonly elapsedMs: number
  /** The same array until what it shows changes. */
  readonly stream: readonly StreamEntry[]
}

/** An input is sent, and its line and mark show, from its own time on. */
export const isDue = (atMs: number, elapsedMs: number) => atMs <= elapsedMs

export function lineOf(entry: StreamEntry): string {
  switch (entry.kind) {
    case "event":
      return entry.type
    case "text":
      return entry.text
    case "dropped":
      return `Dropped ${entry.tag} (${entry.reason})`
    case "ended":
      return "The fixture ended. The creature lives on."
  }
}

/**
 * Plays a replay fixture on a live runtime in real time, from its first
 * advance. Each input due by the host's time is sent before the tick, as the
 * replay does. A fixture's hidden ranges are ignored: only the viewer hides
 * the tab. `show` gets the stripped text as it streams and each event's name
 * as it arrives, one line each, never an affect value. `watch` gets the
 * playback after every advance, dropped tags included.
 */
export function play(
  runtime: Runtime,
  creature: Creature,
  fixture: Fixture,
  show: (lines: readonly string[]) => void,
  watch?: (playback: Playback) => void
): Runtime {
  const { inputs, texts, dropped } = inputsOf(creature, fixture)
  const entries = [
    ...fixture.events.map(([atMs, type]) => ({
      atMs,
      entry: (): StreamEntry => ({ kind: "event", atMs, type }),
    })),
    ...texts.map(({ atMs, text }) => ({
      atMs,
      entry: (elapsed: number): StreamEntry => ({
        kind: "text",
        atMs,
        text: text.slice(
          0,
          Math.floor(((elapsed - atMs) * displayedPerSecond) / 1000)
        ),
      }),
    })),
    ...dropped.map(({ atMs, tag, reason }) => ({
      atMs,
      entry: (): StreamEntry => ({ kind: "dropped", atMs, tag, reason }),
    })),
  ].sort((a, b) => a.atMs - b.atMs)
  const endMs = fixture.seconds * 1000
  let start: number | undefined
  let next = 0
  let shown = ""
  let stream: readonly StreamEntry[] = []
  return {
    tickHz: runtime.tickHz,
    send: (event) => runtime.send(event),
    express: (intent) => runtime.express(intent),
    showText: (codeUnits) => runtime.showText(codeUnits),
    endText: () => runtime.endText(),
    advance(now) {
      start ??= now
      const elapsed = now - start
      for (
        ;
        next < inputs.length && isDue(inputs[next]!.atMs, elapsed);
        next++
      ) {
        sendTo(runtime, inputs[next]!.input)
      }
      runtime.advance(now)
      const visible = entries
        .filter(({ atMs }) => isDue(atMs, elapsed))
        .map(({ entry }) => entry(elapsed))
      if (elapsed > endMs) visible.push({ kind: "ended", atMs: endMs })
      const lines = visible.filter(({ kind }) => kind !== "dropped").map(lineOf)
      const text = lines.join("\n")
      if (text !== shown || visible.length !== stream.length) stream = visible
      watch?.({ elapsedMs: elapsed, stream })
      if (text === shown) return
      shown = text
      show(lines)
    },
  }
}
