/** @experimental Provisional: the tick rate isn't settled. */
export const defaultTickHz = 60

/** @experimental Whole ticks in a duration, at least one. */
export function msToTicks(ms: number, tickHz: number): number {
  return Math.max(1, Math.round((ms * tickHz) / 1000))
}

/**
 * @experimental Provisional, no source: synced events are planned this far
 * ahead, in whole ticks. It never depends on the attached renderers.
 */
export const planningHorizonMs = 200
