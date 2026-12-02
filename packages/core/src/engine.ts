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
  /** Each behavior's state, keyed by its name like its random stream. */
  readonly behaviors: Readonly<Record<string, unknown>>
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
  if ((options.seed | 0) !== options.seed) {
    throw new RangeError(
      `The seed must be a 32-bit integer, not ${options.seed}.`
    )
  }
  const names = new Set<string>()
  const owners = new Map<string, string>()
  for (const { name, channels } of creature.behaviors) {
    if (names.has(name)) throw new Error(`Two behaviors are named ${name}.`)
    names.add(name)
    for (const channel of Object.keys(channels)) {
      if (owners.has(channel)) {
        throw new Error(
          `${owners.get(channel)} and ${name} both write ${channel}.`
        )
      }
      owners.set(channel, name)
    }
  }
  return {
    tick: 0,
    tickHz: options.tickHz,
    behaviors: Object.fromEntries(
      creature.behaviors.map((behavior) => [
        behavior.name,
        behavior.init(streamSeed(options.seed, behavior.name), options.tickHz),
      ])
    ),
  }
}

/**
 * @experimental The engine step: pure, synchronous, one tick. The frame lists
 * channels in name order and is frozen, so no renderer can change what the
 * next one sees.
 */
export function step(
  creature: Creature,
  state: EngineState
): { state: EngineState; frame: Frame } {
  const values: [string, number][] = []
  const names = new Set<string>()
  const states = creature.behaviors.map((behavior) => {
    if (names.has(behavior.name)) {
      throw new Error(`Two behaviors are named ${behavior.name}.`)
    }
    names.add(behavior.name)
    if (!Object.hasOwn(state.behaviors, behavior.name)) {
      throw new Error(`The state has no entry for ${behavior.name}.`)
    }
    const next = behavior.step(state.behaviors[behavior.name], state.tickHz)
    for (const channel of Object.keys(next.values)) {
      if (!Object.hasOwn(behavior.channels, channel)) {
        throw new Error(
          `${behavior.name} wrote ${channel}, which it doesn't declare.`
        )
      }
    }
    for (const channel of Object.keys(behavior.channels)) {
      const value = next.values[channel]
      if (!Number.isFinite(value)) {
        throw new Error(`${behavior.name} wrote ${value} to ${channel}.`)
      }
      values.push([channel, value as number])
    }
    return [behavior.name, next.state] as const
  })
  values.sort(([a], [b]) => (a < b ? -1 : 1))
  return {
    state: {
      ...state,
      tick: state.tick + 1,
      behaviors: Object.fromEntries(states),
    },
    frame: Object.freeze({
      tick: state.tick,
      channels: Object.freeze(Object.fromEntries(values)),
    }),
  }
}
