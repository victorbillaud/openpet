import type { Renderer } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type Creature,
} from "./engine.ts"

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
}

/** @experimental Owns engine time and dispatches every frame to every renderer. */
export function createRuntime(options: {
  readonly creature: Creature
  readonly seed: number
  readonly tickHz?: number
  readonly renderers: readonly Renderer[]
}): Runtime {
  const { creature, renderers, tickHz = defaultTickHz } = options
  const longGap = msToTicks(longGapMs, tickHz)
  let state = createState(creature, { seed: options.seed, tickHz })
  let origin: number | undefined
  let skipped = 0

  return {
    tickHz,
    advance(now) {
      if (!Number.isFinite(now)) return
      origin ??= now
      const elapsed = Math.floor(((now - origin) * tickHz) / 1000)
      const behind = elapsed - skipped + 1 - state.tick
      if (behind > longGap) skipped += behind - 1
      while (state.tick <= elapsed - skipped) {
        const next = step(creature, state)
        state = next.state
        for (const renderer of renderers) renderer.render(next.frame)
      }
    },
  }
}
