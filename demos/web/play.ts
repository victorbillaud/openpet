import type { DroppedIntent } from "@openpet/agent-kit"
import type { Creature, LifecycleEvent, Runtime } from "@openpet/core"
import { inputsOf, shownAt, type Fixture } from "../../tests/replay/inputs.ts"
import { rowOf } from "./marks.ts"

export type StreamEntry =
  | { readonly kind: "event"; readonly atMs: number; readonly type: string }
  | { readonly kind: "interrupt"; readonly atMs: number }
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
  /**
   * How many inputs that get a mark have been sent. They are the marks due by
   * `elapsedMs`, so the first `sent` marks, though one advance can send two
   * overlapping texts' intents out of time order.
   */
  readonly sent: number
}

/** An input is sent, and its line and mark show, from its own time on. */
export const isDue = (atMs: number, elapsedMs: number) => atMs <= elapsedMs

export function lineOf(entry: StreamEntry): string {
  switch (entry.kind) {
    case "event":
      return entry.type
    case "interrupt":
      return "interrupt"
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
 * advance. Each event due by the host's time is sent before the tick, in the
 * replay's order. A fixture's hidden ranges are ignored: only the viewer hides
 * the tab.
 *
 * One reveal per text owns how many code units of it show. The text's line,
 * `showText`, `express` and `endText` all read that count, so the engine is
 * told what the page shows and nothing else. An interrupt, the fixture's or
 * the returned runtime's, stops every text showing: none of it shows from
 * then on, neither its end nor the intents it hadn't reached. `watch` gets
 * the playback after every advance: the stripped text as it streams, each
 * event's name and each dropped tag, never an affect value.
 */
export function play(
  runtime: Runtime,
  creature: Creature,
  fixture: Fixture,
  watch: (playback: Playback) => void
): Runtime {
  const { inputs, texts, dropped } = inputsOf(creature, fixture)
  /** The events and the interrupts, which carry no event. */
  const events: { atMs: number; event?: LifecycleEvent }[] = inputs.flatMap(
    ({ atMs, input }) =>
      input.event
        ? [{ atMs, event: input.event }]
        : "interrupt" in input
          ? [{ atMs }]
          : []
  )
  let sent = 0
  const reveals = texts.map((text) => ({
    ...text,
    shown: 0,
    expressed: 0,
    ended: false,
  }))
  /** Shows each text up to its last code unit `due`, and reports what that changed. */
  const reveal = (due: (atMs: number) => boolean) => {
    for (const text of reveals) {
      if (text.ended || !due(text.atMs)) continue
      const { length } = text.text
      const before = text.shown
      const shows = (atMs: number) =>
        due(atMs) && (text.cutAtMs === undefined || atMs < text.cutAtMs)
      while (text.shown < length && shows(shownAt(text.atMs, text.shown + 1))) {
        text.shown++
      }
      if (text.shown > before) runtime.showText(text.shown - before)
      if (text.shown === length) {
        runtime.endText()
        text.ended = true
      }
      const reached = text.intents.filter(({ offset }) => offset <= text.shown)
      for (const { intent } of reached.slice(text.expressed)) {
        runtime.express(intent)
        if (rowOf({ intent }) !== -1) sent++
      }
      text.expressed = reached.length
    }
  }
  /** Stops every text that started by `atMs` and hasn't ended. */
  const stop = (atMs: number) => {
    runtime.interrupt()
    for (const text of reveals) {
      if (text.atMs <= atMs) text.ended = true
    }
  }
  const stops: number[] = []
  const entries = [
    ...fixture.events.map(([atMs, type]) => ({
      atMs,
      entry: (): StreamEntry => ({ kind: "event", atMs, type }),
    })),
    ...(fixture.interrupts ?? []).map((atMs) => ({
      atMs,
      entry: (): StreamEntry => ({ kind: "interrupt", atMs }),
    })),
    ...reveals.map((text) => ({
      atMs: text.atMs,
      entry: (): StreamEntry => ({
        kind: "text",
        atMs: text.atMs,
        text: text.text.slice(0, text.shown),
      }),
    })),
    ...dropped.map(({ atMs, tag, reason }) => ({
      atMs,
      entry: (): StreamEntry => ({ kind: "dropped", atMs, tag, reason }),
    })),
  ].sort((a, b) => a.atMs - b.atMs)
  const endMs = fixture.seconds * 1000
  let start: number | undefined
  let elapsed = 0
  let next = 0
  let shown = ""
  let stream: readonly StreamEntry[] = []
  return {
    tickHz: runtime.tickHz,
    send: (event) => runtime.send(event),
    express: (intent) => runtime.express(intent),
    showText: (codeUnits) => runtime.showText(codeUnits),
    endText: () => runtime.endText(),
    interrupt() {
      stop(elapsed)
      stops.push(elapsed)
    },
    advance(now) {
      start ??= now
      elapsed = now - start
      for (
        ;
        next < events.length && isDue(events[next]!.atMs, elapsed);
        next++
      ) {
        const { atMs, event } = events[next]!
        // A `session.start` or an interrupt drops what was reported before
        // it, so what showed before is reported before it, as the replay does.
        reveal((at) => at < atMs)
        if (event) runtime.send(event)
        else stop(atMs)
        sent++
      }
      reveal((at) => isDue(at, elapsed))
      runtime.advance(now)
      const visible = [
        ...entries,
        ...stops.map((atMs) => ({
          atMs,
          entry: (): StreamEntry => ({ kind: "interrupt", atMs }),
        })),
      ]
        .filter(({ atMs }) => isDue(atMs, elapsed))
        .sort((a, b) => a.atMs - b.atMs)
        .map(({ entry }) => entry())
      if (elapsed > endMs) visible.push({ kind: "ended", atMs: endMs })
      const lines = visible.map(lineOf).join("\n")
      if (lines !== shown) {
        shown = lines
        stream = visible
      }
      watch({ elapsedMs: elapsed, stream, sent })
    },
  }
}
