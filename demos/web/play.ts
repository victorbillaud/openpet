import type { Creature, Runtime } from "@openpet/core"
import {
  displayedPerSecond,
  inputsOf,
  type Fixture,
} from "../../tests/replay/inputs.ts"

/**
 * Plays a replay fixture on a live runtime in real time, from its first
 * advance. Each input due by the host's time is sent before the tick, as the
 * replay does. A fixture's hidden ranges are ignored: only the viewer hides
 * the tab. `show` gets the stripped text as it streams and each event's name
 * as it arrives, one line each, never an affect value.
 */
export function play(
  runtime: Runtime,
  creature: Creature,
  fixture: Fixture,
  show: (lines: readonly string[]) => void
): Runtime {
  const { inputs, texts } = inputsOf(creature, fixture)
  const lines = [
    ...fixture.events.map(([atMs, type]) => ({ atMs, line: () => type })),
    ...texts.map(({ atMs, text }) => ({
      atMs,
      line: (elapsed: number) =>
        text.slice(
          0,
          Math.floor(((elapsed - atMs) * displayedPerSecond) / 1000)
        ),
    })),
  ].sort((a, b) => a.atMs - b.atMs)
  const endMs = fixture.seconds * 1000
  let start: number | undefined
  let next = 0
  let shown = ""
  return {
    tickHz: runtime.tickHz,
    send: (event) => runtime.send(event),
    express: (intent) => runtime.express(intent),
    advance(now) {
      start ??= now
      const elapsed = now - start
      for (; next < inputs.length && inputs[next]!.atMs <= elapsed; next++) {
        const { input } = inputs[next]!
        if (input.event) runtime.send(input.event)
        else runtime.express(input.intent)
      }
      runtime.advance(now)
      const visible = lines
        .filter(({ atMs }) => atMs <= elapsed)
        .map(({ line }) => line(elapsed))
      if (elapsed > endMs)
        visible.push("The fixture ended. The creature lives on.")
      const text = visible.join("\n")
      if (text === shown) return
      shown = text
      show(visible)
    },
  }
}
