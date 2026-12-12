import type { ChannelMeta } from "@openpet/contract"
import {
  attentionDefaults,
  createState,
  msToTicks,
  step,
  type Appraisal,
  type Attention,
  type AttentionTarget,
  type Behavior,
  type Creature,
  type EngineState,
  type Intent,
  type Intents,
  type LifecycleEvent,
} from "../src/index.ts"

export const tickHz = 60
export const ticks = (ms: number) => msToTicks(ms, tickHz)
export const minHold = ticks(attentionDefaults.minGazeHoldMs)
export const maxHold = ticks(attentionDefaults.maxGazeHoldMs)

export const targets: readonly AttentionTarget[] = ["user", "work", "away"]
export const signed: ChannelMeta = {
  range: [-1, 2],
  blend: "add",
  interpolation: "linear",
}

/** Writes the attention it receives to channels of its own. */
export const probe: Behavior<null> = {
  name: "probe",
  channels: { "body.target": signed, "body.x": signed, "body.y": signed },
  init: () => null,
  step: (state, { attention }) => ({
    state,
    values: {
      "body.target": targets.indexOf(attention.target),
      "body.x": attention.x,
      "body.y": attention.y,
    },
  }),
}

export const creatureWith = (
  appraisal: Appraisal = {},
  intents: Intents = {}
): Creature => ({ behaviors: [probe], appraisal, intents })

export interface Tick {
  readonly events?: readonly LifecycleEvent[]
  readonly intents?: readonly Intent[]
  readonly skippedTicks?: number
  readonly interrupted?: true
}

/** What the probe received on each tick, and the state after it. */
export function run(
  creature: Creature,
  total: number,
  log: Readonly<Record<number, Tick>> = {},
  seed = 1
) {
  let state = createState(creature, { seed, tickHz })
  const received: Attention[] = []
  const states: EngineState[] = []
  for (let tick = 0; tick < total; tick++) {
    const {
      events = [],
      intents = [],
      skippedTicks = 0,
      interrupted,
    } = log[tick] ?? {}
    const next = step(creature, state, {
      events,
      intents,
      shown: [],
      skippedTicks,
      ...(interrupted ? { interrupted } : {}),
    })
    const { channels } = next.frame
    received.push({
      target: targets[channels["body.target"]!]!,
      x: channels["body.x"]!,
      y: channels["body.y"]!,
    })
    state = next.state
    states.push(state)
  }
  return { received, states }
}

export const seen = (...args: Parameters<typeof run>) => run(...args).received

export interface Look extends Attention {
  readonly start: number
  readonly length: number
}

/** Consecutive ticks with the same attention, the first and last left out. */
export function looks(received: readonly Attention[]): Look[] {
  const all: Look[] = []
  received.forEach((attention, tick) => {
    const last = all.at(-1)
    if (
      last &&
      last.target === attention.target &&
      last.x === attention.x &&
      last.y === attention.y
    ) {
      all[all.length - 1] = { ...last, length: last.length + 1 }
    } else all.push({ ...attention, start: tick, length: 1 })
  })
  return all.slice(1, -1)
}

export const at = (type: LifecycleEvent["type"], id = "a"): LifecycleEvent =>
  type === "session.start" ? { type } : ({ type, id } as LifecycleEvent)

export const within = (look: Look, from: number, to: number) =>
  look.length >= from && look.length <= to
