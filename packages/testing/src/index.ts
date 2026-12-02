import type { Frame } from "@openpet/contract"
import { createRuntime, defaultTickHz, type Creature } from "@openpet/core"

/** @experimental Provisional: the recorder's formats aren't settled. */
export interface Timeline {
  readonly seed: number
  readonly tickHz: number
  readonly frames: readonly Frame[]
}

const virtualHostStepMs = 50

/**
 * @experimental Runs a creature headless on a virtual clock, with the recorder
 * attached like a renderer, and keeps every frame.
 */
export function record(
  creature: Creature,
  options: {
    readonly seed: number
    readonly seconds: number
    readonly tickHz?: number
  }
): Timeline {
  const { seed, tickHz = defaultTickHz } = options
  const ticks = Math.round(options.seconds * tickHz)
  const frames: Frame[] = []
  const runtime = createRuntime({
    creature,
    seed,
    tickHz,
    renderers: [{ render: (frame) => frames.push(frame) }],
  })
  for (let now = 0; frames.length < ticks; now += virtualHostStepMs) {
    runtime.advance(now)
  }
  return { seed, tickHz, frames: frames.slice(0, ticks) }
}

/**
 * @experimental JSON Lines: a header, then one frame per line with its
 * channels sorted by name, so the bytes never depend on behavior order.
 */
export function serializeTimeline(timeline: Timeline): string {
  const header = JSON.stringify({
    seed: timeline.seed,
    tickHz: timeline.tickHz,
  })
  const lines = timeline.frames.map(({ tick, channels }) =>
    JSON.stringify({
      tick,
      channels: Object.fromEntries(
        Object.keys(channels)
          .sort()
          .map((name) => [name, channels[name]])
      ),
    })
  )
  return [header, ...lines].join("\n") + "\n"
}
