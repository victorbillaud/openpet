import type { ChannelMeta, Frame } from "@openpet/contract"
import { streamSeed } from "./random.ts"

/**
 * @experimental One aspect of aliveness. `step` turns the behavior's state at
 * one tick into its state at the next tick and its channel values. The seed it
 * draws from lives in its state.
 */
export interface Behavior<State = unknown> {
  readonly name: string
  readonly channels: Readonly<Record<string, ChannelMeta>>
  init(seed: number, tickHz: number): State
  step(
    state: State,
    tickHz: number
  ): {
    readonly state: State
    readonly values: Readonly<Record<string, number>>
  }
}

/** @experimental Temporary until the creature manifest exists. */
export interface Creature {
  readonly behaviors: readonly Behavior[]
}

/** @experimental */
export interface EngineState {
  readonly tick: number
  readonly tickHz: number
  readonly behaviors: readonly unknown[]
}

/** @experimental Provisional: the tick rate isn't settled. */
export const defaultTickHz = 60

/** @experimental Whole ticks in a duration, at least one. */
export function msToTicks(ms: number, tickHz: number): number {
  return Math.max(1, Math.round((ms * tickHz) / 1000))
}

/** @experimental */
export function createState(
  creature: Creature,
  options: { readonly seed: number; readonly tickHz: number }
): EngineState {
  const names = new Set<string>()
  const owners = new Map<string, string>()
  for (const { name, channels } of creature.behaviors) {
    if (names.has(name)) throw new Error(`Two behaviors are named ${name}.`)
    names.add(name)
    for (const channel of Object.keys(channels)) {
      const owner = owners.get(channel)
      if (owner) {
        throw new Error(`${owner} and ${name} both write ${channel}.`)
      }
      owners.set(channel, name)
    }
  }
  return {
    tick: 0,
    tickHz: options.tickHz,
    behaviors: creature.behaviors.map((behavior) =>
      behavior.init(streamSeed(options.seed, behavior.name), options.tickHz)
    ),
  }
}

/** @experimental The engine step: pure, synchronous, one tick. */
export function step(
  creature: Creature,
  state: EngineState
): { state: EngineState; frame: Frame } {
  const channels: Record<string, number> = {}
  const behaviors = creature.behaviors.map((behavior, i) => {
    const next = behavior.step(state.behaviors[i], state.tickHz)
    Object.assign(channels, next.values)
    return next.state
  })
  return {
    state: { ...state, tick: state.tick + 1, behaviors },
    frame: { tick: state.tick, channels },
  }
}
