import type { Frame, TimedEvent } from "@openpet/contract"
import { createRuntime, defaultTickHz, type Creature } from "@openpet/core"

/** @experimental Provisional: the recorder's formats aren't settled. */
export interface Timeline {
  readonly seed: number
  readonly tickHz: number
  readonly frames: readonly Frame[]
  /** Each event with the tick of the frame it arrived beside, in delivery order. */
  readonly events: readonly {
    readonly tick: number
    readonly event: TimedEvent
  }[]
}

const virtualHostStepMs = 50

/**
 * @experimental Runs a creature headless on a virtual clock, with the recorder
 * attached like a renderer, and keeps every frame and every event.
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
  const events: { tick: number; event: TimedEvent }[] = []
  const runtime = createRuntime({
    creature,
    seed,
    tickHz,
    renderers: [
      {
        render(frame, published) {
          frames.push(frame)
          for (const event of published) {
            events.push({ tick: frame.tick, event })
          }
        },
      },
    ],
  })
  for (let now = 0; frames.length < ticks; now += virtualHostStepMs) {
    runtime.advance(now)
  }
  return {
    seed,
    tickHz,
    frames: frames.slice(0, ticks),
    events: events.filter(({ tick }) => tick < ticks),
  }
}

/** @experimental JSON Lines: a header, then one frame per line. Events are left out. */
export function serializeTimeline(timeline: Timeline): string {
  const header = JSON.stringify({
    seed: timeline.seed,
    tickHz: timeline.tickHz,
  })
  const lines = timeline.frames.map((frame) => JSON.stringify(frame))
  return [header, ...lines].join("\n") + "\n"
}

/** @experimental JSON Lines: one event per line, with its tick. */
export function serializeEvents(timeline: Timeline): string {
  return timeline.events.map((event) => JSON.stringify(event) + "\n").join("")
}

export { bridgeConformance } from "./bridge.ts"
