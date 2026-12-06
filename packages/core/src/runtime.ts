import type { Renderer } from "@openpet/contract"
import { createState, step, type Creature } from "./engine.ts"
import type { LifecycleEvent } from "./events.ts"
import type { Intent } from "./intents.ts"
import { defaultTickHz, msToTicks } from "./time.ts"

/**
 * @experimental Provisional: a gap longer than this is skipped, never
 * simulated. A shorter one, such as a throttled background tab, is caught up.
 */
const longGapMs = 2000

/** @experimental */
export interface Runtime {
  readonly tickHz: number
  /** Runs every tick due by `now`, a reading of the host's monotonic clock in ms. */
  advance(now: number): void
  /** Queues an event for the next tick. */
  send(event: LifecycleEvent): void
  /** Queues an intent for the next tick. It carries no timing. */
  express(intent: Intent): void
}

/**
 * @experimental Owns engine time and dispatches every frame, with its tick's
 * events, to every renderer.
 * Events sent and intents expressed between two ticks reach the engine at the
 * next tick, in the order they came, intents after events. A `session.start`
 * drops the intents expressed before it, so none outlives the session's reset,
 * and so does a skipped gap, so none fires long after its text.
 * A renderer that throws is detached and reported once to `onRendererError`,
 * after the frame has reached every other renderer. The other renderers and
 * the engine keep running.
 */
export function createRuntime(options: {
  readonly creature: Creature
  readonly seed: number
  readonly tickHz?: number
  readonly renderers: readonly Renderer[]
  readonly onRendererError?: (error: unknown, renderer: Renderer) => void
}): Runtime {
  const { creature, onRendererError, tickHz = defaultTickHz } = options
  if (new Set(options.renderers).size !== options.renderers.length) {
    throw new Error("A renderer is attached twice.")
  }
  let renderers = options.renderers
  const longGap = msToTicks(longGapMs, tickHz)
  let state = createState(creature, { seed: options.seed, tickHz })
  let origin: number | undefined
  let skipped = 0
  let pending: LifecycleEvent[] = []
  let expressed: Intent[] = []

  return {
    tickHz,
    send(event) {
      if (event.type === "session.start") expressed = []
      pending.push(Object.freeze({ ...event }))
    },
    express(intent) {
      expressed.push(Object.freeze({ ...intent }))
    },
    advance(now) {
      if (!Number.isFinite(now)) return
      origin ??= now
      const elapsed = Math.floor(((now - origin) * tickHz) / 1000)
      const behind = elapsed - skipped + 1 - state.tick
      let skippedTicks = behind > longGap ? behind - 1 : 0
      skipped += skippedTicks
      if (skippedTicks > 0) expressed = []
      while (state.tick <= elapsed - skipped) {
        const next = step(creature, state, {
          events: pending,
          intents: expressed,
          skippedTicks,
        })
        pending = []
        expressed = []
        skippedTicks = 0
        state = next.state
        const failures: [Renderer, unknown][] = []
        for (const renderer of renderers) {
          try {
            renderer.render(next.frame, next.events)
          } catch (error) {
            failures.push([renderer, error])
          }
        }
        if (failures.length === 0) continue
        renderers = renderers.filter(
          (attached) => !failures.some(([failed]) => failed === attached)
        )
        for (const [renderer, error] of failures) {
          onRendererError?.(error, renderer)
        }
      }
    },
  }
}
